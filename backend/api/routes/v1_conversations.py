"""Manual v1 conversations: global/space history and user-only messages.

V0.1 never calls a model here. The server assigns role and sequence, treats
`client_message_id` as the retry key, and returns the original row on replay
(ADR-005, ADR-013).
"""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import delete, func, select, tuple_, update

from backend.api.routes.web_auth import Db, WebAuth
from backend.api.write_conditions import expected_revision, revision_etag
from backend.contracts.v1 import (
    ConversationEntry,
    ConversationPageQuery,
    ConversationPatch,
    ConversationWrite,
    Data,
    MessageEntry,
    MessagePageQuery,
    MessageWrite,
    Page,
)
from backend.db.base import utcnow
from backend.db.models import GrowthSpace, V1Conversation, V1Message
from backend.services.errors import DomainError, InvalidInput, NotFound
from backend.services.memory_sources import detach
from backend.services.page_cursor import build_keyset_page, decode_cursor
from backend.services.versioned_writes import RevisionConflict, update_if_revision

router = APIRouter(prefix="/conversations")
Expected = Annotated[int, Depends(expected_revision)]


class ConversationArchived(DomainError):
    code = "CONVERSATION_ARCHIVED"
    http_status = 409


async def _read(db: Db, conversation_id: UUID, user_id: UUID) -> V1Conversation:
    conversation = await db.scalar(select(V1Conversation).where(
        V1Conversation.id == conversation_id, V1Conversation.user_id == user_id,
    ))
    if conversation is None:
        raise NotFound("没有找到该会话。")
    return conversation


@router.get("")
async def list_conversations(
    db: Db, context: WebAuth, page: Annotated[ConversationPageQuery, Query()],
) -> Data[Page[ConversationEntry]]:
    user_id = context.user.user_id
    scope = f"conversations:{user_id}:{page.scope}:{page.workspace_id}:{page.status}"
    query = select(V1Conversation).where(V1Conversation.user_id == user_id)
    if page.scope:
        query = query.where(V1Conversation.scope == page.scope)
    if page.workspace_id:
        query = query.where(V1Conversation.workspace_id == page.workspace_id)
    if page.status:
        query = query.where(V1Conversation.status == page.status)
    if page.cursor:
        try:
            created, conversation_id = decode_cursor(page.cursor, scope=scope)
            boundary = datetime.fromisoformat(created), UUID(conversation_id)
        except ValueError as exc:
            raise InvalidInput("会话分页游标无效。") from exc
        query = query.where(tuple_(V1Conversation.created_at, V1Conversation.id) < boundary)
    rows = await db.scalars(
        query.order_by(V1Conversation.created_at.desc(), V1Conversation.id.desc())
        .limit(page.limit + 1),
    )
    return Data(data=build_keyset_page(
        [ConversationEntry.model_validate(row) for row in rows], limit=page.limit, scope=scope,
        position_of=lambda entry: [entry.created_at.isoformat(), str(entry.id)],
    ))


@router.post("", status_code=201)
async def create_conversation(
    payload: ConversationWrite, response: Response, db: Db, context: WebAuth,
) -> Data[ConversationEntry]:
    user_id = context.user.user_id
    if payload.workspace_id is not None:
        owned = await db.scalar(select(GrowthSpace.id).where(
            GrowthSpace.id == payload.workspace_id, GrowthSpace.user_id == user_id,
        ))
        if owned is None:
            raise NotFound("没有找到该成长空间。")
    conversation = V1Conversation(
        user_id=user_id, scope=payload.scope, workspace_id=payload.workspace_id,
        title=payload.title or "新对话",
    )
    db.add(conversation)
    await db.flush()
    entry = ConversationEntry.model_validate(conversation)
    await db.commit()
    response.headers["ETag"] = revision_etag(entry.revision)
    return Data(data=entry)


@router.get("/{conversation_id}")
async def read_conversation(
    conversation_id: UUID, response: Response, db: Db, context: WebAuth,
) -> Data[ConversationEntry]:
    conversation = await _read(db, conversation_id, context.user.user_id)
    response.headers["ETag"] = revision_etag(conversation.revision)
    return Data(data=ConversationEntry.model_validate(conversation))


@router.patch("/{conversation_id}")
async def patch_conversation(
    conversation_id: UUID, payload: ConversationPatch, response: Response, db: Db,
    context: WebAuth, expected: Expected,
) -> Data[ConversationEntry]:
    user_id = context.user.user_id
    conversation = await _read(db, conversation_id, user_id)
    values = payload.model_dump(exclude_unset=True)
    if not values:
        response.headers["ETag"] = revision_etag(conversation.revision)
        return Data(data=ConversationEntry.model_validate(conversation))
    scope = V1Conversation.id == conversation_id, V1Conversation.user_id == user_id
    statement = update(V1Conversation).where(*scope).values(**values)
    revision = await update_if_revision(
        db, update=statement, visible_revision=select(V1Conversation.revision).where(*scope),
        revision=V1Conversation.revision, expected=expected,
    )
    await db.refresh(conversation)
    entry = ConversationEntry.model_validate(conversation)
    await db.commit()
    response.headers["ETag"] = revision_etag(revision)
    return Data(data=entry)


@router.delete("/{conversation_id}", status_code=204)
async def delete_conversation(
    conversation_id: UUID, db: Db, context: WebAuth, expected: Expected,
) -> Response:
    user_id = context.user.user_id
    conversation = await _read(db, conversation_id, user_id)
    if conversation.revision != expected:
        raise RevisionConflict("该会话已更新，请核对后再删除。", current_revision=conversation.revision)
    message_ids = list((await db.scalars(
        select(V1Message.id).where(V1Message.conversation_id == conversation_id),
    )).all())
    await detach(db, user_id, "message", message_ids)
    removed = await db.scalar(delete(V1Conversation).where(
        V1Conversation.id == conversation_id, V1Conversation.user_id == user_id,
        V1Conversation.revision == expected,
    ).returning(V1Conversation.id))
    if removed is None:
        current = await _read(db, conversation_id, user_id)
        raise RevisionConflict("该会话已更新，请核对后再删除。", current_revision=current.revision)
    await db.commit()
    return Response(status_code=204)


@router.get("/{conversation_id}/messages")
async def list_messages(
    conversation_id: UUID, db: Db, context: WebAuth,
    page: Annotated[MessagePageQuery, Query()],
) -> Data[Page[MessageEntry]]:
    user_id = context.user.user_id
    await _read(db, conversation_id, user_id)
    after = 0
    if page.cursor:
        try:
            after = int(page.cursor)
            if after < 0:
                raise ValueError
        except ValueError as exc:
            raise InvalidInput("消息分页游标无效。") from exc
    rows = list((await db.scalars(
        select(V1Message).where(
            V1Message.conversation_id == conversation_id,
            V1Message.user_id == user_id,
            V1Message.sequence > after,
        ).order_by(V1Message.sequence).limit(page.limit + 1),
    )).all())
    more = len(rows) > page.limit
    items = rows[:page.limit]
    return Data(data=Page[MessageEntry](
        items=[MessageEntry.model_validate(row) for row in items],
        next_cursor=str(items[-1].sequence) if more and items else None,
    ))


@router.post("/{conversation_id}/messages", status_code=201)
async def create_message(
    conversation_id: UUID, payload: MessageWrite, response: Response, db: Db,
    context: WebAuth,
) -> Data[MessageEntry]:
    user_id = context.user.user_id
    conversation = await db.scalar(select(V1Conversation).where(
        V1Conversation.id == conversation_id, V1Conversation.user_id == user_id,
    ).with_for_update())
    if conversation is None:
        raise NotFound("没有找到该会话。")
    if conversation.status == "archived":
        raise ConversationArchived("会话已归档，请先恢复再继续记录。")
    existing = await db.scalar(select(V1Message).where(
        V1Message.conversation_id == conversation_id,
        V1Message.client_message_id == payload.client_message_id,
    ))
    if existing is not None:
        response.status_code = 200
        return Data(data=MessageEntry.model_validate(existing))
    sequence = (await db.scalar(
        select(func.max(V1Message.sequence)).where(
            V1Message.conversation_id == conversation_id,
        ),
    ) or 0) + 1
    now = utcnow()
    message = V1Message(
        conversation_id=conversation_id, user_id=user_id, role="user",
        content=payload.content, sequence=sequence,
        client_message_id=payload.client_message_id, created_at=now,
    )
    db.add(message)
    conversation.last_message_at = now
    conversation.revision += 1
    await db.flush()
    entry = MessageEntry.model_validate(message)
    await db.commit()
    response.headers["ETag"] = revision_etag(conversation.revision)
    return Data(data=entry)
