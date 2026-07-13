"""Tests for the security hardening + account-management features."""
from tests.conftest import register

from app.config import get_settings


def test_change_password_requires_correct_current(client):
    headers = register(client, email="cp@example.com", password="password123")

    # wrong current password is rejected
    bad = client.post(
        "/auth/change-password",
        json={"current_password": "wrongpass", "new_password": "brandnew123"},
        headers=headers,
    )
    assert bad.status_code == 400

    # correct current password works
    ok = client.post(
        "/auth/change-password",
        json={"current_password": "password123", "new_password": "brandnew123"},
        headers=headers,
    )
    assert ok.status_code == 200

    # old password no longer works; new one does
    assert client.post("/auth/login-json", json={"email": "cp@example.com", "password": "password123"}).status_code == 401
    assert client.post("/auth/login-json", json={"email": "cp@example.com", "password": "brandnew123"}).status_code == 200


def test_change_password_rejects_same_password(client):
    headers = register(client, email="same@example.com", password="password123")
    resp = client.post(
        "/auth/change-password",
        json={"current_password": "password123", "new_password": "password123"},
        headers=headers,
    )
    assert resp.status_code == 400


def test_change_password_requires_auth(client):
    resp = client.post(
        "/auth/change-password",
        json={"current_password": "x", "new_password": "brandnew123"},
    )
    assert resp.status_code == 401


def test_update_display_name(client):
    headers = register(client, email="rename@example.com", name="Old Name")
    resp = client.patch("/auth/me", json={"display_name": "New Name"}, headers=headers)
    assert resp.status_code == 200
    assert resp.json()["display_name"] == "New Name"
    # persisted
    assert client.get("/auth/me", headers=headers).json()["display_name"] == "New Name"


def test_reset_token_not_leaked_in_production(client, monkeypatch):
    """In production the reset token must not be returned in the API response."""
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")

    register(client, email="prod-reset@example.com", password="password123")
    resp = client.post("/auth/password-reset/request", json={"email": "prod-reset@example.com"})
    assert resp.status_code == 200
    assert "dev_token" not in resp.json()


def test_login_rate_limited(client, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "auth_rate_limit", 5)

    register(client, email="rl@example.com", password="password123")
    # Exhaust the limit with wrong-password attempts, then expect a 429.
    statuses = [
        client.post("/auth/login-json", json={"email": "rl@example.com", "password": "nope"}).status_code
        for _ in range(7)
    ]
    assert 429 in statuses
    assert statuses.count(401) == 5  # first five allowed (and rejected as bad creds)


def test_security_headers_present(client):
    resp = client.get("/health")
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert "Referrer-Policy" in resp.headers
