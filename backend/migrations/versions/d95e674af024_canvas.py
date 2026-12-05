"""Create independent growth spaces, canvases and text content."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import UtcDateTime

revision = "d95e674af024"
down_revision = "c84d563fe913"
branch_labels = None
depends_on = None


def audit():
    return (
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
    )


def owner(table, column, target, *, cascade=True):
    return sa.ForeignKeyConstraint(
        [column], [f"{target}.id"], name=f"fk_{table}_{column}_{target}",
        ondelete="CASCADE" if cascade else None,
    )


def upgrade() -> None:
    op.create_table(
        "growth_spaces", *audit(),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        owner("growth_spaces", "user_id", "users"), sa.PrimaryKeyConstraint("id", name="pk_growth_spaces"),
    )
    op.create_index("ix_growth_spaces_user_id", "growth_spaces", ["user_id"])
    op.create_table(
        "canvases", *audit(),
        sa.Column("workspace_id", sa.Uuid(), nullable=False),
        sa.Column("is_root", sa.Boolean(), nullable=False),
        owner("canvases", "workspace_id", "growth_spaces"), sa.PrimaryKeyConstraint("id", name="pk_canvases"),
    )
    op.create_index("uq_canvases_root_workspace", "canvases", ["workspace_id"], unique=True,
                    sqlite_where=sa.text("is_root"), postgresql_where=sa.text("is_root"))
    op.create_table(
        "contents", *audit(),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("markdown", sa.Text(), nullable=False),
        owner("contents", "user_id", "users"), sa.PrimaryKeyConstraint("id", name="pk_contents"),
    )
    op.create_table(
        "nodes", *audit(),
        sa.Column("canvas_id", sa.Uuid(), nullable=False),
        sa.Column("content_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(120), nullable=False),
        owner("nodes", "canvas_id", "canvases"),
        owner("nodes", "content_id", "contents", cascade=False),
        sa.PrimaryKeyConstraint("id", name="pk_nodes"),
    )
    op.create_index("ix_nodes_canvas_id", "nodes", ["canvas_id"])


def downgrade() -> None:
    for table in ("nodes", "contents", "canvases", "growth_spaces"):
        op.drop_table(table)
