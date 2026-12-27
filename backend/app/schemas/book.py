from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.achievement import AchievementResponse

BookStatus = Literal["queue", "currently_reading", "completed"]
ReadingUnit = Literal["pages", "chapters"]


class BookProgressResponse(BaseModel):
    """Server-derived progress snapshot aggregated from immutable Session/Log rows."""

    pages_read: int
    chapters_read: int
    sessions_count: int
    last_read_date: date | None
    percent_complete: float | None


class BookCreate(BaseModel):
    """Request payload for manually adding a Book to the personal library."""

    model_config = ConfigDict(extra="forbid")

    habit_id: str = Field(min_length=1, max_length=36)
    title: str = Field(min_length=1, max_length=200)
    author: str = Field(min_length=1, max_length=160)
    status: BookStatus = "queue"
    total_pages: int | None = Field(default=None, ge=1, le=50000)
    total_chapters: int | None = Field(default=None, ge=1, le=5000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("habit_id", "title", "author")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            msg = "Field must not be blank."
            raise ValueError(msg)
        return cleaned

    @field_validator("notes")
    @classmethod
    def _strip_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class BookUpdate(BaseModel):
    """Partial update payload for modifying a Book's metadata."""

    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    author: str | None = Field(default=None, min_length=1, max_length=160)
    total_pages: int | None = Field(default=None, ge=1, le=50000)
    total_chapters: int | None = Field(default=None, ge=1, le=5000)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("title", "author")
    @classmethod
    def _strip_non_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            msg = "Field must not be blank."
            raise ValueError(msg)
        return cleaned

    @field_validator("notes")
    @classmethod
    def _strip_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class BookStatusUpdate(BaseModel):
    """Explicit Book lifecycle status transition request."""

    model_config = ConfigDict(extra="forbid")

    status: BookStatus


class BookResponse(BaseModel):
    """Public API representation of a personal library Book with derived progress."""

    id: str
    habit_id: str
    habit_name: str
    title: str
    author: str
    status: BookStatus
    total_pages: int | None
    total_chapters: int | None
    notes: str | None
    started_at: datetime | None
    completed_at: datetime | None
    is_archived: bool
    created_at: datetime
    updated_at: datetime
    progress: BookProgressResponse


class BookStatusResponse(BookResponse):
    """Book lifecycle status transition response including newly unlocked Achievements."""

    newly_unlocked_achievements: list[AchievementResponse] = Field(default_factory=list)


class BookListResponse(BaseModel):
    """Collection response for GET /api/v1/books."""

    items: list[BookResponse]
    total: int
