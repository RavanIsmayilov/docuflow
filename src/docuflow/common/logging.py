import logging
from typing import Any

import structlog


SENSITIVE = frozenset({"password", "authorization", "access_token", "refresh_token", "cookie",
                       "jwt_secret", "text", "content", "entities"})


def mask_values(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(k): "[redacted]" if str(k).lower() in SENSITIVE else mask_values(v)
                for k, v in value.items()}
    if isinstance(value, (tuple, list)):
        return [mask_values(v) for v in value]
    return value


def redact(logger: Any, method: str, event: dict[str, Any]) -> dict[str, Any]:
    return mask_values(event)


def configure_logging(level: str) -> None:
    logging.basicConfig(level=level, format="%(message)s")
    structlog.configure(processors=[structlog.contextvars.merge_contextvars,
                                   structlog.processors.TimeStamper(fmt="iso", utc=True),
                                   structlog.processors.add_log_level, redact,
                                   structlog.processors.JSONRenderer()],
                        logger_factory=structlog.stdlib.LoggerFactory(),
                        cache_logger_on_first_use=True)
