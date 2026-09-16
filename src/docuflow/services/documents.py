from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from docuflow.common.errors import AppError
from docuflow.domain.types import utcnow
from docuflow.models.entities import Blob, Document, DocumentVersion, Job
from docuflow.schemas.contracts import DocumentView, VersionView
from docuflow.services.audit import audit


async def get_document(session: AsyncSession, workspace: UUID, document_id: UUID,
                       include_deleted: bool = False, lock: bool = False) -> Document:
    statement = select(Document).where(Document.id == document_id, Document.workspace_id == workspace)
    if not include_deleted:
        statement = statement.where(Document.deleted_at.is_(None))
    if lock:
        statement = statement.with_for_update()
    document = await session.scalar(statement)
    if not document:
        raise AppError("document_not_found", "Document was not found.", 404)
    return document


async def get_version(session: AsyncSession, document: Document, number: int | None = None) -> DocumentVersion:
    version = await session.scalar(select(DocumentVersion).where(
        DocumentVersion.document_id == document.id,
        DocumentVersion.number == (number or document.current_version)))
    if not version:
        raise AppError("version_not_found", "Document version was not found.", 404)
    return version


def version_view(version: DocumentVersion, current: int) -> dict[str, Any]:
    values = {key: getattr(version, key) for key in VersionView.model_fields
              if key not in {"current", "storage_location"}}
    values.update(current=version.number == current,
                  storage_location=f"{version.sha256[:2]}/{version.sha256[2:4]}/{version.sha256}")
    return VersionView(**values).model_dump(mode="json")


def document_view(document: Document, version: DocumentVersion) -> dict[str, Any]:
    values = {key: getattr(document, key) for key in DocumentView.model_fields if key != "version"}
    return DocumentView(**values, version=version_view(version, document.current_version)).model_dump(mode="json")


async def restore_version(session: AsyncSession, document: Document, number: int,
                          actor: UUID, request_id: str) -> DocumentVersion:
    old = await get_version(session, document, number)
    previous = await get_version(session, document)
    blob = await session.scalar(select(Blob).where(Blob.sha256 == old.sha256).with_for_update())
    if not blob:
        raise AppError("storage_missing", "Version content is missing.", 500)
    blob.references += 1
    document.current_version += 1
    document.filename = old.original_filename
    version = DocumentVersion(document_id=document.id, workspace_id=document.workspace_id,
                              number=document.current_version, previous_id=previous.id,
                              sha256=old.sha256, original_filename=old.original_filename,
                              internal_filename=old.sha256, detected_mime=old.detected_mime,
                              declared_mime=old.declared_mime, extension=old.extension, size=old.size)
    session.add(version)
    await session.flush()
    audit(session, document.workspace_id, actor, "version.restored", "document", document.id,
          request_id, {"version": version.number})
    return version


async def soft_delete(session: AsyncSession, document: Document, actor: UUID, request_id: str) -> None:
    document.deleted_at = utcnow()
    jobs = (await session.scalars(select(Job).where(Job.version_id.in_(
        select(DocumentVersion.id).where(DocumentVersion.document_id == document.id)),
        Job.state.in_(["pending", "leased", "processing"])).with_for_update())).all()
    for job in jobs:
        job.state = "cancelled"
        job.fencing_token += 1
        job.completed_at = utcnow()
        job.lease_owner = None
        job.lease_expires_at = None
        audit(session, document.workspace_id, actor, "job.cancelled", "job", job.id, request_id)
    audit(session, document.workspace_id, actor, "document.deleted", "document", document.id, request_id)
