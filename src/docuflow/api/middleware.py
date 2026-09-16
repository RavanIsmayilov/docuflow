import re
from typing import Any
from uuid import uuid4

import structlog
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from docuflow.common.errors import AppError
from docuflow.config.settings import Settings


class SecurityMiddleware:
    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self.app = app
        self.settings = settings

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = dict(scope["headers"])
        candidate = headers.get(b"x-request-id", b"").decode("ascii", errors="ignore")
        request_id = candidate if re.fullmatch(r"[A-Za-z0-9_-]{8,64}", candidate) else uuid4().hex
        scope.setdefault("state", {})["request_id"] = request_id
        token = structlog.contextvars.bind_contextvars(request_id=request_id)
        multipart = headers.get(b"content-type", b"").lower().startswith(b"multipart/form-data")
        maximum = (self.settings.max_file_bytes + 65536) * self.settings.max_files + 1048576 if multipart else 1048576
        received = 0
        started = False

        async def bounded_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > maximum:
                    raise AppError("request_too_large", "Request exceeds the configured size limit.", 413)
            return message

        async def secure_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                response_headers = list(message.get("headers", []))
                response_headers.extend([(b"x-request-id", request_id.encode()),
                    (b"x-content-type-options", b"nosniff"), (b"x-frame-options", b"DENY"),
                    (b"referrer-policy", b"no-referrer"), (b"cache-control", b"no-store"),
                    (b"permissions-policy", b"camera=(), microphone=(), geolocation=()")])
                if scope.get("scheme") == "https":
                    response_headers.append((b"strict-transport-security", b"max-age=31536000; includeSubDomains"))
                if not scope.get("path", "").startswith(("/docs", "/redoc")):
                    response_headers.append((b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"))
                message["headers"] = response_headers
            await send(message)
        try:
            length = headers.get(b"content-length")
            if length and (not length.isdigit() or int(length) > maximum):
                raise AppError("request_too_large", "Request exceeds the configured size limit.", 413)
            await self.app(scope, bounded_receive, secure_send)
        except AppError as exc:
            if started:
                raise
            response = JSONResponse({"error": {"code": exc.code, "message": exc.message,
                                    "details": exc.details, "request_id": request_id}}, status_code=exc.status)
            await response(scope, receive, secure_send)
        finally:
            structlog.contextvars.reset_contextvars(**token)
