import html
from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import func, literal, select
from sqlalchemy.ext.asyncio import AsyncSession

from docuflow.common.errors import AppError
from docuflow.models.entities import Document, DocumentVersion, SearchEntry, TextArtifact
from docuflow.services.documents import document_view


async def search(session: AsyncSession, workspace: UUID, query: str | None, filename: str | None,
                 document_type: str | None, classification: str | None, tags: list[str],
                 uploaded_after: datetime | None, uploaded_before: datetime | None, status: str | None,
                 metadata: dict[str, Any], sort: str, limit: int, offset: int) -> dict[str, Any]:
    if any(value is not None and value.tzinfo is None for value in (uploaded_after, uploaded_before)):
        raise AppError("timezone_required", "Upload-date filters require timezone offsets.", 422)
    if uploaded_after and uploaded_before and uploaded_after > uploaded_before:
        raise AppError("invalid_date_range", "Upload-date range is reversed.", 422)
    tsquery = func.websearch_to_tsquery("simple", query or "")
    score = func.ts_rank_cd(SearchEntry.vector, tsquery) if query else literal(0.0)
    snippet = func.ts_headline("simple", TextArtifact.content, tsquery,
        "StartSel=DOCUFLOWMARKOPEN,StopSel=DOCUFLOWMARKCLOSE,MaxWords=35,MinWords=10,MaxFragments=2") if query else func.left(TextArtifact.content, 220)
    statement = select(Document, DocumentVersion, score.label("score"), snippet.label("snippet"),
                       SearchEntry.classification, SearchEntry.extracted_metadata).join(
        DocumentVersion, (DocumentVersion.document_id == Document.id) &
                         (DocumentVersion.number == Document.current_version)).outerjoin(
        SearchEntry, SearchEntry.version_id == DocumentVersion.id).outerjoin(
        TextArtifact, TextArtifact.sha256 == SearchEntry.text_ref).where(
        Document.workspace_id == workspace, Document.deleted_at.is_(None))
    if query:
        statement = statement.where(SearchEntry.workspace_id == workspace, SearchEntry.vector.op("@@")(tsquery))
    if filename:
        escaped = filename.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        statement = statement.where(Document.filename.ilike(f"%{escaped}%", escape="\\"))
    if document_type:
        statement = statement.where(DocumentVersion.extension == document_type)
    if classification:
        statement = statement.where(SearchEntry.classification == classification)
    if tags:
        statement = statement.where(Document.tags.contains(tags))
    if uploaded_after:
        statement = statement.where(DocumentVersion.created_at >= uploaded_after)
    if uploaded_before:
        statement = statement.where(DocumentVersion.created_at <= uploaded_before)
    if status:
        statement = statement.where(DocumentVersion.status == status)
    if metadata:
        statement = statement.where(Document.custom_metadata.contains(metadata))
    sorts = {"relevance": score.desc(), "uploaded_desc": DocumentVersion.created_at.desc(),
             "uploaded_asc": DocumentVersion.created_at.asc(), "filename": Document.filename.asc()}
    if sort not in sorts:
        raise AppError("invalid_sort", "Unsupported search sort.", 422)
    total = await session.scalar(select(func.count()).select_from(statement.subquery()))
    rows = (await session.execute(statement.order_by(sorts[sort], Document.id).limit(limit).offset(offset))).all()
    return {"items": [{"document": document_view(document, version), "relevance": float(rank),
                       "snippet_html": html.escape(summary or "").replace("DOCUFLOWMARKOPEN", "<mark>")
                                             .replace("DOCUFLOWMARKCLOSE", "</mark>"),
                       "classification": category, "extracted_metadata": extracted or {}}
                      for document, version, rank, summary, category, extracted in rows],
            "total": total, "limit": limit, "offset": offset}
