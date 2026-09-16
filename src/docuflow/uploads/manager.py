import asyncio
import hashlib
import json
from typing import Any
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from docuflow.common.errors import AppError
from docuflow.config.settings import Settings
from docuflow.models.entities import Blob, Document, DocumentVersion, Idempotency
from docuflow.schemas.contracts import UploadOptions
from docuflow.services.audit import audit
from docuflow.services.documents import get_document, get_version, version_view
from docuflow.storage.files import FileStorage, StagedFile
from docuflow.uploads.validation import validate_file


STORAGE_LOCK = 731904221


class UploadManager:
    def __init__(self, settings: Settings, storage: FileStorage) -> None:
        self.settings = settings
        self.storage = storage

    async def batch(self, session: AsyncSession, workspace: UUID, actor: UUID,
                    staged: list[StagedFile | dict[str, Any]], options: UploadOptions,
                    key: str | None, request_id: str) -> dict[str, Any]:
        fingerprint = hashlib.sha256(json.dumps({"options": options.model_dump(mode="json"),
            "files": [{"hash": item.sha256, "filename": item.filename, "declared": item.declared_mime}
                      if isinstance(item, StagedFile) else item for item in staged]}, sort_keys=True).encode()).hexdigest()
        await session.execute(text("SELECT pg_advisory_xact_lock(:lock)"), {"lock": STORAGE_LOCK})
        if key:
            cached = await session.get(Idempotency, (workspace, actor, key))
            if cached:
                if cached.fingerprint != fingerprint:
                    raise AppError("idempotency_conflict", "Idempotency key was used with different input.", 409)
                return cached.response
        items: list[dict[str, Any]] = []
        for item in staged:
            if isinstance(item, dict):
                items.append(item)
                continue
            try:
                async with session.begin_nested():
                    result = await self.one(session, workspace, actor, item, options, request_id)
                items.append(result)
            except AppError as exc:
                items.append({"filename": item.filename, "status": "rejected",
                              "error": {"code": exc.code, "message": exc.message, "details": exc.details}})
        response = {"items": items}
        if key:
            session.add(Idempotency(workspace_id=workspace, user_id=actor, key=key,
                                    fingerprint=fingerprint, response=response))
        return response

    async def one(self, session: AsyncSession, workspace: UUID, actor: UUID, staged: StagedFile,
                  options: UploadOptions, request_id: str) -> dict[str, Any]:
        extension, mime = await asyncio.to_thread(validate_file, staged, self.settings)
        matching = (await session.execute(select(DocumentVersion).join(
            Document, Document.id == DocumentVersion.document_id).where(
            Document.workspace_id == workspace, Document.deleted_at.is_(None),
            DocumentVersion.sha256 == staged.sha256).order_by(DocumentVersion.created_at).limit(100))).scalars().all()
        matches = [{"document_id": str(version.document_id), "version": version.number,
                    "filename": version.original_filename} for version in matching]
        if options.duplicate_action == "cancel":
            return {"filename": staged.filename, "status": "cancelled", "matches": matches}
        if matches and options.duplicate_action == "ask":
            return {"filename": staged.filename, "status": "decision_required", "matches": matches,
                    "actions": ["version", "new", "cancel"]}
        if options.document_id and options.duplicate_action != "version":
            raise AppError("invalid_version_target", "Specify duplicate_action=version to attach a version.", 422)
        if options.duplicate_action == "version":
            if not options.document_id:
                raise AppError("missing_document", "Choose a document ID for the new version.", 422)
            document = await get_document(session, workspace, options.document_id, lock=True)
            previous = await get_version(session, document)
            number = document.current_version + 1
            previous_id = previous.id
            document.current_version = number
            document.filename = staged.filename
        else:
            document = Document(workspace_id=workspace, filename=staged.filename,
                                tags=options.tags, custom_metadata=options.custom_metadata)
            session.add(document)
            await session.flush()
            number, previous_id = 1, None
        blob = await session.scalar(select(Blob).where(Blob.sha256 == staged.sha256).with_for_update())
        self.storage.install(staged)
        if blob:
            blob.references += 1
        else:
            session.add(Blob(sha256=staged.sha256, location=self.storage.location(staged.sha256),
                             size=staged.size, references=1))
            await session.flush()
        version = DocumentVersion(document_id=document.id, workspace_id=workspace,
                                  number=number, previous_id=previous_id, sha256=staged.sha256,
                                  original_filename=staged.filename, internal_filename=staged.sha256,
                                  detected_mime=mime, declared_mime=staged.declared_mime,
                                  extension=extension, size=staged.size)
        session.add(version)
        await session.flush()
        audit(session, workspace, actor, "document.uploaded" if number == 1 else "version.created",
              "document", document.id, request_id, {"version": number})
        return {"status": "created", "document_id": str(document.id),
                "version": version_view(version, number), "matches": matches}
