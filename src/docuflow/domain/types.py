from datetime import UTC, datetime
from enum import StrEnum


def utcnow() -> datetime:
    return datetime.now(UTC)


class Role(StrEnum):
    OWNER = "owner"
    MANAGER = "manager"
    PROCESSOR = "processor"
    VIEWER = "viewer"


class JobState(StrEnum):
    PENDING = "pending"
    LEASED = "leased"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    DEAD = "dead-lettered"


class FailurePolicy(StrEnum):
    STOP = "stop"
    SKIP = "skip_optional"
    RETRY = "retry"


class StepKind(StrEnum):
    VALIDATE = "file_validation"
    METADATA = "metadata_extraction"
    TEXT = "text_extraction"
    NORMALIZE = "text_normalization"
    WHITESPACE = "whitespace_cleanup"
    LANGUAGE = "language_detection"
    KEYWORDS = "keyword_extraction"
    EMAILS = "email_detection"
    PHONES = "phone_detection"
    DATES = "date_detection"
    MONEY = "monetary_detection"
    REGEX = "regex_extraction"
    CLASSIFY = "classification"
    SENSITIVE = "sensitive_summary"
    INDEX = "search_indexing"
    JSON = "json_result"
