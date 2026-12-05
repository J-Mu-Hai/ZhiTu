import uuid
from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, TimestampMixin, UuidPk


class Diary(UuidPk, TimestampMixin, Base):
    __tablename__ = "diaries"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text)
    diary_date: Mapped[date] = mapped_column(Date)
    ai_access: Mapped[bool] = mapped_column(Boolean, default=False)
    revision: Mapped[int] = mapped_column(Integer, default=1)

    __table_args__ = (Index("ix_diaries_user_date_id", "user_id", "diary_date", "created_at", "id"),)


class Tag(UuidPk, TimestampMixin, Base):
    __tablename__ = "tags"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True,
    )
    name: Mapped[str] = mapped_column(String(40))
    # Lower-cased, trimmed name; uniqueness is per user and case-insensitive
    # without throwing away the user's original capitalization.
    normalized_name: Mapped[str] = mapped_column(String(40))
    color: Mapped[str | None] = mapped_column(String(16))

    __table_args__ = (
        UniqueConstraint("user_id", "normalized_name", name="uq_tags_user_normalized"),
    )


class DiaryTag(Base):
    __tablename__ = "diary_tags"

    diary_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("diaries.id", ondelete="CASCADE"), primary_key=True,
    )
    tag_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True,
    )
