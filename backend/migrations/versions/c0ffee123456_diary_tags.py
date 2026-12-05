"""Create user-defined diary tags and their associations."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import UtcDateTime

revision = "c0ffee123456"
down_revision = "a1c2d3e4f5a6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "tags",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(40), nullable=False),
        sa.Column("normalized_name", sa.String(40), nullable=False),
        sa.Column("color", sa.String(16), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_tags"),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_tags_user_id_users", ondelete="CASCADE",
        ),
        sa.UniqueConstraint("user_id", "normalized_name", name="uq_tags_user_normalized"),
    )
    op.create_index("ix_tags_user_id", "tags", ["user_id"])
    op.create_table(
        "diary_tags",
        sa.Column("diary_id", sa.Uuid(), nullable=False),
        sa.Column("tag_id", sa.Uuid(), nullable=False),
        sa.PrimaryKeyConstraint("diary_id", "tag_id", name="pk_diary_tags"),
        sa.ForeignKeyConstraint(
            ["diary_id"], ["diaries.id"], name="fk_diary_tags_diary_id_diaries", ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["tag_id"], ["tags.id"], name="fk_diary_tags_tag_id_tags", ondelete="CASCADE",
        ),
    )


def downgrade() -> None:
    op.drop_table("diary_tags")
    op.drop_table("tags")
