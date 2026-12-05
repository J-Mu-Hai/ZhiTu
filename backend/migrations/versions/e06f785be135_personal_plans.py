"""Create the common plan data source."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import UtcDateTime

revision = "e06f785be135"
down_revision = "d95e674af024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "plans",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("workspace_id", sa.Uuid()),
        sa.Column("parent_plan_id", sa.Uuid()),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("start_date", sa.Date()),
        sa.Column("end_date", sa.Date()),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_plans"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_plans_user_id_users", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["workspace_id"], ["growth_spaces.id"], name="fk_plans_workspace_id_growth_spaces"),
        sa.ForeignKeyConstraint(["parent_plan_id"], ["plans.id"], name="fk_plans_parent_plan_id_plans"),
    )
    op.create_index("ix_plans_user_id", "plans", ["user_id"])
    op.create_index("ix_plans_workspace_id", "plans", ["workspace_id"])


def downgrade() -> None:
    op.drop_table("plans")
