import json
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Query

from docuflow.api.dependencies import ReadAccess, Session
from docuflow.common.errors import AppError
from docuflow.schemas.contracts import Page
from docuflow.search.service import search


router = APIRouter(prefix="/workspaces/{workspace_id}/search", tags=["Search"])


@router.get("", response_model=Page)
async def query(access: ReadAccess, session: Session,
                q: str | None = Query(None, max_length=500), filename: str | None = Query(None, max_length=255),
                document_type: Literal["pdf", "docx", "txt", "csv", "json", "xlsx"] | None = None,
                classification: str | None = Query(None, max_length=100), tags: list[str] = Query(default=[]),
                uploaded_after: datetime | None = None, uploaded_before: datetime | None = None,
                status: Literal["uploaded", "pending", "leased", "processing", "completed", "failed", "cancelled", "dead-lettered"] | None = None,
                metadata: str = Query("{}", max_length=4096),
                sort: Literal["relevance", "uploaded_desc", "uploaded_asc", "filename"] = "relevance",
                limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)) -> dict[str, Any]:
    try:
        filters = json.loads(metadata)
        if not isinstance(filters, dict) or len(filters) > 30 or len(tags) > 50 or any(len(tag) > 64 for tag in tags):
            raise ValueError
    except (ValueError, TypeError) as exc:
        raise AppError("invalid_filters", "Metadata must be a JSON object and tags must meet size limits.", 422) from exc
    return await search(session, access.workspace_id, q, filename, document_type, classification,
                        tags, uploaded_after, uploaded_before, status, filters, sort, limit, offset)
