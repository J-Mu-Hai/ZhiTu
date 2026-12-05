"""User-maintained personal memories and their source links (ADR-013).

A memory is an independent atom: editing or deleting a diary/plan does not
rewrite it. Source rows are *pointers* with no foreign key, because the target
type is polymorphic; the service validates ownership when a link is created and
drops the link when the source is deleted. The memory body is never copied from
the source.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, TimestampMixin, UtcDateTime, UuidPk


class Memory(UuidPk, TimestampMixin, Base):
    __tablename__ = "memories"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True,
    )
    category: Mapped[str] = mapped_column(String(60))
    title: Mapped[str] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text)
    epistemic_type: Mapped[str] = mapped_column(String(16))
    importance: Mapped[int] = mapped_column(Integer)
    confidence: Mapped[float | None] = mapped_column(Float)
    status: Mapped[str] = mapped_column(
        String(16), default="active", server_default=text("'active'"),
    )
    valid_from: Mapped[date | None] = mapped_column(Date)
    valid_until: Mapped[date | None] = mapped_column(Date)
    # Set when the user creates or explicitly edits the memory content. It means
    # "the user confirmed this entry", not "the fact was externally verified".
    confirmed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    revision: Mapped[int] = mapped_column(Integer, default=1)

    __table_args__ = (
        CheckConstraint(
            "epistemic_type IN ('fact', 'self_report', 'inference')",
            name="ck_memories_epistemic_type",
        ),
        CheckConstraint("importance BETWEEN 1 AND 5", name="ck_memories_importance"),
        CheckConstraint(
            "confidence IS NULL OR (confidence >= 0 AND confidence <= 1)",
            name="ck_memories_confidence",
        ),
        CheckConstraint("status IN ('active', 'inactive')", name="ck_memories_status"),
        CheckConstraint(
            "valid_from IS NULL OR valid_until IS NULL OR valid_from <= valid_until",
            name="ck_memories_valid_range",
        ),
        Index("ix_memories_user_status_category", "user_id", "status", "category"),
    )


class MemorySource(UuidPk, TimestampMixin, Base):
    __tablename__ = "memory_sources"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True,
    )
    memory_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("memories.id", ondelete="CASCADE"), index=True,
    )
    source_type: Mapped[str] = mapped_column(String(16))
    source_id: Mapped[uuid.UUID | None] = mapped_column(index=True)
    note: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        CheckConstraint(
            "source_type IN ('diary', 'message', 'plan', 'workspace', 'content', 'manual')",
            name="ck_memory_sources_type",
        ),
        CheckConstraint(
            "source_id IS NOT NULL OR source_type = 'manual'",
            name="ck_memory_sources_manual_null",
        ),
        CheckConstraint(
            "source_type <> 'manual' OR source_id IS NULL",
            name="ck_memory_sources_manual_no_id",
        ),
        UniqueConstraint(
            "memory_id", "source_type", "source_id",
            name="uq_memory_sources_memory_type_source",
        ),
        Index("ix_memory_sources_type_source", "source_type", "source_id"),
    )
