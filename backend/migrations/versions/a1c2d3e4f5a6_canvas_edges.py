"""Create logical edges between canvas nodes."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import UtcDateTime

revision = "a1c2d3e4f5a6"
down_revision = "f17b2c9d4e01"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "edges",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("source_node_id", sa.Uuid(), nullable=False),
        sa.Column("target_node_id", sa.Uuid(), nullable=False),
        sa.Column("label", sa.String(200), nullable=True),
        sa.Column("relation_type", sa.String(16), nullable=False),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_edges"),
        sa.ForeignKeyConstraint(
            ["workspace_id"], ["growth_spaces.id"],
            name="fk_edges_workspace_id_growth_spaces", ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["source_node_id"], ["nodes.id"],
            name="fk_edges_source_node_id_nodes", ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["target_node_id"], ["nodes.id"],
            name="fk_edges_target_node_id_nodes", ondelete="CASCADE",
        ),
        sa.CheckConstraint("source_node_id <> target_node_id", name="ck_edges_no_self_loop"),
        sa.UniqueConstraint(
            "source_node_id", "target_node_id", "relation_type",
            name="uq_edges_endpoints_relation",
        ),
    )
    op.create_index("ix_edges_workspace_id", "edges", ["workspace_id"])
    op.create_index("ix_edges_source_node_id", "edges", ["source_node_id"])
    op.create_index("ix_edges_target_node_id", "edges", ["target_node_id"])


def downgrade() -> None:
    op.drop_table("edges")
