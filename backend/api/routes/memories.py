"""User-maintained memories and their polymorphic source links (ADR-013)."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import delete, func, select, tuple_, update
from sqlalchemy.exc import IntegrityError

from backend.api.routes.web_auth import Db, WebAuth
from backend.api.write_conditions import expected_revision, revision_etag
from backend.contracts.v1 import (
    Data,
    MemoryDetail,
    MemoryEntry,
    MemoryPageQuery,
    MemoryPatch,
    MemorySourceEntry,
    MemorySourceOption,
    MemorySourceOptionsQuery,
    MemorySourceWrite,
    MemoryWrite,
    Page,
)
from backend.db.base import utcnow
from backend.db.models import (
    Canvas,
    CanvasContent,
    CanvasNode,
    Diary,
    GrowthSpace,
    Memory,
    MemorySource,
    PersonalPlan,
    V1Message,
)
from backend.services.errors import DomainError, InvalidInput, NotFound
from backend.services.page_cursor import build_keyset_page, decode_cursor
from backend.services.versioned_writes import RevisionConflict, update_if_revision

router = APIRouter(prefix="/memories")
options_router = APIRouter(prefix="/memory-source-options")
Expected = Annotated[int, Depends(expected_revision)]

_CONTENT_FIELDS = {
    "category", "title", "content", "epistemic_type", "importance",
    "confidence", "valid_from", "valid_until",
}


class MemorySourceExists(DomainError):
    code = "MEMORY_SOURCE_EXISTS"
    http_status = 409


async def _read(db: Db, memory_id: UUID, user_id: UUID) -> Memory:
    memory = await db.scalar(select(Memory).where(
        Memory.id == memory_id, Memory.user_id == user_id,
    ))
    if memory is None:
        raise NotFound("没有找到该记忆。")
    return memory


async def _describe_sources(
    db: Db, user_id: UUID, sources: list[MemorySource],
) -> list[MemorySourceEntry]:
    """Resolve a display label/locator per link without granting extra access.

    Only rows owned by `user_id` are looked up. A dangling `source_id` renders
    as `available=false`; the link and the memory body are intentionally kept.
    """
    by_type: dict[str, set[UUID]] = {}
    for source in sources:
        if source.source_id is not None:
            by_type.setdefault(source.source_type, set()).add(source.source_id)
    resolved: dict[tuple[str, UUID], tuple[str, str | None]] = {}

    if ids := by_type.get("diary"):
        rows = await db.execute(select(Diary.id, Diary.title, Diary.diary_date).where(
            Diary.user_id == user_id, Diary.id.in_(ids),
        ))
        for diary_id, title, diary_date in rows:
            resolved[("diary", diary_id)] = (f"{title} · {diary_date}", f"/workspace/journal?diary={diary_id}")
    if ids := by_type.get("plan"):
        rows = await db.execute(select(PersonalPlan.id, PersonalPlan.title).where(
            PersonalPlan.user_id == user_id, PersonalPlan.id.in_(ids),
        ))
        for plan_id, title in rows:
            resolved[("plan", plan_id)] = (title, f"/workspace/plans/{plan_id}")
    if ids := by_type.get("workspace"):
        rows = await db.execute(select(GrowthSpace.id, GrowthSpace.name, Canvas.id)
          .join(Canvas, Canvas.workspace_id == GrowthSpace.id).where(
            Canvas.is_root.is_(True),
            GrowthSpace.user_id == user_id, GrowthSpace.id.in_(ids),
        ))
        for space_id, name, canvas_id in rows:
            resolved[("workspace", space_id)] = (name, f"/workspace/spaces/{canvas_id}")
    if ids := by_type.get("content"):
        rows = await db.execute(
            select(CanvasContent.id, CanvasNode.title, CanvasNode.canvas_id, CanvasNode.id)
            .join(CanvasNode, CanvasNode.content_id == CanvasContent.id)
            .where(CanvasContent.user_id == user_id, CanvasContent.id.in_(ids)),
        )
        for content_id, title, canvas_id, node_id in rows:
            resolved.setdefault(
                ("content", content_id),
                (title or "画布内容", f"/workspace/spaces/{canvas_id}?node={node_id}"),
            )
    if ids := by_type.get("message"):
        rows = await db.execute(select(V1Message.id, V1Message.content, V1Message.conversation_id, V1Message.sequence).where(
            V1Message.user_id == user_id, V1Message.id.in_(ids),
        ))
        for message_id, content, conversation_id, sequence in rows:
            excerpt = content if len(content) <= 40 else f"{content[:40]}…"
            resolved[("message", message_id)] = (
                excerpt, f"/workspace/conversations?conversation={conversation_id}&sequence={sequence}#message-{message_id}",
            )

    entries: list[MemorySourceEntry] = []
    for source in sources:
        if source.source_type == "manual":
            label, locator, available = source.note or "手工记录", None, True
        else:
            found = resolved.get((source.source_type, source.source_id))
            label, locator, available = (
                (found[0], found[1], True) if found else ("来源已删除", None, False)
            )
        entries.append(MemorySourceEntry.model_validate(source).model_copy(update={
            "label": label, "locator": locator, "available": available,
        }))
    return entries


async def _assert_source_owned(db: Db, user_id: UUID, source: MemorySourceWrite) -> None:
    if source.source_type == "manual":
        return
    model = {
        "diary": Diary,
        "message": V1Message,
        "plan": PersonalPlan,
        "workspace": GrowthSpace,
        "content": CanvasContent,
    }[source.source_type]
    owned = await db.scalar(select(model.id).where(
        model.id == source.source_id, model.user_id == user_id,
    ))
    if owned is None:
        raise NotFound("没有找到该来源，或它不属于当前账户。")


async def _detail(db: Db, user_id: UUID, memory: Memory) -> MemoryDetail:
    sources = list((await db.scalars(select(MemorySource).where(
        MemorySource.memory_id == memory.id,
    ).order_by(MemorySource.created_at, MemorySource.id))).all())
    return MemoryDetail(
        memory=MemoryEntry.model_validate(memory),
        sources=await _describe_sources(db, user_id, sources),
    )


@router.get("")
async def list_memories(
    db: Db, context: WebAuth, page: Annotated[MemoryPageQuery, Query()],
) -> Data[Page[MemoryEntry]]:
    user_id = context.user.user_id
    scope = (
        f"memories:{user_id}:{page.category}:{page.status}:"
        f"{page.epistemic_type}:{page.q}"
    )
    query = select(Memory).where(Memory.user_id == user_id)
    if page.category:
        query = query.where(Memory.category == page.category)
    if page.status:
        query = query.where(Memory.status == page.status)
    if page.epistemic_type:
        query = query.where(Memory.epistemic_type == page.epistemic_type)
    if page.q and page.q.strip():
        term = f"%{page.q.strip()}%"
        query = query.where(Memory.title.ilike(term) | Memory.content.ilike(term))
    if page.cursor:
        try:
            created, memory_id = decode_cursor(page.cursor, scope=scope)
            boundary = datetime.fromisoformat(created), UUID(memory_id)
        except ValueError as exc:
            raise InvalidInput("记忆分页游标无效。") from exc
        query = query.where(tuple_(Memory.created_at, Memory.id) < boundary)
    rows = await db.scalars(
        query.order_by(Memory.created_at.desc(), Memory.id.desc()).limit(page.limit + 1),
    )
    return Data(data=build_keyset_page(
        [MemoryEntry.model_validate(row) for row in rows], limit=page.limit, scope=scope,
        position_of=lambda entry: [entry.created_at.isoformat(), str(entry.id)],
    ))


@router.post("", status_code=201)
async def create_memory(
    payload: MemoryWrite, response: Response, db: Db, context: WebAuth,
) -> Data[MemoryDetail]:
    user_id = context.user.user_id
    for source in payload.sources:
        await _assert_source_owned(db, user_id, source)
    values = payload.model_dump(exclude={"sources"})
    memory = Memory(user_id=user_id, **values, confirmed_at=utcnow())
    db.add(memory)
    await db.flush()
    for source in payload.sources:
        db.add(MemorySource(user_id=user_id, memory_id=memory.id, **source.model_dump()))
    await db.flush()
    detail = await _detail(db, user_id, memory)
    await db.commit()
    response.headers["ETag"] = revision_etag(memory.revision)
    return Data(data=detail)


@router.get("/{memory_id}")
async def read_memory(
    memory_id: UUID, response: Response, db: Db, context: WebAuth,
) -> Data[MemoryDetail]:
    user_id = context.user.user_id
    memory = await _read(db, memory_id, user_id)
    response.headers["ETag"] = revision_etag(memory.revision)
    return Data(data=await _detail(db, user_id, memory))


@router.patch("/{memory_id}")
async def patch_memory(
    memory_id: UUID, payload: MemoryPatch, response: Response, db: Db, context: WebAuth,
    expected: Expected,
) -> Data[MemoryEntry]:
    user_id = context.user.user_id
    memory = await _read(db, memory_id, user_id)
    values = payload.model_dump(exclude_unset=True)
    start = values.get("valid_from", memory.valid_from)
    end = values.get("valid_until", memory.valid_until)
    if start and end and start > end:
        raise InvalidInput("有效开始日期不能晚于结束日期。")
    if _CONTENT_FIELDS & values.keys():
        values["confirmed_at"] = utcnow()
    if not values:
        response.headers["ETag"] = revision_etag(memory.revision)
        return Data(data=MemoryEntry.model_validate(memory))
    scope = Memory.id == memory_id, Memory.user_id == user_id
    revision = await update_if_revision(
        db, update=update(Memory).where(*scope).values(**values),
        visible_revision=select(Memory.revision).where(*scope),
        revision=Memory.revision, expected=expected,
    )
    await db.refresh(memory)
    entry = MemoryEntry.model_validate(memory)
    await db.commit()
    response.headers["ETag"] = revision_etag(revision)
    return Data(data=entry)


@router.delete("/{memory_id}", status_code=204)
async def delete_memory(
    memory_id: UUID, db: Db, context: WebAuth, expected: Expected,
) -> Response:
    user_id = context.user.user_id
    memory = await _read(db, memory_id, user_id)
    if memory.revision != expected:
        raise RevisionConflict("该记忆已更新，请核对后再删除。", current_revision=memory.revision)
    removed = await db.scalar(delete(Memory).where(
        Memory.id == memory_id, Memory.user_id == user_id, Memory.revision == expected,
    ).returning(Memory.id))
    if removed is None:
        current = await _read(db, memory_id, user_id)
        raise RevisionConflict("该记忆已更新，请核对后再删除。", current_revision=current.revision)
    await db.commit()
    return Response(status_code=204)


@router.get("/{memory_id}/sources")
async def list_sources(
    memory_id: UUID, db: Db, context: WebAuth,
) -> Data[list[MemorySourceEntry]]:
    user_id = context.user.user_id
    memory = await _read(db, memory_id, user_id)
    return Data(data=(await _detail(db, user_id, memory)).sources)


@router.post("/{memory_id}/sources", status_code=201)
async def create_source(
    memory_id: UUID, payload: MemorySourceWrite, db: Db, context: WebAuth,
) -> Data[MemorySourceEntry]:
    user_id = context.user.user_id
    await _read(db, memory_id, user_id)
    await _assert_source_owned(db, user_id, payload)
    duplicate = await db.scalar(select(MemorySource.id).where(
        MemorySource.memory_id == memory_id,
        MemorySource.source_type == payload.source_type,
        MemorySource.source_id.is_(None) if payload.source_id is None
        else MemorySource.source_id == payload.source_id,
    ))
    if duplicate is not None:
        raise MemorySourceExists("该来源已经关联到这条记忆。")
    source = MemorySource(user_id=user_id, memory_id=memory_id, **payload.model_dump())
    db.add(source)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise MemorySourceExists("该来源已经关联到这条记忆。") from exc
    entry = (await _describe_sources(db, user_id, [source]))[0]
    await db.commit()
    return Data(data=entry)


@router.delete("/{memory_id}/sources/{source_id}", status_code=204)
async def delete_source(
    memory_id: UUID, source_id: UUID, db: Db, context: WebAuth,
) -> Response:
    user_id = context.user.user_id
    await _read(db, memory_id, user_id)
    source = await db.scalar(select(MemorySource).where(
        MemorySource.id == source_id,
        MemorySource.memory_id == memory_id,
        MemorySource.user_id == user_id,
    ))
    if source is None:
        raise NotFound("没有找到该来源关联。")
    await db.delete(source)
    await db.commit()
    return Response(status_code=204)


@options_router.get("")
async def source_options(
    db: Db, context: WebAuth, query: Annotated[MemorySourceOptionsQuery, Query()],
) -> Data[list[MemorySourceOption]]:
    """Owned resources that can be linked, for the source picker."""
    user_id = context.user.user_id
    limit = query.limit
    if query.source_type == "manual":
        return Data(data=[])
    if query.source_type == "diary":
        rows = await db.execute(select(Diary.id, Diary.title, Diary.diary_date).where(
            Diary.user_id == user_id,
        ).order_by(Diary.diary_date.desc(), Diary.id.desc()).limit(limit))
        return Data(data=[
            MemorySourceOption(id=diary_id, label=f"{title} · {diary_date}")
            for diary_id, title, diary_date in rows
        ])
    if query.source_type == "plan":
        rows = await db.execute(select(PersonalPlan.id, PersonalPlan.title).where(
            PersonalPlan.user_id == user_id,
        ).order_by(PersonalPlan.created_at.desc()).limit(limit))
        return Data(data=[MemorySourceOption(id=plan_id, label=title) for plan_id, title in rows])
    if query.source_type == "workspace":
        rows = await db.execute(select(GrowthSpace.id, GrowthSpace.name).where(
            GrowthSpace.user_id == user_id,
        ).order_by(GrowthSpace.created_at.desc()).limit(limit))
        return Data(data=[MemorySourceOption(id=space_id, label=name) for space_id, name in rows])
    if query.source_type == "content":
        rows = await db.execute(
            select(CanvasContent.id, func.min(CanvasNode.title)).join(
                CanvasNode, CanvasNode.content_id == CanvasContent.id,
            ).where(CanvasContent.user_id == user_id)
            .group_by(CanvasContent.id)
            .order_by(func.min(CanvasNode.created_at).desc())
            .limit(limit),
        )
        return Data(data=[
            MemorySourceOption(id=content_id, label=title or "画布内容")
            for content_id, title in rows
        ])
    rows = await db.execute(select(V1Message.id, V1Message.content).where(
        V1Message.user_id == user_id,
    ).order_by(V1Message.created_at.desc()).limit(limit))
    return Data(data=[
        MemorySourceOption(
            id=message_id,
            label=content if len(content) <= 40 else f"{content[:40]}…",
        )
        for message_id, content in rows
    ])
