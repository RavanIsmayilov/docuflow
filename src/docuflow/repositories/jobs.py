from datetime import timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from docuflow.common.errors import AppError, LostLease
from docuflow.config.settings import Settings
from docuflow.domain.types import utcnow
from docuflow.jobs.retry import retry_delay
from docuflow.models.entities import Document, DocumentVersion, Job, Pipeline
from docuflow.services.audit import audit


async def scoped_job(session: AsyncSession, workspace: UUID, job_id: UUID, lock: bool = False) -> Job:
    statement = select(Job).where(Job.id == job_id, Job.workspace_id == workspace)
    if lock:
        statement = statement.with_for_update()
    job = await session.scalar(statement)
    if not job:
        raise AppError("job_not_found", "Job was not found.", 404)
    return job


async def create_job(session: AsyncSession, workspace: UUID, version_id: UUID, pipeline_id: UUID,
                     priority: int, actor: UUID, request_id: str) -> Job:
    version = await session.scalar(select(DocumentVersion).join(Document).where(
        DocumentVersion.id == version_id, Document.workspace_id == workspace,
        Document.deleted_at.is_(None)).with_for_update(of=Document))
    pipeline = await session.scalar(select(Pipeline).where(Pipeline.id == pipeline_id,
                                                          Pipeline.workspace_id == workspace))
    if not version or not pipeline:
        raise AppError("resource_not_found", "Document version or pipeline was not found.", 404)
    if not pipeline.enabled:
        raise AppError("pipeline_disabled", "This pipeline is disabled.", 409)
    if await session.scalar(select(Job.id).where(Job.version_id == version_id,
            Job.pipeline_id == pipeline_id, Job.state.in_(["pending", "leased", "processing"]))):
        raise AppError("duplicate_job", "An active job already exists for this version and pipeline.", 409)
    job = Job(workspace_id=workspace, version_id=version_id, pipeline_id=pipeline_id,
              priority=priority, max_attempts=pipeline.max_retries + 1,
              pipeline_snapshot={"steps": pipeline.steps, "failure_policy": pipeline.failure_policy,
                                 "timeout_seconds": pipeline.timeout_seconds, "revision": pipeline.revision})
    session.add(job)
    version.status = "pending"
    await session.flush()
    audit(session, workspace, actor, "job.created", "job", job.id, request_id)
    return job


async def claim(session: AsyncSession, owner: str, settings: Settings) -> Job | None:
    now = utcnow()
    job = await session.scalar(select(Job).where(Job.state == "pending", Job.available_at <= now)
                               .order_by(Job.priority.desc(), Job.available_at, Job.id)
                               .with_for_update(skip_locked=True).limit(1))
    if not job:
        return None
    job.state = "leased"
    job.attempts += 1
    job.fencing_token += 1
    job.lease_owner = owner
    job.lease_expires_at = now + timedelta(seconds=settings.lease_seconds)
    job.started_at = job.started_at or now
    job.completed_at = None
    await session.flush()
    return job


async def fenced(session: AsyncSession, job_id: UUID, token: int, values: dict[str, Any]) -> None:
    result = await session.execute(update(Job).where(Job.id == job_id, Job.fencing_token == token,
        Job.state.in_(["leased", "processing"]), Job.lease_expires_at > utcnow()).values(**values))
    if result.rowcount != 1:
        raise LostLease()


async def recover(session: AsyncSession, settings: Settings, owner: str | None = None) -> int:
    statement = select(Job).where(Job.state.in_(["leased", "processing"]), Job.lease_expires_at <= utcnow())
    if owner:
        statement = statement.where(Job.lease_owner == owner)
    jobs = (await session.scalars(statement.with_for_update(skip_locked=True))).all()
    for job in jobs:
        job.fencing_token += 1
        job.lease_owner = None
        job.lease_expires_at = None
        job.failure_code = "lease_expired"
        job.failure_message = "Worker lease expired. Completed steps were preserved."
        if job.attempts >= job.max_attempts:
            job.state = "dead-lettered"
            job.completed_at = utcnow()
        else:
            job.state = "pending"
            job.available_at = utcnow() + timedelta(seconds=retry_delay(job.attempts, settings))
        await session.execute(update(DocumentVersion).where(DocumentVersion.id == job.version_id)
                              .values(status=job.state))
    return len(jobs)


async def retry_job(session: AsyncSession, job: Job, actor: UUID | None, request_id: str) -> None:
    if job.state not in {"failed", "dead-lettered", "cancelled"}:
        raise AppError("job_not_retryable", "Only failed, dead-lettered or cancelled jobs can be retried.", 409)
    document = await session.scalar(select(Document).join(DocumentVersion).where(
        DocumentVersion.id == job.version_id, Document.deleted_at.is_(None)))
    if not document:
        raise AppError("document_deleted", "Restore the document before retrying.", 409)
    job.state = "pending"
    job.max_attempts = job.attempts + 1
    job.available_at = utcnow()
    job.completed_at = None
    job.failure_code = None
    job.failure_message = None
    job.fencing_token += 1
    job.lease_owner = None
    job.lease_expires_at = None
    await session.execute(update(DocumentVersion).where(DocumentVersion.id == job.version_id).values(status="pending"))
    audit(session, job.workspace_id, actor, "job.retried", "job", job.id, request_id)
