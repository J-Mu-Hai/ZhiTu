"""Add plan execution fields, dependencies and canvas plan references."""

import sqlalchemy as sa
from alembic import op

from backend.db.base import UtcDateTime

revision = "a11b22c33d44"
down_revision = "f00dcafe1234"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("plans") as batch:
        batch.add_column(sa.Column("description", sa.Text(), nullable=True))
        batch.add_column(sa.Column("deadline", sa.Date(), nullable=True))
        batch.add_column(sa.Column("estimated_minutes", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("expected_outcome", sa.Text(), nullable=True))
        batch.add_column(sa.Column(
            "priority", sa.String(16), nullable=False, server_default=sa.text("'normal'"),
        ))
        batch.add_column(sa.Column(
            "status", sa.String(16), nullable=False, server_default=sa.text("'pending'"),
        ))
        batch.add_column(sa.Column("completed_at", UtcDateTime(), nullable=True))
        batch.create_check_constraint(
            op.f("ck_plans_ck_plans_status"),
            "status IN ('pending', 'in_progress', 'completed', 'cancelled')",
        )
        batch.create_check_constraint(
            op.f("ck_plans_ck_plans_priority"),
            "priority IN ('low', 'normal', 'high')",
        )
        batch.create_check_constraint(
            op.f("ck_plans_ck_plans_estimated_minutes"),
            "estimated_minutes IS NULL OR estimated_minutes >= 0",
        )
    op.create_index("ix_plans_parent_plan_id", "plans", ["parent_plan_id"])

    op.create_table(
        "plan_relations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("source_plan_id", sa.Uuid(), nullable=False),
        sa.Column("target_plan_id", sa.Uuid(), nullable=False),
        sa.Column("relation_type", sa.String(16), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_at", UtcDateTime(), nullable=False),
        sa.Column("updated_at", UtcDateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_plan_relations")),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"],
            name=op.f("fk_plan_relations_user_id_users"), ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["source_plan_id"], ["plans.id"],
            name=op.f("fk_plan_relations_source_plan_id_plans"),
        ),
        sa.ForeignKeyConstraint(
            ["target_plan_id"], ["plans.id"],
            name=op.f("fk_plan_relations_target_plan_id_plans"),
        ),
        sa.CheckConstraint(
            "source_plan_id <> target_plan_id",
            name=op.f("ck_plan_relations_ck_plan_relations_no_self_loop"),
        ),
        sa.CheckConstraint(
            "relation_type IN ('depends_on', 'related')",
            name=op.f("ck_plan_relations_ck_plan_relations_type"),
        ),
        sa.UniqueConstraint(
            "source_plan_id", "target_plan_id", "relation_type",
            name=op.f("uq_plan_relations_endpoints_type"),
        ),
    )
    op.create_index("ix_plan_relations_user_id", "plan_relations", ["user_id"])
    op.create_index("ix_plan_relations_source_plan_id", "plan_relations", ["source_plan_id"])
    op.create_index("ix_plan_relations_target_plan_id", "plan_relations", ["target_plan_id"])

    with op.batch_alter_table("nodes") as batch:
        batch.add_column(sa.Column("plan_id", sa.Uuid(), nullable=True))
        batch.create_foreign_key(
            op.f("fk_nodes_plan_id_plans"), "plans", ["plan_id"], ["id"],
        )
    op.create_index("ix_nodes_plan_id", "nodes", ["plan_id"])


def downgrade() -> None:
    op.drop_index("ix_nodes_plan_id", table_name="nodes")
    with op.batch_alter_table("nodes") as batch:
        batch.drop_constraint(op.f("fk_nodes_plan_id_plans"), type_="foreignkey")
        batch.drop_column("plan_id")

    op.drop_index("ix_plan_relations_target_plan_id", table_name="plan_relations")
    op.drop_index("ix_plan_relations_source_plan_id", table_name="plan_relations")
    op.drop_index("ix_plan_relations_user_id", table_name="plan_relations")
    op.drop_table("plan_relations")

    op.drop_index("ix_plans_parent_plan_id", table_name="plans")
    with op.batch_alter_table("plans") as batch:
        batch.drop_constraint(op.f("ck_plans_ck_plans_estimated_minutes"), type_="check")
        batch.drop_constraint(op.f("ck_plans_ck_plans_priority"), type_="check")
        batch.drop_constraint(op.f("ck_plans_ck_plans_status"), type_="check")
        batch.drop_column("completed_at")
        batch.drop_column("status")
        batch.drop_column("priority")
        batch.drop_column("expected_outcome")
        batch.drop_column("estimated_minutes")
        batch.drop_column("deadline")
        batch.drop_column("description")
