"""The ordering of pages and blocks is significant. Coordinates never imply parenthood."""

from collections import defaultdict, deque
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.contracts.v1 import NodeColor

Key = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,80}$")]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Book(Record):
    id: Key
    title: str


class Section(Book):
    book: Key


class Camera(Record):
    x: float
    y: float
    zoom: float = Field(gt=0, le=8)


class Box(Record):
    x: float
    y: float
    width: float = Field(gt=0)
    height: float = Field(gt=0)


class Region(Book):
    display: Literal["原位显示", "展开为章节", "只展开内容", "子页入口", "仅画布显示"] = "原位显示"
    parent: str = ""
    folded: bool = False
    opened: bool = True
    color: Literal["紫", "蓝", "绿", "橙"] = "紫"
    padding: float = Field(default=32, ge=16, le=2000)
    canvas: Camera | None = None
    scroll: float = 0
    view: Literal["doc", "canvas", "graph"] = "canvas"


class NotePage(Book):
    frame: Region | None = None
    independent: bool = False
    regions: list[Region] = []
    activeRegion: str = ""
    home: Camera | None = None
    homeScroll: float = 0
    homeView: Literal["doc", "canvas", "graph"] = "canvas"

    @model_validator(mode="after")
    def validate_regions(self):
        ids = {r.id for r in self.regions}
        if len(ids) != len(self.regions) or (self.activeRegion and self.activeRegion not in ids):
            raise ValueError("区域标识无效")
        if any(r.parent and r.parent not in ids for r in self.regions):
            raise ValueError("找不到上级区域")
        acyclic([(r.parent, r.id) for r in self.regions if r.parent])
        return self


    section: Key
    parent: str = ""
    hidden: bool = False
    folded: bool = False
    view: Literal["doc", "canvas", "graph"] = "doc"
    filter: Literal["全部关系", "文档主干", "局部关系"] = "全部关系"
    canvas: Camera | None = None
    graph: Camera | None = None
    scroll: float = 0
    focus: str = ""
    origin: str = ""


class NoteSource(Record):
    content: UUID
    canvas: UUID
    node: UUID
    version: int
    shared: bool
    excerpt: str = ""


class NoteBlock(Record):
    color: NodeColor | None = None
    spatial: bool = False
    region: str = ""
    autoSize: bool = False
    id: Key
    page: Key
    place: Key
    text: str
    title: str = ""
    # A block is ordinary Markdown unless it is one of the two teaching nodes.
    # formula stores LaTeX; html/css/js are the editable parts of a live demo.
    kind: Literal["text", "formula", "demo"] = "text"
    formula: str = ""
    html: str = ""
    css: str = ""
    js: str = ""
    parent: str = ""
    parentLabel: str = Field(default="", max_length=10, pattern=r"^\S*$")
    ref: str = ""
    window: str = ""
    display: Literal["嵌入画布", "子页入口", "展开为章节", "只展开内容", "仅画布显示"] = "子页入口"
    detail: Literal["自动", "仅标题", "摘要", "原位编辑"] = "自动"
    folded: bool = False
    group: str = ""
    compact: bool = False
    heading: bool = False
    font: int = Field(default=16, ge=10, le=48)
    canvas: Box
    graph: Box
    camera: Camera | None = None
    windowWidth: float = Field(default=650, ge=200)
    windowHeight: float = Field(default=310, ge=160)
    source: NoteSource | None = None


class NoteLink(Record):
    logical: bool = False
    id: Key
    start: Key
    end: Key
    label: str = Field(min_length=1, max_length=10, pattern=r"^\S+$")


def acyclic(arcs: list[tuple[str, str]]) -> None:
    children = defaultdict(list)
    incoming = defaultdict(int)
    for a, b in arcs:
        children[a].append(b)
        incoming[b] += 1
        incoming.setdefault(a, 0)
    ready = deque(k for k, degree in incoming.items() if not degree)
    while ready:
        for child in children[ready.popleft()]:
            incoming[child] -= 1
            if not incoming[child]:
                ready.append(child)
    if any(incoming.values()):
        raise ValueError("目录层级不能成环。")


class Library(Record):
    books: list[Book]
    sections: list[Section]
    pages: list[NotePage]
    blocks: list[NoteBlock]
    links: list[NoteLink]
    current: str = Field(max_length=80)
    emptySection: Key | None = None

    def validate_spaces(self, previous: "Library | None" = None):
        # Old clients allowed embedding cycles and stale region ids. Allow reading
        # and unrelated edits, but never introduce a new invalid assignment or arc.
        regions = {p.id: {r.id for r in p.regions} for p in self.pages}
        old = {b.id: b for b in previous.blocks} if previous else {}
        windows = defaultdict(set)
        added = set()
        for b in self.blocks:
            prior = old.get(b.id)
            if b.region and b.region not in regions[b.place] and (
                not prior or (prior.place, prior.region) != (b.place, b.region)
                or any(p.id == b.place and any(r.id == b.region for r in p.regions) for p in previous.pages)
            ):
                raise ValueError("区域必须属于节点所在画布。")
            if b.window:
                windows[b.place].add(b.window)
                if not prior or (prior.place, prior.window) != (b.place, b.window):
                    added.add((b.place, b.window))
        for start, end in added:
            seen, pending = set(), [end]
            while pending:
                page = pending.pop()
                if page == start:
                    raise ValueError("画布不能嵌入自身或形成循环。")
                if page not in seen:
                    seen.add(page)
                    pending.extend(windows[page])

    @model_validator(mode="after")
    def structure(self):
        books = {b.id for b in self.books}
        sections = {s.id for s in self.sections}
        pages = {p.id: p for p in self.pages}
        blocks = {b.id: b for b in self.blocks}
        for items in (self.books, self.sections, self.pages, self.blocks, self.links):
            if len({i.id for i in items}) != len(items):
                raise ValueError("标识重复。")
        occupied = {p.section for p in self.pages}
        empty = self.current == "" and self.emptySection in sections - occupied
        if ((self.current not in pages and not empty) or {s.book for s in self.sections} != books
                or not occupied <= sections):
            raise ValueError("不存在的知识库或页面。")
        for p in self.pages:
            if p.section not in sections or (p.parent and (
                p.parent not in pages or pages[p.parent].section != p.section
            )):
                raise ValueError("页面层级错误。")
        acyclic([(p.parent, p.id) for p in self.pages if p.parent])
        shared = set()
        for b in self.blocks:
            if b.page not in pages or b.place not in pages or (b.window and b.window not in pages):
                raise ValueError("内容所属页面不存在。")
            if b.ref and (b.ref not in blocks or blocks[b.ref].ref or b.window):
                raise ValueError("引用必须指向原件。")
            if b.parent and (b.parent not in blocks or blocks[b.parent].page != b.page):
                raise ValueError("章节归属错误。")
            if b.source and b.source.shared:
                if b.source.content in shared:
                    raise ValueError("请引用已收录的原件。")
                shared.add(b.source.content)
        arcs = [(b.parent, b.id) for b in self.blocks if b.parent]
        for link in self.links:
            if link.start == link.end or link.start not in blocks or link.end not in blocks:
                raise ValueError("连线端点错误。")
        acyclic(arcs)
        return self
