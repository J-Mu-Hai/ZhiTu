"""Persist the browser app preferences."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import JsonDict

revision = "b73f451ce802"
down_revision = "a62e287c309e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("web_settings", JsonDict(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_column("web_settings")
