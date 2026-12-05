"""Store versioned API idempotency outcomes with their writes."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import JsonDict, UtcDateTime

revision = "a62e287c309e"
down_revision = "e7f8a9b0c1d2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "api_idempotency",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("operation_key", sa.String(64), nullable=False),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column("status_code", sa.Integer(), nullable=True),
        sa.Column("result", JsonDict(), nullable=True),
        sa.Column("etag", sa.Text(), nullable=True),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_api_idempotency_user_id_users", ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", "operation_key", name="pk_api_idempotency"),
    )


def downgrade() -> None:
    op.drop_table("api_idempotency")
