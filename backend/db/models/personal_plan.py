import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, TimestampMixin, UtcDateTime, UuidPk


class PersonalPlan(UuidPk, TimestampMixin, Base):
    __tablename__ = "plans"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    workspace_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("growth_spaces.id"), index=True)
    parent_plan_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("plans.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    creation_source: Mapped[str | None] = mapped_column(String(16))
    start_date: Mapped[date | None] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date)
    # Calendar date, not a timestamp: "due that day" is a human calendar fact and must
    # not shift when the server's UTC clock crosses midnight (ADR-011).
    deadline: Mapped[date | None] = mapped_column(Date)
    estimated_minutes: Mapped[int | None] = mapped_column(Integer)
    expected_outcome: Mapped[str | None] = mapped_column(Text)
    priority: Mapped[str] = mapped_column(
        String(16), default="normal", server_default=text("'normal'"),
    )
    status: Mapped[str] = mapped_column(
        String(16), default="pending", server_default=text("'pending'"),
    )
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    revision: Mapped[int] = mapped_column(Integer, default=1)

    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'in_progress', 'completed', 'cancelled')",
            name="ck_plans_status",
        ),
        CheckConstraint(
            "priority IN ('low', 'normal', 'high')",
            name="ck_plans_priority",
        ),
        CheckConstraint(
            "estimated_minutes IS NULL OR estimated_minutes >= 0",
            name="ck_plans_estimated_minutes",
        ),
    )


class PlanRelation(UuidPk, TimestampMixin, Base):
    """Dependency or association between two plans.

    `depends_on` reads "source depends on target": source cannot truly progress until
    the target is done. V0.1 treats that as guidance, not a hard write block (ADR-010).
    `related` is undirected; endpoints are stored in a normalized order so a reversed
    submit cannot create a duplicate row.
    """

    __tablename__ = "plan_relations"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    source_plan_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("plans.id"), index=True)
    target_plan_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("plans.id"), index=True)
    relation_type: Mapped[str] = mapped_column(String(16))
    description: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        CheckConstraint("source_plan_id <> target_plan_id", name="ck_plan_relations_no_self_loop"),
        CheckConstraint(
            "relation_type IN ('depends_on', 'related')",
            name="ck_plan_relations_type",
        ),
        UniqueConstraint(
            "source_plan_id", "target_plan_id", "relation_type",
            name="uq_plan_relations_endpoints_type",
        ),
    )
