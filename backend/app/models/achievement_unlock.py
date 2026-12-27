from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import DateTime, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _new_uuid() -> str:
    return str(uuid4())


class AchievementUnlock(Base):
    """Permanent, actor-scoped Achievement unlock record with persisted timestamp."""

    __tablename__ = "achievement_unlocks"
    __table_args__ = (
        UniqueConstraint("actor_id", "achievement_key", name="uq_achievement_unlocks_actor_key"),
        Index("ix_achievement_unlocks_actor_unlocked", "actor_id", "unlocked_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    achievement_key: Mapped[str] = mapped_column(String(64), nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
    )
    trigger_session_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("session_logs.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        default=None,
    )
