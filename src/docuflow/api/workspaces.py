from uuid import UUID

from fastapi import APIRouter, Query, Request, Response
from sqlalchemy import func, select

from docuflow.api.dependencies import CurrentUser, OwnerAccess, ReadAccess, Session
from docuflow.common.errors import AppError
from docuflow.models.entities import Audit, Membership, User, Workspace
from docuflow.schemas.contracts import MemberInput, MemberView, Page, WorkspaceInput, WorkspaceView
from docuflow.services.audit import audit


router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.post("", response_model=WorkspaceView, status_code=201)
async def create(body: WorkspaceInput, user: CurrentUser, session: Session, request: Request) -> WorkspaceView:
    workspace = Workspace(name=body.name)
    session.add(workspace)
    await session.flush()
    session.add(Membership(workspace_id=workspace.id, user_id=user.id, role="owner"))
    audit(session, workspace.id, user.id, "workspace.created", "workspace", workspace.id, request.state.request_id)
    await session.commit()
    return WorkspaceView(id=workspace.id, name=workspace.name, role="owner")


@router.get("", response_model=Page)
async def listing(user: CurrentUser, session: Session, limit: int = Query(20, ge=1, le=100),
                  offset: int = Query(0, ge=0)) -> dict:
    statement = select(Workspace, Membership.role).join(Membership).where(Membership.user_id == user.id)
    total = await session.scalar(select(func.count()).select_from(statement.subquery()))
    rows = (await session.execute(statement.order_by(Workspace.created_at, Workspace.id).limit(limit).offset(offset))).all()
    return {"items": [{"id": str(w.id), "name": w.name, "role": role} for w, role in rows],
            "total": total, "limit": limit, "offset": offset}


@router.get("/{workspace_id}", response_model=WorkspaceView)
async def details(access: ReadAccess, session: Session) -> WorkspaceView:
    workspace = await session.get(Workspace, access.workspace_id)
    return WorkspaceView(id=workspace.id, name=workspace.name, role=access.role)


@router.patch("/{workspace_id}", response_model=WorkspaceView)
async def rename(body: WorkspaceInput, access: OwnerAccess, session: Session, request: Request) -> WorkspaceView:
    workspace = await session.get(Workspace, access.workspace_id)
    workspace.name = body.name
    audit(session, access.workspace_id, access.user.id, "workspace.updated", "workspace", workspace.id, request.state.request_id)
    await session.commit()
    return WorkspaceView(id=workspace.id, name=workspace.name, role=access.role)


@router.get("/{workspace_id}/members", response_model=Page)
async def members(access: ReadAccess, session: Session, limit: int = Query(20, ge=1, le=100),
                  offset: int = Query(0, ge=0)) -> dict:
    statement = select(Membership, User.email).join(User).where(Membership.workspace_id == access.workspace_id)
    total = await session.scalar(select(func.count()).select_from(statement.subquery()))
    rows = (await session.execute(statement.order_by(User.email).limit(limit).offset(offset))).all()
    return {"items": [{"user_id": str(m.user_id), "email": email, "role": m.role} for m, email in rows],
            "total": total, "limit": limit, "offset": offset}


async def guard_last_owner(session: Session, workspace: UUID, member: Membership) -> None:
    if member.role == "owner":
        count = await session.scalar(select(func.count()).select_from(Membership).where(
            Membership.workspace_id == workspace, Membership.role == "owner"))
        if count == 1:
            raise AppError("last_owner", "A workspace must retain at least one owner.", 409)


@router.put("/{workspace_id}/members", response_model=MemberView)
async def put_member(body: MemberInput, access: OwnerAccess, session: Session, request: Request) -> MemberView:
    await session.scalar(select(Workspace).where(Workspace.id == access.workspace_id).with_for_update())
    user = await session.get(User, body.user_id)
    if not user:
        raise AppError("user_not_found", "User was not found.", 404)
    member = await session.get(Membership, (access.workspace_id, body.user_id))
    if member:
        if body.role != "owner":
            await guard_last_owner(session, access.workspace_id, member)
        member.role = body.role.value
    else:
        session.add(Membership(workspace_id=access.workspace_id, user_id=body.user_id, role=body.role.value))
    audit(session, access.workspace_id, access.user.id, "membership.updated", "user", user.id,
          request.state.request_id, {"role": body.role.value})
    await session.commit()
    return MemberView(user_id=user.id, email=user.email, role=body.role)


@router.delete("/{workspace_id}/members/{user_id}", status_code=204)
async def delete_member(user_id: UUID, access: OwnerAccess, session: Session, request: Request) -> Response:
    await session.scalar(select(Workspace).where(Workspace.id == access.workspace_id).with_for_update())
    member = await session.get(Membership, (access.workspace_id, user_id))
    if not member:
        raise AppError("member_not_found", "Member was not found.", 404)
    await guard_last_owner(session, access.workspace_id, member)
    await session.delete(member)
    audit(session, access.workspace_id, access.user.id, "membership.removed", "user", user_id, request.state.request_id)
    await session.commit()
    return Response(status_code=204)


@router.get("/{workspace_id}/audit-logs", response_model=Page)
async def audit_logs(access: OwnerAccess, session: Session, limit: int = Query(20, ge=1, le=100),
                     offset: int = Query(0, ge=0)) -> dict:
    statement = select(Audit).where(Audit.workspace_id == access.workspace_id)
    total = await session.scalar(select(func.count()).select_from(statement.subquery()))
    rows = (await session.scalars(statement.order_by(Audit.created_at.desc(), Audit.id).limit(limit).offset(offset))).all()
    return {"items": [{"id": str(row.id), "actor_id": str(row.actor_id) if row.actor_id else None,
                       "action": row.action, "entity_type": row.entity_type, "entity_id": row.entity_id,
                       "request_id": row.request_id, "timestamp": row.created_at.isoformat(),
                       "metadata": row.safe_metadata} for row in rows], "total": total, "limit": limit, "offset": offset}
