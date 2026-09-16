import hashlib
from datetime import timedelta

from sqlalchemy.dialects.postgresql import insert

from docuflow.common.errors import AppError
from docuflow.database.session import Database
from docuflow.domain.types import utcnow
from docuflow.models.entities import RateBucket


async def rate_limit(database: Database, identity: str, limit: int) -> None:
    now = utcnow().replace(second=0, microsecond=0)
    key = hashlib.sha256(identity.encode()).hexdigest()
    async with database.sessions.begin() as session:
        statement = insert(RateBucket).values(key=key, window=now, count=1)
        count = await session.scalar(statement.on_conflict_do_update(
            index_elements=[RateBucket.key, RateBucket.window],
            set_={"count": RateBucket.count + 1}).returning(RateBucket.count))
    if count is not None and count > limit:
        raise AppError("rate_limited", "Too many requests. Retry in one minute.", 429,
                       {"retry_after_seconds": int((now + timedelta(minutes=1) - utcnow()).total_seconds()) + 1})
