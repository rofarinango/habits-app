"""Create achievement_unlocks table for permanent Achievement timestamps.

Revision ID: 0005_achievement_unlocks
Revises: 0004_reading_books
Create Date: 2026-12-26 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_achievement_unlocks"
down_revision: str | Sequence[str] | None = "0004_reading_books"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create achievement_unlocks table with uniqueness and SET NULL FK constraints."""
    op.create_table(
        "achievement_unlocks",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("actor_id", sa.String(length=64), nullable=False),
        sa.Column("achievement_key", sa.String(length=64), nullable=False),
        sa.Column("unlocked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("trigger_session_id", sa.String(length=36), nullable=True),
        sa.ForeignKeyConstraint(
            ["trigger_session_id"],
            ["session_logs.id"],
            name="fk_achievement_unlocks_trigger_session_id_session_logs",
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_achievement_unlocks"),
        sa.UniqueConstraint(
            "actor_id",
            "achievement_key",
            name="uq_achievement_unlocks_actor_key",
        ),
    )
    op.create_index(
        "ix_achievement_unlocks_actor_id",
        "achievement_unlocks",
        ["actor_id"],
        unique=False,
    )
    op.create_index(
        "ix_achievement_unlocks_trigger_session_id",
        "achievement_unlocks",
        ["trigger_session_id"],
        unique=False,
    )
    op.create_index(
        "ix_achievement_unlocks_actor_unlocked",
        "achievement_unlocks",
        ["actor_id", "unlocked_at"],
        unique=False,
    )


def downgrade() -> None:
    """Drop achievement_unlocks table and its indexes."""
    op.drop_index("ix_achievement_unlocks_actor_unlocked", table_name="achievement_unlocks")
    op.drop_index("ix_achievement_unlocks_trigger_session_id", table_name="achievement_unlocks")
    op.drop_index("ix_achievement_unlocks_actor_id", table_name="achievement_unlocks")
    op.drop_table("achievement_unlocks")
