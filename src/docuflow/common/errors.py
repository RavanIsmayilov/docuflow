from typing import Any


class AppError(Exception):
    def __init__(self, code: str, message: str, status: int = 400,
                 details: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details or {}


class LostLease(AppError):
    def __init__(self) -> None:
        super().__init__("lease_lost", "The processing lease is no longer valid.", 409)


class ExtractionLimit(AppError):
    def __init__(self, message: str) -> None:
        super().__init__("extraction_limit_exceeded", message, 422)
