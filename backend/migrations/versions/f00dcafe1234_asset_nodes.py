"""Allow canvas contents to point at a private asset."""

import sqlalchemy as sa
from alembic import op

revision = "f00dcafe1234"
down_revision = "e0a1b2c3d4e5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("contents") as batch:
        batch.add_column(sa.Column("asset_id", sa.Uuid(), nullable=True))
        batch.create_foreign_key(
            "fk_contents_asset_id_assets", "assets", ["asset_id"], ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("contents") as batch:
        batch.drop_constraint("fk_contents_asset_id_assets", type_="foreignkey")
        batch.drop_column("asset_id")
