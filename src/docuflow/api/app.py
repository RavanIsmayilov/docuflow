from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException
from starlette.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import JSONResponse

from docuflow import __version__
from docuflow.api import auth, documents, jobs, pipelines, search, workspaces
from docuflow.api.middleware import SecurityMiddleware
from docuflow.auth.service import Authentication
from docuflow.common.errors import AppError
from docuflow.common.logging import configure_logging
from docuflow.config.settings import Settings
from docuflow.database.session import Database
from docuflow.schemas.contracts import ErrorResponse, HealthView
from docuflow.storage.files import FileStorage
from docuflow.uploads.manager import UploadManager


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings = app.state.settings
    configure_logging(settings.log_level)
    settings.prepare_directories()
    app.state.database = Database(settings)
    try:
        await app.state.database.ready()
        app.state.auth = Authentication(settings)
        app.state.storage = FileStorage(settings)
        app.state.uploads = UploadManager(settings, app.state.storage)
        yield
    finally:
        await app.state.database.close()


def error_response(request: Request, error: AppError) -> JSONResponse:
    headers = {"WWW-Authenticate": "Bearer"} if error.status == 401 else {}
    if error.status == 429:
        headers["Retry-After"] = "60"
    return JSONResponse({"error": {"code": error.code, "message": error.message, "details": error.details,
                                   "request_id": getattr(request.state, "request_id", "unknown")}},
                        status_code=error.status, headers=headers)


def create_app() -> FastAPI:
    settings = Settings()
    app = FastAPI(title="DocuFlow", version=__version__, lifespan=lifespan,
        description="Workspace-scoped document storage, deterministic pipelines and PostgreSQL-backed processing jobs.",
        responses={status: {"model": ErrorResponse} for status in (400, 401, 403, 404, 409, 413, 415, 422, 429, 500, 503)})
    app.state.settings = settings
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.trusted_hosts)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID"],
        expose_headers=["X-Request-ID", "Retry-After", "Content-Disposition"])
    app.add_middleware(SecurityMiddleware, settings=settings)

    @app.exception_handler(AppError)
    async def app_error(request: Request, exc: AppError) -> JSONResponse:
        return error_response(request, exc)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        return error_response(request, AppError("validation_error", "Request validation failed.", 422,
            {"fields": [{"location": list(error["loc"]), "type": error["type"]} for error in exc.errors()]}))

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
        return error_response(request, AppError("http_error", "Request could not be accepted.", exc.status_code))

    @app.exception_handler(IntegrityError)
    async def integrity_error(request: Request, exc: IntegrityError) -> JSONResponse:
        return error_response(request, AppError("resource_conflict", "The request conflicts with existing data.", 409))

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        structlog.get_logger().error("request_failed", request_id=getattr(request.state, "request_id", "unknown"),
                                    error_type=type(exc).__name__)
        return error_response(request, AppError("internal_error", "The request could not be completed.", 500))

    @app.get("/api/v1/health", response_model=HealthView, tags=["Service"])
    async def health() -> HealthView:
        return HealthView(status="ok")

    @app.get("/api/v1/ready", response_model=HealthView, tags=["Service"])
    async def ready(request: Request) -> HealthView:
        try:
            await request.app.state.database.ready()
        except Exception as exc:
            raise AppError("not_ready", "Database is not ready.", 503) from exc
        return HealthView(status="ready")

    for router in (auth.router, workspaces.router, documents.router, pipelines.router, jobs.router, search.router):
        app.include_router(router, prefix="/api/v1")
    return app
