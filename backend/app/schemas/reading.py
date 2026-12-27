from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.achievement import AchievementResponse
from app.schemas.book import BookResponse, ReadingUnit
from app.schemas.habit import StreakSummaryResponse
from app.schemas.session_log import SessionLogResponse


class ReadingSessionCreate(BaseModel):
    """Append-only request payload for recording an incremental reading Session/Log."""

    model_config = ConfigDict(extra="forbid")

    quantity: int = Field(ge=1, le=5000)
    unit: ReadingUnit = "pages"
    local_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)
    mark_completed: bool = False

    @field_validator("notes")
    @classmethod
    def _strip_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ReadingSessionSummaryResponse(BaseModel):
    """Structured summary of an immutable reading Session/Log entry."""

    session_id: str
    habit_id: str
    habit_name: str
    book_id: str | None
    book_title: str
    book_author: str
    unit: ReadingUnit
    quantity: int
    mark_completed: bool
    local_date: date
    logged_at: datetime
    notes: str | None


class ReadingSessionCreatedResponse(BaseModel):
    """Response returned upon logging an immutable reading session."""

    session: SessionLogResponse
    book: BookResponse
    streak: StreakSummaryResponse
    newly_unlocked_achievements: list[AchievementResponse] = Field(default_factory=list)


class ReadingHistoryResponse(BaseModel):
    """Server-computed reading totals and immutable reverse-chronological reading logs."""

    total_sessions: int
    total_pages_read: int
    total_chapters_read: int
    books_completed: int
    books_currently_reading: int
    books_in_queue: int
    items: list[ReadingSessionSummaryResponse]
