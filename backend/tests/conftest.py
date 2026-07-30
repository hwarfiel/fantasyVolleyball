"""Pytest fixtures: isolated in-memory DB + TestClient."""
from __future__ import annotations

import os

# Disable first-boot bootstrap during tests: it runs against the real engine's
# SessionLocal (not the overridden test DB) and would seed a stray db file.
os.environ["AUTO_SEED"] = "false"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    try:
        yield session, TestingSessionLocal
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture(autouse=True)
def _reset_runtime_provider():
    """The active-provider override is a process global; clear it around each test
    so one test's switch doesn't leak into another (and trigger real HTTP)."""
    from app import providers

    providers.set_runtime_provider(None)
    yield
    providers.set_runtime_provider(None)


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    """Rate-limit counters are process-global; clear them between tests so one
    test's requests don't count against another's."""
    from app import ratelimit

    ratelimit.reset()
    yield
    ratelimit.reset()


@pytest.fixture()
def client(db_session):
    _, TestingSessionLocal = db_session

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def register(client, email="user@example.com", password="password123", name="User"):
    resp = client.post("/auth/signup", json={"email": email, "password": password, "display_name": name})
    assert resp.status_code == 201, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
