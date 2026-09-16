import asyncio
import signal
from datetime import timedelta
from uuid import uuid4

import structlog
from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert

from docuflow.common.errors import AppError, LostLease
from docuflow.config.settings import Settings
from docuflow.database.session import Database
from docuflow.domain.types import utcnow
from docuflow.models.entities import Job, WorkerRecord
from docuflow.pipelines.executor import PipelineExecutor
from docuflow.repositories.jobs import claim, fenced, recover
from docuflow.storage.files import FileStorage


class Worker:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.database = Database(settings)
        self.executor = PipelineExecutor(self.database, settings, FileStorage(settings))
        self.stop = asyncio.Event()
        self.instance = uuid4()
        self.log = structlog.get_logger()

    async def register(self) -> None:
        async with self.database.sessions.begin() as session:
            await session.execute(insert(WorkerRecord).values(identity=self.settings.worker_identity,
                instance_id=self.instance, heartbeat_at=utcnow()).on_conflict_do_nothing())
            record = await session.scalar(select(WorkerRecord).where(
                WorkerRecord.identity == self.settings.worker_identity).with_for_update())
            if record and record.instance_id != self.instance:
                if record.heartbeat_at > utcnow() - timedelta(seconds=self.settings.lease_seconds):
                    raise AppError("worker_identity_in_use", "Choose a unique worker identity.", 409)
                record.instance_id = self.instance
                record.heartbeat_at = utcnow()
            await recover(session, self.settings, self.settings.worker_identity)

    async def heartbeat(self, job: Job) -> None:
        while True:
            await asyncio.sleep(self.settings.heartbeat_seconds)
            async with self.database.sessions.begin() as session:
                await fenced(session, job.id, job.fencing_token,
                             {"lease_expires_at": utcnow() + timedelta(seconds=self.settings.lease_seconds)})

    async def process(self, job: Job) -> None:
        work = asyncio.create_task(self.executor.execute(job))
        heartbeat = asyncio.create_task(self.heartbeat(job))
        try:
            async with asyncio.timeout(job.pipeline_snapshot["timeout_seconds"]):
                done, _ = await asyncio.wait({work, heartbeat}, return_when=asyncio.FIRST_COMPLETED)
                for task in done:
                    await task
        except LostLease:
            self.log.info("lease_lost", job_id=str(job.id))
        except TimeoutError:
            work.cancel()
            await asyncio.gather(work, return_exceptions=True)
            try:
                await self.executor.fail(job, AppError("processing_timeout", "Job exceeded its processing timeout.", 422))
            except LostLease:
                pass
        except Exception:
            self.log.error("worker_task_failed", job_id=str(job.id))
        finally:
            work.cancel()
            heartbeat.cancel()
            await asyncio.gather(work, heartbeat, return_exceptions=True)

    async def slot(self) -> None:
        while not self.stop.is_set():
            try:
                async with self.database.sessions.begin() as session:
                    job = await claim(session, self.settings.worker_identity, self.settings)
                if job:
                    await self.process(job)
                else:
                    try:
                        await asyncio.wait_for(self.stop.wait(), timeout=1)
                    except TimeoutError:
                        pass
            except Exception:
                self.log.error("worker_queue_error")
                try:
                    await asyncio.wait_for(self.stop.wait(), timeout=3)
                except TimeoutError:
                    pass

    async def maintenance(self) -> None:
        while not self.stop.is_set():
            try:
                async with self.database.sessions.begin() as session:
                    changed = await session.execute(update(WorkerRecord).where(
                        WorkerRecord.identity == self.settings.worker_identity,
                        WorkerRecord.instance_id == self.instance).values(heartbeat_at=utcnow()))
                    if changed.rowcount != 1:
                        self.stop.set()
                        return
                    await recover(session, self.settings)
            except Exception:
                self.log.error("worker_maintenance_failed")
            try:
                await asyncio.wait_for(self.stop.wait(), timeout=self.settings.heartbeat_seconds)
            except TimeoutError:
                pass

    async def run(self) -> None:
        self.settings.prepare_directories()
        await self.database.ready()
        await self.register()
        loop = asyncio.get_running_loop()
        for signum in (signal.SIGINT, signal.SIGTERM):
            loop.add_signal_handler(signum, self.stop.set)
        self.log.info("worker_started", worker=self.settings.worker_identity)
        try:
            await asyncio.gather(self.maintenance(), *(self.slot() for _ in range(self.settings.worker_concurrency)))
        finally:
            async with self.database.sessions.begin() as session:
                await session.execute(delete(WorkerRecord).where(WorkerRecord.identity == self.settings.worker_identity,
                                                                 WorkerRecord.instance_id == self.instance))
            await self.database.close()
            self.log.info("worker_stopped", worker=self.settings.worker_identity)
