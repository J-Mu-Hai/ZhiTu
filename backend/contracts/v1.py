"""Shared schemas for the manual-first API."""

from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from backend.contracts.auth import _validate_timezone


class Data[T](BaseModel):
    data: T


class Page[T](BaseModel):
    items: list[T]
    next_cursor: str | None


class PageQuery(BaseModel):
    limit: int = Field(default=50, ge=1, le=100)
    cursor: str | None = Field(default=None, min_length=1, max_length=4096)


PlanStatus = Literal["pending", "in_progress", "completed", "cancelled"]
PlanPriority = Literal["low", "normal", "high"]
PlanRelationType = Literal["depends_on", "related"]


class ApiError(BaseModel):
    code: str
    message: str
    details: dict[str, object] | None = None
    request_id: str


class ApiFailure(BaseModel):
    error: ApiError


class WebLogin(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=320)
    password: str = Field(max_length=256)


class WebRegister(WebLogin):
    display_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class WebUser(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    email: str
    display_name: str
    created_at: datetime


class WebSession(BaseModel):
    user: WebUser
    csrf_token: str


class CsrfToken(BaseModel):
    csrf_token: str


HomeView = Literal["day", "week", "month", "year", "unscheduled", "timeline"]
ThemeColor = Literal["default", "moss", "mist"]
SecondaryPage = Literal["diary", "workspace", "chat", "memory"]


class ProfilePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    display_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class WebSettings(BaseModel):
    model_config = ConfigDict(json_schema_serialization_defaults_required=True)
    timezone: str
    default_home_view: HomeView = "day"
    theme_color: ThemeColor = "default"
    primary_nav_collapsed: bool = False
    secondary_nav_collapsed: dict[SecondaryPage, bool] = Field(default_factory=dict)


class SettingsPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    timezone: str | None = None
    default_home_view: HomeView | None = None
    theme_color: ThemeColor | None = None
    primary_nav_collapsed: bool | None = None
    secondary_nav_collapsed: dict[SecondaryPage, bool] | None = None

    @field_validator("*")
    @classmethod
    def validate_setting(cls, value, info):
        if value is None:
            raise ValueError("设置不能设为空。")
        return _validate_timezone(value) if info.field_name == "timezone" else value


type DiaryTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
type OptionalDiaryTitle = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


TagName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class TagPageQuery(PageQuery):
    q: str | None = None


class TagWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: TagName
    color: Annotated[str, StringConstraints(strip_whitespace=True, max_length=16)] | None = None


class TagEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    name: str
    color: str | None


class TagListItem(TagEntry):
    diary_count: int


class DiaryWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: OptionalDiaryTitle = ""
    content: str
    diary_date: date
    ai_access: bool = False
    tag_ids: list[UUID] = Field(default_factory=list)


class DiaryPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: OptionalDiaryTitle | None = None
    content: str | None = None
    diary_date: date | None = None
    ai_access: bool | None = None
    tag_ids: list[UUID] | None = None

    @field_validator("*")
    @classmethod
    def require_value(cls, value):
        if value is None:
            raise ValueError("日记字段不能设为空。")
        return value


class DiarySummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    title: OptionalDiaryTitle
    diary_date: date
    ai_access: bool
    revision: int
    created_at: datetime
    updated_at: datetime
    tags: list[TagEntry] = Field(default_factory=list)


class DiaryEntry(DiarySummary):
    content: str


class DiaryListItem(DiarySummary):
    excerpt: str


class AssetEntry(BaseModel):
    id: UUID
    file_name: str
    mime_type: str
    size_bytes: int
    created_at: datetime
    download_url: str


class DiaryPageQuery(PageQuery):
    date_from: date | None = None
    date_to: date | None = None
    tag_ids: list[UUID] | None = None
    q: str | None = None


type SpaceName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class SpaceWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: SpaceName
    description: str | None = None


class SpacePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: SpaceName | None = None
    description: str | None = None
    status: Literal["active", "archived"] | None = None

    @field_validator("name")
    @classmethod
    def nonempty_name(cls, value):
        if value is None:
            raise ValueError("空间名称不能设为空。")
        return value


class SpacePageQuery(PageQuery):
    status: Literal["active", "archived", "all"] = "active"


class SpaceEntry(SpaceWrite):
    id: UUID
    root_canvas_id: UUID
    revision: int
    status: Literal["active", "archived"]
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime


class TextNodeWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    markdown: str = ""
    content_id: UUID | None = None
    type: Literal["text", "image", "file", "plan_ref", "subspace"] = "text"
    asset_id: UUID | None = None
    plan_id: UUID | None = None
    x: float | None = Field(default=None, ge=-1_000_000, le=1_000_000)
    y: float | None = Field(default=None, ge=-1_000_000, le=1_000_000)

    @model_validator(mode="after")
    def check_plan_ref(self):
        if self.type != "text" and not self.title:
            raise ValueError("此节点类型需要名称。")
        if self.type == "plan_ref" and self.plan_id is None:
            raise ValueError("计划引用节点必须指定计划。")
        if self.type != "plan_ref" and self.plan_id is not None:
            raise ValueError("只有计划引用节点可以指定计划。")
        if self.type == "subspace" and (self.content_id is not None or self.asset_id is not None):
            raise ValueError("子空间使用独立内容，不能引用已有内容或文件。")
        return self


class MarkdownWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    markdown: str


NodeColor = Literal["红", "橙", "黄", "绿", "蓝", "紫"]


class CanvasNodePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    color: NodeColor | None = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = None
    asset_id: UUID | None = None


class TextNodeEntry(BaseModel):
    id: UUID
    color: NodeColor | None = None
    revision: int
    title: str
    content_id: UUID
    markdown: str
    content_revision: int
    x: float
    y: float
    width: float
    height: float
    z_index: int
    node_type: Literal["text", "subspace", "image", "file", "plan_ref"] = "text"
    child_canvas_id: UUID | None = None
    asset_id: UUID | None = None
    asset_mime_type: str | None = None
    asset_size_bytes: int | None = None
    asset_created_at: datetime | None = None
    plan_id: UUID | None = None
    plan_title: str | None = None
    plan_status: PlanStatus | None = None


EdgeLineStyle = Literal["solid", "dashed"]


class EdgeWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source_node_id: UUID
    target_node_id: UUID
    label: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    relation_type: Literal["related", "directed"] = "related"
    line_style: EdgeLineStyle = "solid"


class EdgeEntry(EdgeWrite):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    created_at: datetime
    updated_at: datetime
    source_node_title: str | None = None
    target_node_title: str | None = None
    source_canvas_id: UUID | None = None
    target_canvas_id: UUID | None = None


class EdgePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    label: str | None = Field(default=None, max_length=200)
    relation_type: Literal["related", "directed"] | None = None
    line_style: EdgeLineStyle | None = None
    source_node_id: UUID | None = None
    target_node_id: UUID | None = None


class CanvasNodeOption(BaseModel):
    outgoing_node_ids: list[UUID] = Field(default_factory=list)
    id: UUID
    title: str
    canvas_id: UUID
    node_type: Literal["text", "subspace", "image", "file", "plan_ref"] = "text"
    child_canvas_id: UUID | None = None
    x: float
    y: float
    width: float
    height: float


class GroupWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: SpaceName
    node_ids: list[UUID] = Field(min_length=1, max_length=100)


class CanvasDeleteWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    node_ids: list[UUID] = Field(min_length=1, max_length=500)
    confirmed_descendants: int = Field(default=0, ge=0)


class NodePosition(BaseModel):
    model_config = ConfigDict(extra="forbid")
    node_id: UUID
    x: float = Field(ge=-1_000_000, le=1_000_000)
    y: float = Field(ge=-1_000_000, le=1_000_000)
    width: float | None = Field(default=None, ge=80, le=4000)
    height: float | None = Field(default=None, ge=60, le=4000)


class LayoutWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    changes: list[NodePosition] = Field(min_length=1, max_length=500)


class MoveNode(BaseModel):
    model_config = ConfigDict(extra="forbid")
    node_id: UUID
    x: float = Field(ge=-1_000_000, le=1_000_000)
    y: float = Field(ge=-1_000_000, le=1_000_000)


class MoveWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target_canvas_id: UUID
    positions: list[MoveNode] = Field(min_length=1, max_length=100)


class MoveResult(BaseModel):
    source: CanvasEntry
    target: CanvasEntry


class CanvasEntry(BaseModel):
    id: UUID
    workspace_id: UUID
    parent_canvas_id: UUID | None = None
    revision: int
    nodes: list[TextNodeEntry]
    edges: list[EdgeEntry] = Field(default_factory=list)


class PlanBasics(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: DiaryTitle
    description: str | None = Field(default=None, max_length=20_000)
    start_date: date | None = None
    end_date: date | None = None
    deadline: date | None = None
    status: PlanStatus = "pending"

    @model_validator(mode="after")
    def check_dates(self):
        if self.start_date and self.end_date and self.start_date > self.end_date:
            raise ValueError("开始日期不能晚于结束日期。")
        return self


class PlanChildWrite(PlanBasics):
    children: list[PlanChildWrite] = Field(default_factory=list)


class PlanWrite(PlanBasics):
    workspace_id: UUID | None = None
    parent_plan_id: UUID | None = None
    estimated_minutes: int | None = Field(default=None, ge=0, le=1_000_000)
    expected_outcome: str | None = Field(default=None, max_length=20_000)
    priority: PlanPriority = "normal"
    creation_source: Literal["day", "week", "month", "year", "unscheduled", "parent"] | None = None


class PlanCreate(PlanWrite):
    children: list[PlanChildWrite] = Field(default_factory=list)


class PlanEntry(PlanWrite):
    model_config = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)
    id: UUID
    revision: int
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None = None
    # Prompt-only dependency guidance (ADR-010): prerequisites that are not completed
    # yet. It never blocks a write; the client decides how loudly to show it.
    blocked_by: list[UUID] = Field(default_factory=list)


class PlanPageQuery(PageQuery):
    workspace_id: UUID | None = None
    unassigned: bool = False
    parent_plan_id: UUID | None = None
    root_only: bool = False
    date_from: date | None = None
    date_to: date | None = None
    status: PlanStatus | None = None
    priority: PlanPriority | None = None
    q: str | None = Field(default=None, max_length=200)
    unscheduled: bool = False


class PlanTreeQuery(BaseModel):
    """Tree reads are not paginated, but keep the same filter vocabulary."""

    workspace_id: UUID | None = None
    unassigned: bool = False
    date_from: date | None = None
    date_to: date | None = None
    status: PlanStatus | None = None
    priority: PlanPriority | None = None
    q: str | None = Field(default=None, max_length=200)
    unscheduled: bool = False
    single_day: bool = False


class PlanTreeItem(BaseModel):
    plan: PlanEntry
    matches_filter: bool
    children: list[PlanTreeItem] = Field(default_factory=list)


class PlanPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: DiaryTitle | None = None
    description: str | None = None
    parent_plan_id: UUID | None = None
    start_date: date | None = None
    end_date: date | None = None
    deadline: date | None = None
    estimated_minutes: int | None = Field(default=None, ge=0, le=1_000_000)
    expected_outcome: str | None = None
    priority: PlanPriority | None = None
    status: PlanStatus | None = None
    children: list[PlanChildWrite] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def nonempty_title(cls, value):
        if value is None:
            raise ValueError("计划标题不能设为空。")
        return value


class PlanRelationWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source_plan_id: UUID
    target_plan_id: UUID
    relation_type: PlanRelationType = "depends_on"
    description: str | None = Field(default=None, max_length=2_000)


class PlanRelationEntry(PlanRelationWrite):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    created_at: datetime
    updated_at: datetime


class PlanRelationPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    description: str | None = Field(default=None, max_length=2_000)


class PlanRelationPageQuery(PageQuery):
    workspace_id: UUID | None = None
    plan_id: UUID | None = None


# ---------------------------------------------------------------------------
# Manual conversations (v1): user messages only, no assistant generation.
# ---------------------------------------------------------------------------

class ConversationWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scope: Literal["global", "workspace"]
    workspace_id: UUID | None = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)] | None = None

    @model_validator(mode="after")
    def check_scope(self):
        if self.scope == "global" and self.workspace_id is not None:
            raise ValueError("全局会话不能指定成长空间。")
        if self.scope == "workspace" and self.workspace_id is None:
            raise ValueError("空间会话必须指定成长空间。")
        return self


class ConversationEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    scope: Literal["global", "workspace"]
    workspace_id: UUID | None = None
    title: str
    status: Literal["active", "archived"]
    last_message_at: datetime | None = None
    revision: int
    created_at: datetime
    updated_at: datetime


class ConversationPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)] | None = None
    status: Literal["active", "archived"] | None = None

    @field_validator("title", "status")
    @classmethod
    def not_null_when_set(cls, value):
        if value is None:
            raise ValueError("会话标题和状态不能设为空。")
        return value


class ConversationPageQuery(PageQuery):
    scope: Literal["global", "workspace"] | None = None
    workspace_id: UUID | None = None
    status: Literal["active", "archived"] | None = None


class MessageWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20_000)]
    client_message_id: Annotated[str, StringConstraints(min_length=1, max_length=64, pattern=r"^[!-~]+$")]


class MessageEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    conversation_id: UUID
    role: Literal["user"]
    content: str
    sequence: int
    client_message_id: str | None = None
    created_at: datetime


class MessagePageQuery(PageQuery):
    """`cursor` is the last message sequence already returned."""


# ---------------------------------------------------------------------------
# Personal memories and source links (ADR-013).
# ---------------------------------------------------------------------------

EpistemicType = Literal["fact", "self_report", "inference"]
MemoryStatus = Literal["active", "inactive"]
MemorySourceType = Literal["diary", "message", "plan", "workspace", "content", "manual"]


class MemorySourceWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source_type: MemorySourceType
    source_id: UUID | None = None
    note: str | None = Field(default=None, max_length=2_000)

    @model_validator(mode="after")
    def check_source_id(self):
        if self.source_type == "manual" and self.source_id is not None:
            raise ValueError("手工来源不能指定资源 ID。")
        if self.source_type != "manual" and self.source_id is None:
            raise ValueError("该来源类型必须指定资源 ID。")
        return self


class MemorySourceEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    memory_id: UUID
    source_type: MemorySourceType
    source_id: UUID | None = None
    note: str | None = None
    # Resolved for display; `available=false` means the source row is gone but
    # the memory body and the link record were intentionally kept.
    label: str | None = None
    locator: str | None = None
    available: bool = True
    created_at: datetime
    updated_at: datetime


class MemoryWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20_000)]
    epistemic_type: EpistemicType
    importance: int = Field(ge=1, le=5)
    confidence: float | None = Field(default=None, ge=0, le=1)
    status: MemoryStatus = "active"
    valid_from: date | None = None
    valid_until: date | None = None
    sources: list[MemorySourceWrite] = Field(default_factory=list, max_length=50)

    @model_validator(mode="after")
    def check_range(self):
        if self.valid_from and self.valid_until and self.valid_from > self.valid_until:
            raise ValueError("有效开始日期不能晚于结束日期。")
        return self


class MemoryEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    category: str
    title: str
    content: str
    epistemic_type: EpistemicType
    importance: int
    confidence: float | None = None
    status: MemoryStatus
    valid_from: date | None = None
    valid_until: date | None = None
    confirmed_at: datetime | None = None
    revision: int
    created_at: datetime
    updated_at: datetime


class MemoryDetail(BaseModel):
    memory: MemoryEntry
    sources: list[MemorySourceEntry]


class MemoryPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)] | None = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)] | None = None
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20_000)] | None = None
    epistemic_type: EpistemicType | None = None
    importance: int | None = Field(default=None, ge=1, le=5)
    confidence: float | None = Field(default=None, ge=0, le=1)
    status: MemoryStatus | None = None
    valid_from: date | None = None
    valid_until: date | None = None

    @field_validator("category", "title", "content", "epistemic_type", "importance", "status")
    @classmethod
    def not_null_when_set(cls, value):
        if value is None:
            raise ValueError("该字段不能设为空。")
        return value

    @model_validator(mode="after")
    def check_range(self):
        if self.valid_from and self.valid_until and self.valid_from > self.valid_until:
            raise ValueError("有效开始日期不能晚于结束日期。")
        return self


class MemoryPageQuery(PageQuery):
    category: str | None = Field(default=None, max_length=60)
    status: MemoryStatus | None = None
    epistemic_type: EpistemicType | None = None
    q: str | None = Field(default=None, max_length=200)


class MemorySourceOptionsQuery(BaseModel):
    source_type: MemorySourceType
    limit: int = Field(default=50, ge=1, le=100)


class MemorySourceOption(BaseModel):
    id: UUID
    label: str
