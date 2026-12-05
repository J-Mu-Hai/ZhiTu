"""Add node geometry for persistent canvas layout."""

import sqlalchemy as sa
from alembic import op

revision = "f17b2c9d4e01"
down_revision = "e06f785be135"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("canvases", sa.Column("parent_node_id", sa.Uuid(), nullable=True))
    op.create_index("ix_canvases_parent_node_id", "canvases", ["parent_node_id"])
    op.add_column("nodes", sa.Column("node_type", sa.String(16), nullable=False, server_default=sa.text("'text'")))
    op.add_column("nodes", sa.Column("x", sa.Float(), nullable=False, server_default=sa.text("40")))
    op.add_column("nodes", sa.Column("y", sa.Float(), nullable=False, server_default=sa.text("40")))
    op.add_column("nodes", sa.Column("width", sa.Float(), nullable=False, server_default=sa.text("220")))
    op.add_column("nodes", sa.Column("height", sa.Float(), nullable=False, server_default=sa.text("160")))
    op.add_column("nodes", sa.Column("z_index", sa.Integer(), nullable=False, server_default=sa.text("0")))


def downgrade() -> None:
    for column in ("node_type", "z_index", "height", "width", "y", "x"):
        op.drop_column("nodes", column)
    op.drop_index("ix_canvases_parent_node_id", table_name="canvases")
    op.drop_column("canvases", "parent_node_id")
