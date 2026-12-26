from collections.abc import AsyncIterator, Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.db.session import dispose_engine
from app.main import create_app

BACKEND_ROOT = Path(__file__).resolve().parent.parent


def build_alembic_config(database_url: str) -> Config:
    """Build an Alembic Config targeting an isolated database URL."""
    alembic_cfg = Config(str(BACKEND_ROOT / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", database_url)
    return alembic_cfg


@pytest.fixture
def test_settings(tmp_path: Path) -> Iterator[Settings]:
    """Provide deterministic settings backed by an isolated temporary SQLite DB."""
    db_path = tmp_path / "test.db"
    database_url = f"sqlite:///{db_path}"
    command.upgrade(build_alembic_config(database_url), "head")

    settings = Settings(environment="test", database_url=database_url)
    try:
        yield settings
    finally:
        dispose_engine(database_url)


@pytest.fixture
def app(test_settings: Settings) -> FastAPI:
    """Create a fresh FastAPI app instance per test."""
    return create_app(settings=test_settings)


@pytest.fixture
async def client(app: FastAPI) -> AsyncIterator[AsyncClient]:
    """Provide an HTTPX AsyncClient wired directly to the ASGI app."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as async_client:
        yield async_client
