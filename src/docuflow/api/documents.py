import difflib
import json
from typing import Any
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Header, Query, Request, Response
from pydantic import ValidationError
from sqlalchemy import func, select, text
from starlette.datastructures import UploadFile
from starlette.responses import StreamingResponse

from docuflow.api.dependencies import ManageAccess, ProcessAccess, ReadAccess, Session
from docuflow.common.errors import AppError
from docuflow.models.entities import Document, DocumentVersion, Job, Result, TextArtifact
from docuflow.schemas.contracts import DocumentView, Envelope, Page, TagsInput, UploadOptions, UploadResponse, VersionView
from docuflow.security.rate_limit import rate_limit
from docuflow.services.audit import audit
from docuflow.services.documents import document_view, get_document, get_version, restore_version, soft_delete, version_view
from docuflow.storage.files import StagedFile, safe_filename
from docuflow.uploads.manager import STORAGE_LOCK


router = APIRouter(prefix="/workspaces/{workspace_id}/documents", tags=["Documents"])
UPLOAD_SCHEMA = {"requestBody": {"required": True, "content": {"multipart/form-data": {"schema": {
    "type": "object", "required": ["files"], "properties": {
        "files": {"type": "array", "items": {"type": "string", "format": "binary"}},
        "options": {"type": "string", "description": "JSON UploadOptions: duplicate_action, document_id, tags, custom_metadata"}}}}}}}


async def upload_impl(request: Request, access: ProcessAccess, session: Session,
                      key: str | None, single: bool) -> dict[str, Any]:
    settings = request.app.state.settings
    await rate_limit(request.app.state.database, f"upload:{access.user.id}", settings.upload_rate_per_minute)
    staged: list[StagedFile | dict[str, Any]] = []
    try:
        async with request.form(max_files=settings.max_files, max_fields=1, max_part_size=65536) as form:
            files = form.getlist("files")
            if not files or any(not isinstance(file, UploadFile) for file in files):
                raise AppError("missing_files", "Provide multipart files using the files field.", 422)
            if single and len(files) != 1:
                raise AppError("single_file_required", "This endpoint accepts exactly one file.", 422)
            if len(files) > settings.max_files:
                raise AppError("too_many_files", "Too many files in this upload.", 413)
            try:
                options = UploadOptions.model_validate_json(str(form.get("options", "{}")))
            except ValidationError as exc:
                raise AppError("invalid_upload_options", "Upload options do not match the required schema.", 422) from exc
            for file in files:
                try:
                    staged.append(await request.app.state.storage.stage(file))
                except AppError as exc:
                    staged.append({"filename": safe_filename(file.filename), "status": "rejected",
                                   "error": {"code": exc.code, "message": exc.message}})
        result = await request.app.state.uploads.batch(session, access.workspace_id, access.user.id,
                                                       staged, options, key, request.state.request_id)
        await session.commit()
        return result
    finally:
        for item in staged:
            if isinstance(item, StagedFile):
                item.path.unlink(missing_ok=True)


@router.post("/upload", response_model=UploadResponse, status_code=207, openapi_extra=UPLOAD_SCHEMA)
async def upload(request: Request, access: ProcessAccess, session: Session,
                 idempotency_key: str | None = Header(None, min_length=1, max_length=160)) -> dict[str, Any]:
    return await upload_impl(request, access, session, idempotency_key, True)


@router.post("/batch-upload", response_model=UploadResponse, status_code=207, openapi_extra=UPLOAD_SCHEMA)
async def batch_upload(request: Request, access: ProcessAccess, session: Session,
                       idempotency_key: str | None = Header(None, min_length=1, max_length=160)) -> dict[str, Any]:
    return await upload_impl(request, access, session, idempotency_key, False)


@router.get("", response_model=Page)
async def listing(access: ReadAccess, session: Session, deleted: bool = False,
                  status: str | None = Query(None, max_length=24),
                  limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)) -> dict[str, Any]:
    statement = select(Document, DocumentVersion).join(DocumentVersion,
        (DocumentVersion.document_id == Document.id) & (DocumentVersion.number == Document.current_version))
    statement = statement.where(Document.workspace_id == access.workspace_id,
                                Document.deleted_at.is_not(None) if deleted else Document.deleted_at.is_(None))
    if status:
        if status not in {"uploaded", "pending", "leased", "processing", "completed", "failed", "cancelled", "dead-lettered"}:
            raise AppError("invalid_status", "Unknown processing status.", 422)
        statement = statement.where(DocumentVersion.status == status)
    total = await session.scalar(select(func.count()).select_from(statement.subquery()))
    rows = (await session.execute(statement.order_by(Document.created_at.desc(), Document.id).limit(limit).offset(offset))).all()
    return {"items": [document_view(document, version) for document, version in rows],
            "total": total, "limit": limit, "offset": offset}


@router.get("/tags", response_model=Envelope)
async def tags(access: ReadAccess, session: Session) -> dict[str, Any]:
    expanded = select(func.jsonb_array_elements_text(Document.tags).label("tag")).where(
        Document.workspace_id == access.workspace_id, Document.deleted_at.is_(None)).subquery()
    values = (await session.scalars(select(expanded.c.tag).distinct().order_by(expanded.c.tag).limit(1000))).all()
    return {"data": {"tags": list(values)}}


@router.get("/{document_id}", response_model=DocumentView)
async def details(document_id: UUID, access: ReadAccess, session: Session) -> dict[str, Any]:
    document = await get_document(session, access.workspace_id, document_id, include_deleted=True)
    return document_view(document, await get_version(session, document))


@router.get("/{document_id}/versions", response_model=Page)
async def versions(document_id: UUID, access: ReadAccess, session: Session,
                   limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)) -> dict[str, Any]:
    document = await get_document(session, access.workspace_id, document_id)
    rows = (await session.scalars(select(DocumentVersion).where(DocumentVersion.document_id == document.id)
                                  .order_by(DocumentVersion.number.desc()).limit(limit).offset(offset))).all()
    return {"items": [version_view(row, document.current_version) for row in rows],
            "total": document.current_version, "limit": limit, "offset": offset}


@router.get("/{document_id}/versions/compare", response_model=Envelope)
async def compare(document_id: UUID, access: ReadAccess, session: Session,
                  left: int = Query(..., ge=1), right: int = Query(..., ge=1)) -> dict[str, Any]:
    document = await get_document(session, access.workspace_id, document_id)
    first, second = await get_version(session, document, left), await get_version(session, document, right)
    texts: list[str] = []
    for version in (first, second):
        content = await session.scalar(select(TextArtifact.content).join(Result, Result.text_ref == TextArtifact.sha256)
            .join(Job, Result.job_id == Job.id).where(Job.version_id == version.id, Result.success.is_(True))
            .order_by(Result.finished_at.desc()).limit(1))
        texts.append(content or "")
    differences = difflib.unified_diff(texts[0][:20000].splitlines(), texts[1][:20000].splitlines(),
                                      fromfile=f"version-{left}", tofile=f"version-{right}", n=2)
    diff = "\n".join(differences)[:40000]
    return {"data": {"left": version_view(first, document.current_version),
                     "right": version_view(second, document.current_version),
                     "identical_content": first.sha256 == second.sha256, "text_diff": diff,
                     "diff_limit_characters": 20000, "extracted_text_available": [bool(value) for value in texts]}}


@router.post("/{document_id}/versions/{number}/restore", response_model=VersionView, status_code=201)
async def restore_old(document_id: UUID, number: int, access: ManageAccess, session: Session,
                      request: Request) -> dict[str, Any]:
    await session.execute(text("SELECT pg_advisory_xact_lock(:lock)"), {"lock": STORAGE_LOCK})
    document = await get_document(session, access.workspace_id, document_id, lock=True)
    version = await restore_version(session, document, number, access.user.id, request.state.request_id)
    await session.commit()
    return version_view(version, document.current_version)


@router.get("/{document_id}/download", response_class=StreamingResponse)
async def download(document_id: UUID, access: ReadAccess, session: Session, request: Request,
                   version: int | None = Query(None, ge=1)) -> StreamingResponse:
    await session.execute(text("SELECT pg_advisory_xact_lock(:lock)"), {"lock": STORAGE_LOCK})
    document = await get_document(session, access.workspace_id, document_id)
    selected = await get_version(session, document, version)
    try:
        stream = request.app.state.storage.path(selected.sha256).open("rb")
    except OSError as exc:
        raise AppError("content_unavailable", "Stored content is unavailable.", 503) from exc
    try:
        audit(session, access.workspace_id, access.user.id, "document.downloaded", "document", document.id,
              request.state.request_id, {"version": selected.number})
        await session.commit()
    except BaseException:
        stream.close()
        raise

    def chunks() -> Any:
        try:
            while data := stream.read(65536):
                yield data
        finally:
            stream.close()
    return StreamingResponse(chunks(), media_type="application/octet-stream", headers={
        "Content-Disposition": f"attachment; filename=\"document.{selected.extension}\"; filename*=UTF-8''{quote(selected.original_filename, safe='')}",
        "Content-Length": str(selected.size), "X-Content-Type-Options": "nosniff"})


@router.delete("/{document_id}", status_code=204)
async def remove(document_id: UUID, access: ManageAccess, session: Session, request: Request) -> Response:
    document = await get_document(session, access.workspace_id, document_id, lock=True)
    await soft_delete(session, document, access.user.id, request.state.request_id)
    await session.commit()
    return Response(status_code=204)


@router.post("/{document_id}/restore", response_model=DocumentView)
async def restore(document_id: UUID, access: ManageAccess, session: Session, request: Request) -> dict[str, Any]:
    document = await get_document(session, access.workspace_id, document_id, include_deleted=True, lock=True)
    document.deleted_at = None
    audit(session, access.workspace_id, access.user.id, "document.restored", "document", document.id, request.state.request_id)
    version = await get_version(session, document)
    await session.commit()
    return document_view(document, version)


@router.put("/{document_id}/tags", response_model=DocumentView)
async def update_tags(document_id: UUID, body: TagsInput, access: ManageAccess,
                      session: Session, request: Request) -> dict[str, Any]:
    document = await get_document(session, access.workspace_id, document_id, lock=True)
    document.tags = body.tags
    audit(session, access.workspace_id, access.user.id, "document.tags_updated", "document", document.id,
          request.state.request_id, {"count": len(body.tags)})
    version = await get_version(session, document)
    await session.commit()
    return document_view(document, version)
