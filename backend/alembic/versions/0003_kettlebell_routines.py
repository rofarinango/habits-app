"""Create routines and routine_exercises tables for Kettlebell routines.

Revision ID: 0003_kettlebell_routines
Revises: 0002_core_habits_and_session_logs
Create Date: 2026-12-26 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_kettlebell_routines"
down_revision: str | Sequence[str] | None = "0002_core_habits_and_session_logs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create routines and routine_exercises tables with FK constraints and indexes."""
    op.create_table(
        "routines",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("actor_id", sa.String(length=64), nullable=False),
        sa.Column("habit_id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("default_weight_unit", sa.String(length=8), nullable=False),
        sa.Column("is_archived", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["habit_id"],
            ["habits.id"],
            name="fk_routines_habit_id_habits",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_routines"),
    )
    op.create_index("ix_routines_actor_id", "routines", ["actor_id"], unique=False)
    op.create_index("ix_routines_habit_id", "routines", ["habit_id"], unique=False)
    op.create_index(
        "ix_routines_actor_id_is_archived",
        "routines",
        ["actor_id", "is_archived"],
        unique=False,
    )

    op.create_table(
        "routine_exercises",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("routine_id", sa.String(length=36), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("target_sets", sa.Integer(), nullable=False),
        sa.Column("target_reps", sa.Integer(), nullable=False),
        sa.Column("target_weight", sa.Float(), nullable=False),
        sa.Column("weight_unit", sa.String(length=8), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(
            ["routine_id"],
            ["routines.id"],
            name="fk_routine_exercises_routine_id_routines",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_routine_exercises"),
    )
    op.create_index(
        "ix_routine_exercises_routine_id",
        "routine_exercises",
        ["routine_id"],
        unique=False,
    )
    op.create_index(
        "ix_routine_exercises_routine_id_position",
        "routine_exercises",
        ["routine_id", "position"],
        unique=False,
    )


def downgrade() -> None:
    """Drop routine_exercises and routines tables and their indexes."""
    op.drop_index("ix_routine_exercises_routine_id_position", table_name="routine_exercises")
    op.drop_index("ix_routine_exercises_routine_id", table_name="routine_exercises")
    op.drop_table("routine_exercises")

    op.drop_index("ix_routines_actor_id_is_archived", table_name="routines")
    op.drop_index("ix_routines_habit_id", table_name="routines")
    op.drop_index("ix_routines_actor_id", table_name="routines")
    op.drop_table("routines")
