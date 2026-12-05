"""Manual conversations for the v1 product.

Deliberately separate from the legacy AI workbench tables (`conversations` /
`messages`): those rows belong to the retiring planner and require a legacy
workspace. A v1 conversation can be global (no workspace) or scoped to a growth
space, and never produces assistant content in V0.1 (ADR-005, ADR-013).
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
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


class V1Conversation(UuidPk, TimestampMixin, Base):
    __tablename__ = "v1_conversations"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True,
    )
    scope: Mapped[str] = mapped_column(String(16))
    workspace_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("growth_spaces.id", ondelete="CASCADE"), index=True,
    )
    title: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(
        String(16), default="active", server_default=text("'active'"),
    )
    last_message_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    revision: Mapped[int] = mapped_column(Integer, default=1)

    __table_args__ = (
        CheckConstraint("scope IN ('global', 'workspace')", name="ck_v1_conversations_scope"),
        CheckConstraint(
            "status IN ('active', 'archived')", name="ck_v1_conversations_status",
        ),
        CheckConstraint(
            "(scope = 'global' AND workspace_id IS NULL) OR "
            "(scope = 'workspace' AND workspace_id IS NOT NULL)",
            name="ck_v1_conversations_scope_workspace",
        ),
        Index("ix_v1_conversations_user_scope_status", "user_id", "scope", "status"),
    )


class V1Message(UuidPk, Base):
    __tablename__ = "v1_messages"

    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("v1_conversations.id", ondelete="CASCADE"), index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True,
    )
    role: Mapped[str] = mapped_column(String(16), default="user", server_default=text("'user'"))
    content: Mapped[str] = mapped_column(Text)
    sequence: Mapped[int] = mapped_column(Integer)
    # Client-generated id for retry de-duplication; nullable for legacy/imported rows.
    client_message_id: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, nullable=False)

    __table_args__ = (
        CheckConstraint("role = 'user'", name="ck_v1_messages_user_only"),
        UniqueConstraint("conversation_id", "sequence", name="uq_v1_messages_conversation_sequence"),
        Index(
            "uq_v1_messages_client_message_id",
            "conversation_id", "client_message_id",
            unique=True,
            sqlite_where=text("client_message_id IS NOT NULL"),
            postgresql_where=text("client_message_id IS NOT NULL"),
        ),
    )
