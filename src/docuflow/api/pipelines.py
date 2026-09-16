from uuid import UUID

from fastapi import APIRouter, Query, Request, Response
from sqlalchemy import func, select

from docuflow.api.dependencies import ManageAccess, ReadAccess, Session
from docuflow.common.errors import AppError
from docuflow.models.entities import Pipeline
from docuflow.pipelines.validation import validate_pipeline
from docuflow.schemas.contracts import Page, PipelineInput, PipelineView, view
from docuflow.services.audit import audit


router = APIRouter(prefix="/workspaces/{workspace_id}/pipelines", tags=["Pipelines"])


async def get_pipeline(session: Session, workspace: UUID, pipeline_id: UUID) -> Pipeline:
    pipeline = await session.scalar(select(Pipeline).where(Pipeline.id == pipeline_id, Pipeline.workspace_id == workspace))
    if not pipeline:
        raise AppError("pipeline_not_found", "Pipeline was not found.", 404)
    return pipeline


@router.post("", response_model=PipelineView, status_code=201)
async def create(body: PipelineInput, access: ManageAccess, session: Session, request: Request) -> dict:
    validate_pipeline(body)
    pipeline = Pipeline(workspace_id=access.workspace_id, **body.model_dump(mode="json"))
    session.add(pipeline)
    await session.flush()
    audit(session, access.workspace_id, access.user.id, "pipeline.created", "pipeline", pipeline.id, request.state.request_id)
    await session.commit()
    return view(PipelineView, pipeline)


@router.get("", response_model=Page)
async def listing(access: ReadAccess, session: Session, limit: int = Query(20, ge=1, le=100),
                  offset: int = Query(0, ge=0)) -> dict:
    statement = select(Pipeline).where(Pipeline.workspace_id == access.workspace_id)
    total = await session.scalar(select(func.count()).select_from(statement.subquery()))
    rows = (await session.scalars(statement.order_by(Pipeline.created_at.desc(), Pipeline.id).limit(limit).offset(offset))).all()
    return {"items": [view(PipelineView, row) for row in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/{pipeline_id}", response_model=PipelineView)
async def details(pipeline_id: UUID, access: ReadAccess, session: Session) -> dict:
    return view(PipelineView, await get_pipeline(session, access.workspace_id, pipeline_id))


@router.put("/{pipeline_id}", response_model=PipelineView)
async def replace(pipeline_id: UUID, body: PipelineInput, access: ManageAccess, session: Session, request: Request) -> dict:
    validate_pipeline(body)
    pipeline = await session.scalar(select(Pipeline).where(Pipeline.id == pipeline_id,
        Pipeline.workspace_id == access.workspace_id).with_for_update())
    if not pipeline:
        raise AppError("pipeline_not_found", "Pipeline was not found.", 404)
    for key, value in body.model_dump(mode="json").items():
        setattr(pipeline, key, value)
    pipeline.revision += 1
    audit(session, access.workspace_id, access.user.id, "pipeline.updated", "pipeline", pipeline.id,
          request.state.request_id, {"revision": pipeline.revision})
    await session.commit()
    return view(PipelineView, pipeline)


@router.delete("/{pipeline_id}", status_code=204)
async def disable(pipeline_id: UUID, access: ManageAccess, session: Session, request: Request) -> Response:
    pipeline = await get_pipeline(session, access.workspace_id, pipeline_id)
    pipeline.enabled = False
    audit(session, access.workspace_id, access.user.id, "pipeline.disabled", "pipeline", pipeline.id, request.state.request_id)
    await session.commit()
    return Response(status_code=204)
