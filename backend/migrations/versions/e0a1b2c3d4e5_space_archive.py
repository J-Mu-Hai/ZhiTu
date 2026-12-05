"""Add a recoverable archive timestamp to growth spaces."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import UtcDateTime

revision = "e0a1b2c3d4e5"
down_revision = "d00dfeed1234"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("growth_spaces", sa.Column("archived_at", UtcDateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("growth_spaces", "archived_at")
