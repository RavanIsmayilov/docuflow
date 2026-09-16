import hashlib
from typing import Any
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from docuflow.models.entities import SearchEntry, TextArtifact


async def store_text(session: AsyncSession, content: str) -> str:
    digest = hashlib.sha256(content.encode()).hexdigest()
    await session.execute(insert(TextArtifact).values(sha256=digest, content=content).on_conflict_do_nothing())
    return digest


async def index_text(session: AsyncSession, version_id: UUID, workspace_id: UUID,
                     text_ref: str, text: str, context: dict[str, Any]) -> None:
    values = {"version_id": version_id, "workspace_id": workspace_id, "text_ref": text_ref,
              "vector": func.to_tsvector("simple", text),
              "classification": context.get("classification", {}).get("selected_class"),
              "extracted_metadata": context.get("metadata", {})}
    statement = insert(SearchEntry).values(**values)
    await session.execute(statement.on_conflict_do_update(index_elements=[SearchEntry.version_id],
                          set_={key: value for key, value in values.items() if key != "version_id"}))
