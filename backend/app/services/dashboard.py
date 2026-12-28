from __future__ import annotations

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.habit import Habit
from app.schemas.dashboard import DashboardHabitItem, DashboardResponse, DashboardSummary
from app.services.achievements import build_dashboard_achievements_summary
from app.services.book import list_books
from app.services.habit import load_logs_by_habit_ids, resolve_as_of_date, to_habit_response
from app.services.kettlebell import is_kettlebell_workout_log
from app.services.session_log import list_session_logs, to_session_log_response
from app.services.streak import compute_daily_totals, is_habit_scheduled_on


def get_dashboard(
    db: Session,
    *,
    actor_id: str,
    as_of_date: date | None = None,
    recent_limit: int = 10,
) -> DashboardResponse:
    """Build the complete server-derived Plan/Trigger Today Dashboard payload."""
    effective_date = resolve_as_of_date(as_of_date)

    active_habits = db.scalars(
        select(Habit)
        .where(
            Habit.actor_id == actor_id,
            Habit.is_archived.is_(False),
        )
        .order_by(Habit.created_at.asc(), Habit.id.asc())
    ).all()

    logs_by_habit = load_logs_by_habit_ids(
        db,
        actor_id=actor_id,
        habit_ids=[habit.id for habit in active_habits],
    )

    items_with_order: list[tuple[int, int, DashboardHabitItem]] = []
    scheduled_today_count = 0
    completed_today_count = 0
    today_workout_minutes = 0

    for original_index, habit in enumerate(active_habits):
        logs = logs_by_habit.get(habit.id, [])
        eligible_logs = [log for log in logs if log.local_date <= effective_date]
        daily_totals = compute_daily_totals(eligible_logs)
        today_totals = daily_totals.get(effective_date)

        for log in eligible_logs:
            if log.local_date != effective_date or not is_kettlebell_workout_log(log):
                continue
            raw_minutes = log.payload_json.get("duration_minutes")
            if (
                isinstance(raw_minutes, int)
                and not isinstance(raw_minutes, bool)
                and raw_minutes > 0
            ):
                today_workout_minutes += raw_minutes

        habit_response = to_habit_response(habit, logs, as_of_date=effective_date)
        is_scheduled = is_habit_scheduled_on(habit, effective_date)
        completed_today = habit_response.streak.completed_today

        if is_scheduled:
            scheduled_today_count += 1
            if completed_today:
                completed_today_count += 1

        latest_session = None
        if eligible_logs:
            latest_log = max(
                eligible_logs,
                key=lambda entry: (entry.local_date, entry.logged_at, entry.id),
            )
            latest_session = to_session_log_response(latest_log, habit)

        item = DashboardHabitItem(
            habit=habit_response,
            is_scheduled_today=is_scheduled,
            completed_today=completed_today,
            today_session_count=today_totals.session_count if today_totals else 0,
            today_quantity_total=today_totals.quantity_total if today_totals else 0.0,
            latest_session=latest_session,
        )

        # Priority order: 0 = scheduled & pending, 1 = scheduled & completed, 2 = rest day
        if is_scheduled and not completed_today:
            bucket = 0
        elif is_scheduled:
            bucket = 1
        else:
            bucket = 2
        items_with_order.append((bucket, original_index, item))

    items_with_order.sort(key=lambda entry: (entry[0], entry[1]))
    today_habits = [entry[2] for entry in items_with_order]

    active_books = list_books(
        db,
        actor_id=actor_id,
        status="currently_reading",
        include_archived=False,
    ).items

    achievements_summary = build_dashboard_achievements_summary(
        db,
        actor_id=actor_id,
        as_of_date=effective_date,
    )

    recent_sessions = list_session_logs(
        db,
        actor_id=actor_id,
        to_date=effective_date,
        limit=recent_limit,
    ).items

    return DashboardResponse(
        as_of_date=effective_date,
        summary=DashboardSummary(
            total_active_habits=len(active_habits),
            scheduled_today_count=scheduled_today_count,
            completed_today_count=completed_today_count,
            today_workout_minutes=today_workout_minutes,
        ),
        today_habits=today_habits,
        active_books=active_books,
        achievements_summary=achievements_summary,
        recent_sessions=recent_sessions,
    )
