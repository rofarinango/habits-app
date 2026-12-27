from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any
from uuid import uuid4

from sqlalchemy import JSON, Boolean, DateTime, Float, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.book import Book
    from app.models.routine import Routine
    from app.models.session_log import SessionLog


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _new_uuid() -> str:
    return str(uuid4())


class Habit(Base):
    """Recurring habit or tracked behavior scoped to an actor_id."""

    __tablename__ = "habits"
    __table_args__ = (Index("ix_habits_actor_id_is_archived", "actor_id", "is_archived"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    domain: Mapped[str] = mapped_column(String(32), nullable=False, default="generic")
    frequency_type: Mapped[str] = mapped_column(String(32), nullable=False, default="daily")
    target_weekdays: Mapped[list[int] | None] = mapped_column(JSON, nullable=True, default=None)
    target_value: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    unit: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)
    config_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        onupdate=_utc_now,
    )

    sessions: Mapped[list[SessionLog]] = relationship(
        back_populates="habit",
        passive_deletes=True,
    )
    routines: Mapped[list[Routine]] = relationship(
        back_populates="habit",
        passive_deletes=True,
    )
    books: Mapped[list[Book]] = relationship(
        back_populates="habit",
        passive_deletes=True,
    )
