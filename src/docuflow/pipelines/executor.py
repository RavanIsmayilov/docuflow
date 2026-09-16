import asyncio
import json
import sys
from datetime import timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select, update

from docuflow.common.errors import AppError, LostLease
from docuflow.config.settings import Settings
from docuflow.database.session import Database
from docuflow.domain.types import StepKind, utcnow
from docuflow.jobs.retry import retry_delay
from docuflow.models.entities import DocumentVersion, Job, Result, TextArtifact
from docuflow.repositories.jobs import fenced
from docuflow.schemas.contracts import StepInput
from docuflow.search.indexer import index_text, store_text
from docuflow.storage.files import FileStorage


class PipelineExecutor:
    def __init__(self, database: Database, settings: Settings, storage: FileStorage) -> None:
        self.database = database
        self.settings = settings
        self.storage = storage

    async def subprocess(self, payload: dict[str, Any]) -> dict[str, Any]:
        process = await asyncio.create_subprocess_exec(sys.executable, "-m", "docuflow.extractors.runner",
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
        try:
            output, _ = await process.communicate(json.dumps(payload).encode())
            if process.returncode != 0:
                raise AppError("processing_failed", "The isolated processing task failed.", 422)
            result = json.loads(output)
            if "error" in result:
                raise AppError(result["error"]["code"], result["error"]["message"], 422)
            return result["result"]
        finally:
            if process.returncode is None:
                process.kill()
                await process.wait()

    async def text_for(self, reference: str | None) -> str:
        if not reference:
            return ""
        async with self.database.sessions() as session:
            text = await session.scalar(select(TextArtifact.content).where(TextArtifact.sha256 == reference))
            if text is None:
                raise AppError("missing_text", "Extracted text reference could not be resolved.", 500)
            return text

    async def execute(self, job: Job) -> None:
        context = dict(job.context)
        states = dict(job.step_state)
        async with self.database.sessions.begin() as session:
            await fenced(session, job.id, job.fencing_token, {"state": "processing"})
            version = await session.get(DocumentVersion, job.version_id)
            if not version:
                raise LostLease()
            version.status = "processing"
        steps = [StepInput.model_validate(item) for item in job.pipeline_snapshot["steps"]]
        for index, step in enumerate(steps):
            if states.get(str(index), {}).get("status") in {"completed", "skipped"}:
                continue
            started = utcnow()
            try:
                text = await self.text_for(context.get("text_ref"))
                extracted: dict[str, Any] | None = None
                new_text: str | None = None
                if step.kind == StepKind.VALIDATE:
                    output = await self.subprocess({"mode": "validate", "path": str(self.storage.path(version.sha256)),
                        "extension": version.extension, "filename": version.original_filename,
                        "sha256": version.sha256, "size": version.size})
                elif step.kind in {StepKind.METADATA, StepKind.TEXT}:
                    if not context.get("extracted"):
                        extracted = await self.subprocess({"mode": "extract", "path": str(self.storage.path(version.sha256)),
                                                          "extension": version.extension})
                    if step.kind == StepKind.METADATA:
                        output = extracted["metadata"] if extracted else context.get("metadata", {})
                    else:
                        new_text = extracted["text"] if extracted else await self.text_for(context.get("raw_text_ref"))
                        output = {"characters": len(new_text)}
                elif step.kind == StepKind.INDEX:
                    output = {"indexed": True, "version_id": str(version.id)}
                else:
                    response = await self.subprocess({"mode": "step", "step": step.model_dump(mode="json"),
                        "text": text, "context": context, "filename": version.original_filename,
                        "mime": version.detected_mime})
                    output, new_text = response["data"], response["text"]
                finished = utcnow()
                updated_context = dict(context)
                async with self.database.sessions.begin() as session:
                    await fenced(session, job.id, job.fencing_token, {"current_step": index})
                    if extracted:
                        updated_context.update(extracted=True, metadata=extracted["metadata"],
                                               raw_text_ref=await store_text(session, extracted["text"]))
                        await session.execute(update(DocumentVersion).where(DocumentVersion.id == version.id).values(
                            page_count=extracted.get("page_count"), sheet_count=extracted.get("sheet_count")))
                    if new_text is not None:
                        updated_context["text_ref"] = await store_text(session, new_text)
                        await session.execute(update(DocumentVersion).where(DocumentVersion.id == version.id)
                                              .values(character_count=len(new_text)))
                    if step.kind == StepKind.LANGUAGE:
                        updated_context["language"] = output["language"]
                        await session.execute(update(DocumentVersion).where(DocumentVersion.id == version.id)
                                              .values(language=output["language"]))
                    if step.kind == StepKind.CLASSIFY:
                        updated_context["classification"] = output
                    if step.kind in {StepKind.EMAILS, StepKind.PHONES, StepKind.DATES, StepKind.MONEY, StepKind.REGEX}:
                        updated_context["entities"] = {**updated_context.get("entities", {}), step.kind.value: output}
                    if step.kind == StepKind.INDEX:
                        reference = updated_context.get("text_ref")
                        if not reference:
                            raise AppError("missing_text", "Search indexing requires extracted text.", 422)
                        await index_text(session, version.id, job.workspace_id, reference, text, updated_context)
                    session.add(Result(job_id=job.id, step_index=index, result_type=step.kind.value,
                        data=output, text_ref=updated_context.get("text_ref"), started_at=started,
                        finished_at=finished, duration_ms=(finished - started).total_seconds() * 1000,
                        success=True, result_version=job.attempts))
                    updated_states = {**states, str(index): {"status": "completed", "attempt": job.attempts,
                                                           "finished_at": finished.isoformat()}}
                    await fenced(session, job.id, job.fencing_token, {"context": updated_context,
                        "step_state": updated_states, "current_step": index + 1,
                        "progress": (index + 1) / len(steps) * 100})
                context, states = updated_context, updated_states
            except LostLease:
                raise
            except Exception as exc:
                error = exc if isinstance(exc, AppError) else AppError("step_failed", "Pipeline step failed safely.", 422)
                skipped = step.optional and job.pipeline_snapshot["failure_policy"] == "skip_optional"
                finished = utcnow()
                async with self.database.sessions.begin() as session:
                    await fenced(session, job.id, job.fencing_token, {"current_step": index})
                    session.add(Result(job_id=job.id, step_index=index, result_type=step.kind.value, data={},
                        text_ref=context.get("text_ref"), started_at=started, finished_at=finished,
                        duration_ms=(finished - started).total_seconds() * 1000, success=False,
                        error={"code": error.code, "message": error.message}, result_version=job.attempts))
                    states = {**states, str(index): {"status": "skipped" if skipped else "failed", "attempt": job.attempts}}
                    await fenced(session, job.id, job.fencing_token, {"step_state": states,
                        "current_step": index + 1 if skipped else index,
                        "progress": (index + 1 if skipped else index) / len(steps) * 100})
                if not skipped:
                    await self.fail(job, error)
                    return
        async with self.database.sessions.begin() as session:
            await fenced(session, job.id, job.fencing_token, {"state": "completed", "progress": 100,
                "completed_at": utcnow(), "lease_owner": None, "lease_expires_at": None,
                "failure_code": None, "failure_message": None})
            await session.execute(update(DocumentVersion).where(DocumentVersion.id == job.version_id).values(status="completed"))

    async def fail(self, job: Job, error: AppError) -> None:
        retry = job.pipeline_snapshot["failure_policy"] == "retry" and job.attempts < job.max_attempts
        state = "pending" if retry else "dead-lettered" if job.attempts >= job.max_attempts else "failed"
        values: dict[str, Any] = {"state": state, "failure_code": error.code, "failure_message": error.message,
                                  "lease_owner": None, "lease_expires_at": None,
                                  "completed_at": None if retry else utcnow()}
        if retry:
            values["available_at"] = utcnow() + timedelta(seconds=retry_delay(job.attempts, self.settings))
        async with self.database.sessions.begin() as session:
            await fenced(session, job.id, job.fencing_token, values)
            await session.execute(update(DocumentVersion).where(DocumentVersion.id == job.version_id).values(status=state))
