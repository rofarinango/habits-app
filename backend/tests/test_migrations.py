from pathlib import Path

from alembic import command
from sqlalchemy import inspect, text

from app.db.session import create_engine_for_url
from tests.conftest import build_alembic_config


def test_alembic_upgrade_head_creates_only_alembic_version_table(tmp_path: Path) -> None:
    db_path = tmp_path / "migrations_upgrade.db"
    database_url = f"sqlite:///{db_path}"
    alembic_cfg = build_alembic_config(database_url)

    command.upgrade(alembic_cfg, "head")

    assert db_path.exists()
    engine = create_engine_for_url(database_url)
    try:
        table_names = set(inspect(engine).get_table_names())
        assert table_names == {"alembic_version"}

        with engine.connect() as connection:
            revisions = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalars()
            assert list(revisions) == ["0001_baseline"]
    finally:
        engine.dispose()


def test_alembic_downgrade_base_and_reupgrade_head_is_reversible(tmp_path: Path) -> None:
    db_path = tmp_path / "migrations_reversible.db"
    database_url = f"sqlite:///{db_path}"
    alembic_cfg = build_alembic_config(database_url)

    command.upgrade(alembic_cfg, "head")
    command.downgrade(alembic_cfg, "base")

    engine = create_engine_for_url(database_url)
    try:
        table_names = set(inspect(engine).get_table_names())
        assert table_names <= {"alembic_version"}
        if "alembic_version" in table_names:
            with engine.connect() as connection:
                revisions = connection.execute(
                    text("SELECT version_num FROM alembic_version")
                ).scalars()
                assert list(revisions) == []
    finally:
        engine.dispose()

    command.upgrade(alembic_cfg, "head")

    engine = create_engine_for_url(database_url)
    try:
        table_names = set(inspect(engine).get_table_names())
        assert table_names == {"alembic_version"}
        with engine.connect() as connection:
            revisions = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalars()
            assert list(revisions) == ["0001_baseline"]
    finally:
        engine.dispose()


def test_sqlite_foreign_keys_pragma_is_enabled(tmp_path: Path) -> None:
    database_url = f"sqlite:///{tmp_path / 'pragma.db'}"
    engine = create_engine_for_url(database_url)
    try:
        with engine.connect() as connection:
            fk_enabled = connection.execute(text("PRAGMA foreign_keys")).scalar_one()
            assert fk_enabled == 1
    finally:
        engine.dispose()
