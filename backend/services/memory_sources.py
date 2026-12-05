"""Detach memory-source links when their target resource is deleted.

Sources are polymorphic pointers, so the database cannot cascade them. The
business transaction that deletes a diary/plan/content/message/space calls
`detach` in the same transaction: the link disappears, the memory body stays
(ADR-013).
"""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import delete

from backend.db.models import MemorySource


async def detach(
    db, user_id: UUID, source_type: str, source_ids: list[UUID] | set[UUID],
) -> None:
    ids = list(source_ids)
    if not ids:
        return
    await db.execute(delete(MemorySource).where(
        MemorySource.user_id == user_id,
        MemorySource.source_type == source_type,
        MemorySource.source_id.in_(ids),
    ))
