"""Run the same persistence races on SQLite and an opt-in isolated PostgreSQL schema."""

import asyncio
import os
from uuid import uuid4

import pytest
from sqlalchemy import func, select, update
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.schema import CreateSchema, DropSchema

from backend.api.write_conditions import PreconditionRequired, expected_revision, revision_etag
from backend.db.base import Base
from backend.db.models import IdempotencyRecord, User, Workspace
from backend.db.session import SessionLocal
from backend.services.errors import InvalidInput, NotFound
from backend.services.page_cursor import build_keyset_page, decode_cursor, encode_cursor
from backend.services.versioned_writes import (
    CommandResult,
    IdempotencyConflict,
    RevisionConflict,
    run_idempotent_command,
    update_if_revision,
)


@pytest.fixture(params=["sqlite", "postgresql"])
async def write_sessions(request):
    if request.param == "sqlite":
        yield SessionLocal
        return
    test_url = os.getenv("ZHITU_TEST_POSTGRES_URL")
    if not test_url:
        pytest.skip("ZHITU_TEST_POSTGRES_URL is required for the PostgreSQL race tests")
    url = make_url(test_url)
    if url.drivername != "postgresql+asyncpg" or not url.database:
        pytest.fail("Use an explicit postgresql+asyncpg URL for a dedicated test database")
    namespace = f"zhitu_test_{uuid4().hex}"
    engine = create_async_engine(url, execution_options={"schema_translate_map": {None: namespace}})
    created = False
    try:
        async with engine.begin() as conn:
            await conn.execute(CreateSchema(namespace))
            await conn.run_sync(Base.metadata.create_all, tables=[
                User.__table__, Workspace.__table__, IdempotencyRecord.__table__,
            ])
        created = True
        yield async_sessionmaker(engine, expire_on_commit=False)
    finally:
        if created:
            async with engine.begin() as conn:
                await conn.execute(DropSchema(namespace, cascade=True, if_exists=True))
        await engine.dispose()


async def seed(sessions):
    async with sessions() as db:
        owner = User(email="write-owner@example.com", display_name="Owner", password_hash="unused")
        other = User(email="write-other@example.com", display_name="Other", password_hash="unused")
        db.add_all([owner, other])
        await db.flush()
        workspace = Workspace(owner_id=owner.id, title="Initial")
        db.add(workspace)
        await db.commit()
        return owner.id, other.id, workspace.id


async def test_two_connections_cannot_overwrite_same_revision(write_sessions):
    owner, other, workspace_id = await seed(write_sessions)
    revision = Workspace.current_revision_version

    async def change(user_id, title):
        async with write_sessions() as db:
            where = (Workspace.id == workspace_id, Workspace.owner_id == user_id)
            try:
                result = await update_if_revision(
                    db, update=update(Workspace).where(*where).values(title=title),
                    visible_revision=select(revision).where(*where), revision=revision, expected=1,
                )
                await db.commit()
                return result
            except RevisionConflict as conflict:
                return conflict.details["current_revision"], conflict.http_status

    with pytest.raises(NotFound):
        await change(other, "Foreign write")
    outcomes = await asyncio.gather(change(owner, "A"), change(owner, "B"))
    assert outcomes.count(2) == 1
    assert outcomes.count((2, 412)) == 1
    async with write_sessions() as db:
        workspace = await db.get(Workspace, workspace_id)
        assert workspace.current_revision_version == 2
        assert workspace.title in {"A", "B"}


async def test_two_connections_replay_one_outcome_and_reject_different_payload(write_sessions):
    owner, other, _ = await seed(write_sessions)

    async def create(user, target, title):
        async with write_sessions() as db:
            async def write():
                workspace = Workspace(owner_id=user, title=title)
                db.add(workspace)
                await db.flush()
                return CommandResult(201, {"id": str(workspace.id)}, etag='"1"')

            return await run_idempotent_command(
                db, user_id=user, method="POST", target=target, key="same",
                payload={"title": title}, execute=write,
            )

    one, two = await asyncio.gather(
        create(owner, "/workspaces", "Same"), create(owner, "/workspaces", "Same"),
    )
    assert one == two
    with pytest.raises(IdempotencyConflict):
        await create(owner, "/workspaces", "Different")
    assert await create(other, "/workspaces", "Same") != one
    assert await create(owner, "/workspaces/other", "Same") != one
    async with write_sessions() as db:
        assert await db.scalar(select(func.count()).select_from(Workspace)) == 4


async def test_failed_command_rolls_back_writes_and_allows_retry(write_sessions):
    owner, _, _ = await seed(write_sessions)

    async def create(*, fail):
        async with write_sessions() as db:
            async def write():
                workspace = Workspace(owner_id=owner, title="Retry")
                db.add(workspace)
                await db.flush()
                if fail:
                    raise RuntimeError("simulated failure after a database write")
                return CommandResult(201, {"id": str(workspace.id)})

            return await run_idempotent_command(
                db, user_id=owner, method="POST", target="/workspaces", key="retry",
                payload={"title": "Retry"}, execute=write,
            )

    with pytest.raises(RuntimeError, match="simulated failure"):
        await create(fail=True)
    async with write_sessions() as db:
        assert await db.scalar(select(func.count()).select_from(Workspace)) == 1
        assert await db.scalar(select(func.count()).select_from(IdempotencyRecord)) == 0
    assert (await create(fail=False)).status_code == 201


def test_revision_and_cursor_contract():
    with pytest.raises(PreconditionRequired):
        expected_revision()
    with pytest.raises(InvalidInput):
        expected_revision('*')
    with pytest.raises(InvalidInput):
        expected_revision('"012"')
    assert expected_revision(revision_etag(12)) == 12
    cursor = encode_cursor(scope="owner:active", position=["2026-12-03", "plan-01"])
    assert decode_cursor(cursor, scope="owner:active") == ["2026-12-03", "plan-01"]
    with pytest.raises(InvalidInput):
        decode_cursor(cursor, scope="owner:archived")
    with pytest.raises(InvalidInput):
        decode_cursor(f"A{cursor[1:]}" if cursor[0] != "A" else f"B{cursor[1:]}", scope="owner:active")


def test_keyset_pages_keep_a_unique_id_boundary_for_equal_dates():
    rows = [("2026-12-03", "p1"), ("2026-12-03", "p2"), ("2026-12-04", "p3")]
    first = build_keyset_page(rows, limit=2, scope="owner", position_of=list)
    assert first.items == rows[:2]
    assert first.next_cursor is not None
    boundary = tuple(decode_cursor(first.next_cursor, scope="owner"))
    second = build_keyset_page(
        [row for row in rows if row > boundary], limit=2, scope="owner", position_of=list,
    )
    assert second.items == rows[2:]
    assert second.next_cursor is None
