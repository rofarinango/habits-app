"""Create core habits and immutable session_logs tables.

Revision ID: 0002_core_habits_and_session_logs
Revises: 0001_baseline
Create Date: 2026-12-26 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_core_habits_and_session_logs"
down_revision: str | Sequence[str] | None = "0001_baseline"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create habits and session_logs tables with actor scoping and RESTRICT FK."""
    op.create_table(
        "habits",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("actor_id", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("domain", sa.String(length=32), nullable=False),
        sa.Column("frequency_type", sa.String(length=32), nullable=False),
        sa.Column("target_weekdays", sa.JSON(), nullable=True),
        sa.Column("target_value", sa.Float(), nullable=True),
        sa.Column("unit", sa.String(length=32), nullable=True),
        sa.Column("config_json", sa.JSON(), nullable=False),
        sa.Column("is_archived", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_habits"),
    )
    op.create_index("ix_habits_actor_id", "habits", ["actor_id"], unique=False)
    op.create_index(
        "ix_habits_actor_id_is_archived",
        "habits",
        ["actor_id", "is_archived"],
        unique=False,
    )

    op.create_table(
        "session_logs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("habit_id", sa.String(length=36), nullable=False),
        sa.Column("actor_id", sa.String(length=64), nullable=False),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("local_date", sa.Date(), nullable=False),
        sa.Column("quantity", sa.Float(), nullable=True),
        sa.Column("unit", sa.String(length=32), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("payload_json", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(
            ["habit_id"],
            ["habits.id"],
            name="fk_session_logs_habit_id_habits",
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_session_logs"),
    )
    op.create_index("ix_session_logs_habit_id", "session_logs", ["habit_id"], unique=False)
    op.create_index("ix_session_logs_actor_id", "session_logs", ["actor_id"], unique=False)
    op.create_index(
        "ix_session_logs_habit_id_local_date",
        "session_logs",
        ["habit_id", "local_date"],
        unique=False,
    )
    op.create_index(
        "ix_session_logs_actor_id_local_date",
        "session_logs",
        ["actor_id", "local_date"],
        unique=False,
    )


def downgrade() -> None:
    """Drop session_logs and habits tables and their indexes."""
    op.drop_index("ix_session_logs_actor_id_local_date", table_name="session_logs")
    op.drop_index("ix_session_logs_habit_id_local_date", table_name="session_logs")
    op.drop_index("ix_session_logs_actor_id", table_name="session_logs")
    op.drop_index("ix_session_logs_habit_id", table_name="session_logs")
    op.drop_table("session_logs")

    op.drop_index("ix_habits_actor_id_is_archived", table_name="habits")
    op.drop_index("ix_habits_actor_id", table_name="habits")
    op.drop_table("habits")
