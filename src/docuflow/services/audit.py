from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from docuflow.models.entities import Audit


SAFE_KEYS = frozenset({"version", "count", "role", "revision", "dry_run", "state", "sha256"})


def audit(session: AsyncSession, workspace_id: UUID, actor_id: UUID | None,
          action: str, entity_type: str, entity_id: UUID | str, request_id: str,
          metadata: dict[str, Any] | None = None) -> None:
    session.add(Audit(workspace_id=workspace_id, actor_id=actor_id, action=action,
                      entity_type=entity_type, entity_id=str(entity_id), request_id=request_id,
                      safe_metadata={k: v for k, v in (metadata or {}).items() if k in SAFE_KEYS}))
