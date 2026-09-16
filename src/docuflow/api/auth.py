from fastapi import APIRouter, Request, Response
from sqlalchemy import update

from docuflow.api.dependencies import CurrentUser, Session
from docuflow.domain.types import utcnow
from docuflow.models.entities import RefreshToken
from docuflow.schemas.contracts import Credentials, RefreshInput, Tokens, UserView, view
from docuflow.security.rate_limit import rate_limit


router = APIRouter(prefix="/auth", tags=["Authentication"])


async def throttle(request: Request) -> None:
    identity = request.client.host if request.client else "unknown"
    await rate_limit(request.app.state.database, f"auth:{identity}", request.app.state.settings.auth_rate_per_minute)


@router.post("/register", response_model=UserView, status_code=201)
async def register(body: Credentials, request: Request, session: Session) -> dict:
    await throttle(request)
    user = await request.app.state.auth.register(session, body.email, body.password)
    await session.commit()
    return view(UserView, user)


@router.post("/login", response_model=Tokens)
async def login(body: Credentials, request: Request, session: Session) -> Tokens:
    await throttle(request)
    tokens = await request.app.state.auth.login(session, body.email, body.password)
    await session.commit()
    return tokens


@router.post("/refresh", response_model=Tokens)
async def refresh(body: RefreshInput, request: Request, session: Session) -> Tokens:
    await throttle(request)
    tokens = await request.app.state.auth.rotate(session, body.refresh_token)
    await session.commit()
    return tokens


@router.post("/logout", status_code=204)
async def logout(request: Request, session: Session, user: CurrentUser) -> Response:
    await session.execute(update(RefreshToken).where(RefreshToken.user_id == user.id,
        RefreshToken.family_id == request.state.session_family).values(revoked_at=utcnow()))
    await session.commit()
    return Response(status_code=204)


@router.get("/me", response_model=UserView)
async def me(user: CurrentUser) -> dict:
    return view(UserView, user)
