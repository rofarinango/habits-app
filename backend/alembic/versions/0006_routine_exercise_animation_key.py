"""Add nullable animation_key column to routine_exercises.

Revision ID: 0006_routine_exercise_animation_key
Revises: 0005_achievement_unlocks
Create Date: 2026-12-27 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006_routine_exercise_animation_key"
down_revision: str | Sequence[str] | None = "0005_achievement_unlocks"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add nullable animation_key column to routine_exercises."""
    with op.batch_alter_table("routine_exercises") as batch_op:
        batch_op.add_column(sa.Column("animation_key", sa.String(length=64), nullable=True))


def downgrade() -> None:
    """Remove animation_key column from routine_exercises."""
    with op.batch_alter_table("routine_exercises") as batch_op:
        batch_op.drop_column("animation_key")
