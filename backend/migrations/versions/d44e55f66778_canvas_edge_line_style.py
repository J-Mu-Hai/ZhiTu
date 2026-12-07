"""Add a presentation style to canvas edges."""

import sqlalchemy as sa
from alembic import op

revision = "d44e55f66778"
down_revision = "c33d44e55f66"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("edges", sa.Column("line_style", sa.String(16), server_default="solid", nullable=False))


def downgrade() -> None:
    op.drop_column("edges", "line_style")
