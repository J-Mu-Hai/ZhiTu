"""Private knowledge libraries, preserving the original memories."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import JsonDict

revision = "e55f66778899"
down_revision = "d44e55f66778"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "knowledge_libraries",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("state", JsonDict(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("knowledge_libraries")
