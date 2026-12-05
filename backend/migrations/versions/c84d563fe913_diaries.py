"""Store private Markdown diaries."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import UtcDateTime

revision = "c84d563fe913"
down_revision = "b73f451ce802"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "diaries",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("diary_date", sa.Date(), nullable=False),
        sa.Column("ai_access", sa.Boolean(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_diaries_user_id_users", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_diaries"),
    )
    op.create_index("ix_diaries_user_date_id", "diaries", ["user_id", "diary_date", "created_at", "id"])


def downgrade() -> None:
    op.drop_table("diaries")
