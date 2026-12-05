"""User-scoped diary tags and their usage counts."""

from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response
from sqlalchemy import delete, func, select, tuple_
from sqlalchemy.exc import IntegrityError

from backend.api.routes.web_auth import Db, WebAuth
from backend.contracts.v1 import Data, Page, TagEntry, TagListItem, TagPageQuery, TagWrite
from backend.db.models import DiaryTag, Tag
from backend.services.errors import DomainError, InvalidInput, NotFound
from backend.services.page_cursor import build_keyset_page, decode_cursor

router = APIRouter(prefix="/tags")


class TagExists(DomainError):
    code = "TAG_EXISTS"
    http_status = 409


def normalized(name: str) -> str:
    return name.strip().lower()


async def _read(db: Db, user_id: UUID, tag_id: UUID) -> Tag:
    tag = await db.scalar(select(Tag).where(Tag.id == tag_id, Tag.user_id == user_id))
    if tag is None:
        raise NotFound("没有找到该标签。")
    return tag


@router.get("")
async def list_tags(
    db: Db, context: WebAuth, page: Annotated[TagPageQuery, Query()],
) -> Data[Page[TagListItem]]:
    user_id = context.user.user_id
    search = page.q.strip() if page.q else ""
    scope = f"tags:{user_id}:{search}"
    query = (
        select(Tag, func.count(DiaryTag.diary_id))
        .outerjoin(DiaryTag, DiaryTag.tag_id == Tag.id)
        .where(Tag.user_id == user_id)
        .group_by(Tag.id)
        .order_by(Tag.name, Tag.id)
    )
    if search:
        query = query.where(Tag.name.ilike(f"%{search}%"))
    if page.cursor:
        try:
            name, tag_id = decode_cursor(page.cursor, scope=scope)
            boundary = name, UUID(tag_id)
        except ValueError as exc:
            raise InvalidInput("标签分页游标无效。") from exc
        query = query.where(tuple_(Tag.name, Tag.id) > boundary)
    rows = await db.execute(query.limit(page.limit + 1))
    items = [
        TagListItem(id=tag.id, name=tag.name, color=tag.color, diary_count=count)
        for tag, count in rows
    ]
    return Data(data=build_keyset_page(
        items, limit=page.limit, scope=scope,
        position_of=lambda tag: [tag.name, str(tag.id)],
    ))


@router.post("", status_code=201)
async def create_tag(payload: TagWrite, db: Db, context: WebAuth) -> Data[TagEntry]:
    user_id = context.user.user_id
    key = normalized(payload.name)
    duplicate = await db.scalar(
        select(Tag.id).where(Tag.user_id == user_id, Tag.normalized_name == key),
    )
    if duplicate is not None:
        raise TagExists("同名标签已存在。")
    tag = Tag(user_id=user_id, name=payload.name, normalized_name=key, color=payload.color)
    db.add(tag)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise TagExists("同名标签已存在。") from exc
    return Data(data=TagEntry.model_validate(tag))


@router.patch("/{tag_id}")
async def update_tag(
    tag_id: UUID, payload: TagWrite, db: Db, context: WebAuth,
) -> Data[TagEntry]:
    user_id = context.user.user_id
    tag = await _read(db, user_id, tag_id)
    key = normalized(payload.name)
    if key != tag.normalized_name:
        duplicate = await db.scalar(
            select(Tag.id).where(Tag.user_id == user_id, Tag.normalized_name == key),
        )
        if duplicate is not None:
            raise TagExists("同名标签已存在。")
    tag.name = payload.name
    tag.normalized_name = key
    tag.color = payload.color
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise TagExists("同名标签已存在。") from exc
    return Data(data=TagEntry.model_validate(tag))


@router.delete("/{tag_id}", status_code=204)
async def delete_tag(tag_id: UUID, db: Db, context: WebAuth) -> Response:
    tag = await _read(db, context.user.user_id, tag_id)
    await db.execute(delete(DiaryTag).where(DiaryTag.tag_id == tag.id))
    await db.delete(tag)
    await db.commit()
    return Response(status_code=204)
