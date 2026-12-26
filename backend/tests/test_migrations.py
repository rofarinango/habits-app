from pathlib import Path

from alembic import command
from sqlalchemy import inspect, text

from app.db.session import create_engine_for_url
from tests.conftest import build_alembic_config

HEAD_REVISION = "0002_core_habits_and_session_logs"


def test_alembic_upgrade_head_creates_core_tables_and_indexes(tmp_path: Path) -> None:
    db_path = tmp_path / "migrations_upgrade.db"
    database_url = f"sqlite:///{db_path}"
    alembic_cfg = build_alembic_config(database_url)

    command.upgrade(alembic_cfg, "head")

    assert db_path.exists()
    engine = create_engine_for_url(database_url)
    try:
        inspector = inspect(engine)
        table_names = set(inspector.get_table_names())
        assert table_names == {"alembic_version", "habits", "session_logs"}

        habit_columns = {col["name"] for col in inspector.get_columns("habits")}
        assert habit_columns == {
            "id",
            "actor_id",
            "name",
            "description",
            "domain",
            "frequency_type",
            "target_weekdays",
            "target_value",
            "unit",
            "config_json",
            "is_archived",
            "created_at",
            "updated_at",
        }
        habit_indexes = {idx["name"] for idx in inspector.get_indexes("habits")}
        assert {"ix_habits_actor_id", "ix_habits_actor_id_is_archived"} <= habit_indexes

        session_columns = {col["name"] for col in inspector.get_columns("session_logs")}
        assert session_columns == {
            "id",
            "habit_id",
            "actor_id",
            "logged_at",
            "local_date",
            "quantity",
            "unit",
            "notes",
            "payload_json",
        }
        session_indexes = {idx["name"] for idx in inspector.get_indexes("session_logs")}
        assert {
            "ix_session_logs_habit_id",
            "ix_session_logs_actor_id",
            "ix_session_logs_habit_id_local_date",
            "ix_session_logs_actor_id_local_date",
        } <= session_indexes

        session_fks = inspector.get_foreign_keys("session_logs")
        assert len(session_fks) == 1
        assert session_fks[0]["referred_table"] == "habits"
        assert session_fks[0]["constrained_columns"] == ["habit_id"]
        assert session_fks[0]["referred_columns"] == ["id"]
        assert session_fks[0]["options"].get("ondelete") == "RESTRICT"

        with engine.connect() as connection:
            revisions = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalars()
            assert list(revisions) == [HEAD_REVISION]
    finally:
        engine.dispose()


def test_alembic_downgrade_to_baseline_and_base_is_reversible(tmp_path: Path) -> None:
    db_path = tmp_path / "migrations_reversible.db"
    database_url = f"sqlite:///{db_path}"
    alembic_cfg = build_alembic_config(database_url)

    command.upgrade(alembic_cfg, "head")
    command.downgrade(alembic_cfg, "0001_baseline")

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
        assert table_names == {"alembic_version", "habits", "session_logs"}
        with engine.connect() as connection:
            revisions = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalars()
            assert list(revisions) == [HEAD_REVISION]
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
