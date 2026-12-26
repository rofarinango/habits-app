from collections.abc import Generator
from pathlib import Path
from typing import Annotated, Protocol

from fastapi import Depends
from sqlalchemy import Engine, create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings

_ENGINE_CACHE: dict[str, Engine] = {}
_SESSION_FACTORY_CACHE: dict[str, sessionmaker[Session]] = {}


class _DBAPICursor(Protocol):
    def execute(self, statement: str) -> object: ...
    def close(self) -> None: ...


class _DBAPIConnection(Protocol):
    def cursor(self) -> _DBAPICursor: ...


def ensure_sqlite_parent_dir(database_url: str) -> None:
    """Create the parent directory for file-backed SQLite URLs if needed."""
    url = make_url(database_url)
    if url.get_backend_name() != "sqlite":
        return
    if not url.database or url.database == ":memory:":
        return
    Path(url.database).parent.mkdir(parents=True, exist_ok=True)


def _enable_sqlite_foreign_keys(
    dbapi_connection: _DBAPIConnection,
    _connection_record: object,
) -> None:
    cursor = dbapi_connection.cursor()
    try:
        cursor.execute("PRAGMA foreign_keys=ON")
    finally:
        cursor.close()


def create_engine_for_url(database_url: str) -> Engine:
    """Create a configured SQLAlchemy 2.0 Engine for the given database URL."""
    ensure_sqlite_parent_dir(database_url)
    url = make_url(database_url)
    connect_args: dict[str, object] = {}
    if url.get_backend_name() == "sqlite":
        connect_args["check_same_thread"] = False

    engine = create_engine(
        database_url,
        connect_args=connect_args,
        future=True,
    )
    if url.get_backend_name() == "sqlite":
        event.listen(engine, "connect", _enable_sqlite_foreign_keys)
    return engine


def get_engine(database_url: str) -> Engine:
    """Return a cached Engine for the given database URL."""
    engine = _ENGINE_CACHE.get(database_url)
    if engine is None:
        engine = create_engine_for_url(database_url)
        _ENGINE_CACHE[database_url] = engine
    return engine


def get_session_factory(database_url: str) -> sessionmaker[Session]:
    """Return a cached SQLAlchemy 2.0 session factory for the given URL."""
    factory = _SESSION_FACTORY_CACHE.get(database_url)
    if factory is None:
        engine = get_engine(database_url)
        factory = sessionmaker(
            bind=engine,
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
        )
        _SESSION_FACTORY_CACHE[database_url] = factory
    return factory


def dispose_engine(database_url: str) -> None:
    """Dispose and evict a cached Engine/session factory (useful for test cleanup)."""
    _SESSION_FACTORY_CACHE.pop(database_url, None)
    engine = _ENGINE_CACHE.pop(database_url, None)
    if engine is not None:
        engine.dispose()


def get_db(
    settings: Annotated[Settings, Depends(get_settings)],
) -> Generator[Session, None, None]:
    """FastAPI dependency yielding a request-scoped SQLAlchemy Session."""
    session_local = get_session_factory(settings.database_url)
    db = session_local()
    try:
        yield db
    finally:
        db.close()
