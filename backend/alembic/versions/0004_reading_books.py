"""Create books table for personal Reading Tracker library.

Revision ID: 0004_reading_books
Revises: 0003_kettlebell_routines
Create Date: 2026-12-26 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_reading_books"
down_revision: str | Sequence[str] | None = "0003_kettlebell_routines"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create books table with FK constraints and composite indexes."""
    op.create_table(
        "books",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("actor_id", sa.String(length=64), nullable=False),
        sa.Column("habit_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("author", sa.String(length=160), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("total_pages", sa.Integer(), nullable=True),
        sa.Column("total_chapters", sa.Integer(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_archived", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["habit_id"],
            ["habits.id"],
            name="fk_books_habit_id_habits",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_books"),
    )
    op.create_index("ix_books_actor_id", "books", ["actor_id"], unique=False)
    op.create_index("ix_books_habit_id", "books", ["habit_id"], unique=False)
    op.create_index("ix_books_actor_id_status", "books", ["actor_id", "status"], unique=False)
    op.create_index(
        "ix_books_actor_id_is_archived",
        "books",
        ["actor_id", "is_archived"],
        unique=False,
    )


def downgrade() -> None:
    """Drop books table and its indexes."""
    op.drop_index("ix_books_actor_id_is_archived", table_name="books")
    op.drop_index("ix_books_actor_id_status", table_name="books")
    op.drop_index("ix_books_habit_id", table_name="books")
    op.drop_index("ix_books_actor_id", table_name="books")
    op.drop_table("books")
