"""Atomic library saves. Only explicitly shared notes write through to growth space."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from backend.api.routes.web_auth import Db, WebAuth
from backend.api.write_conditions import expected_revision, revision_etag
from backend.contracts.knowledge import Library
from backend.contracts.v1 import Data
from backend.db.models import CanvasContent, CanvasNode, KnowledgeLibrary
from backend.services.errors import InvalidInput
from backend.services.versioned_writes import RevisionConflict, update_if_revision

router = APIRouter(prefix="/knowledge")


async def sync_sources(db, user_id, state: Library, *, writing=False):
    sources = [b for b in state.blocks if b.source and b.source.shared]
    if not sources:
        return
    rows = await db.execute(
        select(CanvasContent, CanvasNode.id, CanvasNode.canvas_id)
        .join(CanvasNode, CanvasNode.content_id == CanvasContent.id)
        .where(CanvasContent.user_id == user_id, CanvasNode.node_type == "text",
               CanvasNode.id.in_([b.source.node for b in sources]))
    )
    available = {node: (content, canvas) for content, node, canvas in rows}
    for block in sources:
        src = block.source
        match = available.get(src.node)
        if not match or match[0].id != src.content:
            if writing:
                raise InvalidInput("来源已不可用，请重新加载并保留独立副本。")
            src.shared = False
            continue
        content, src.canvas = match
        if not writing:
            block.text, src.version = content.markdown, content.revision
        elif src.version != content.revision:
            raise RevisionConflict("成长空间的原文已更新，请先备份草稿并重新加载。")
        elif block.text != content.markdown:
            scope = CanvasContent.id == src.content, CanvasContent.user_id == user_id
            src.version = await update_if_revision(
                db, update=update(CanvasContent).where(*scope).values(markdown=block.text),
                visible_revision=select(CanvasContent.revision).where(*scope),
                revision=CanvasContent.revision, expected=src.version,
            )


@router.get("", response_model_exclude_unset=True)
async def read_library(db: Db, context: WebAuth, response: Response) -> Data[Library | None]:
    owner = context.user.user_id
    library = await db.get(KnowledgeLibrary, owner)
    response.headers["ETag"] = revision_etag(library.revision if library else 0)
    state = Library.model_validate(library.state) if library else None
    if state:
        await sync_sources(db, owner, state)
    return Data(data=state)


@router.put("")
async def save_library(
    payload: Library, response: Response, db: Db, context: WebAuth,
    expected: Annotated[int, Depends(expected_revision)],
) -> Data[dict[str, int]]:
    owner = context.user.user_id
    try:
        payload.validate_spaces()
    except ValueError:
        existing = await db.get(KnowledgeLibrary, owner)
        try:
            payload.validate_spaces(Library.model_validate(existing.state) if existing else None)
        except ValueError as error:
            raise InvalidInput(str(error)) from error
    await sync_sources(db, owner, payload, writing=True)
    state = payload.model_dump(mode="json", exclude_unset=True)
    if expected == 0:
        db.add(KnowledgeLibrary(user_id=owner, revision=1, state=state))
    else:
        scope = KnowledgeLibrary.user_id == owner
        await update_if_revision(
            db, update=update(KnowledgeLibrary).where(scope).values(state=state),
            visible_revision=select(KnowledgeLibrary.revision).where(scope),
            revision=KnowledgeLibrary.revision, expected=expected,
        )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise RevisionConflict("知识库已在其他窗口创建，请重新加载。") from exc
    response.headers["ETag"] = revision_etag(expected + 1)
    return Data(data={b.id: b.source.version for b in payload.blocks if b.source and b.source.shared})
