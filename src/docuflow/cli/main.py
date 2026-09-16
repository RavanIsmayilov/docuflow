import asyncio
import json
from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID

import typer
import uvicorn
from sqlalchemy import select

from docuflow.auth.service import Authentication
from docuflow.common.logging import configure_logging
from docuflow.config.settings import Settings
from docuflow.database.session import Database
from docuflow.jobs.worker import Worker
from docuflow.models.entities import Job, Membership, Pipeline, Workspace
from docuflow.pipelines.validation import validate_pipeline
from docuflow.repositories.jobs import recover, retry_job
from docuflow.schemas.contracts import PipelineInput
from docuflow.services.audit import audit
from docuflow.services.retention import RetentionService


app = typer.Typer(no_args_is_help=True, help="DocuFlow API, worker and administration.")


def configured() -> Settings:
    settings = Settings()
    configure_logging(settings.log_level)
    settings.prepare_directories()
    return settings


async def administrative(operation: Callable[[Database, Settings], Awaitable[Any]]) -> None:
    settings = configured()
    database = Database(settings)
    try:
        await database.ready()
        result = await operation(database, settings)
        typer.echo(json.dumps(result, indent=2, default=str))
    finally:
        await database.close()


@app.command("api")
def api() -> None:
    settings = configured()
    uvicorn.run("docuflow.api.app:create_app", factory=True, host=settings.api_host,
                port=settings.api_port, log_level=settings.log_level.lower(), access_log=False)


@app.command("worker")
def worker() -> None:
    asyncio.run(Worker(configured()).run())


@app.command("recover-leases")
def recover_leases() -> None:
    async def operation(database: Database, settings: Settings) -> dict[str, int]:
        async with database.sessions.begin() as session:
            count = await recover(session, settings)
        return {"recovered": count}
    asyncio.run(administrative(operation))


@app.command("retry-dead-letter")
def retry_dead_letter(workspace: UUID, job_id: UUID | None = None,
                      yes: bool = typer.Option(False, "--yes")) -> None:
    if not yes:
        typer.confirm("Retry the selected dead-letter jobs?", abort=True)

    async def operation(database: Database, settings: Settings) -> dict[str, int]:
        async with database.sessions.begin() as session:
            statement = select(Job).where(Job.workspace_id == workspace, Job.state == "dead-lettered")
            if job_id:
                statement = statement.where(Job.id == job_id)
            jobs = (await session.scalars(statement.with_for_update())).all()
            for job in jobs:
                await retry_job(session, job, None, "admin-cli")
        return {"retried": len(jobs)}
    asyncio.run(administrative(operation))


@app.command("purge")
def purge(workspace: UUID | None = None, dry_run: bool = True,
          yes: bool = typer.Option(False, "--yes")) -> None:
    if not dry_run and not yes:
        typer.confirm("Permanently purge documents beyond the retention period?", abort=True)

    async def operation(database: Database, settings: Settings) -> dict[str, Any]:
        service = RetentionService(database, settings)
        result = await service.purge(dry_run, workspace)
        if not dry_run:
            result["cleanup"] = await service.cleanup_unreferenced(False)
        return result
    asyncio.run(administrative(operation))


@app.command("cleanup-files")
def cleanup_files(dry_run: bool = True, yes: bool = typer.Option(False, "--yes")) -> None:
    if not dry_run and not yes:
        typer.confirm("Delete all unreferenced stored files?", abort=True)

    async def operation(database: Database, settings: Settings) -> dict[str, Any]:
        return await RetentionService(database, settings).cleanup_unreferenced(dry_run)
    asyncio.run(administrative(operation))


@app.command("cleanup-temporary")
def cleanup_temporary(dry_run: bool = True, yes: bool = typer.Option(False, "--yes")) -> None:
    if not dry_run and not yes:
        typer.confirm("Delete expired temporary upload and installation files?", abort=True)
    settings = configured()
    database = Database(settings)
    result = RetentionService(database, settings).cleanup_temporary(dry_run)
    typer.echo(json.dumps(result, indent=2))


@app.command("cleanup-records")
def cleanup_records(yes: bool = typer.Option(False, "--yes")) -> None:
    if not yes:
        typer.confirm("Delete expired rate buckets, old idempotency keys and expired token records?", abort=True)

    async def operation(database: Database, settings: Settings) -> dict[str, str]:
        await RetentionService(database, settings).cleanup_records()
        return {"status": "cleaned"}
    asyncio.run(administrative(operation))


@app.command("seed-development")
def seed_development(password: str = typer.Option(..., prompt=True, hide_input=True, confirmation_prompt=True)) -> None:
    if len(password) < 12 or len(password) > 128:
        raise typer.BadParameter("Use a password between 12 and 128 characters")

    async def operation(database: Database, settings: Settings) -> dict[str, str]:
        if settings.environment != "development":
            raise typer.BadParameter("Development seed data requires the development environment")
        async with database.sessions.begin() as session:
            user = await Authentication(settings).register(session, "owner@example.invalid", password)
            workspace = Workspace(name="Fictional Paperworks")
            session.add(workspace)
            await session.flush()
            session.add(Membership(workspace_id=workspace.id, user_id=user.id, role="owner"))
            config = PipelineInput(name="Document essentials", failure_policy="retry", steps=[
                {"kind": "file_validation"}, {"kind": "metadata_extraction"}, {"kind": "text_extraction"},
                {"kind": "whitespace_cleanup"}, {"kind": "language_detection"}, {"kind": "search_indexing"},
                {"kind": "json_result"}])
            validate_pipeline(config)
            pipeline = Pipeline(workspace_id=workspace.id, **config.model_dump(mode="json"))
            session.add(pipeline)
            await session.flush()
            audit(session, workspace.id, user.id, "workspace.seeded", "workspace", workspace.id, "admin-cli")
        return {"email": user.email, "workspace_id": str(workspace.id), "pipeline_id": str(pipeline.id)}
    asyncio.run(administrative(operation))
