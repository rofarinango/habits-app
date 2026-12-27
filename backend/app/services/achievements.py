from __future__ import annotations

from datetime import UTC, date, datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.achievement_unlock import AchievementUnlock
from app.models.book import Book
from app.models.habit import Habit
from app.models.session_log import SessionLog
from app.schemas.achievement import (
    AchievementListResponse,
    AchievementResponse,
    DashboardAchievementsSummary,
)
from app.schemas.routine import WeightUnit
from app.services.achievement_engine import (
    EvaluatedAchievement,
    compute_achievement_metrics,
    evaluate_achievements,
)
from app.services.achievements_catalog import AchievementCategory, AchievementStatus
from app.services.habit import resolve_as_of_date


def _to_achievement_response(item: EvaluatedAchievement) -> AchievementResponse:
    return AchievementResponse(
        key=item.definition.key,
        title=item.definition.title,
        description=item.definition.description,
        category=item.definition.category,
        domain=item.definition.domain,
        status=item.status,
        current_value=item.current_value,
        target_value=item.target_value,
        unit=item.unit,
        percent_complete=item.percent_complete,
        unlocked_at=item.unlocked_at,
    )


def _load_actor_state(
    db: Session,
    *,
    actor_id: str,
) -> tuple[list[Habit], list[SessionLog], list[Book], dict[str, datetime]]:
    habits = list(db.scalars(select(Habit).where(Habit.actor_id == actor_id)).all())
    logs = list(
        db.scalars(
            select(SessionLog)
            .where(SessionLog.actor_id == actor_id)
            .order_by(SessionLog.local_date.asc(), SessionLog.logged_at.asc())
        ).all()
    )
    books = list(db.scalars(select(Book).where(Book.actor_id == actor_id)).all())
    unlock_rows = db.scalars(
        select(AchievementUnlock).where(AchievementUnlock.actor_id == actor_id)
    ).all()
    existing_unlocks = {row.achievement_key: row.unlocked_at for row in unlock_rows}
    return habits, logs, books, existing_unlocks


def evaluate_and_persist_achievements(
    db: Session,
    *,
    actor_id: str,
    trigger_session_id: str | None = None,
    as_of_date: date | None = None,
    display_unit: WeightUnit = "kg",
) -> list[AchievementResponse]:
    """Synchronously evaluate achievements and idempotently persist newly earned unlocks."""
    effective_date = resolve_as_of_date(as_of_date)
    now = datetime.now(UTC)

    habits, logs, books, existing_unlocks = _load_actor_state(db, actor_id=actor_id)
    metrics = compute_achievement_metrics(habits, logs, books, as_of_date=effective_date)
    evaluated = evaluate_achievements(
        metrics,
        existing_unlocks,
        display_unit=display_unit,
        now=now,
    )

    newly_unlocked_items = [item for item in evaluated if item.newly_unlocked]
    if not newly_unlocked_items:
        return []

    persisted: list[AchievementResponse] = []
    for item in newly_unlocked_items:
        unlock_row = AchievementUnlock(
            actor_id=actor_id,
            achievement_key=item.definition.key,
            unlocked_at=item.unlocked_at or now,
            trigger_session_id=trigger_session_id,
        )
        try:
            with db.begin_nested():
                db.add(unlock_row)
                db.flush()
            persisted.append(_to_achievement_response(item))
        except IntegrityError:
            # Concurrent request already persisted this permanent unlock; treat idempotently.
            continue

    if persisted:
        db.commit()

    return persisted


def list_achievements(
    db: Session,
    *,
    actor_id: str,
    category: AchievementCategory | None = None,
    status: AchievementStatus | None = None,
    display_unit: WeightUnit = "kg",
    as_of_date: date | None = None,
) -> AchievementListResponse:
    """Return full or filtered Achievement catalog with server-computed progress & counts."""
    effective_date = resolve_as_of_date(as_of_date)
    habits, logs, books, existing_unlocks = _load_actor_state(db, actor_id=actor_id)
    metrics = compute_achievement_metrics(habits, logs, books, as_of_date=effective_date)
    evaluated = evaluate_achievements(
        metrics,
        existing_unlocks,
        display_unit=display_unit,
    )

    unlocked_count = sum(1 for item in evaluated if item.status == "unlocked")
    in_progress_count = sum(1 for item in evaluated if item.status == "in_progress")
    locked_count = sum(1 for item in evaluated if item.status == "locked")

    filtered = [
        _to_achievement_response(item)
        for item in evaluated
        if (category is None or item.definition.category == category)
        and (status is None or item.status == status)
    ]

    return AchievementListResponse(
        display_unit=display_unit,
        total_count=len(evaluated),
        unlocked_count=unlocked_count,
        in_progress_count=in_progress_count,
        locked_count=locked_count,
        items=filtered,
    )


def build_dashboard_achievements_summary(
    db: Session,
    *,
    actor_id: str,
    as_of_date: date | None = None,
    recent_limit: int = 3,
) -> DashboardAchievementsSummary:
    """Build compact Achievement summary with most recently unlocked badges for Today."""
    catalog = list_achievements(db, actor_id=actor_id, as_of_date=as_of_date)
    unlocked_items = [item for item in catalog.items if item.status == "unlocked"]
    unlocked_items.sort(
        key=lambda item: (item.unlocked_at or datetime.min.replace(tzinfo=UTC), item.key),
        reverse=True,
    )
    return DashboardAchievementsSummary(
        total_count=catalog.total_count,
        unlocked_count=catalog.unlocked_count,
        recent_unlocks=unlocked_items[:recent_limit],
    )
