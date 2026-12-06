"""Record the creation context for tasks."""

import sqlalchemy as sa
from alembic import op

revision = "c33d44e55f66"
down_revision = "b22c33d44e55"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("plans", sa.Column("creation_source", sa.String(16), nullable=True))


def downgrade() -> None:
    op.drop_column("plans", "creation_source")
