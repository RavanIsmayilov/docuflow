import re
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from docuflow.domain.types import FailurePolicy, Role, StepKind


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Credentials(Input):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=12, max_length=128)

    @field_validator("email")
    @classmethod
    def email_valid(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("A valid email address is required")
        return value


class RefreshInput(Input):
    refresh_token: str = Field(min_length=40, max_length=200)


class Tokens(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class UserView(BaseModel):
    id: UUID
    email: str
    created_at: datetime


class WorkspaceInput(Input):
    name: str = Field(min_length=1, max_length=120)


class WorkspaceView(BaseModel):
    id: UUID
    name: str
    role: Role


class MemberInput(Input):
    user_id: UUID
    role: Role


class MemberView(BaseModel):
    user_id: UUID
    email: str
    role: Role


class ClassificationRule(Input):
    label: str = Field(min_length=1, max_length=100)
    required_keywords: list[str] = Field(default_factory=list, max_length=100)
    optional_keywords: list[str] = Field(default_factory=list, max_length=100)
    excluded_keywords: list[str] = Field(default_factory=list, max_length=100)
    filename_pattern: str | None = Field(None, max_length=200)
    mime_type: str | None = Field(None, max_length=128)
    metadata: dict[str, str | int | bool] = Field(default_factory=dict)
    minimum_score: float = Field(0.5, ge=0, le=1)


class StepConfig(Input):
    pattern: str | None = Field(None, max_length=500)
    ignore_case: bool = True
    max_matches: int = Field(1000, ge=1, le=5000)
    keyword_count: int = Field(20, ge=1, le=100)
    rules: list[ClassificationRule] = Field(default_factory=list, max_length=100)
    lowercase: bool = False


class StepInput(Input):
    kind: StepKind
    optional: bool = False
    config: StepConfig = Field(default_factory=StepConfig)


class PipelineInput(Input):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field("", max_length=2000)
    steps: list[StepInput] = Field(min_length=1, max_length=40)
    enabled: bool = True
    failure_policy: FailurePolicy = FailurePolicy.STOP
    max_retries: int = Field(2, ge=0, le=10)
    timeout_seconds: int = Field(300, ge=5, le=3600)


class PipelineView(PipelineInput):
    id: UUID
    workspace_id: UUID
    revision: int
    created_at: datetime


class JobInput(Input):
    version_id: UUID
    pipeline_id: UUID
    priority: int = Field(0, ge=-100, le=100)


class JobView(BaseModel):
    id: UUID
    workspace_id: UUID
    version_id: UUID
    pipeline_id: UUID
    state: str
    current_step: int
    priority: int
    attempts: int
    max_attempts: int
    available_at: datetime
    lease_owner: str | None
    lease_expires_at: datetime | None
    fencing_token: int
    started_at: datetime | None
    completed_at: datetime | None
    failure_code: str | None
    failure_message: str | None
    progress: float
    step_state: dict[str, Any]
    created_at: datetime


class VersionView(BaseModel):
    id: UUID
    document_id: UUID
    number: int
    previous_id: UUID | None
    current: bool
    original_filename: str
    internal_filename: str
    detected_mime: str
    declared_mime: str | None
    extension: str
    size: int
    sha256: str
    storage_location: str
    status: str
    page_count: int | None
    sheet_count: int | None
    character_count: int | None
    language: str | None
    created_at: datetime


class DocumentView(BaseModel):
    id: UUID
    workspace_id: UUID
    filename: str
    current_version: int
    tags: list[str]
    custom_metadata: dict[str, Any]
    deleted_at: datetime | None
    created_at: datetime
    version: VersionView


class TagsInput(Input):
    tags: list[str] = Field(max_length=50)

    @field_validator("tags")
    @classmethod
    def normalized(cls, tags: list[str]) -> list[str]:
        if any(not t.strip() or len(t) > 64 for t in tags):
            raise ValueError("Tags must contain 1 to 64 characters")
        return sorted(set(t.strip().lower() for t in tags))


class UploadOptions(Input):
    duplicate_action: Literal["ask", "new", "version", "cancel"] = "ask"
    document_id: UUID | None = None
    tags: list[str] = Field(default_factory=list, max_length=50)
    custom_metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("tags")
    @classmethod
    def normalized_tags(cls, value: list[str]) -> list[str]:
        return TagsInput.normalized(value)


class Envelope(BaseModel):
    data: dict[str, Any]


class Page(BaseModel):
    items: list[dict[str, Any]]
    total: int
    limit: int
    offset: int


class UploadResponse(BaseModel):
    items: list[dict[str, Any]]


class HealthView(BaseModel):
    status: str


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: dict[str, Any]
    request_id: str


class ErrorResponse(BaseModel):
    error: ErrorDetail


def view(schema: type[BaseModel], obj: Any) -> dict[str, Any]:
    return schema.model_validate(obj, from_attributes=True).model_dump(mode="json")
