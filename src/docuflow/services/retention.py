import re
from collections import Counter
from datetime import timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import delete, exists, select, text

from docuflow.config.settings import Settings
from docuflow.database.session import Database
from docuflow.domain.types import utcnow
from docuflow.models.entities import Blob, Document, DocumentVersion, Idempotency, Job, RateBucket, RefreshToken, Result, SearchEntry, TextArtifact
from docuflow.services.audit import audit
from docuflow.storage.files import FileStorage
from docuflow.uploads.manager import STORAGE_LOCK


class RetentionService:
    def __init__(self, database: Database, settings: Settings) -> None:
        self.database = database
        self.settings = settings
        self.storage = FileStorage(settings)

    async def purge(self, dry_run: bool = True, workspace: UUID | None = None) -> dict[str, Any]:
        cutoff = utcnow() - timedelta(days=self.settings.retention_days)
        async with self.database.sessions.begin() as session:
            await session.execute(text("SELECT pg_advisory_xact_lock(:lock)"), {"lock": STORAGE_LOCK})
            statement = select(Document).where(Document.deleted_at < cutoff)
            if workspace:
                statement = statement.where(Document.workspace_id == workspace)
            documents = (await session.scalars(statement.with_for_update())).all()
            identifiers = [document.id for document in documents]
            if not dry_run and identifiers:
                counts = Counter((await session.scalars(select(DocumentVersion.sha256).where(
                    DocumentVersion.document_id.in_(identifiers)))).all())
                for digest, count in counts.items():
                    blob = await session.scalar(select(Blob).where(Blob.sha256 == digest).with_for_update())
                    if blob:
                        blob.references -= count
                for document in documents:
                    audit(session, document.workspace_id, None, "document.purged", "document", document.id, "admin-cli")
                await session.execute(delete(Document).where(Document.id.in_(identifiers)))
                await session.flush()
        return {"dry_run": dry_run, "documents": [str(value) for value in identifiers], "count": len(identifiers)}

    async def cleanup_unreferenced(self, dry_run: bool = True) -> dict[str, Any]:
        removed: list[str] = []
        async with self.database.sessions.begin() as session:
            await session.execute(text("SELECT pg_advisory_xact_lock(:lock)"), {"lock": STORAGE_LOCK})
            blobs = (await session.scalars(select(Blob).where(Blob.references == 0).with_for_update())).all()
            for blob in blobs:
                used = await session.scalar(select(exists().where(DocumentVersion.sha256 == blob.sha256)))
                if not used:
                    removed.append(blob.sha256)
                    if not dry_run:
                        self.storage.path(blob.sha256).unlink(missing_ok=True)
                        await session.delete(blob)
            known = set((await session.scalars(select(Blob.sha256))).all())
            for path in self.settings.storage_root.glob("*/*/*"):
                if path.is_symlink() or not path.is_file():
                    continue
                if re.fullmatch(r"[a-f0-9]{64}", path.name) and path.name not in known:
                    if path == self.storage.path(path.name) and path.name not in removed:
                        removed.append(path.name)
                        if not dry_run:
                            path.unlink(missing_ok=True)
            if not dry_run:
                await session.execute(delete(TextArtifact).where(
                    ~exists().where(Result.text_ref == TextArtifact.sha256),
                    ~exists().where(SearchEntry.text_ref == TextArtifact.sha256),
                    ~exists().where(Job.context["text_ref"].astext == TextArtifact.sha256),
                    ~exists().where(Job.context["raw_text_ref"].astext == TextArtifact.sha256)))
        return {"dry_run": dry_run, "blobs": removed, "count": len(removed)}

    def cleanup_temporary(self, dry_run: bool = True) -> dict[str, Any]:
        cutoff = utcnow().timestamp() - self.settings.temporary_max_age_seconds
        removed: list[str] = []
        candidates = list(self.settings.temporary_directory.glob("upload-*"))
        candidates.extend(self.settings.storage_root.glob("*/*/.install-*"))
        for path in candidates:
            if path.is_symlink() or not path.is_file():
                continue
            try:
                if path.stat().st_mtime < cutoff:
                    removed.append(path.name)
                    if not dry_run:
                        path.unlink(missing_ok=True)
            except FileNotFoundError:
                continue
        return {"dry_run": dry_run, "temporary_files": removed, "count": len(removed)}

    async def cleanup_records(self) -> None:
        async with self.database.sessions.begin() as session:
            await session.execute(delete(RateBucket).where(RateBucket.window < utcnow() - timedelta(hours=1)))
            await session.execute(delete(Idempotency).where(Idempotency.created_at < utcnow() - timedelta(days=7)))
            await session.execute(delete(RefreshToken).where(RefreshToken.expires_at < utcnow() - timedelta(days=90)))
