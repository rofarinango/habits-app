"""Empty Phase 0 baseline migration (zero domain tables).

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-26 00:00:00.000000
"""

from collections.abc import Sequence

revision: str = "0001_baseline"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Establish baseline Alembic revision with zero domain tables."""
    pass


def downgrade() -> None:
    """Revert baseline Alembic revision."""
    pass
