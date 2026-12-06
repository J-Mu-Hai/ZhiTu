"""Unified plans: tree, dates, execution state and logical relations.

Product rules confirmed in ADR-010/011:

* Four statuses (`pending`/`in_progress`/`completed`/`cancelled`) and three
  priorities. Completing a plan stamps `completed_at`; leaving `completed`
  clears it.
* `depends_on` is guidance, not a write block. The API reports unfinished
  prerequisites as `blocked_by`, and the client decides how to present them.
  It never silently completes, reorders or reschedules anything.
* Dates are calendar dates. A plan with only `start_date` occupies that single
  day; one with only `end_date` likewise; one with neither falls back to
  `deadline`. Date queries match interval overlap and never derive the day
  from a UTC timestamp.
* `related` is undirected and normalised; it never participates in cycle
  detection. Only `depends_on` edges must stay acyclic.
"""

from datetime import date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import delete, func, or_, select, tuple_, update
from sqlalchemy.exc import IntegrityError

from backend.api.routes.web_auth import Db, WebAuth
from backend.api.write_conditions import expected_revision, idempotency_key, revision_etag
from backend.contracts.v1 import (
    Data,
    Page,
    PlanChildWrite,
    PlanCreate,
    PlanEntry,
    PlanPageQuery,
    PlanPatch,
    PlanRelationEntry,
    PlanRelationPageQuery,
    PlanRelationPatch,
    PlanRelationWrite,
    PlanTreeItem,
    PlanTreeQuery,
)
from backend.db.base import utcnow
from backend.db.models import CanvasNode, GrowthSpace, PersonalPlan, PlanRelation
from backend.services.errors import DomainError, InvalidInput, NotFound, RequestInvalid
from backend.services.memory_sources import detach
from backend.services.page_cursor import build_keyset_page, decode_cursor
from backend.services.versioned_writes import (
    CommandResult,
    RevisionConflict,
    run_idempotent_command,
    update_if_revision,
)

router = APIRouter(prefix="/plans")
relations_router = APIRouter(prefix="/plan-relations")
Expected = Annotated[int, Depends(expected_revision)]

_PRIORITY_RANK = {"high": 0, "normal": 1, "low": 2}


class PlanInUse(DomainError):
    code = "PLAN_IN_USE"
    http_status = 409


class PlanWorkspaceMismatch(DomainError):
    code = "PLAN_WORKSPACE_MISMATCH"
    http_status = 409


class PlanParentCycle(DomainError):
    code = "PLAN_PARENT_CYCLE"
    http_status = 400


class PlanDependencyCycle(DomainError):
    code = "PLAN_DEPENDENCY_CYCLE"
    http_status = 400


class PlanRelationExists(DomainError):
    code = "PLAN_RELATION_EXISTS"
    http_status = 409


async def _read(db: Db, plan_id: UUID, user_id: UUID) -> PersonalPlan:
    plan = await db.scalar(select(PersonalPlan).where(
        PersonalPlan.id == plan_id, PersonalPlan.user_id == user_id,
    ))
    if plan is None:
        raise NotFound("没有找到该计划。")
    return plan


def _effective_start(plan: PersonalPlan) -> date | None:
    return plan.start_date or plan.end_date or plan.deadline


def _effective_end(plan: PersonalPlan) -> date | None:
    return plan.end_date or plan.start_date or plan.deadline


def _matches(plan: PersonalPlan, page: PlanPageQuery | PlanTreeQuery) -> bool:
    if page.workspace_id and plan.workspace_id != page.workspace_id:
        return False
    if page.unassigned and plan.workspace_id is not None:
        return False
    if page.status and plan.status != page.status:
        return False
    if page.priority and plan.priority != page.priority:
        return False
    if page.q and page.q.strip() and page.q.strip().lower() not in plan.title.lower():
        return False
    if page.unscheduled:
        return plan.start_date is None and plan.end_date is None and plan.deadline is None
    start = _effective_start(plan)
    end = _effective_end(plan)
    if isinstance(page, PlanTreeQuery) and page.single_day and (start is None or start != end):
        return False
    if page.date_from or page.date_to:
        if start is None or end is None:
            return False
        if page.date_from and end < page.date_from:
            return False
        if page.date_to and start > page.date_to:
            return False
    return True


def _validate_filters(page: PlanPageQuery | PlanTreeQuery) -> None:
    if page.workspace_id and page.unassigned:
        raise InvalidInput("空间筛选与未归属筛选不能同时使用。")
    if page.unscheduled and (page.date_from or page.date_to):
        raise InvalidInput("未排期筛选不能与日期范围一起使用。")
    if page.date_from and page.date_to and page.date_to < page.date_from:
        raise InvalidInput("结束日期不能早于开始日期。")
    if isinstance(page, PlanPageQuery) and page.parent_plan_id and page.root_only:
        raise InvalidInput("父计划筛选与仅根计划不能同时使用。")


def _sort_key(plan: PersonalPlan) -> tuple:
    start = _effective_start(plan)
    return (
        start is None,
        start or date.max,
        _PRIORITY_RANK.get(plan.priority, 1),
        plan.created_at,
        str(plan.id),
    )


async def _blocked_by(db: Db, user_id: UUID, plan_ids: list[UUID]) -> dict[UUID, list[UUID]]:
    """Unfinished `depends_on` prerequisites per plan. Prompt-only (ADR-010)."""
    if not plan_ids:
        return {}
    rows = await db.execute(
        select(PlanRelation.source_plan_id, PlanRelation.target_plan_id).join(
            PersonalPlan, PersonalPlan.id == PlanRelation.target_plan_id,
        ).where(
            PlanRelation.user_id == user_id,
            PlanRelation.relation_type == "depends_on",
            PlanRelation.source_plan_id.in_(plan_ids),
            PersonalPlan.status.in_(("pending", "in_progress")),
        ).order_by(PlanRelation.created_at, PlanRelation.id),
    )
    blocked: dict[UUID, list[UUID]] = {}
    for source_id, target_id in rows:
        blocked.setdefault(source_id, []).append(target_id)
    return blocked


def _entry(plan: PersonalPlan, blocked: dict[UUID, list[UUID]]) -> PlanEntry:
    entry = PlanEntry.model_validate(plan)
    return entry.model_copy(update={"blocked_by": blocked.get(plan.id, [])})


async def _plan_entries(db: Db, user_id: UUID, plans: list[PersonalPlan]) -> dict[UUID, PlanEntry]:
    blocked = await _blocked_by(db, user_id, [plan.id for plan in plans])
    return {plan.id: _entry(plan, blocked) for plan in plans}


@router.get("")
async def list_plans(db: Db, context: WebAuth, page: Annotated[PlanPageQuery, Query()]) -> Data[Page[PlanEntry]]:
    user_id = context.user.user_id
    _validate_filters(page)
    scope = (
        f"plans:{user_id}:{page.workspace_id}:{page.unassigned}:{page.parent_plan_id}:"
        f"{page.root_only}:{page.date_from}:{page.date_to}:{page.status}:{page.priority}:"
        f"{page.q}:{page.unscheduled}"
    )
    query = select(PersonalPlan).where(PersonalPlan.user_id == user_id)
    if page.workspace_id:
        query = query.where(PersonalPlan.workspace_id == page.workspace_id)
    if page.unassigned:
        query = query.where(PersonalPlan.workspace_id.is_(None))
    if page.parent_plan_id:
        query = query.where(PersonalPlan.parent_plan_id == page.parent_plan_id)
    if page.root_only:
        query = query.where(PersonalPlan.parent_plan_id.is_(None))
    if page.status:
        query = query.where(PersonalPlan.status == page.status)
    if page.priority:
        query = query.where(PersonalPlan.priority == page.priority)
    if page.q and page.q.strip():
        query = query.where(PersonalPlan.title.ilike(f"%{page.q.strip()}%"))
    if page.date_from:
        query = query.where(func.coalesce(
            PersonalPlan.end_date, PersonalPlan.start_date, PersonalPlan.deadline,
        ) >= page.date_from)
    if page.date_to:
        query = query.where(func.coalesce(
            PersonalPlan.start_date, PersonalPlan.end_date, PersonalPlan.deadline,
        ) <= page.date_to)
    if page.unscheduled:
        query = query.where(
            PersonalPlan.start_date.is_(None),
            PersonalPlan.end_date.is_(None),
            PersonalPlan.deadline.is_(None),
        )
    if page.cursor:
        try:
            created, plan_id = decode_cursor(page.cursor, scope=scope)
            boundary = datetime.fromisoformat(created), UUID(plan_id)
        except ValueError as exc:
            raise InvalidInput("计划分页游标无效。") from exc
        query = query.where(tuple_(PersonalPlan.created_at, PersonalPlan.id) < boundary)
    rows = list((await db.scalars(
        query.order_by(PersonalPlan.created_at.desc(), PersonalPlan.id.desc()).limit(page.limit + 1),
    )).all())
    entries = await _plan_entries(db, user_id, rows)
    return Data(data=build_keyset_page(
        [entries[plan.id] for plan in rows], limit=page.limit, scope=scope,
        position_of=lambda entry: [entry.created_at.isoformat(), str(entry.id)],
    ))


@router.get("/tree")
async def plan_tree(db: Db, context: WebAuth, page: Annotated[PlanTreeQuery, Query()]) -> Data[list[PlanTreeItem]]:
    """Filtered plans plus the ancestors needed to place them.

    Ancestors that did not themselves match the filter carry
    `matches_filter=false`; a client must not present them as due this day.
    """
    user_id = context.user.user_id
    _validate_filters(page)
    plans = list((await db.scalars(
        select(PersonalPlan).where(PersonalPlan.user_id == user_id),
    )).all())
    by_id = {plan.id: plan for plan in plans}
    entries = await _plan_entries(db, user_id, plans)

    included: dict[UUID, bool] = {}

    def include(plan_id: UUID | None, matches: bool) -> None:
        if plan_id is None or plan_id not in by_id:
            return
        previous = included.get(plan_id)
        if previous is True or (previous is False and not matches):
            return
        included[plan_id] = matches
        include(by_id[plan_id].parent_plan_id, False)

    for plan in plans:
        if _matches(plan, page):
            include(plan.id, True)

    children: dict[UUID, list[PersonalPlan]] = {}
    roots: list[PersonalPlan] = []
    for plan_id in included:
        plan = by_id[plan_id]
        if plan.parent_plan_id in included:
            children.setdefault(plan.parent_plan_id, []).append(plan)
        else:
            roots.append(plan)
    roots.sort(key=_sort_key)
    for group in children.values():
        group.sort(key=_sort_key)

    def build(plan: PersonalPlan) -> PlanTreeItem:
        return PlanTreeItem(
            plan=entries[plan.id],
            matches_filter=included[plan.id],
            children=[build(child) for child in children.get(plan.id, [])],
        )

    return Data(data=[build(plan) for plan in roots])


async def _insert_children(db: Db, parent: PersonalPlan, children: list[PlanChildWrite]) -> None:
    for child in children:
        values = child.model_dump(exclude={"children"})
        plan = PersonalPlan(
            user_id=parent.user_id, workspace_id=parent.workspace_id, parent_plan_id=parent.id,
            creation_source="parent", completed_at=utcnow() if child.status == "completed" else None,
            **values,
        )
        db.add(plan)
        await db.flush()
        await _insert_children(db, plan, child.children)


@router.post("", status_code=201)
async def create_plan(
    payload: PlanCreate, response: Response, db: Db, context: WebAuth,
    key: Annotated[str, Depends(idempotency_key)],
) -> Data[PlanEntry]:
    user_id = context.user.user_id

    async def create() -> CommandResult:
        workspace_id = payload.workspace_id
        if payload.parent_plan_id:
            parent = await db.scalar(select(PersonalPlan).where(
                PersonalPlan.id == payload.parent_plan_id, PersonalPlan.user_id == user_id,
            ))
            if parent is None:
                raise NotFound("没有找到父计划。")
            if "workspace_id" in payload.model_fields_set and workspace_id != parent.workspace_id:
                raise PlanWorkspaceMismatch("子计划与父计划必须属于同一空间。")
            workspace_id = parent.workspace_id
        if workspace_id and await db.scalar(select(GrowthSpace.id).where(
            GrowthSpace.id == workspace_id, GrowthSpace.user_id == user_id,
        )) is None:
            raise NotFound("没有找到该成长空间。")
        values = payload.model_dump(exclude={"children"})
        values["workspace_id"] = workspace_id
        if values.get("status") == "completed":
            values["completed_at"] = utcnow()
        plan = PersonalPlan(user_id=user_id, **values)
        db.add(plan)
        await db.flush()
        await _insert_children(db, plan, payload.children)
        entry = PlanEntry.model_validate(plan)
        return CommandResult(201, entry.model_dump(mode="json"), revision_etag(entry.revision))

    result = await run_idempotent_command(
        db, user_id=user_id, method="POST", target="/api/v1/plans", key=key,
        payload=payload.model_dump(mode="json", exclude_unset=True), execute=create,
    )
    if result.etag:
        response.headers["ETag"] = result.etag
    return Data(data=PlanEntry.model_validate(result.data))


@router.get("/{plan_id}")
async def read_plan(plan_id: UUID, response: Response, db: Db, context: WebAuth) -> Data[PlanEntry]:
    user_id = context.user.user_id
    plan = await _read(db, plan_id, user_id)
    blocked = await _blocked_by(db, user_id, [plan.id])
    response.headers["ETag"] = revision_etag(plan.revision)
    return Data(data=_entry(plan, blocked))


@router.patch("/{plan_id}")
async def patch_plan(
    plan_id: UUID, payload: PlanPatch, response: Response, db: Db, context: WebAuth,
    expected: Expected,
) -> Data[PlanEntry]:
    user_id = context.user.user_id
    plan = await _read(db, plan_id, user_id)
    if plan.revision != expected:
        raise RevisionConflict("该计划已更新，请核对后再保存。", current_revision=plan.revision)
    values = payload.model_dump(exclude_unset=True, exclude={"children"})
    for required in ("status", "priority"):
        if required in values and values[required] is None:
            raise RequestInvalid("状态和优先级不能设为空。")
    start = values.get("start_date", plan.start_date)
    end = values.get("end_date", plan.end_date)
    if start and end and start > end:
        raise RequestInvalid("开始日期不能晚于结束日期。")
    if "parent_plan_id" in values:
        new_parent_id = values["parent_plan_id"]
        if new_parent_id == plan.id:
            raise PlanParentCycle("计划不能成为自己的父计划。")
        if new_parent_id is not None:
            parent = await db.scalar(select(PersonalPlan).where(
                PersonalPlan.id == new_parent_id, PersonalPlan.user_id == user_id,
            ))
            if parent is None:
                raise NotFound("没有找到父计划。")
            if parent.workspace_id != plan.workspace_id:
                raise PlanWorkspaceMismatch("子计划与父计划必须属于同一空间。")
            if await _parent_chain_reaches(db, user_id, new_parent_id, plan.id):
                raise PlanParentCycle("计划的层级不能形成环。")
    if "status" in values:
        if values["status"] == "completed":
            if plan.status != "completed":
                values["completed_at"] = utcnow()
        else:
            values["completed_at"] = None
    scope = PersonalPlan.id == plan_id, PersonalPlan.user_id == user_id
    revision = await update_if_revision(
        db, update=update(PersonalPlan).where(*scope).values(**values),
        visible_revision=select(PersonalPlan.revision).where(*scope),
        revision=PersonalPlan.revision, expected=expected,
    )
    await db.refresh(plan)
    await _insert_children(db, plan, payload.children)
    blocked = await _blocked_by(db, user_id, [plan.id])
    entry = _entry(plan, blocked)
    await db.commit()
    response.headers["ETag"] = revision_etag(revision)
    return Data(data=entry)


async def _parent_chain_reaches(db: Db, user_id: UUID, start: UUID, goal: UUID) -> bool:
    current: UUID | None = start
    seen: set[UUID] = set()
    while current is not None and current not in seen:
        if current == goal:
            return True
        seen.add(current)
        current = await db.scalar(select(PersonalPlan.parent_plan_id).where(
            PersonalPlan.id == current, PersonalPlan.user_id == user_id,
        ))
    return False


async def _plan_has_references(db: Db, plan_id: UUID, user_id: UUID) -> bool:
    child = await db.scalar(select(PersonalPlan.id).where(
        PersonalPlan.parent_plan_id == plan_id,
    ).limit(1))
    if child is not None:
        return True
    relation = await db.scalar(select(PlanRelation.id).where(
        PlanRelation.user_id == user_id,
        or_(PlanRelation.source_plan_id == plan_id, PlanRelation.target_plan_id == plan_id),
    ).limit(1))
    if relation is not None:
        return True
    return await db.scalar(select(CanvasNode.id).where(CanvasNode.plan_id == plan_id).limit(1)) is not None


@router.delete("/{plan_id}", status_code=204)
async def delete_plan(plan_id: UUID, db: Db, context: WebAuth, expected: Expected) -> Response:
    user_id = context.user.user_id
    plan = await _read(db, plan_id, user_id)
    if plan.revision != expected:
        raise RevisionConflict("该计划已更新，请核对后再删除。", current_revision=plan.revision)
    if await _plan_has_references(db, plan_id, user_id):
        raise PlanInUse("计划仍有子计划、关联或画布引用，请先处理后再删除。")
    try:
        removed = await db.scalar(delete(PersonalPlan).where(
            PersonalPlan.id == plan_id, PersonalPlan.user_id == user_id,
            PersonalPlan.revision == expected,
        ).returning(PersonalPlan.id))
    except IntegrityError as exc:
        await db.rollback()
        raise PlanInUse("计划仍被其他记录引用。") from exc
    if removed is None:
        current = await _read(db, plan_id, user_id)
        raise RevisionConflict("该计划已更新，请核对后再删除。", current_revision=current.revision)
    await detach(db, user_id, "plan", [plan_id])
    await db.commit()
    return Response(status_code=204)


@router.get("/{plan_id}/relations")
async def plan_relations(
    plan_id: UUID, db: Db, context: WebAuth,
) -> Data[list[PlanRelationEntry]]:
    user_id = context.user.user_id
    await _read(db, plan_id, user_id)
    rows = await db.scalars(select(PlanRelation).where(
        PlanRelation.user_id == user_id,
        or_(PlanRelation.source_plan_id == plan_id, PlanRelation.target_plan_id == plan_id),
    ).order_by(PlanRelation.created_at, PlanRelation.id))
    return Data(data=[PlanRelationEntry.model_validate(row) for row in rows])


@relations_router.get("")
async def list_relations(
    db: Db, context: WebAuth, page: Annotated[PlanRelationPageQuery, Query()],
) -> Data[Page[PlanRelationEntry]]:
    user_id = context.user.user_id
    scope = f"relations:{user_id}:{page.workspace_id}:{page.plan_id}"
    query = select(PlanRelation).where(PlanRelation.user_id == user_id)
    if page.workspace_id:
        query = query.join(
            PersonalPlan, PersonalPlan.id == PlanRelation.source_plan_id,
        ).where(PersonalPlan.workspace_id == page.workspace_id)
    if page.plan_id:
        query = query.where(or_(
            PlanRelation.source_plan_id == page.plan_id,
            PlanRelation.target_plan_id == page.plan_id,
        ))
    if page.cursor:
        try:
            created, relation_id = decode_cursor(page.cursor, scope=scope)
            boundary = datetime.fromisoformat(created), UUID(relation_id)
        except ValueError as exc:
            raise InvalidInput("关系分页游标无效。") from exc
        query = query.where(tuple_(PlanRelation.created_at, PlanRelation.id) < boundary)
    rows = list((await db.scalars(
        query.order_by(PlanRelation.created_at.desc(), PlanRelation.id.desc()).limit(page.limit + 1),
    )).all())
    return Data(data=build_keyset_page(
        [PlanRelationEntry.model_validate(row) for row in rows], limit=page.limit, scope=scope,
        position_of=lambda entry: [entry.created_at.isoformat(), str(entry.id)],
    ))


async def _depends_path_exists(db: Db, user_id: UUID, start: UUID, goal: UUID) -> bool:
    """Does following `depends_on` from `start` reach `goal`?"""
    seen: set[UUID] = set()
    frontier = [start]
    while frontier:
        current = frontier.pop()
        if current == goal:
            return True
        if current in seen:
            continue
        seen.add(current)
        targets = await db.scalars(select(PlanRelation.target_plan_id).where(
            PlanRelation.user_id == user_id,
            PlanRelation.relation_type == "depends_on",
            PlanRelation.source_plan_id == current,
        ))
        frontier.extend(targets.all())
    return False


@relations_router.post("", status_code=201)
async def create_relation(
    payload: PlanRelationWrite, db: Db, context: WebAuth,
) -> Data[PlanRelationEntry]:
    user_id = context.user.user_id
    source_id, target_id = payload.source_plan_id, payload.target_plan_id
    if source_id == target_id:
        raise PlanDependencyCycle("计划不能依赖自己。")
    # Lock both plans so two concurrent inverse edges cannot both pass the cycle
    # check. SQLite ignores FOR UPDATE; PostgreSQL serialises the pair.
    plans = list((await db.scalars(select(PersonalPlan).where(
        PersonalPlan.id.in_((source_id, target_id)), PersonalPlan.user_id == user_id,
    ).with_for_update())).all())
    if len(plans) != 2:
        raise NotFound("没有找到计划。")
    if payload.relation_type == "related" and str(source_id) > str(target_id):
        source_id, target_id = target_id, source_id
    if payload.relation_type == "depends_on" and await _depends_path_exists(
        db, user_id, target_id, source_id,
    ):
        raise PlanDependencyCycle("前置依赖不能形成环。")
    existing = await db.scalar(select(PlanRelation.id).where(
        PlanRelation.user_id == user_id,
        PlanRelation.source_plan_id == source_id,
        PlanRelation.target_plan_id == target_id,
        PlanRelation.relation_type == payload.relation_type,
    ))
    if existing is not None:
        raise PlanRelationExists("这条计划关系已经存在。")
    relation = PlanRelation(
        user_id=user_id, source_plan_id=source_id, target_plan_id=target_id,
        relation_type=payload.relation_type, description=payload.description,
    )
    db.add(relation)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise PlanRelationExists("这条计划关系已经存在。") from exc
    entry = PlanRelationEntry.model_validate(relation)
    await db.commit()
    return Data(data=entry)


async def _read_relation(db: Db, relation_id: UUID, user_id: UUID) -> PlanRelation:
    relation = await db.scalar(select(PlanRelation).where(
        PlanRelation.id == relation_id, PlanRelation.user_id == user_id,
    ))
    if relation is None:
        raise NotFound("没有找到该计划关系。")
    return relation


@relations_router.patch("/{relation_id}")
async def patch_relation(
    relation_id: UUID, payload: PlanRelationPatch, db: Db, context: WebAuth,
) -> Data[PlanRelationEntry]:
    relation = await _read_relation(db, relation_id, context.user.user_id)
    relation.description = payload.description
    await db.flush()
    entry = PlanRelationEntry.model_validate(relation)
    await db.commit()
    return Data(data=entry)


@relations_router.delete("/{relation_id}", status_code=204)
async def delete_relation(relation_id: UUID, db: Db, context: WebAuth) -> Response:
    await _read_relation(db, relation_id, context.user.user_id)
    await db.execute(delete(PlanRelation).where(
        PlanRelation.id == relation_id, PlanRelation.user_id == context.user.user_id,
    ))
    await db.commit()
    return Response(status_code=204)
