"""Commissioner transfer and co-commissioner management."""
from tests.conftest import register

DEV_EMAIL = "haydenwarfield19@gmail.com"


def _setup(client):
    """A league with an admin (commissioner), one joined member, and a dev.

    Returns (league_id, admin_headers, member_headers, dev_headers, ids-by-email).
    """
    admin = register(client, email="admin@example.com", name="Admin")
    member = register(client, email="member@example.com", name="Member")
    dev = register(client, email=DEV_EMAIL, name="Dev")
    resp = client.post(
        "/leagues",
        headers=admin,
        json={"name": "League", "pro_league": "MLV", "scoring_type": "points", "is_public": True, "team_name": "A"},
    )
    league_id = resp.json()["id"]
    client.post(f"/leagues/{league_id}/join", headers=member, json={"team_name": "M"})
    ids = {u["email"]: u["id"] for u in client.get("/admin/users", headers=dev).json()}
    return league_id, admin, member, dev, ids


# --- Co-commissioner -------------------------------------------------------

def test_commissioner_can_add_and_remove_co_commissioner(client):
    league_id, admin, member, dev, ids = _setup(client)
    member_id = ids["member@example.com"]

    resp = client.post(f"/leagues/{league_id}/co-commissioners", headers=admin, json={"user_id": member_id})
    assert resp.status_code == 200, resp.text
    team = next(t for t in resp.json()["teams"] if t["owner_id"] == member_id)
    assert team["is_co_commissioner"] is True

    resp = client.delete(f"/leagues/{league_id}/co-commissioners/{member_id}", headers=admin)
    assert resp.status_code == 200, resp.text
    team = next(t for t in resp.json()["teams"] if t["owner_id"] == member_id)
    assert team["is_co_commissioner"] is False


def test_co_commissioner_can_manage_but_not_reassign(client):
    league_id, admin, member, dev, ids = _setup(client)
    member_id = ids["member@example.com"]
    client.post(f"/leagues/{league_id}/co-commissioners", headers=admin, json={"user_id": member_id})

    # Co-commissioner can run day-to-day management (edit settings).
    resp = client.patch(f"/leagues/{league_id}", headers=member, json={"name": "Renamed"})
    assert resp.status_code == 200, resp.text
    assert resp.json()["name"] == "Renamed"

    # ...but cannot hand off the commissioner role.
    resp = client.post(f"/leagues/{league_id}/commissioner", headers=member, json={"user_id": member_id})
    assert resp.status_code == 403


def test_plain_member_cannot_manage_league(client):
    league_id, admin, member, dev, ids = _setup(client)
    resp = client.patch(f"/leagues/{league_id}", headers=member, json={"name": "Nope"})
    assert resp.status_code == 403


# --- Commissioner transfer -------------------------------------------------

def test_commissioner_can_transfer_role(client):
    league_id, admin, member, dev, ids = _setup(client)
    member_id = ids["member@example.com"]

    resp = client.post(f"/leagues/{league_id}/commissioner", headers=admin, json={"user_id": member_id})
    assert resp.status_code == 200, resp.text
    assert resp.json()["admin_id"] == member_id

    # The former commissioner is now a plain member and loses management rights.
    resp = client.patch(f"/leagues/{league_id}", headers=admin, json={"name": "X"})
    assert resp.status_code == 403


def test_transfer_clears_co_commissioner_flag(client):
    league_id, admin, member, dev, ids = _setup(client)
    member_id = ids["member@example.com"]
    client.post(f"/leagues/{league_id}/co-commissioners", headers=admin, json={"user_id": member_id})

    resp = client.post(f"/leagues/{league_id}/commissioner", headers=admin, json={"user_id": member_id})
    assert resp.status_code == 200
    team = next(t for t in resp.json()["teams"] if t["owner_id"] == member_id)
    assert team["is_co_commissioner"] is False


def test_cannot_transfer_to_non_member(client):
    league_id, admin, member, dev, ids = _setup(client)
    outsider = register(client, email="outsider@example.com", name="Outsider")
    outsider_id = client.get("/auth/me", headers=outsider).json()["id"]

    resp = client.post(f"/leagues/{league_id}/commissioner", headers=admin, json={"user_id": outsider_id})
    assert resp.status_code == 400


def test_developer_can_assign_commissioner(client):
    league_id, admin, member, dev, ids = _setup(client)
    member_id = ids["member@example.com"]

    resp = client.post(f"/leagues/{league_id}/commissioner", headers=dev, json={"user_id": member_id})
    assert resp.status_code == 200, resp.text
    assert resp.json()["admin_id"] == member_id
