"""Transactional idempotency and atomic single-resource version checks."""

from __future__ import annotations

import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from hashlib import sha256
from uuid import UUID

from sqlalchemy import Select, Update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from backend.db.models import IdempotencyRecord
from backend.services.errors import DomainError, NotFound


class RevisionConflict(DomainError):
    code = "REVISION_CONFLICT"
    http_status = 412


class IdempotencyConflict(DomainError):
    code = "IDEMPOTENCY_CONFLICT"
    http_status = 409


@dataclass(frozen=True, slots=True)
class CommandResult:
    status_code: int
    data: dict | None
    etag: str | None = None


def _hash(value: object) -> str:
    encoded = json.dumps(
        value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False,
    )
    return sha256(encoded.encode("utf-8")).hexdigest()


async def run_idempotent_command(
    db: AsyncSession,
    *,
    user_id: UUID,
    method: str,
    target: str,
    key: str,
    payload: object,
    execute: Callable[[], Awaitable[CommandResult]],
) -> CommandResult:
    """Own the write transaction. The callback must use this same session without committing.

    The route authenticates first and supplies the concrete target and normalized input,
    including any write preconditions. Callbacks perform database writes only.
    """
    operation_key = _hash([method.upper(), target, key])
    fingerprint = _hash(payload)
    insert = {"sqlite": sqlite_insert, "postgresql": pg_insert}[db.get_bind().dialect.name]
    claim = (
        insert(IdempotencyRecord)
        .values(user_id=user_id, operation_key=operation_key, fingerprint=fingerprint)
        .on_conflict_do_nothing(index_elements=[
            IdempotencyRecord.user_id, IdempotencyRecord.operation_key,
        ])
        .returning(IdempotencyRecord.operation_key)
    )
    try:
        claimed = (await db.execute(claim)).scalar_one_or_none()
        record = await db.get(IdempotencyRecord, (user_id, operation_key))
        if record is None:
            raise RuntimeError("Idempotency claim is missing after insert")
        if claimed is None:
            if record.fingerprint != fingerprint:
                raise IdempotencyConflict("同一个操作键不能用于不同的请求内容。")
            if record.status_code is None:
                raise RuntimeError("Unfinished idempotent command was committed")
            result = CommandResult(record.status_code, record.result, record.etag)
        else:
            result = await execute()
            if not 200 <= result.status_code < 300:
                raise ValueError("Only successful command results may be persisted")
            record.status_code = result.status_code
            record.result = result.data
            record.etag = result.etag
        await db.commit()
    except BaseException:
        await db.rollback()
        raise
    return result


async def update_if_revision(
    db: AsyncSession,
    *,
    update: Update,
    visible_revision: Select[tuple[int]],
    revision: InstrumentedAttribute[int],
    expected: int,
) -> int:
    """Both statements must include the same owner and resource constraints."""
    statement = (
        update.where(revision == expected)
        .values({revision: revision + 1})
        .returning(revision)
    )
    updated = (await db.execute(statement)).scalar_one_or_none()
    if updated is not None:
        return updated
    current = (await db.execute(visible_revision)).scalar_one_or_none()
    if current is None:
        raise NotFound("没有找到该资源。")
    raise RevisionConflict("该记录已更新，请检查最新版本后再保存。", current_revision=current)
