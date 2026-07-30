"""Developer tooling: delete leagues, inspect users, delete accounts."""
from app import models
from tests.conftest import register

DEV_EMAIL = "haydenwarfield19@gmail.com"  # signing up with this grants developer role


def _dev(client):
    return register(client, email=DEV_EMAIL, name="Dev")


def _make_league(client, headers, name="League", member_headers=None):
    resp = client.post(
        "/leagues",
        headers=headers,
        json={"name": name, "pro_league": "MLV", "scoring_type": "points", "is_public": True, "team_name": "Owners"},
    )
    assert resp.status_code == 201, resp.text
    league_id = resp.json()["id"]
    if member_headers is not None:
        j = client.post(f"/leagues/{league_id}/join", headers=member_headers, json={"team_name": "Joiners"})
        assert j.status_code == 201, j.text
    return league_id


# --- League deletion -------------------------------------------------------

def test_admin_can_delete_own_league(client):
    admin = register(client, email="admin@example.com", name="Admin")
    league_id = _make_league(client, admin)

    resp = client.delete(f"/leagues/{league_id}", headers=admin)
    assert resp.status_code == 204, resp.text
    assert client.get(f"/leagues/{league_id}", headers=admin).status_code == 404


def test_developer_can_delete_any_league(client):
    admin = register(client, email="admin@example.com", name="Admin")
    dev = _dev(client)
    league_id = _make_league(client, admin)

    resp = client.delete(f"/leagues/{league_id}", headers=dev)
    assert resp.status_code == 204, resp.text


def test_non_admin_member_cannot_delete_league(client):
    admin = register(client, email="admin@example.com", name="Admin")
    member = register(client, email="member@example.com", name="Member")
    league_id = _make_league(client, admin, member_headers=member)

    resp = client.delete(f"/leagues/{league_id}", headers=member)
    assert resp.status_code == 403
    # league still there
    assert client.get(f"/leagues/{league_id}", headers=admin).status_code == 200


def test_delete_league_clears_teams_and_rosters(client, db_session):
    session, TestingSessionLocal = db_session
    admin = register(client, email="admin@example.com", name="Admin")
    member = register(client, email="member@example.com", name="Member")
    league_id = _make_league(client, admin, member_headers=member)

    client.delete(f"/leagues/{league_id}", headers=admin)

    db = TestingSessionLocal()
    try:
        assert db.query(models.League).filter_by(id=league_id).count() == 0
        assert db.query(models.Team).filter_by(league_id=league_id).count() == 0
        assert db.query(models.ScoringSettings).filter_by(league_id=league_id).count() == 0
    finally:
        db.close()


# --- User inspection -------------------------------------------------------

def test_developer_lists_and_inspects_users(client):
    dev = _dev(client)
    admin = register(client, email="admin@example.com", name="Admin")
    member = register(client, email="member@example.com", name="Member")
    league_id = _make_league(client, admin, name="Coastal", member_headers=member)

    users = client.get("/admin/users", headers=dev).json()
    assert {u["email"] for u in users} >= {DEV_EMAIL, "admin@example.com", "member@example.com"}

    admin_id = next(u["id"] for u in users if u["email"] == "admin@example.com")
    detail = client.get(f"/admin/users/{admin_id}", headers=dev).json()
    assert detail["email"] == "admin@example.com"
    assert detail["team_count"] == 1
    assert detail["admin_league_count"] == 1
    assert detail["leagues"][0]["league_id"] == league_id
    assert detail["leagues"][0]["is_admin"] is True


def test_user_inspection_requires_developer(client):
    admin = register(client, email="admin@example.com", name="Admin")
    resp = client.get("/admin/users/1", headers=admin)
    assert resp.status_code == 403


# --- User deletion ---------------------------------------------------------

def test_developer_deletes_member_leaving_league_intact(client, db_session):
    _, TestingSessionLocal = db_session
    dev = _dev(client)
    admin = register(client, email="admin@example.com", name="Admin")
    member = register(client, email="member@example.com", name="Member")
    league_id = _make_league(client, admin, member_headers=member)

    users = client.get("/admin/users", headers=dev).json()
    member_id = next(u["id"] for u in users if u["email"] == "member@example.com")

    resp = client.delete(f"/admin/users/{member_id}", headers=dev)
    assert resp.status_code == 204, resp.text

    # Member's team is gone but the league (and admin's team) survive.
    detail = client.get(f"/leagues/{league_id}", headers=admin).json()
    assert len(detail["teams"]) == 1
    db = TestingSessionLocal()
    try:
        assert db.query(models.User).filter_by(id=member_id).count() == 0
    finally:
        db.close()


def test_deleting_commissioner_reassigns_league_to_a_member(client):
    dev = _dev(client)
    admin = register(client, email="admin@example.com", name="Admin")
    member = register(client, email="member@example.com", name="Member")
    league_id = _make_league(client, admin, member_headers=member)

    users = client.get("/admin/users", headers=dev).json()
    admin_id = next(u["id"] for u in users if u["email"] == "admin@example.com")
    member_id = next(u["id"] for u in users if u["email"] == "member@example.com")

    resp = client.delete(f"/admin/users/{admin_id}", headers=dev)
    assert resp.status_code == 204, resp.text

    # League survives and is handed to the remaining member.
    detail = client.get(f"/leagues/{league_id}", headers=member).json()
    assert detail["admin_id"] == member_id
    assert len(detail["teams"]) == 1


def test_deleting_commissioner_prefers_co_commissioner_as_successor(client):
    dev = _dev(client)
    admin = register(client, email="admin@example.com", name="Admin")
    early = register(client, email="early@example.com", name="Early")
    co = register(client, email="co@example.com", name="Co")
    league_id = _make_league(client, admin, member_headers=early)
    client.post(f"/leagues/{league_id}/join", headers=co, json={"team_name": "Co Team"})

    users = client.get("/admin/users", headers=dev).json()
    ids = {u["email"]: u["id"] for u in users}
    # Promote the later-joining member to co-commissioner.
    client.post(f"/leagues/{league_id}/co-commissioners", headers=admin, json={"user_id": ids["co@example.com"]})

    client.delete(f"/admin/users/{ids['admin@example.com']}", headers=dev)

    detail = client.get(f"/leagues/{league_id}", headers=co).json()
    # Co-commissioner inherits over the earlier-joined plain member.
    assert detail["admin_id"] == ids["co@example.com"]
    co_team = next(t for t in detail["teams"] if t["owner_id"] == ids["co@example.com"])
    assert co_team["is_co_commissioner"] is False  # promoted to full commissioner


def test_deleting_sole_member_commissioner_tears_down_league(client, db_session):
    _, TestingSessionLocal = db_session
    dev = _dev(client)
    admin = register(client, email="admin@example.com", name="Admin")
    league_id = _make_league(client, admin)  # no other members

    users = client.get("/admin/users", headers=dev).json()
    admin_id = next(u["id"] for u in users if u["email"] == "admin@example.com")

    client.delete(f"/admin/users/{admin_id}", headers=dev)

    assert client.get(f"/leagues/{league_id}", headers=dev).status_code == 404
    db = TestingSessionLocal()
    try:
        assert db.query(models.League).filter_by(id=league_id).count() == 0
    finally:
        db.close()


def test_developer_cannot_delete_self(client):
    dev = _dev(client)
    me = client.get("/admin/users", headers=dev).json()
    dev_id = next(u["id"] for u in me if u["email"] == DEV_EMAIL)
    resp = client.delete(f"/admin/users/{dev_id}", headers=dev)
    assert resp.status_code == 400


def test_user_deletion_requires_developer(client):
    register(client, email="admin@example.com", name="Admin")
    member = register(client, email="member@example.com", name="Member")
    resp = client.delete("/admin/users/999", headers=member)
    assert resp.status_code == 403


# --- League management console ---------------------------------------------

def test_developer_lists_all_leagues(client):
    dev = _dev(client)
    admin = register(client, email="admin@example.com", name="Admin")
    _make_league(client, admin, name="Alpha")
    _make_league(client, admin, name="Beta")

    leagues = client.get("/admin/leagues", headers=dev).json()
    names = {lg["name"] for lg in leagues}
    assert {"Alpha", "Beta"} <= names
    alpha = next(lg for lg in leagues if lg["name"] == "Alpha")
    assert alpha["admin_name"] == "Admin"
    assert alpha["team_count"] == 1


# --- Roster/feed reconciliation diagnostic ---------------------------------

def _fake_ncaaw_match(*ext_ids):
    from datetime import datetime

    from app.providers.base import MatchDTO, StatDTO

    return MatchDTO(
        external_id="m1", pro_league="NCAAW", season_year=2026, week=1,
        home_team="Nebraska", away_team="Wisconsin", start_time=datetime(2026, 8, 29),
        status="final", stats=[StatDTO(player_external_id=e) for e in ext_ids],
    )


def test_admin_unmatched_flags_feed_drift(client, db_session, monkeypatch):
    """A feed stat row whose id isn't in the pool is reported as unmatched drift."""
    import app.routers.admin as admin_router

    session, _ = db_session
    # Pool holds one correctly-spelled NCAAW player.
    session.add(models.Player(
        external_id="NCAAW:nebraska:lexi-rodriguez", name="Lexi Rodriguez",
        pro_league="NCAAW", real_team="Nebraska", position=models.POS_L,
    ))
    session.commit()

    def fake_list_matches(pro_league, season_year):
        if pro_league != "NCAAW":
            return []  # MLV/NCAAM have no feed here
        return [_fake_ncaaw_match(
            "NCAAW:nebraska:lexi-rodriguez",              # matches the pool
            "NCAAW:nebraska-cornhuskers:harper-murray",   # team-name drift -> unmatched
        )]

    class _Fake:
        list_matches = staticmethod(fake_list_matches)

    monkeypatch.setattr(admin_router, "get_provider", lambda *a, **k: _Fake())

    dev = _dev(client)
    resp = client.get("/admin/unmatched", headers=dev)
    assert resp.status_code == 200, resp.text
    ncaaw = next(l for l in resp.json()["leagues"] if l["pro_league"] == "NCAAW")
    assert ncaaw["pool_players"] == 1
    assert ncaaw["matched"] == 1
    assert ncaaw["unmatched_feed_count"] == 1
    assert ncaaw["unmatched_feed"] == ["NCAAW:nebraska-cornhuskers:harper-murray"]
    assert ncaaw["suspect_teams"] == ["nebraska-cornhuskers"]


def test_admin_unmatched_requires_developer(client):
    member = register(client, email="member@example.com", name="Member")
    assert client.get("/admin/unmatched", headers=member).status_code == 403


# --- Live stats-provider switch --------------------------------------------

def test_developer_switches_provider_live_and_it_persists(client):
    from app import providers

    dev = _dev(client)

    # Reports the env default and no override initially.
    state = client.get("/admin/provider", headers=dev).json()
    assert state["overridden"] is False
    assert state["active"] == state["env_default"]
    assert "preseason" in state["available"] and "ncaa" in state["available"]

    # Switch to preseason — takes effect process-wide and is flagged as overridden.
    resp = client.post("/admin/provider", headers=dev, json={"provider": "preseason"})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["active"] == "preseason" and body["overridden"] is True
    assert providers.active_provider_name() == "preseason"

    # A fresh GET still reports the override (persisted to app_config).
    assert client.get("/admin/provider", headers=dev).json()["active"] == "preseason"

    # Switch back to ncaa.
    assert client.post("/admin/provider", headers=dev, json={"provider": "ncaa"}).json()["active"] == "ncaa"
    assert providers.active_provider_name() == "ncaa"


def test_switch_provider_rejects_unknown(client):
    dev = _dev(client)
    resp = client.post("/admin/provider", headers=dev, json={"provider": "bogus"})
    assert resp.status_code == 400


def test_provider_endpoints_require_developer(client):
    member = register(client, email="member@example.com", name="Member")
    assert client.get("/admin/provider", headers=member).status_code == 403
    assert client.post("/admin/provider", headers=member, json={"provider": "ncaa"}).status_code == 403
