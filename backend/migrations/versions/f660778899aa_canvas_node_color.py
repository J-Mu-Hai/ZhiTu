"""Optional color on each growth canvas node."""

import sqlalchemy as sa
from alembic import op

revision = "f660778899aa"
down_revision = "e55f66778899"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("nodes", sa.Column("color", sa.String(8), nullable=True))


def downgrade() -> None:
    op.drop_column("nodes", "color")
