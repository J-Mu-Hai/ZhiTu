from datetime import date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import delete, or_, select, tuple_, update

from backend.api.routes.web_auth import Db, WebAuth
from backend.api.write_conditions import expected_revision, idempotency_key, revision_etag
from backend.contracts.v1 import (
    Data,
    DiaryEntry,
    DiaryListItem,
    DiaryPageQuery,
    DiaryPatch,
    DiarySummary,
    DiaryWrite,
    Page,
    TagEntry,
)
from backend.db.models import Diary, DiaryTag, Tag
from backend.services.errors import InvalidInput, NotFound
from backend.services.memory_sources import detach
from backend.services.page_cursor import build_keyset_page, decode_cursor
from backend.services.versioned_writes import (
    CommandResult,
    RevisionConflict,
    run_idempotent_command,
    update_if_revision,
)

router = APIRouter(prefix="/diaries")


async def _read(db: Db, user_id: UUID, diary_id: UUID) -> Diary:
    diary = await db.scalar(select(Diary).where(Diary.id == diary_id, Diary.user_id == user_id))
    if diary is None:
        raise NotFound("没有找到该日记。")
    return diary


async def _tags_for(
    db: Db, diary_ids: list[UUID], user_id: UUID,
) -> dict[UUID, list[TagEntry]]:
    if not diary_ids:
        return {}
    rows = await db.execute(
        select(DiaryTag.diary_id, Tag)
        .join(Tag, Tag.id == DiaryTag.tag_id)
        .where(DiaryTag.diary_id.in_(diary_ids), Tag.user_id == user_id)
        .order_by(Tag.name, Tag.id),
    )
    grouped: dict[UUID, list[TagEntry]] = {}
    for diary_id, tag in rows:
        grouped.setdefault(diary_id, []).append(TagEntry.model_validate(tag))
    return grouped


async def _validate_tags(db: Db, user_id: UUID, tag_ids: list[UUID]) -> list[UUID]:
    unique = list(dict.fromkeys(tag_ids))
    if not unique:
        return []
    found = set((await db.scalars(
        select(Tag.id).where(Tag.user_id == user_id, Tag.id.in_(unique)),
    )).all())
    if found != set(unique):
        raise NotFound("没有找到标签。")
    return unique


async def _entry(db: Db, diary: Diary, user_id: UUID) -> DiaryEntry:
    tags = (await _tags_for(db, [diary.id], user_id)).get(diary.id, [])
    return DiaryEntry.model_validate(diary).model_copy(update={"tags": tags})


@router.get("")
async def list_diaries(
    db: Db, context: WebAuth, page: Annotated[DiaryPageQuery, Query()],
) -> Data[Page[DiaryListItem]]:
    user_id = context.user.user_id
    if page.date_from and page.date_to and page.date_to < page.date_from:
        raise InvalidInput("结束日期不能早于开始日期。")
    selected_tags = await _validate_tags(db, user_id, page.tag_ids or [])
    search = page.q.strip() if page.q else ""
    scope = (
        f"diaries:{user_id}:{page.date_from}:{page.date_to}:"
        f"{','.join(sorted(str(tag_id) for tag_id in selected_tags))}:{search}"
    )
    query = select(Diary).where(Diary.user_id == user_id)
    if page.date_from:
        query = query.where(Diary.diary_date >= page.date_from)
    if page.date_to:
        query = query.where(Diary.diary_date <= page.date_to)
    for tag_id in selected_tags:
        query = query.where(Diary.id.in_(
            select(DiaryTag.diary_id).where(DiaryTag.tag_id == tag_id),
        ))
    if search:
        pattern = f"%{search}%"
        query = query.where(or_(
            Diary.title.ilike(pattern),
            Diary.content.ilike(pattern),
            Diary.id.in_(
                select(DiaryTag.diary_id).join(Tag, Tag.id == DiaryTag.tag_id).where(
                    Tag.user_id == user_id, Tag.name.ilike(pattern),
                ),
            ),
        ))
    if page.cursor:
        try:
            day, created, diary_id = decode_cursor(page.cursor, scope=scope)
            boundary = date.fromisoformat(day), datetime.fromisoformat(created), UUID(diary_id)
        except ValueError as exc:
            raise InvalidInput("日记分页游标无效。") from exc
        query = query.where(tuple_(Diary.diary_date, Diary.created_at, Diary.id) < boundary)
    rows = list(await db.scalars(query.order_by(
        Diary.diary_date.desc(), Diary.created_at.desc(), Diary.id.desc(),
    ).limit(page.limit + 1)))
    tags_by_diary = await _tags_for(db, [row.id for row in rows], user_id)
    items = [
        DiaryListItem(
            **DiarySummary.model_validate(row).model_copy(
                update={"tags": tags_by_diary.get(row.id, [])},
            ).model_dump(),
            excerpt=row.content[:160],
        )
        for row in rows
    ]
    return Data(data=build_keyset_page(
        items, limit=page.limit, scope=scope,
        position_of=lambda entry: [entry.diary_date.isoformat(), entry.created_at.isoformat(), str(entry.id)],
    ))


@router.post("", status_code=201)
async def create_diary(
    payload: DiaryWrite, response: Response, db: Db, context: WebAuth,
    key: Annotated[str, Depends(idempotency_key)],
) -> Data[DiaryEntry]:
    user_id = context.user.user_id

    async def create() -> CommandResult:
        tag_ids = await _validate_tags(db, user_id, payload.tag_ids)
        diary = Diary(user_id=user_id, **payload.model_dump(exclude={"tag_ids"}))
        db.add(diary)
        await db.flush()
        for tag_id in tag_ids:
            db.add(DiaryTag(diary_id=diary.id, tag_id=tag_id))
        await db.flush()
        entry = await _entry(db, diary, user_id)
        return CommandResult(201, entry.model_dump(mode="json"), revision_etag(entry.revision))

    result = await run_idempotent_command(
        db, user_id=context.user.user_id, method="POST", target="/api/v1/diaries",
        key=key, payload=payload.model_dump(mode="json"), execute=create,
    )
    if result.etag:
        response.headers["ETag"] = result.etag
    return Data(data=DiaryEntry.model_validate(result.data))


@router.get("/{diary_id}")
async def read_diary(diary_id: UUID, response: Response, db: Db, context: WebAuth) -> Data[DiaryEntry]:
    diary = await _read(db, context.user.user_id, diary_id)
    entry = await _entry(db, diary, context.user.user_id)
    response.headers["ETag"] = revision_etag(entry.revision)
    return Data(data=entry)


@router.patch("/{diary_id}")
async def patch_diary(
    diary_id: UUID, payload: DiaryPatch, response: Response, db: Db, context: WebAuth,
    expected: Annotated[int, Depends(expected_revision)],
) -> Data[DiaryEntry]:
    user_id = context.user.user_id
    scope = Diary.id == diary_id, Diary.user_id == user_id
    values = payload.model_dump(exclude_unset=True)
    tag_ids = values.pop("tag_ids") if "tag_ids" in values else None
    if tag_ids is not None:
        tag_ids = await _validate_tags(db, user_id, tag_ids)
    statement = update(Diary).where(*scope)
    if values:
        statement = statement.values(**values)
    await update_if_revision(
        db, update=statement,
        visible_revision=select(Diary.revision).where(*scope), revision=Diary.revision,
        expected=expected,
    )
    if tag_ids is not None:
        await db.execute(delete(DiaryTag).where(DiaryTag.diary_id == diary_id))
        for tag_id in tag_ids:
            db.add(DiaryTag(diary_id=diary_id, tag_id=tag_id))
    await db.flush()
    entry = await _entry(db, await _read(db, user_id, diary_id), user_id)
    await db.commit()
    response.headers["ETag"] = revision_etag(entry.revision)
    return Data(data=entry)


@router.delete("/{diary_id}", status_code=204)
async def delete_diary(
    diary_id: UUID, db: Db, context: WebAuth, expected: Annotated[int, Depends(expected_revision)],
) -> Response:
    scope = Diary.id == diary_id, Diary.user_id == context.user.user_id
    removed = await db.scalar(
        delete(Diary).where(*scope, Diary.revision == expected).returning(Diary.id),
    )
    if removed is None:
        diary = await _read(db, context.user.user_id, diary_id)
        raise RevisionConflict("该日记已更新，请检查最新版本后再删除。", current_revision=diary.revision)
    # A memory that cites this diary keeps its body; only the pointer goes away.
    await detach(db, context.user.user_id, "diary", [diary_id])
    await db.commit()
    return Response(status_code=204)
