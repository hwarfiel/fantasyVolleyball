from tests.conftest import register


def test_signup_and_me(client):
    headers = register(client, email="alice@example.com", name="Alice")
    resp = client.get("/auth/me", headers=headers)
    assert resp.status_code == 200
    body = resp.json()
    assert body["email"] == "alice@example.com"
    assert body["display_name"] == "Alice"
    assert body["role"] == "user"


def test_duplicate_email_rejected(client):
    register(client, email="dupe@example.com")
    resp = client.post("/auth/signup", json={"email": "dupe@example.com", "password": "password123", "display_name": "X"})
    assert resp.status_code == 400


def test_login_json(client):
    register(client, email="bob@example.com", password="password123")
    resp = client.post("/auth/login-json", json={"email": "bob@example.com", "password": "password123"})
    assert resp.status_code == 200
    assert "access_token" in resp.json()

    bad = client.post("/auth/login-json", json={"email": "bob@example.com", "password": "wrong"})
    assert bad.status_code == 401


def test_developer_email_gets_role(client):
    # DEVELOPER_EMAIL default is haydenwarfield19@gmail.com
    resp = client.post(
        "/auth/signup",
        json={"email": "haydenwarfield19@gmail.com", "password": "password123", "display_name": "Dev"},
    )
    assert resp.status_code == 201
    headers = {"Authorization": f"Bearer {resp.json()['access_token']}"}
    me = client.get("/auth/me", headers=headers)
    assert me.json()["role"] == "developer"


def test_password_reset_flow(client):
    register(client, email="reset@example.com", password="password123")
    req = client.post("/auth/password-reset/request", json={"email": "reset@example.com"})
    assert req.status_code == 200
    token = req.json()["dev_token"]
    confirm = client.post("/auth/password-reset/confirm", json={"token": token, "new_password": "newpassword456"})
    assert confirm.status_code == 200
    # old password fails, new works
    assert client.post("/auth/login-json", json={"email": "reset@example.com", "password": "password123"}).status_code == 401
    assert client.post("/auth/login-json", json={"email": "reset@example.com", "password": "newpassword456"}).status_code == 200


def test_protected_requires_token(client):
    assert client.get("/auth/me").status_code == 401
