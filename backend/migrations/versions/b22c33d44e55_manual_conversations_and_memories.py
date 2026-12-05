"""Create manual conversations and personal memories."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import UtcDateTime

revision = "b22c33d44e55"
down_revision = "a11b22c33d44"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "v1_conversations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("scope", sa.String(16), nullable=False),
        sa.Column("workspace_id", sa.Uuid(), nullable=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default=sa.text("'active'")),
        sa.Column("last_message_at", UtcDateTime(), nullable=True),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_v1_conversations")),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"],
            name=op.f("fk_v1_conversations_user_id_users"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["workspace_id"], ["growth_spaces.id"],
            name=op.f("fk_v1_conversations_workspace_id_growth_spaces"), ondelete="CASCADE",
        ),
        sa.CheckConstraint(
            "scope IN ('global', 'workspace')",
            name=op.f("ck_v1_conversations_ck_v1_conversations_scope"),
        ),
        sa.CheckConstraint(
            "status IN ('active', 'archived')",
            name=op.f("ck_v1_conversations_ck_v1_conversations_status"),
        ),
        sa.CheckConstraint(
            "(scope = 'global' AND workspace_id IS NULL) OR "
            "(scope = 'workspace' AND workspace_id IS NOT NULL)",
            name=op.f("ck_v1_conversations_ck_v1_conversations_scope_workspace"),
        ),
    )
    op.create_index("ix_v1_conversations_user_id", "v1_conversations", ["user_id"])
    op.create_index("ix_v1_conversations_workspace_id", "v1_conversations", ["workspace_id"])
    op.create_index(
        "ix_v1_conversations_user_scope_status", "v1_conversations",
        ["user_id", "scope", "status"],
    )

    op.create_table(
        "v1_messages",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("conversation_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("role", sa.String(16), nullable=False, server_default=sa.text("'user'")),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("client_message_id", sa.String(64), nullable=True),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_v1_messages")),
        sa.ForeignKeyConstraint(
            ["conversation_id"], ["v1_conversations.id"],
            name=op.f("fk_v1_messages_conversation_id_v1_conversations"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"],
            name=op.f("fk_v1_messages_user_id_users"), ondelete="CASCADE",
        ),
        sa.CheckConstraint("role = 'user'", name=op.f("ck_v1_messages_ck_v1_messages_user_only")),
        sa.UniqueConstraint(
            "conversation_id", "sequence", name=op.f("uq_v1_messages_conversation_sequence"),
        ),
    )
    op.create_index("ix_v1_messages_conversation_id", "v1_messages", ["conversation_id"])
    op.create_index("ix_v1_messages_user_id", "v1_messages", ["user_id"])
    op.create_index(
        "uq_v1_messages_client_message_id", "v1_messages",
        ["conversation_id", "client_message_id"], unique=True,
        sqlite_where=sa.text("client_message_id IS NOT NULL"),
        postgresql_where=sa.text("client_message_id IS NOT NULL"),
    )

    op.create_table(
        "memories",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("category", sa.String(60), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("epistemic_type", sa.String(16), nullable=False),
        sa.Column("importance", sa.Integer(), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=True),
        sa.Column("status", sa.String(16), nullable=False, server_default=sa.text("'active'")),
        sa.Column("valid_from", sa.Date(), nullable=True),
        sa.Column("valid_until", sa.Date(), nullable=True),
        sa.Column("confirmed_at", UtcDateTime(), nullable=True),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_memories")),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_memories_user_id_users"), ondelete="CASCADE",
        ),
        sa.CheckConstraint(
            "epistemic_type IN ('fact', 'self_report', 'inference')",
            name=op.f("ck_memories_ck_memories_epistemic_type"),
        ),
        sa.CheckConstraint(
            "importance BETWEEN 1 AND 5", name=op.f("ck_memories_ck_memories_importance"),
        ),
        sa.CheckConstraint(
            "confidence IS NULL OR (confidence >= 0 AND confidence <= 1)",
            name=op.f("ck_memories_ck_memories_confidence"),
        ),
        sa.CheckConstraint(
            "status IN ('active', 'inactive')", name=op.f("ck_memories_ck_memories_status"),
        ),
        sa.CheckConstraint(
            "valid_from IS NULL OR valid_until IS NULL OR valid_from <= valid_until",
            name=op.f("ck_memories_ck_memories_valid_range"),
        ),
    )
    op.create_index("ix_memories_user_id", "memories", ["user_id"])
    op.create_index(
        "ix_memories_user_status_category", "memories", ["user_id", "status", "category"],
    )

    op.create_table(
        "memory_sources",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("memory_id", sa.Uuid(), nullable=False),
        sa.Column("source_type", sa.String(16), nullable=False),
        sa.Column("source_id", sa.Uuid(), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_memory_sources")),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"],
            name=op.f("fk_memory_sources_user_id_users"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["memory_id"], ["memories.id"],
            name=op.f("fk_memory_sources_memory_id_memories"), ondelete="CASCADE",
        ),
        sa.CheckConstraint(
            "source_type IN ('diary', 'message', 'plan', 'workspace', 'content', 'manual')",
            name=op.f("ck_memory_sources_ck_memory_sources_type"),
        ),
        sa.CheckConstraint(
            "source_id IS NOT NULL OR source_type = 'manual'",
            name=op.f("ck_memory_sources_ck_memory_sources_manual_null"),
        ),
        sa.CheckConstraint(
            "source_type <> 'manual' OR source_id IS NULL",
            name=op.f("ck_memory_sources_ck_memory_sources_manual_no_id"),
        ),
        sa.UniqueConstraint(
            "memory_id", "source_type", "source_id",
            name=op.f("uq_memory_sources_memory_type_source"),
        ),
    )
    op.create_index("ix_memory_sources_user_id", "memory_sources", ["user_id"])
    op.create_index("ix_memory_sources_memory_id", "memory_sources", ["memory_id"])
    op.create_index("ix_memory_sources_source_id", "memory_sources", ["source_id"])
    op.create_index(
        "ix_memory_sources_type_source", "memory_sources", ["source_type", "source_id"],
    )


def downgrade() -> None:
    op.drop_table("memory_sources")
    op.drop_table("memories")
    op.drop_table("v1_messages")
    op.drop_table("v1_conversations")
