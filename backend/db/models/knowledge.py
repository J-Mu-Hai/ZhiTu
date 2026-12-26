"""A user's library is one revisioned document, including all layout projections."""

from uuid import UUID

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base, JsonDict


class KnowledgeLibrary(Base):
    __tablename__ = "knowledge_libraries"

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    revision: Mapped[int]
    state: Mapped[dict] = mapped_column(JsonDict)
