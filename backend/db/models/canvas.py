import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, TimestampMixin, UtcDateTime, UuidPk


class GrowthSpace(UuidPk, TimestampMixin, Base):
    __tablename__ = "growth_spaces"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(Text)
    archived_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    revision: Mapped[int] = mapped_column(Integer, default=1)


class Canvas(UuidPk, TimestampMixin, Base):
    __tablename__ = "canvases"

    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("growth_spaces.id", ondelete="CASCADE"))
    is_root: Mapped[bool] = mapped_column(Boolean)
    # The node in the parent canvas through which this canvas is entered.
    # Kept as a plain UUID (application-validated) so the first SQLite migration
    # does not have to recreate the canvases table for a self-referencing FK.
    parent_node_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), index=True)
    revision: Mapped[int] = mapped_column(Integer, default=1)

    __table_args__ = (
        Index("uq_canvases_root_workspace", "workspace_id", unique=True,
              sqlite_where=text("is_root"), postgresql_where=text("is_root")),
    )


class CanvasContent(UuidPk, TimestampMixin, Base):
    __tablename__ = "contents"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    markdown: Mapped[str] = mapped_column(Text)
    asset_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("assets.id"))
    revision: Mapped[int] = mapped_column(Integer, default=1)


class CanvasNode(UuidPk, TimestampMixin, Base):
    __tablename__ = "nodes"

    canvas_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("canvases.id", ondelete="CASCADE"), index=True)
    content_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("contents.id"))
    title: Mapped[str] = mapped_column(String(120))
    node_type: Mapped[str] = mapped_column(String(16), default="text", server_default=text("'text'"))
    # Only set for node_type == "plan_ref": the canvas links to a real plan in the
    # same space instead of copying it. The plan row stays the source of truth.
    plan_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("plans.id"), index=True)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    # Geometry lives with the node (view), never with the shared content.
    color: Mapped[str | None] = mapped_column(String(8))
    x: Mapped[float] = mapped_column(Float, default=40, server_default=text("40"))
    y: Mapped[float] = mapped_column(Float, default=40, server_default=text("40"))
    width: Mapped[float] = mapped_column(Float, default=220, server_default=text("220"))
    height: Mapped[float] = mapped_column(Float, default=160, server_default=text("160"))
    z_index: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))


class CanvasEdge(UuidPk, TimestampMixin, Base):
    __tablename__ = "edges"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("growth_spaces.id", ondelete="CASCADE"), index=True,
    )
    source_node_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("nodes.id", ondelete="CASCADE"), index=True,
    )
    target_node_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("nodes.id", ondelete="CASCADE"), index=True,
    )
    label: Mapped[str | None] = mapped_column(String(200))
    relation_type: Mapped[str] = mapped_column(String(16), default="related")
    line_style: Mapped[str] = mapped_column(String(16), default="solid", server_default="solid")

    __table_args__ = (
        CheckConstraint("source_node_id <> target_node_id", name="ck_edges_no_self_loop"),
        UniqueConstraint(
            "source_node_id", "target_node_id", "relation_type",
            name="uq_edges_endpoints_relation",
        ),
    )
