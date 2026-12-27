from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

AchievementCategory = Literal["streak", "volume", "milestone"]
AchievementStatus = Literal["locked", "in_progress", "unlocked"]
AchievementDomain = Literal["any", "kettlebell", "reading"]
AchievementUnit = Literal["days", "kg", "lb", "pages", "sessions", "workouts", "books"]
AchievementMetricKind = Literal[
    "total_sessions",
    "best_streak_days",
    "kettlebell_workouts_count",
    "kettlebell_volume_kg",
    "reading_pages_total",
    "books_completed_count",
]


@dataclass(frozen=True, slots=True)
class AchievementDefinition:
    """Canonical immutable definition of a system-evaluated Achievement."""

    key: str
    title: str
    description: str
    category: AchievementCategory
    domain: AchievementDomain
    metric_kind: AchievementMetricKind
    threshold: float
    unit: AchievementUnit


ACHIEVEMENT_CATALOG: tuple[AchievementDefinition, ...] = (
    # Discrete Milestones (5)
    AchievementDefinition(
        key="first_session",
        title="First Step",
        description="Log your very first Habit session.",
        category="milestone",
        domain="any",
        metric_kind="total_sessions",
        threshold=1.0,
        unit="sessions",
    ),
    AchievementDefinition(
        key="ten_sessions",
        title="Building Momentum",
        description="Log 10 total Habit sessions across any domain.",
        category="milestone",
        domain="any",
        metric_kind="total_sessions",
        threshold=10.0,
        unit="sessions",
    ),
    AchievementDefinition(
        key="first_kettlebell_workout",
        title="Iron Debut",
        description="Complete your first guided Kettlebell workout.",
        category="milestone",
        domain="kettlebell",
        metric_kind="kettlebell_workouts_count",
        threshold=1.0,
        unit="workouts",
    ),
    AchievementDefinition(
        key="first_book_completed",
        title="Cover to Cover",
        description="Finish your first book in your personal library.",
        category="milestone",
        domain="reading",
        metric_kind="books_completed_count",
        threshold=1.0,
        unit="books",
    ),
    AchievementDefinition(
        key="five_books_completed",
        title="Well Read",
        description="Finish 5 books in your personal library.",
        category="milestone",
        domain="reading",
        metric_kind="books_completed_count",
        threshold=5.0,
        unit="books",
    ),
    # Consistency / Streaks (4)
    AchievementDefinition(
        key="streak_1d",
        title="Spark",
        description="Achieve a 1-day streak on any Habit.",
        category="streak",
        domain="any",
        metric_kind="best_streak_days",
        threshold=1.0,
        unit="days",
    ),
    AchievementDefinition(
        key="streak_7d",
        title="Week Warrior",
        description="Reach a 7-day streak on any Habit.",
        category="streak",
        domain="any",
        metric_kind="best_streak_days",
        threshold=7.0,
        unit="days",
    ),
    AchievementDefinition(
        key="streak_30d",
        title="Monthly Momentum",
        description="Reach a 30-day streak on any Habit.",
        category="streak",
        domain="any",
        metric_kind="best_streak_days",
        threshold=30.0,
        unit="days",
    ),
    AchievementDefinition(
        key="streak_100d",
        title="Centurion",
        description="Reach a 100-day streak on any Habit.",
        category="streak",
        domain="any",
        metric_kind="best_streak_days",
        threshold=100.0,
        unit="days",
    ),
    # Cumulative Volume (5)
    AchievementDefinition(
        key="kb_volume_500kg",
        title="First Half-Ton",
        description="Lift 500 kg of cumulative Kettlebell volume.",
        category="volume",
        domain="kettlebell",
        metric_kind="kettlebell_volume_kg",
        threshold=500.0,
        unit="kg",
    ),
    AchievementDefinition(
        key="kb_volume_10000kg",
        title="Iron Titan",
        description="Lift 10,000 kg of cumulative Kettlebell volume.",
        category="volume",
        domain="kettlebell",
        metric_kind="kettlebell_volume_kg",
        threshold=10000.0,
        unit="kg",
    ),
    AchievementDefinition(
        key="kb_volume_50000kg",
        title="Heavyweight",
        description="Lift 50,000 kg of cumulative Kettlebell volume.",
        category="volume",
        domain="kettlebell",
        metric_kind="kettlebell_volume_kg",
        threshold=50000.0,
        unit="kg",
    ),
    AchievementDefinition(
        key="reading_pages_100",
        title="Chapter Club",
        description="Read 100 cumulative pages across your library.",
        category="volume",
        domain="reading",
        metric_kind="reading_pages_total",
        threshold=100.0,
        unit="pages",
    ),
    AchievementDefinition(
        key="reading_pages_1000",
        title="Thousand Pages",
        description="Read 1,000 cumulative pages across your library.",
        category="volume",
        domain="reading",
        metric_kind="reading_pages_total",
        threshold=1000.0,
        unit="pages",
    ),
)
