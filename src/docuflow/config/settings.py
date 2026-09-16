from pathlib import Path
from typing import Self

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="DOCUFLOW_", extra="ignore")
    environment: str = "development"
    database_url: str = "postgresql+asyncpg://docuflow:docuflow@localhost/docuflow"
    jwt_secret: SecretStr
    jwt_issuer: str = "docuflow"
    jwt_audience: str = "docuflow-api"
    access_minutes: int = Field(15, ge=1, le=120)
    refresh_days: int = Field(14, ge=1, le=90)
    storage_root: Path = Path("./var/storage")
    temporary_directory: Path = Path("./var/tmp")
    allowed_formats: list[str] = ["pdf", "docx", "txt", "csv", "json", "xlsx"]
    max_file_bytes: int = Field(25 * 1024 * 1024, ge=1024)
    max_files: int = Field(10, ge=1, le=100)
    max_text_chars: int = Field(1_000_000, ge=1000, le=10_000_000)
    max_records: int = Field(20_000, ge=1)
    max_cells: int = Field(100_000, ge=1)
    max_pdf_pages: int = Field(500, ge=1)
    pdf_page_bytes: int = Field(16 * 1024 * 1024, ge=1024)
    max_archive_members: int = Field(5000, ge=1)
    max_archive_bytes: int = Field(100 * 1024 * 1024, ge=1024)
    max_compression_ratio: int = Field(200, ge=1)
    worker_identity: str = "worker-local"
    worker_concurrency: int = Field(2, ge=1, le=32)
    lease_seconds: int = Field(90, ge=15)
    heartbeat_seconds: int = Field(20, ge=1)
    retry_base_seconds: int = Field(5, ge=1)
    retry_max_seconds: int = Field(3600, ge=1)
    retention_days: int = Field(30, ge=1)
    temporary_max_age_seconds: int = Field(86400, ge=3600)
    api_host: str = "127.0.0.1"
    api_port: int = Field(8000, ge=1, le=65535)
    cors_origins: list[str] = []
    trusted_hosts: list[str] = ["localhost", "127.0.0.1"]
    log_level: str = "INFO"
    auth_rate_per_minute: int = Field(20, ge=1)
    upload_rate_per_minute: int = Field(30, ge=1)

    @model_validator(mode="after")
    def validate_settings(self) -> Self:
        secret = self.jwt_secret.get_secret_value()
        if len(secret) < 32 or len(set(secret)) < 12 or "change" in secret.lower():
            raise ValueError("JWT secret must be a unique random secret of at least 32 characters")
        if self.heartbeat_seconds * 3 >= self.lease_seconds:
            raise ValueError("Lease must exceed three heartbeat intervals")
        self.storage_root = self.storage_root.expanduser().resolve()
        self.temporary_directory = self.temporary_directory.expanduser().resolve()
        if (self.storage_root == self.temporary_directory
                or self.storage_root in self.temporary_directory.parents
                or self.temporary_directory in self.storage_root.parents):
            raise ValueError("Storage and temporary directories must be separate trees")
        if not set(self.allowed_formats) <= {"pdf", "docx", "txt", "csv", "json", "xlsx"}:
            raise ValueError("Unknown allowed format")
        if not self.database_url.startswith("postgresql+asyncpg://"):
            raise ValueError("An asyncpg PostgreSQL URL is required")
        return self

    def prepare_directories(self) -> None:
        for path in (self.storage_root, self.temporary_directory):
            path.mkdir(parents=True, exist_ok=True, mode=0o700)
            if path.is_symlink() or not path.is_dir():
                raise ValueError("Invalid storage directory")
            import os
            if not os.access(path, os.R_OK | os.W_OK | os.X_OK):
                raise ValueError("Storage directory must be readable and writable")
