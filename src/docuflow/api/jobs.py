from typing import Any
from uuid import UUID

from fastapi import APIRouter, Query, Request
from sqlalchemy import func, select, update
from starlette.responses import PlainTextResponse

from docuflow.api.dependencies import ProcessAccess, ReadAccess, Session
from docuflow.common.errors import AppError
from docuflow.domain.types import JobState, utcnow
from docuflow.models.entities import DocumentVersion, Job, Result, TextArtifact
from docuflow.repositories.jobs import create_job, retry_job, scoped_job
from docuflow.schemas.contracts import Envelope, JobInput, JobView, Page, view
from docuflow.services.audit import audit


router = APIRouter(prefix="/workspaces/{workspace_id}/jobs", tags=["Jobs and results"])


@router.post("", response_model=JobView, status_code=201)
async def create(body: JobInput, access: ProcessAccess, session: Session, request: Request) -> dict[str, Any]:
    job = await create_job(session, access.workspace_id, body.version_id, body.pipeline_id,
                           body.priority, access.user.id, request.state.request_id)
    await session.commit()
    return view(JobView, job)


async def list_jobs(access: ReadAccess, session: Session, state: JobState | None,
                    limit: int, offset: int, version_id: UUID | None = None) -> dict[str, Any]:
    statement = select(Job, DocumentVersion.document_id, DocumentVersion.number, DocumentVersion.original_filename).join(
        DocumentVersion, DocumentVersion.id == Job.version_id).where(Job.workspace_id == access.workspace_id)
    if version_id:
        statement = statement.where(Job.version_id == version_id)
    if state:
        statement = statement.where(Job.state == state.value)
    total = await session.scalar(select(func.count()).select_from(statement.subquery()))
    rows = (await session.execute(statement.order_by(Job.created_at.desc(), Job.id).limit(limit).offset(offset))).all()
    return {"items": [{**view(JobView, job), "document_id": str(document_id), "version_number": number,
                       "filename": filename} for job, document_id, number, filename in rows],
            "total": total, "limit": limit, "offset": offset}


@router.get("", response_model=Page)
async def listing(access: ReadAccess, session: Session, state: JobState | None = None,
                  version_id: UUID | None = None,
                  limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)) -> dict[str, Any]:
    return await list_jobs(access, session, state, limit, offset, version_id)


@router.get("/dead-letter", response_model=Page)
async def dead_letter(access: ReadAccess, session: Session, limit: int = Query(20, ge=1, le=100),
                      offset: int = Query(0, ge=0)) -> dict[str, Any]:
    return await list_jobs(access, session, JobState.DEAD, limit, offset)


@router.get("/{job_id}", response_model=JobView)
async def status(job_id: UUID, access: ReadAccess, session: Session) -> dict[str, Any]:
    return view(JobView, await scoped_job(session, access.workspace_id, job_id))


@router.post("/{job_id}/cancel", response_model=JobView)
async def cancel(job_id: UUID, access: ProcessAccess, session: Session, request: Request) -> dict[str, Any]:
    job = await scoped_job(session, access.workspace_id, job_id, lock=True)
    if job.state not in {"pending", "leased", "processing"}:
        raise AppError("job_not_active", "Only active jobs can be cancelled.", 409)
    job.state = "cancelled"
    job.fencing_token += 1
    job.completed_at = utcnow()
    job.lease_owner = None
    job.lease_expires_at = None
    await session.execute(update(DocumentVersion).where(DocumentVersion.id == job.version_id).values(status="cancelled"))
    audit(session, access.workspace_id, access.user.id, "job.cancelled", "job", job.id, request.state.request_id)
    await session.commit()
    return view(JobView, job)


@router.post("/{job_id}/retry", response_model=JobView)
async def retry(job_id: UUID, access: ProcessAccess, session: Session, request: Request) -> dict[str, Any]:
    job = await scoped_job(session, access.workspace_id, job_id, lock=True)
    await retry_job(session, job, access.user.id, request.state.request_id)
    await session.commit()
    return view(JobView, job)


def result_view(result: Result) -> dict[str, Any]:
    return {"id": str(result.id), "job_id": str(result.job_id), "step": result.step_index,
            "type": result.result_type, "data": result.data, "text_ref": result.text_ref,
            "started_at": result.started_at.isoformat(), "finished_at": result.finished_at.isoformat(),
            "duration_ms": result.duration_ms, "success": result.success, "error": result.error,
            "result_version": result.result_version}


@router.get("/{job_id}/results", response_model=Envelope)
async def results(job_id: UUID, access: ReadAccess, session: Session) -> dict[str, Any]:
    job = await scoped_job(session, access.workspace_id, job_id)
    rows = (await session.scalars(select(Result).where(Result.job_id == job.id)
                                  .order_by(Result.step_index, Result.result_version))).all()
    return {"data": {"job": view(JobView, job), "results": [result_view(row) for row in rows]}}


@router.get("/{job_id}/results/steps/{step}", response_model=Envelope)
async def step_result(job_id: UUID, step: int, access: ReadAccess, session: Session) -> dict[str, Any]:
    await scoped_job(session, access.workspace_id, job_id)
    result = await session.scalar(select(Result).where(Result.job_id == job_id, Result.step_index == step)
                                   .order_by(Result.result_version.desc()).limit(1))
    if not result:
        raise AppError("result_not_found", "Step result was not found.", 404)
    return {"data": result_view(result)}


@router.get("/{job_id}/results/text", response_class=PlainTextResponse)
async def extracted_text(job_id: UUID, access: ReadAccess, session: Session) -> PlainTextResponse:
    job = await scoped_job(session, access.workspace_id, job_id)
    reference = job.context.get("text_ref")
    content = await session.scalar(select(TextArtifact.content).where(TextArtifact.sha256 == reference)) if reference else None
    if content is None:
        raise AppError("text_not_available", "Extracted text is not available yet.", 404)
    return PlainTextResponse(content, headers={"Content-Disposition": "attachment; filename=extracted.txt"})


@router.get("/{job_id}/results/entities", response_model=Envelope)
async def entities(job_id: UUID, access: ReadAccess, session: Session) -> dict[str, Any]:
    job = await scoped_job(session, access.workspace_id, job_id)
    return {"data": job.context.get("entities", {})}


@router.get("/{job_id}/results/classification", response_model=Envelope)
async def classification(job_id: UUID, access: ReadAccess, session: Session) -> dict[str, Any]:
    job = await scoped_job(session, access.workspace_id, job_id)
    return {"data": job.context.get("classification", {})}


@router.get("/{job_id}/results/timeline", response_model=Envelope)
async def timeline(job_id: UUID, access: ReadAccess, session: Session) -> dict[str, Any]:
    await scoped_job(session, access.workspace_id, job_id)
    rows = (await session.scalars(select(Result).where(Result.job_id == job_id)
                                  .order_by(Result.started_at, Result.step_index))).all()
    return {"data": {"events": [{"step": row.step_index, "type": row.result_type,
                                 "attempt": row.result_version, "started_at": row.started_at.isoformat(),
                                 "finished_at": row.finished_at.isoformat(), "duration_ms": row.duration_ms,
                                 "success": row.success, "error": row.error} for row in rows]}}
