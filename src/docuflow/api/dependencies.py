from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from typing import Annotated, Any
from uuid import UUID

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from docuflow.common.errors import AppError
from docuflow.domain.types import Role, utcnow
from docuflow.models.entities import Membership, RefreshToken, User


async def session_dependency(request: Request) -> AsyncIterator[AsyncSession]:
    async with request.app.state.database.sessions() as session:
        yield session


Session = Annotated[AsyncSession, Depends(session_dependency)]
Bearer = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]


async def current_user(request: Request, session: Session, credentials: Bearer) -> User:
    if not credentials:
        raise AppError("authentication_required", "A bearer access token is required.", 401)
    claims = request.app.state.auth.decode(credentials.credentials)
    active = await session.scalar(select(RefreshToken.id).where(
        RefreshToken.family_id == UUID(claims["sid"]), RefreshToken.user_id == UUID(claims["sub"]),
        RefreshToken.revoked_at.is_(None), RefreshToken.expires_at > utcnow()).limit(1))
    user = await session.get(User, UUID(claims["sub"]))
    if not active or not user or not user.active:
        raise AppError("session_revoked", "This session is no longer active.", 401)
    request.state.session_family = UUID(claims["sid"])
    return user


CurrentUser = Annotated[User, Depends(current_user)]


@dataclass(frozen=True)
class Access:
    workspace_id: UUID
    user: User
    role: Role


def require(*roles: Role) -> Callable[..., Any]:
    async def dependency(workspace_id: UUID, session: Session, user: CurrentUser) -> Access:
        member = await session.get(Membership, (workspace_id, user.id))
        if not member:
            raise AppError("workspace_not_found", "Workspace was not found.", 404)
        if roles and Role(member.role) not in roles:
            raise AppError("forbidden", "Your workspace role does not permit this action.", 403)
        return Access(workspace_id, user, Role(member.role))
    return dependency


ReadAccess = Annotated[Access, Depends(require())]
ProcessAccess = Annotated[Access, Depends(require(Role.OWNER, Role.MANAGER, Role.PROCESSOR))]
ManageAccess = Annotated[Access, Depends(require(Role.OWNER, Role.MANAGER))]
OwnerAccess = Annotated[Access, Depends(require(Role.OWNER))]
