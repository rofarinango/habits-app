from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING
from uuid import uuid4

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.habit import Habit


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _new_uuid() -> str:
    return str(uuid4())


class Routine(Base):
    """Reusable Kettlebell routine template linked to a kettlebell-domain Habit."""

    __tablename__ = "routines"
    __table_args__ = (Index("ix_routines_actor_id_is_archived", "actor_id", "is_archived"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    habit_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("habits.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    default_weight_unit: Mapped[str] = mapped_column(String(8), nullable=False, default="kg")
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

    habit: Mapped[Habit] = relationship(back_populates="routines")
    exercises: Mapped[list[RoutineExercise]] = relationship(
        back_populates="routine",
        order_by="RoutineExercise.position",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class RoutineExercise(Base):
    """Ordered exercise target entry within a reusable Kettlebell Routine."""

    __tablename__ = "routine_exercises"
    __table_args__ = (Index("ix_routine_exercises_routine_id_position", "routine_id", "position"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    routine_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("routines.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    target_sets: Mapped[int] = mapped_column(Integer, nullable=False)
    target_reps: Mapped[int] = mapped_column(Integer, nullable=False)
    target_weight: Mapped[float] = mapped_column(Float, nullable=False)
    weight_unit: Mapped[str] = mapped_column(String(8), nullable=False, default="kg")
    animation_key: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)

    routine: Mapped[Routine] = relationship(back_populates="exercises")
