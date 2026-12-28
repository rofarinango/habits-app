from pathlib import Path

from alembic import command
from sqlalchemy import inspect, text

from app.db.session import create_engine_for_url
from tests.conftest import build_alembic_config

HEAD_REVISION = "0006_routine_exercise_animation_key"
EXPECTED_HEAD_TABLES = {
    "alembic_version",
    "habits",
    "session_logs",
    "routines",
    "routine_exercises",
    "books",
    "achievement_unlocks",
}


def test_alembic_upgrade_head_creates_core_and_routine_tables(tmp_path: Path) -> None:
    db_path = tmp_path / "migrations_upgrade.db"
    database_url = f"sqlite:///{db_path}"
    alembic_cfg = build_alembic_config(database_url)

    command.upgrade(alembic_cfg, "head")

    assert db_path.exists()
    engine = create_engine_for_url(database_url)
    try:
        inspector = inspect(engine)
        assert set(inspector.get_table_names()) == EXPECTED_HEAD_TABLES

        habit_columns = {col["name"] for col in inspector.get_columns("habits")}
        assert {
            "id",
            "actor_id",
            "name",
            "domain",
            "frequency_type",
            "config_json",
            "is_archived",
        } <= habit_columns

        session_fks = inspector.get_foreign_keys("session_logs")
        assert len(session_fks) == 1
        assert session_fks[0]["referred_table"] == "habits"
        assert session_fks[0]["options"].get("ondelete") == "RESTRICT"

        routine_columns = {col["name"] for col in inspector.get_columns("routines")}
        assert routine_columns == {
            "id",
            "actor_id",
            "habit_id",
            "name",
            "description",
            "default_weight_unit",
            "is_archived",
            "created_at",
            "updated_at",
        }
        routine_indexes = {idx["name"] for idx in inspector.get_indexes("routines")}
        assert {
            "ix_routines_actor_id",
            "ix_routines_habit_id",
            "ix_routines_actor_id_is_archived",
        } <= routine_indexes
        routine_fks = inspector.get_foreign_keys("routines")
        assert len(routine_fks) == 1
        assert routine_fks[0]["referred_table"] == "habits"
        assert routine_fks[0]["options"].get("ondelete") == "RESTRICT"

        exercise_col_info = {col["name"]: col for col in inspector.get_columns("routine_exercises")}
        assert set(exercise_col_info) == {
            "id",
            "routine_id",
            "position",
            "name",
            "target_sets",
            "target_reps",
            "target_weight",
            "weight_unit",
            "animation_key",
            "notes",
        }
        assert exercise_col_info["animation_key"]["nullable"] is True
        exercise_indexes = {idx["name"] for idx in inspector.get_indexes("routine_exercises")}
        assert {
            "ix_routine_exercises_routine_id",
            "ix_routine_exercises_routine_id_position",
        } <= exercise_indexes
        exercise_fks = inspector.get_foreign_keys("routine_exercises")
        assert len(exercise_fks) == 1
        assert exercise_fks[0]["referred_table"] == "routines"
        assert exercise_fks[0]["options"].get("ondelete") == "CASCADE"

        book_columns = {col["name"] for col in inspector.get_columns("books")}
        assert book_columns == {
            "id",
            "actor_id",
            "habit_id",
            "title",
            "author",
            "status",
            "total_pages",
            "total_chapters",
            "notes",
            "started_at",
            "completed_at",
            "is_archived",
            "created_at",
            "updated_at",
        }
        book_indexes = {idx["name"] for idx in inspector.get_indexes("books")}
        assert {
            "ix_books_actor_id",
            "ix_books_habit_id",
            "ix_books_actor_id_status",
            "ix_books_actor_id_is_archived",
        } <= book_indexes
        book_fks = inspector.get_foreign_keys("books")
        assert len(book_fks) == 1
        assert book_fks[0]["referred_table"] == "habits"
        assert book_fks[0]["options"].get("ondelete") == "RESTRICT"

        unlock_columns = {col["name"] for col in inspector.get_columns("achievement_unlocks")}
        assert unlock_columns == {
            "id",
            "actor_id",
            "achievement_key",
            "unlocked_at",
            "trigger_session_id",
        }
        unlock_indexes = {idx["name"] for idx in inspector.get_indexes("achievement_unlocks")}
        assert {
            "ix_achievement_unlocks_actor_id",
            "ix_achievement_unlocks_trigger_session_id",
            "ix_achievement_unlocks_actor_unlocked",
        } <= unlock_indexes
        unlock_uniques = inspector.get_unique_constraints("achievement_unlocks")
        assert any(
            set(uq["column_names"]) == {"actor_id", "achievement_key"} for uq in unlock_uniques
        )
        unlock_fks = inspector.get_foreign_keys("achievement_unlocks")
        assert len(unlock_fks) == 1
        assert unlock_fks[0]["referred_table"] == "session_logs"
        assert unlock_fks[0]["options"].get("ondelete") == "SET NULL"

        with engine.connect() as connection:
            revisions = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalars()
            assert list(revisions) == [HEAD_REVISION]
    finally:
        engine.dispose()


def test_alembic_downgrade_steps_and_reupgrade_head_is_reversible(tmp_path: Path) -> None:
    db_path = tmp_path / "migrations_reversible.db"
    database_url = f"sqlite:///{db_path}"
    alembic_cfg = build_alembic_config(database_url)

    command.upgrade(alembic_cfg, "head")
    command.downgrade(alembic_cfg, "0005_achievement_unlocks")

    engine = create_engine_for_url(database_url)
    try:
        exercise_columns = {col["name"] for col in inspect(engine).get_columns("routine_exercises")}
        assert "animation_key" not in exercise_columns
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "0004_reading_books")

    engine = create_engine_for_url(database_url)
    try:
        assert set(inspect(engine).get_table_names()) == {
            "alembic_version",
            "habits",
            "session_logs",
            "routines",
            "routine_exercises",
            "books",
        }
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "0003_kettlebell_routines")

    engine = create_engine_for_url(database_url)
    try:
        assert set(inspect(engine).get_table_names()) == {
            "alembic_version",
            "habits",
            "session_logs",
            "routines",
            "routine_exercises",
        }
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "0002_core_habits_and_session_logs")

    engine = create_engine_for_url(database_url)
    try:
        assert set(inspect(engine).get_table_names()) == {
            "alembic_version",
            "habits",
            "session_logs",
        }
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "0001_baseline")

    engine = create_engine_for_url(database_url)
    try:
        assert set(inspect(engine).get_table_names()) == {"alembic_version"}
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "base")
    command.upgrade(alembic_cfg, "head")

    engine = create_engine_for_url(database_url)
    try:
        assert set(inspect(engine).get_table_names()) == EXPECTED_HEAD_TABLES
        with engine.connect() as connection:
            revisions = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalars()
            assert list(revisions) == [HEAD_REVISION]
    finally:
        engine.dispose()


def test_migration_0006_preserves_existing_routine_exercises_with_null_animation_key(
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "migrations_0006_data.db"
    database_url = f"sqlite:///{db_path}"
    alembic_cfg = build_alembic_config(database_url)

    command.upgrade(alembic_cfg, "0005_achievement_unlocks")

    engine = create_engine_for_url(database_url)
    try:
        with engine.begin() as connection:
            connection.execute(
                text(
                    """
                    INSERT INTO habits (
                        id, actor_id, name, domain, frequency_type,
                        config_json, is_archived, created_at, updated_at
                    )
                    VALUES (
                        'habit-1', 'default', 'Kettlebell Training', 'kettlebell', 'daily',
                        '{}', 0, '2026-12-27T00:00:00Z', '2026-12-27T00:00:00Z'
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO routines (
                        id, actor_id, habit_id, name, description,
                        default_weight_unit, is_archived, created_at, updated_at
                    )
                    VALUES (
                        'routine-1', 'default', 'habit-1', 'S&S', NULL,
                        'kg', 0, '2026-12-27T00:00:00Z', '2026-12-27T00:00:00Z'
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO routine_exercises (
                        id, routine_id, position, name, target_sets,
                        target_reps, target_weight, weight_unit, notes
                    )
                    VALUES (
                        'ex-1', 'routine-1', 0, 'Two-Hand Swing', 10,
                        10, 16.0, 'kg', NULL
                    )
                    """
                )
            )
    finally:
        engine.dispose()

    command.upgrade(alembic_cfg, "head")

    engine = create_engine_for_url(database_url)
    try:
        with engine.connect() as connection:
            row = connection.execute(
                text("SELECT id, name, animation_key FROM routine_exercises WHERE id = 'ex-1'")
            ).one()
            assert row[0] == "ex-1"
            assert row[1] == "Two-Hand Swing"
            assert row[2] is None
    finally:
        engine.dispose()

    command.downgrade(alembic_cfg, "0005_achievement_unlocks")
    command.upgrade(alembic_cfg, "head")

    engine = create_engine_for_url(database_url)
    try:
        with engine.connect() as connection:
            row = connection.execute(
                text("SELECT id, name, animation_key FROM routine_exercises WHERE id = 'ex-1'")
            ).one()
            assert row == ("ex-1", "Two-Hand Swing", None)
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
