"""Database engine, session factory, and base model."""
from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

settings = get_settings()


def _normalize_db_url(url: str) -> str:
    """Make managed-Postgres URLs work with the psycopg (v3) driver.

    Railway/Heroku inject ``postgres://`` or ``postgresql://`` URLs, which
    SQLAlchemy maps to the psycopg2 dialect. We install psycopg v3, so force the
    ``postgresql+psycopg://`` dialect.
    """
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = _normalize_db_url(settings.database_url)
_connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=_connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create all tables. Import models first so they register on Base.metadata."""
    from . import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _run_light_migrations()


def _ensure_column(table: str, column: str, ddl_type: str) -> None:
    """Add a column to an existing table if it's missing.

    ``create_all`` never alters existing tables, so newly-added model columns
    won't appear on databases created by an earlier version. This is a minimal,
    idempotent stand-in for a migration tool for the handful of additive columns
    we ship. Runs on both SQLite (dev) and Postgres (prod).
    """
    insp = inspect(engine)
    if table not in insp.get_table_names():
        return
    existing = {c["name"] for c in insp.get_columns(table)}
    if column in existing:
        return
    with engine.begin() as conn:
        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl_type}"))


def _run_light_migrations() -> None:
    bool_false = "0" if engine.dialect.name == "sqlite" else "false"
    _ensure_column("teams", "is_co_commissioner", f"BOOLEAN NOT NULL DEFAULT {bool_false}")
