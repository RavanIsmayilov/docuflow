import asyncio
import hashlib
import secrets
from datetime import timedelta
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from docuflow.common.errors import AppError
from docuflow.config.settings import Settings
from docuflow.domain.types import utcnow
from docuflow.models.entities import RefreshToken, User
from docuflow.schemas.contracts import Tokens


class Authentication:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.hasher = PasswordHasher()
        self.dummy_hash = self.hasher.hash(secrets.token_urlsafe(32))

    async def register(self, session: AsyncSession, email: str, password: str) -> User:
        if await session.scalar(select(User.id).where(User.email == email)):
            raise AppError("registration_conflict", "This account cannot be registered.", 409)
        user = User(email=email, password_hash=await asyncio.to_thread(self.hasher.hash, password))
        session.add(user)
        await session.flush()
        return user

    async def login(self, session: AsyncSession, email: str, password: str) -> Tokens:
        user = await session.scalar(select(User).where(User.email == email))
        try:
            await asyncio.to_thread(self.hasher.verify, user.password_hash if user else self.dummy_hash, password)
        except VerificationError as exc:
            raise AppError("invalid_credentials", "Invalid email or password.", 401) from exc
        if not user or not user.active:
            raise AppError("invalid_credentials", "Invalid email or password.", 401)
        if self.hasher.check_needs_rehash(user.password_hash):
            user.password_hash = await asyncio.to_thread(self.hasher.hash, password)
        return await self.issue(session, user.id, uuid4())

    async def issue(self, session: AsyncSession, user_id: UUID, family: UUID) -> Tokens:
        now = utcnow()
        raw = secrets.token_urlsafe(48)
        session.add(RefreshToken(user_id=user_id, digest=hashlib.sha256(raw.encode()).hexdigest(),
                                 family_id=family, expires_at=now + timedelta(days=self.settings.refresh_days)))
        token = jwt.encode({"sub": str(user_id), "sid": str(family), "jti": str(uuid4()),
                            "iat": now, "exp": now + timedelta(minutes=self.settings.access_minutes),
                            "iss": self.settings.jwt_issuer, "aud": self.settings.jwt_audience},
                           self.settings.jwt_secret.get_secret_value(), algorithm="HS256")
        await session.flush()
        return Tokens(access_token=token, refresh_token=raw, expires_in=self.settings.access_minutes * 60)

    async def rotate(self, session: AsyncSession, raw: str) -> Tokens:
        token = await session.scalar(select(RefreshToken).where(
            RefreshToken.digest == hashlib.sha256(raw.encode()).hexdigest()).with_for_update())
        if not token:
            raise AppError("invalid_refresh", "Refresh token is invalid.", 401)
        if token.revoked_at:
            await session.execute(update(RefreshToken).where(RefreshToken.family_id == token.family_id)
                                  .values(revoked_at=utcnow()))
            await session.commit()
            raise AppError("refresh_reuse", "Refresh token reuse detected. Sign in again.", 401)
        user = await session.get(User, token.user_id)
        if token.expires_at <= utcnow() or not user or not user.active:
            raise AppError("invalid_refresh", "Refresh token is expired or invalid.", 401)
        token.revoked_at = utcnow()
        return await self.issue(session, token.user_id, token.family_id)

    def decode(self, raw: str) -> dict[str, str]:
        try:
            payload = jwt.decode(raw, self.settings.jwt_secret.get_secret_value(), algorithms=["HS256"],
                                 issuer=self.settings.jwt_issuer, audience=self.settings.jwt_audience,
                                 options={"require": ["sub", "sid", "exp", "iat", "jti"]})
            UUID(payload["sub"])
            UUID(payload["sid"])
            return payload
        except (jwt.PyJWTError, ValueError, KeyError, TypeError) as exc:
            raise AppError("invalid_token", "Access token is invalid or expired.", 401) from exc
