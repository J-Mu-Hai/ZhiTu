from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import and_, delete, func, or_, select, tuple_, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import aliased

from backend.api.routes.web_auth import Db, WebAuth
from backend.api.write_conditions import expected_revision, idempotency_key, revision_etag
from backend.contracts.v1 import (
    CanvasDeleteWrite,
    CanvasEntry,
    CanvasNodeOption,
    CanvasNodePatch,
    Data,
    EdgeEntry,
    EdgePatch,
    EdgeWrite,
    GroupWrite,
    LayoutWrite,
    MarkdownWrite,
    MoveResult,
    MoveWrite,
    Page,
    SpaceEntry,
    SpacePageQuery,
    SpacePatch,
    SpaceWrite,
    TextNodeEntry,
    TextNodeWrite,
)
from backend.db.models import (
    Asset,
    Canvas,
    CanvasContent,
    CanvasEdge,
    CanvasNode,
    GrowthSpace,
    PersonalPlan,
    V1Conversation,
    V1Message,
)
from backend.services.errors import DomainError, InvalidInput, NotFound
from backend.services.memory_sources import detach
from backend.services.page_cursor import build_keyset_page, decode_cursor
from backend.services.versioned_writes import (
    CommandResult,
    RevisionConflict,
    run_idempotent_command,
    update_if_revision,
)

router = APIRouter()
Key = Annotated[str, Depends(idempotency_key)]
Expected = Annotated[int, Depends(expected_revision)]


class EdgeExists(DomainError):
    code = "EDGE_EXISTS"
    http_status = 409


class WorkspaceNotEmpty(DomainError):
    code = "WORKSPACE_NOT_EMPTY"
    http_status = 409


class SubspaceNotEmpty(DomainError):
    code = "SUBSPACE_NOT_EMPTY"
    http_status = 409


def _space(space: GrowthSpace, canvas_id: UUID) -> SpaceEntry:
    return SpaceEntry(
        id=space.id, name=space.name, description=space.description, root_canvas_id=canvas_id,
        revision=space.revision, status="archived" if space.archived_at else "active",
        archived_at=space.archived_at, created_at=space.created_at, updated_at=space.updated_at,
    )


async def _read_space(db: Db, user_id: UUID, space_id: UUID) -> GrowthSpace:
    space = await db.scalar(
        select(GrowthSpace).where(GrowthSpace.id == space_id, GrowthSpace.user_id == user_id),
    )
    if space is None:
        raise NotFound("没有找到该成长空间。")
    return space


async def _root_canvas_id(db: Db, space_id: UUID) -> UUID:
    canvas_id = await db.scalar(
        select(Canvas.id).where(Canvas.workspace_id == space_id, Canvas.is_root.is_(True)),
    )
    if canvas_id is None:
        raise NotFound("没有找到该空间的根画布。")
    return canvas_id


def _canvas_scope(canvas_id: UUID, user_id: UUID):
    return Canvas.id == canvas_id, Canvas.workspace_id.in_(
        select(GrowthSpace.id).where(GrowthSpace.user_id == user_id),
    )


@router.get("/workspaces")
async def workspaces(
    db: Db, context: WebAuth, page: Annotated[SpacePageQuery, Query()],
) -> Data[Page[SpaceEntry]]:
    user_id = context.user.user_id
    scope = f"spaces:{user_id}:{page.status}"
    query = (
        select(GrowthSpace, Canvas.id).join(Canvas, Canvas.workspace_id == GrowthSpace.id)
        .where(GrowthSpace.user_id == user_id, Canvas.is_root.is_(True))
    )
    if page.status == "active":
        query = query.where(GrowthSpace.archived_at.is_(None))
    elif page.status == "archived":
        query = query.where(GrowthSpace.archived_at.is_not(None))
    if page.cursor:
        try:
            created, space_id = decode_cursor(page.cursor, scope=scope)
            boundary = datetime.fromisoformat(created), UUID(space_id)
        except ValueError as exc:
            raise InvalidInput("空间分页游标无效。") from exc
        query = query.where(tuple_(GrowthSpace.created_at, GrowthSpace.id) < boundary)
    rows = await db.execute(query.order_by(GrowthSpace.created_at.desc(), GrowthSpace.id.desc()).limit(page.limit + 1))
    return Data(data=build_keyset_page(
        [_space(space, canvas_id) for space, canvas_id in rows], limit=page.limit, scope=scope,
        position_of=lambda item: [item.created_at.isoformat(), str(item.id)],
    ))


@router.post("/workspaces", status_code=201)
async def create_space(payload: SpaceWrite, response: Response, db: Db, context: WebAuth, key: Key) -> Data[SpaceEntry]:
    user_id = context.user.user_id

    async def create() -> CommandResult:
        space = GrowthSpace(user_id=user_id, **payload.model_dump())
        db.add(space)
        await db.flush()
        canvas = Canvas(workspace_id=space.id, is_root=True)
        db.add(canvas)
        await db.flush()
        return CommandResult(201, _space(space, canvas.id).model_dump(mode="json"), revision_etag(space.revision))

    result = await run_idempotent_command(
        db, user_id=user_id, method="POST", target="/api/v1/workspaces", key=key,
        payload=payload.model_dump(mode="json"), execute=create,
    )
    if result.etag:
        response.headers["ETag"] = result.etag
    return Data(data=SpaceEntry.model_validate(result.data))


@router.get("/workspaces/{space_id}")
async def read_space(
    space_id: UUID, response: Response, db: Db, context: WebAuth,
) -> Data[SpaceEntry]:
    space = await _read_space(db, context.user.user_id, space_id)
    entry = _space(space, await _root_canvas_id(db, space_id))
    response.headers["ETag"] = revision_etag(entry.revision)
    return Data(data=entry)


@router.patch("/workspaces/{space_id}")
async def update_space(
    space_id: UUID, payload: SpacePatch, response: Response, db: Db, context: WebAuth,
    expected: Expected,
) -> Data[SpaceEntry]:
    user_id = context.user.user_id
    space = await _read_space(db, user_id, space_id)
    values = payload.model_dump(exclude_unset=True)
    status = values.pop("status", None)
    if status == "archived" and space.archived_at is None:
        values["archived_at"] = datetime.now(UTC)
    elif status == "active":
        values["archived_at"] = None
    scope = GrowthSpace.id == space_id, GrowthSpace.user_id == user_id
    statement = update(GrowthSpace).where(*scope)
    if values:
        statement = statement.values(**values)
    await update_if_revision(
        db, update=statement, visible_revision=select(GrowthSpace.revision).where(*scope),
        revision=GrowthSpace.revision, expected=expected,
    )
    await db.refresh(space)
    entry = _space(space, await _root_canvas_id(db, space_id))
    await db.commit()
    response.headers["ETag"] = revision_etag(entry.revision)
    return Data(data=entry)


@router.delete("/workspaces/{space_id}", status_code=204)
async def delete_space(
    space_id: UUID, db: Db, context: WebAuth, expected: Expected,
) -> Response:
    user_id = context.user.user_id
    space = await _read_space(db, user_id, space_id)
    if space.revision != expected:
        raise RevisionConflict("该空间已更新，请检查最新版本后再删除。", current_revision=space.revision)
    node = await db.scalar(
        select(CanvasNode.id).join(Canvas, Canvas.id == CanvasNode.canvas_id).where(
            Canvas.workspace_id == space_id,
        ).limit(1),
    )
    plan = await db.scalar(
        select(PersonalPlan.id).where(
            PersonalPlan.workspace_id == space_id, PersonalPlan.user_id == user_id,
        ).limit(1),
    )
    if node is not None or plan is not None:
        raise WorkspaceNotEmpty("空间里仍有节点或计划，请先归档而不是删除。")
    # Space conversations cascade with the space; drop the memory pointers to
    # those messages and to the space itself before the rows disappear.
    message_ids = list((await db.scalars(
        select(V1Message.id).join(
            V1Conversation, V1Conversation.id == V1Message.conversation_id,
        ).where(V1Conversation.workspace_id == space_id),
    )).all())
    await detach(db, user_id, "message", message_ids)
    await detach(db, user_id, "workspace", [space_id])
    removed = await db.scalar(delete(GrowthSpace).where(
        GrowthSpace.id == space_id, GrowthSpace.user_id == user_id,
        GrowthSpace.revision == expected,
    ).returning(GrowthSpace.id))
    if removed is None:
        current = await _read_space(db, user_id, space_id)
        raise RevisionConflict("该空间已更新，请检查最新版本后再删除。", current_revision=current.revision)
    await db.commit()
    return Response(status_code=204)


async def _is_canvas_descendant(db: Db, ancestor_id: UUID, canvas_id: UUID) -> bool:
    current: UUID | None = canvas_id
    seen: set[UUID] = set()
    while current is not None and current not in seen:
        if current == ancestor_id:
            return True
        seen.add(current)
        parent_node = await db.scalar(
            select(Canvas.parent_node_id).where(Canvas.id == current),
        )
        if parent_node is None:
            return False
        current = await db.scalar(
            select(CanvasNode.canvas_id).where(CanvasNode.id == parent_node),
        )
    return False


@router.post("/canvases/{canvas_id}/move-nodes")
async def move_nodes(
    canvas_id: UUID, payload: MoveWrite, response: Response, db: Db, context: WebAuth,
    expected: Expected,
) -> Data[MoveResult]:
    user_id = context.user.user_id
    source = await db.scalar(select(Canvas).where(*_canvas_scope(canvas_id, user_id)))
    if source is None:
        raise NotFound("没有找到源画布。")
    if payload.target_canvas_id == canvas_id:
        raise InvalidInput("目标画布不能是当前画布。")
    target = await db.scalar(select(Canvas).where(*_canvas_scope(payload.target_canvas_id, user_id)))
    if target is None:
        raise NotFound("没有找到目标画布。")
    target_id = target.id
    if target.workspace_id != source.workspace_id:
        raise InvalidInput("只能在同一个成长空间内移动节点。")
    node_ids = [position.node_id for position in payload.positions]
    if len(node_ids) != len(set(node_ids)):
        raise InvalidInput("同一节点不能重复移动。")
    nodes = list((await db.scalars(
        select(CanvasNode).where(CanvasNode.canvas_id == canvas_id, CanvasNode.id.in_(node_ids)),
    )).all())
    if len(nodes) != len(node_ids):
        raise NotFound("没有找到要移动的节点。")
    for node in nodes:
        if node.node_type != "subspace":
            continue
        child_id = await db.scalar(select(Canvas.id).where(Canvas.parent_node_id == node.id))
        if child_id is not None and await _is_canvas_descendant(db, child_id, target.id):
            raise InvalidInput("不能把子空间移进它自己的后代画布。")

    await update_if_revision(
        db, update=update(Canvas).where(*_canvas_scope(canvas_id, user_id)),
        visible_revision=select(Canvas.revision).where(*_canvas_scope(canvas_id, user_id)),
        revision=Canvas.revision, expected=expected,
    )
    await db.execute(update(Canvas).where(Canvas.id == target.id).values(
        revision=Canvas.revision + 1,
    ))
    positions = {position.node_id: position for position in payload.positions}
    for node in nodes:
        node.canvas_id = target.id
        node.x = positions[node.id].x
        node.y = positions[node.id].y
    await db.flush()
    db.expire_all()
    source_entry = await _read_canvas(db, canvas_id, user_id)
    target_entry = await _read_canvas(db, target_id, user_id)
    await db.commit()
    response.headers["ETag"] = revision_etag(source_entry.revision)
    return Data(data=MoveResult(source=source_entry, target=target_entry))


async def _read_canvas(db: Db, canvas_id: UUID, user_id: UUID) -> CanvasEntry:
    canvas = await db.scalar(select(Canvas).where(*_canvas_scope(canvas_id, user_id)))
    if canvas is None:
        raise NotFound("没有找到该画布。")
    rows = await db.execute(
        select(CanvasNode, CanvasContent, Asset).join(CanvasContent, CanvasContent.id == CanvasNode.content_id)
        .outerjoin(Asset, and_(Asset.id == CanvasContent.asset_id, Asset.user_id == user_id))
        .where(CanvasNode.canvas_id == canvas.id, CanvasContent.user_id == user_id)
        .order_by(CanvasNode.created_at, CanvasNode.id),
    )
    pairs = list(rows)
    parent_canvas_id = None
    if canvas.parent_node_id:
        parent_canvas_id = await db.scalar(
            select(CanvasNode.canvas_id).where(CanvasNode.id == canvas.parent_node_id),
        )
    node_ids = [node.id for node, _, _ in pairs]
    edges: list[CanvasEdge] = []
    edge_entries: list[EdgeEntry] = []
    if node_ids:
        edges = list((await db.scalars(
            select(CanvasEdge).where(
                CanvasEdge.workspace_id == canvas.workspace_id,
                or_(
                    CanvasEdge.source_node_id.in_(node_ids),
                    CanvasEdge.target_node_id.in_(node_ids),
                ),
            ).order_by(CanvasEdge.created_at, CanvasEdge.id),
        )).all())
        endpoint_ids = {edge.source_node_id for edge in edges} | {
            edge.target_node_id for edge in edges
        }
        endpoint_rows = await db.execute(
            select(CanvasNode.id, CanvasNode.title, CanvasNode.canvas_id).where(
                CanvasNode.id.in_(endpoint_ids),
            ),
        )
        endpoints = {node_id: (title, canvas_id) for node_id, title, canvas_id in endpoint_rows}
        edge_entries = [
            EdgeEntry.model_validate(edge).model_copy(update={
                "source_node_title": endpoints.get(edge.source_node_id, (None, None))[0],
                "target_node_title": endpoints.get(edge.target_node_id, (None, None))[0],
                "source_canvas_id": endpoints.get(edge.source_node_id, (None, None))[1],
                "target_canvas_id": endpoints.get(edge.target_node_id, (None, None))[1],
            })
            for edge in edges
        ]
    subspace_ids = [node.id for node, _, _ in pairs if node.node_type == "subspace"]
    child_canvases: dict[UUID, UUID] = {}
    if subspace_ids:
        child_rows = await db.execute(
            select(Canvas.parent_node_id, Canvas.id).where(Canvas.parent_node_id.in_(subspace_ids)),
        )
        child_canvases = dict(child_rows.all())
    plan_ids = [node.plan_id for node, _, _ in pairs if node.plan_id is not None]
    referenced: dict[UUID, tuple[str, str]] = {}
    if plan_ids:
        plan_rows = await db.execute(
            select(PersonalPlan.id, PersonalPlan.title, PersonalPlan.status).where(
                PersonalPlan.id.in_(plan_ids), PersonalPlan.user_id == user_id,
            ),
        )
        referenced = {plan_id: (title, status) for plan_id, title, status in plan_rows}
    return CanvasEntry(
        id=canvas.id, workspace_id=canvas.workspace_id, parent_canvas_id=parent_canvas_id,
        revision=canvas.revision,
        nodes=[
            TextNodeEntry(
                id=node.id, revision=node.revision, title=node.title, content_id=content.id, color=node.color,
                markdown=content.markdown, content_revision=content.revision,
                x=node.x, y=node.y, width=node.width, height=node.height, z_index=node.z_index,
                node_type=(
                    node.node_type
                    if node.node_type in {"text", "subspace", "image", "file", "plan_ref"} else "text"
                ),
                child_canvas_id=child_canvases.get(node.id), asset_id=content.asset_id,
                asset_mime_type=asset.mime_type if asset else None,
                asset_size_bytes=asset.size_bytes if asset else None,
                asset_created_at=asset.created_at if asset else None,
                plan_id=node.plan_id,
                plan_title=referenced.get(node.plan_id, (None, None))[0] if node.plan_id else None,
                plan_status=referenced.get(node.plan_id, (None, None))[1] if node.plan_id else None,
            )
            for node, content, asset in pairs
        ],
        edges=edge_entries,
    )


def _markdown_node_label(markdown: str) -> str:
    for line in markdown.splitlines():
        label = line.strip().lstrip("#").strip()
        if label:
            return label[:60]
    return "无标题"


@router.get("/workspaces/{space_id}/nodes")
async def workspace_nodes(
    space_id: UUID, db: Db, context: WebAuth,
) -> Data[list[CanvasNodeOption]]:
    """Every node in the space, for choosing remote endpoints of a cross-canvas edge."""
    user_id = context.user.user_id
    await _read_space(db, user_id, space_id)
    child = aliased(Canvas)
    rows = await db.execute(
        select(CanvasNode, child.id, CanvasContent.markdown)
        .join(CanvasContent, CanvasContent.id == CanvasNode.content_id)
        .join(Canvas, Canvas.id == CanvasNode.canvas_id)
        .outerjoin(child, and_(child.parent_node_id == CanvasNode.id, child.workspace_id == space_id))
        .where(Canvas.workspace_id == space_id)
        .order_by(CanvasNode.created_at, CanvasNode.id),
    )
    outgoing: dict[UUID, list[UUID]] = {}
    edge_rows = await db.execute(
        select(CanvasEdge.source_node_id, CanvasEdge.target_node_id)
        .where(CanvasEdge.workspace_id == space_id).order_by(CanvasEdge.created_at, CanvasEdge.id),
    )
    for source, target in edge_rows:
        outgoing.setdefault(source, []).append(target)
    return Data(data=[
        CanvasNodeOption(
            id=node.id, title=node.title or _markdown_node_label(markdown), canvas_id=node.canvas_id,
            node_type=node.node_type, child_canvas_id=child_id,
            x=node.x, y=node.y, width=node.width, height=node.height,
            outgoing_node_ids=outgoing.get(node.id, []),
        )
        for node, child_id, markdown in rows
    ])


@router.get("/canvases/{canvas_id}")
async def read_canvas(canvas_id: UUID, response: Response, db: Db, context: WebAuth) -> Data[CanvasEntry]:
    entry = await _read_canvas(db, canvas_id, context.user.user_id)
    response.headers["ETag"] = revision_etag(entry.revision)
    return Data(data=entry)


@router.post("/canvases/{canvas_id}/nodes", status_code=201)
async def create_text_node(
    canvas_id: UUID, payload: TextNodeWrite, response: Response, db: Db, context: WebAuth,
    expected: Expected, key: Key,
) -> Data[CanvasEntry]:
    user_id = context.user.user_id
    scope = _canvas_scope(canvas_id, user_id)

    async def create() -> CommandResult:
        await update_if_revision(
            db, update=update(Canvas).where(*scope), visible_revision=select(Canvas.revision).where(*scope),
            revision=Canvas.revision, expected=expected,
        )
        node_type = payload.type
        plan_id: UUID | None = None
        if node_type == "plan_ref":
            if payload.content_id is not None or payload.markdown or payload.asset_id is not None:
                raise InvalidInput("计划引用节点不能提交正文或文件。")
            canvas = await db.scalar(select(Canvas).where(*scope))
            if canvas is None:
                raise NotFound("没有找到该画布。")
            plan = await db.scalar(select(PersonalPlan).where(
                PersonalPlan.id == payload.plan_id, PersonalPlan.user_id == user_id,
            ))
            if plan is None:
                raise NotFound("没有找到要引用的计划。")
            if plan.workspace_id != canvas.workspace_id:
                raise InvalidInput("画布只能引用同一成长空间里的计划。")
            plan_id = plan.id
            content = CanvasContent(user_id=user_id, markdown="")
            db.add(content)
            await db.flush()
            content_id = content.id
        elif node_type in {"image", "file"}:
            if payload.content_id is not None or payload.markdown:
                raise InvalidInput("图片／文件节点不能提交正文或引用内容。")
            if payload.asset_id is None:
                raise InvalidInput("图片／文件节点需要先上传资产。")
            asset = await db.scalar(select(Asset).where(
                Asset.id == payload.asset_id, Asset.user_id == user_id,
            ))
            if asset is None:
                raise NotFound("没有找到上传的文件。")
            if node_type == "image" and not asset.mime_type.startswith("image/"):
                raise InvalidInput("图片节点需要图片类型的资产。")
            content = CanvasContent(user_id=user_id, markdown="", asset_id=asset.id)
            db.add(content)
            await db.flush()
            content_id = content.id
        else:
            if payload.asset_id is not None:
                raise InvalidInput("文本节点不能直接引用文件资产。")
            if payload.content_id is not None:
                if payload.markdown:
                    raise InvalidInput("引用已有内容时不能再提交正文。")
                content_id = await db.scalar(select(CanvasContent.id).where(
                    CanvasContent.id == payload.content_id, CanvasContent.user_id == user_id,
                ))
                if content_id is None:
                    raise NotFound("没有找到要引用的内容。")
            else:
                content = CanvasContent(user_id=user_id, markdown=payload.markdown)
                db.add(content)
                await db.flush()
                content_id = content.id
        count = await db.scalar(
            select(func.count()).select_from(CanvasNode).where(CanvasNode.canvas_id == canvas_id),
        ) or 0
        node = CanvasNode(
            canvas_id=canvas_id, content_id=content_id, title=payload.title, node_type=node_type,
            plan_id=plan_id,
            x=payload.x if payload.x is not None else 40.0 + (count % 3) * 240.0,
            y=payload.y if payload.y is not None else 40.0 + (count // 3) * 190.0,
        )
        db.add(node)
        await db.flush()
        if node_type == "subspace":
            workspace_id = await db.scalar(select(Canvas.workspace_id).where(Canvas.id == canvas_id))
            db.add(Canvas(workspace_id=workspace_id, is_root=False, parent_node_id=node.id))
            await db.flush()
        entry = await _read_canvas(db, canvas_id, user_id)
        return CommandResult(201, entry.model_dump(mode="json"), revision_etag(entry.revision))

    result = await run_idempotent_command(
        db, user_id=user_id, method="POST", target=f"/api/v1/canvases/{canvas_id}/nodes", key=key,
        payload={"expected": expected, **payload.model_dump(
            mode="json", exclude={field for field in ("x", "y") if getattr(payload, field) is None},
        )}, execute=create,
    )
    if result.etag:
        response.headers["ETag"] = result.etag
    return Data(data=CanvasEntry.model_validate(result.data))


@router.patch("/nodes/{node_id}")
async def patch_node(
    node_id: UUID, payload: CanvasNodePatch, db: Db, context: WebAuth, expected: Expected,
) -> Data[CanvasEntry]:
    user_id = context.user.user_id
    row = (await db.execute(
        select(CanvasNode, CanvasContent)
        .join(CanvasContent, CanvasContent.id == CanvasNode.content_id)
        .join(Canvas, Canvas.id == CanvasNode.canvas_id)
        .join(GrowthSpace, GrowthSpace.id == Canvas.workspace_id)
        .where(CanvasNode.id == node_id, CanvasContent.user_id == user_id, GrowthSpace.user_id == user_id),
    )).first()
    if row is None:
        raise NotFound("没有找到该节点。")
    node, content = row
    if payload.title == "" and node.node_type != "text":
        raise InvalidInput("此节点类型需要名称。")
    values = payload.model_dump(include={"color"}, exclude_unset=True)
    if payload.title is not None:
        values["title"] = payload.title
    if not values and payload.asset_id is None:
        raise InvalidInput("需要提交节点名称、颜色或替换文件。")
    if payload.asset_id is not None:
        if node.node_type not in {"image", "file"}:
            raise InvalidInput("只有图片和文件节点可以替换资源。")
        asset = await db.scalar(select(Asset).where(Asset.id == payload.asset_id, Asset.user_id == user_id))
        if asset is None:
            raise NotFound("没有找到上传的文件。")
        if (node.node_type == "image") != asset.mime_type.startswith("image/"):
            raise InvalidInput("请上传与节点类型一致的资源。")
    await db.execute(update(Canvas).where(Canvas.id == node.canvas_id).values(revision=Canvas.revision + 1))
    node_scope = CanvasNode.id == node_id, CanvasNode.canvas_id == node.canvas_id
    await update_if_revision(
        db, update=update(CanvasNode).where(*node_scope).values(**values),
        visible_revision=select(CanvasNode.revision).where(*node_scope),
        revision=CanvasNode.revision, expected=expected,
    )
    if payload.asset_id is not None:
        content.asset_id = payload.asset_id
        content.revision += 1
    result = await _read_canvas(db, node.canvas_id, user_id)
    await db.commit()
    return Data(data=result)


@router.delete("/nodes/{node_id}", status_code=204)
async def delete_node(
    node_id: UUID, db: Db, context: WebAuth, expected: Expected,
) -> Response:
    user_id = context.user.user_id
    row = (await db.execute(
        select(CanvasNode, Canvas)
        .join(Canvas, Canvas.id == CanvasNode.canvas_id)
        .join(GrowthSpace, GrowthSpace.id == Canvas.workspace_id)
        .where(CanvasNode.id == node_id, GrowthSpace.user_id == user_id),
    )).first()
    if row is None:
        raise NotFound("没有找到该节点。")
    node, canvas = row
    if node.revision != expected:
        raise RevisionConflict("该节点已更新，请检查最新版本后再删除。", current_revision=node.revision)
    if node.node_type == "subspace":
        child = await db.scalar(select(Canvas).where(Canvas.parent_node_id == node.id))
        if child is not None:
            count = await db.scalar(
                select(func.count()).select_from(CanvasNode).where(CanvasNode.canvas_id == child.id),
            ) or 0
            if count:
                raise SubspaceNotEmpty("子空间里仍有节点，请先移出内容。")
            await db.delete(child)
    await db.delete(node)
    await db.flush()
    still_used = await db.scalar(
        select(func.count()).select_from(CanvasNode).where(
            CanvasNode.content_id == node.content_id, CanvasNode.id != node.id,
        ),
    ) or 0
    if not still_used:
        await detach(db, user_id, "content", [node.content_id])
        await db.execute(delete(CanvasContent).where(CanvasContent.id == node.content_id))
    await db.execute(update(Canvas).where(Canvas.id == canvas.id).values(revision=Canvas.revision + 1))
    await db.commit()
    return Response(status_code=204)


@router.post("/canvases/{canvas_id}/ungroup/{node_id}")
async def ungroup_canvas_node(
    canvas_id: UUID, node_id: UUID, db: Db, context: WebAuth, expected: Expected,
) -> Data[CanvasEntry]:
    user_id = context.user.user_id
    scope = _canvas_scope(canvas_id, user_id)
    canvas = await db.scalar(select(Canvas).where(*scope))
    if canvas is None:
        raise NotFound("没有找到该画布。")
    child = await db.scalar(select(Canvas).where(Canvas.workspace_id == canvas.workspace_id,
                                                Canvas.parent_node_id == node_id))
    if child is None or child.id == canvas.id:
        raise NotFound("没有找到子空间。")
    await db.execute(select(Canvas.id).where(Canvas.id.in_((canvas.id, child.id))).order_by(Canvas.id).with_for_update())
    await update_if_revision(
        db, update=update(Canvas).where(*scope), visible_revision=select(Canvas.revision).where(*scope),
        revision=Canvas.revision, expected=expected,
    )
    node = await db.scalar(select(CanvasNode).where(CanvasNode.id == node_id, CanvasNode.canvas_id == canvas_id,
                                                   CanvasNode.node_type == "subspace"))
    if node is None:
        raise NotFound("没有找到子空间节点。")
    await db.execute(update(CanvasNode).where(CanvasNode.canvas_id == child.id).values(
        canvas_id=canvas_id, x=CanvasNode.x + node.x, y=CanvasNode.y + node.y,
    ))
    await db.delete(node)
    await db.delete(child)
    await db.flush()
    unused = await db.scalar(select(CanvasNode.id).where(CanvasNode.content_id == node.content_id).limit(1))
    if unused is None:
        await detach(db, user_id, "content", [node.content_id])
        await db.execute(delete(CanvasContent).where(CanvasContent.id == node.content_id))
    entry = await _read_canvas(db, canvas_id, user_id)
    await db.commit()
    return Data(data=entry)


@router.post("/canvases/{canvas_id}/delete-nodes")
async def delete_canvas_nodes(
    canvas_id: UUID, payload: CanvasDeleteWrite, db: Db, context: WebAuth, expected: Expected,
) -> Data[CanvasEntry]:
    user_id = context.user.user_id
    scope = _canvas_scope(canvas_id, user_id)
    canvas = await db.scalar(select(Canvas).where(*scope))
    if canvas is None:
        raise NotFound("没有找到该画布。")
    canvases = (await db.scalars(select(Canvas).where(Canvas.workspace_id == canvas.workspace_id)
                                  .order_by(Canvas.id).with_for_update())).all()
    await update_if_revision(
        db, update=update(Canvas).where(*scope), visible_revision=select(Canvas.revision).where(*scope),
        revision=Canvas.revision, expected=expected,
    )
    nodes_by_canvas: dict[UUID, list[CanvasNode]] = {}
    for node in (await db.scalars(
        select(CanvasNode).join(Canvas, Canvas.id == CanvasNode.canvas_id)
        .where(Canvas.workspace_id == canvas.workspace_id),
    )).all():
        nodes_by_canvas.setdefault(node.canvas_id, []).append(node)
    selected_ids = set(payload.node_ids)
    selected = [node for node in nodes_by_canvas.get(canvas_id, []) if node.id in selected_ids]
    if len(selected) != len(selected_ids):
        raise NotFound("没有找到选中的节点。")
    child_by_node = {child.parent_node_id: child for child in canvases if child.parent_node_id}
    deleting = {node.id: node for node in selected}
    child_canvases: dict[UUID, Canvas] = {}
    remaining = selected[:]
    while remaining:
        child = child_by_node.get(remaining.pop().id)
        if child is None or child.id == canvas_id or child.id in child_canvases:
            continue
        child_canvases[child.id] = child
        for node in nodes_by_canvas.get(child.id, []):
            if node.id not in deleting:
                deleting[node.id] = node
                remaining.append(node)
    if len(deleting) - len(selected) != payload.confirmed_descendants:
        raise SubspaceNotEmpty("待删除的子空间内容数量已变化，请刷新目录后再次确认。")
    content_ids = {node.content_id for node in deleting.values()}
    await db.execute(delete(CanvasNode).where(CanvasNode.id.in_(deleting)))
    if child_canvases:
        await db.execute(delete(Canvas).where(Canvas.id.in_(child_canvases)))
    shared = set((await db.scalars(
        select(CanvasNode.content_id).where(CanvasNode.content_id.in_(content_ids)),
    )).all())
    unused = content_ids - shared
    if unused:
        await detach(db, user_id, "content", list(unused))
        await db.execute(delete(CanvasContent).where(CanvasContent.id.in_(unused), CanvasContent.user_id == user_id))
    entry = await _read_canvas(db, canvas_id, user_id)
    await db.commit()
    return Data(data=entry)


@router.post("/canvases/{canvas_id}/group", status_code=201)
async def group_nodes(
    canvas_id: UUID, payload: GroupWrite, response: Response, db: Db, context: WebAuth,
    expected: Expected,
) -> Data[CanvasEntry]:
    user_id = context.user.user_id
    scope = _canvas_scope(canvas_id, user_id)
    node_ids = list(payload.node_ids)
    if len(node_ids) != len(set(node_ids)):
        raise InvalidInput("同一节点不能重复选中。")
    canvas = await db.scalar(select(Canvas).where(*scope))
    if canvas is None:
        raise NotFound("没有找到该画布。")
    selected = list((await db.scalars(
        select(CanvasNode).where(CanvasNode.canvas_id == canvas_id, CanvasNode.id.in_(node_ids)),
    )).all())
    if len(selected) != len(node_ids):
        raise NotFound("没有找到选中的节点。")

    revision = await update_if_revision(
        db, update=update(Canvas).where(*scope), visible_revision=select(Canvas.revision).where(*scope),
        revision=Canvas.revision, expected=expected,
    )
    min_x = min(node.x for node in selected)
    min_y = min(node.y for node in selected)
    child = Canvas(workspace_id=canvas.workspace_id, is_root=False, revision=1)
    db.add(child)
    await db.flush()
    content = CanvasContent(user_id=user_id, markdown="")
    db.add(content)
    await db.flush()
    subspace_id = uuid4()
    subspace = CanvasNode(
        id=subspace_id, canvas_id=canvas_id, content_id=content.id, title=payload.title,
        node_type="subspace", x=min_x, y=min_y,
    )
    db.add(subspace)
    child.parent_node_id = subspace_id
    await db.flush()
    for node in selected:
        node.canvas_id = child.id
        node.x = node.x - min_x + 24
        node.y = node.y - min_y + 24
    # Moving nodes into the child changes that canvas's content tree too.
    child.revision = 2
    # The session disables autoflush, so persist the moves before reading the tree.
    await db.flush()
    entry = await _read_canvas(db, canvas_id, user_id)
    await db.commit()
    response.headers["ETag"] = revision_etag(revision)
    return Data(data=entry.model_copy(update={"revision": revision}))


@router.post("/canvases/{canvas_id}/edges", status_code=201)
async def create_edge(
    canvas_id: UUID, payload: EdgeWrite, db: Db, context: WebAuth,
) -> Data[EdgeEntry]:
    user_id = context.user.user_id
    canvas = await db.scalar(select(Canvas).where(*_canvas_scope(canvas_id, user_id)))
    if canvas is None:
        raise NotFound("没有找到该画布。")
    if payload.source_node_id == payload.target_node_id:
        raise InvalidInput("连线不能指向自身。")
    endpoints = {payload.source_node_id, payload.target_node_id}
    # Endpoints may live in different canvases of the same growth space; the edge
    # is still owned by the workspace and is listed with a remote stub wherever
    # only one endpoint is visible (ADR-009).
    found = set((await db.scalars(
        select(CanvasNode.id).join(Canvas, Canvas.id == CanvasNode.canvas_id).where(
            Canvas.workspace_id == canvas.workspace_id, CanvasNode.id.in_(endpoints),
        ),
    )).all())
    if found != endpoints:
        raise NotFound("没有找到连线端点。")
    duplicate = await db.scalar(
        select(CanvasEdge.id).where(
            CanvasEdge.workspace_id == canvas.workspace_id,
            CanvasEdge.relation_type == payload.relation_type,
            or_(
                and_(
                    CanvasEdge.source_node_id == payload.source_node_id,
                    CanvasEdge.target_node_id == payload.target_node_id,
                ),
                and_(
                    payload.relation_type == "related",
                    CanvasEdge.source_node_id == payload.target_node_id,
                    CanvasEdge.target_node_id == payload.source_node_id,
                ),
            ),
        ),
    )
    if duplicate is not None:
        raise EdgeExists("这两个节点之间已经有同类连线。")
    edge = CanvasEdge(workspace_id=canvas.workspace_id, **payload.model_dump())
    db.add(edge)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise EdgeExists("这两个节点之间已经有同类连线。") from exc
    endpoint_rows = await db.execute(
        select(CanvasNode.id, CanvasNode.title, CanvasNode.canvas_id).where(
            CanvasNode.id.in_(endpoints),
        ),
    )
    by_id = {node_id: (title, canvas_id) for node_id, title, canvas_id in endpoint_rows}
    return Data(data=EdgeEntry.model_validate(edge).model_copy(update={
        "source_node_title": by_id.get(edge.source_node_id, (None, None))[0],
        "target_node_title": by_id.get(edge.target_node_id, (None, None))[0],
        "source_canvas_id": by_id.get(edge.source_node_id, (None, None))[1],
        "target_canvas_id": by_id.get(edge.target_node_id, (None, None))[1],
    }))


@router.delete("/edges/{edge_id}", status_code=204)
async def delete_edge(edge_id: UUID, db: Db, context: WebAuth) -> Response:
    edge = await db.scalar(
        select(CanvasEdge).join(GrowthSpace, GrowthSpace.id == CanvasEdge.workspace_id).where(
            CanvasEdge.id == edge_id, GrowthSpace.user_id == context.user.user_id,
        ),
    )
    if edge is None:
        raise NotFound("没有找到该连线。")
    await db.delete(edge)
    await db.commit()
    return Response(status_code=204)


@router.patch("/edges/{edge_id}")
async def patch_edge(
    edge_id: UUID, payload: EdgePatch, db: Db, context: WebAuth,
) -> Data[EdgeEntry]:
    edge = await db.scalar(
        select(CanvasEdge).join(GrowthSpace, GrowthSpace.id == CanvasEdge.workspace_id).where(
            CanvasEdge.id == edge_id, GrowthSpace.user_id == context.user.user_id,
        ),
    )
    if edge is None:
        raise NotFound("没有找到该连线。")
    values = payload.model_dump(exclude_unset=True)
    non_nullable = {"relation_type", "line_style", "source_node_id", "target_node_id"}
    if any(values[field] is None for field in non_nullable & values.keys()):
        raise InvalidInput("连线类型、样式及端点不能设为空。")
    source = values.get("source_node_id", edge.source_node_id)
    target = values.get("target_node_id", edge.target_node_id)
    if source == target:
        raise InvalidInput("不能连接同一个节点。")
    found = set((await db.scalars(
        select(CanvasNode.id).join(Canvas, Canvas.id == CanvasNode.canvas_id)
        .where(Canvas.workspace_id == edge.workspace_id, CanvasNode.id.in_((source, target))),
    )).all())
    if found != {source, target}:
        raise NotFound("没有找到同一成长空间内的连线端点。")
    if values.get("relation_type", edge.relation_type) == "related":
        reverse = await db.scalar(select(CanvasEdge.id).where(
            CanvasEdge.workspace_id == edge.workspace_id,
            CanvasEdge.id != edge.id,
            CanvasEdge.source_node_id == target,
            CanvasEdge.target_node_id == source,
            CanvasEdge.relation_type == "related",
        ))
        if reverse is not None:
            raise EdgeExists("这两个节点之间已经有同类连线。")
    for field, value in values.items():
        setattr(edge, field, value)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise EdgeExists("这两个节点之间已经有同类连线。") from exc
    endpoint_rows = await db.execute(
        select(CanvasNode.id, CanvasNode.title, CanvasNode.canvas_id).where(
            CanvasNode.id.in_((edge.source_node_id, edge.target_node_id)),
        ),
    )
    by_id = {node_id: (title, canvas_id) for node_id, title, canvas_id in endpoint_rows}
    entry = EdgeEntry.model_validate(edge).model_copy(update={
        "source_node_title": by_id.get(edge.source_node_id, (None, None))[0],
        "target_node_title": by_id.get(edge.target_node_id, (None, None))[0],
        "source_canvas_id": by_id.get(edge.source_node_id, (None, None))[1],
        "target_canvas_id": by_id.get(edge.target_node_id, (None, None))[1],
    })
    await db.commit()
    return Data(data=entry)


@router.post("/canvases/{canvas_id}/layout")
async def layout_canvas(
    canvas_id: UUID, payload: LayoutWrite, response: Response, db: Db, context: WebAuth,
    expected: Expected,
) -> Data[CanvasEntry]:
    user_id = context.user.user_id
    scope = _canvas_scope(canvas_id, user_id)
    node_ids = [change.node_id for change in payload.changes]
    if len(node_ids) != len(set(node_ids)):
        raise InvalidInput("同一节点不能在一次布局中重复出现。")
    found = set((await db.scalars(
        select(CanvasNode.id).where(CanvasNode.canvas_id == canvas_id, CanvasNode.id.in_(node_ids)),
    )).all())
    if found != set(node_ids):
        raise NotFound("没有找到要移动的节点。")

    revision = await update_if_revision(
        db, update=update(Canvas).where(*scope), visible_revision=select(Canvas.revision).where(*scope),
        revision=Canvas.revision, expected=expected,
    )
    for change in payload.changes:
        values = {"x": change.x, "y": change.y}
        if change.width is not None:
            values["width"] = change.width
        if change.height is not None:
            values["height"] = change.height
        await db.execute(update(CanvasNode).where(
            CanvasNode.id == change.node_id, CanvasNode.canvas_id == canvas_id,
        ).values(**values))
    entry = await _read_canvas(db, canvas_id, user_id)
    await db.commit()
    response.headers["ETag"] = revision_etag(revision)
    return Data(data=entry.model_copy(update={"revision": revision}))


@router.patch("/contents/{content_id}")
async def patch_content(
    content_id: UUID, payload: MarkdownWrite, response: Response, db: Db, context: WebAuth, expected: Expected,
) -> Data[MarkdownWrite]:
    scope = CanvasContent.id == content_id, CanvasContent.user_id == context.user.user_id
    revision = await update_if_revision(
        db, update=update(CanvasContent).where(*scope).values(markdown=payload.markdown),
        visible_revision=select(CanvasContent.revision).where(*scope),
        revision=CanvasContent.revision, expected=expected,
    )
    await db.commit()
    response.headers["ETag"] = revision_etag(revision)
    return Data(data=payload)
