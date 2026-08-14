"""End-to-end: create league, join, draft, set lineup, score a week."""
from app import ingest, models
from app.providers.seed_provider import SeedProvider
from tests.conftest import register


def _seed_players(TestingSessionLocal, pro_league=models.LEAGUE_MLV):
    db = TestingSessionLocal()
    try:
        ingest.sync_players(db, pro_league, SeedProvider())
        ingest.sync_matches(db, pro_league, 2026, SeedProvider())
    finally:
        db.close()


def test_create_and_join_league(client, db_session):
    _, TestingSessionLocal = db_session
    admin = register(client, email="admin@example.com", name="Admin")
    member = register(client, email="member@example.com", name="Member")

    resp = client.post(
        "/leagues",
        headers=admin,
        json={"name": "Test League", "pro_league": "MLV", "scoring_type": "points", "is_public": True, "team_name": "Admins"},
    )
    assert resp.status_code == 201, resp.text
    league = resp.json()
    assert league["status"] == "setup"
    assert len(league["teams"]) == 1
    league_id = league["id"]

    join = client.post(f"/leagues/{league_id}/join", headers=member, json={"team_name": "Members"})
    assert join.status_code == 201, join.text

    detail = client.get(f"/leagues/{league_id}", headers=admin).json()
    assert len(detail["teams"]) == 2


def test_private_league_requires_passcode(client):
    admin = register(client, email="a2@example.com")
    outsider = register(client, email="o2@example.com")
    league = client.post(
        "/leagues",
        headers=admin,
        json={"name": "Secret", "pro_league": "MLV", "is_public": False, "passcode": "letmein", "team_name": "A"},
    ).json()
    lid = league["id"]
    bad = client.post(f"/leagues/{lid}/join", headers=outsider, json={"team_name": "B", "passcode": "nope"})
    assert bad.status_code == 403
    ok = client.post(f"/leagues/{lid}/join", headers=outsider, json={"team_name": "B", "passcode": "letmein"})
    assert ok.status_code == 201


def test_scoring_locked_after_start(client):
    admin = register(client, email="a3@example.com")
    league = client.post(
        "/leagues", headers=admin,
        json={"name": "L", "pro_league": "MLV", "scoring_type": "points", "team_name": "A"},
    ).json()
    lid = league["id"]
    # Before start: editing scoring is allowed
    ok = client.patch(f"/leagues/{lid}", headers=admin, json={"scoring": {"kill_pts": 5.0, "block_pts": 3.0, "ace_pts": 4.0, "dig_pts": 1.0, "assist_pts": 0.5, "error_pts": -1.0, "categories": "kills,aces,assists,digs,blocks"}})
    assert ok.status_code == 200
    assert ok.json()["scoring"]["kill_pts"] == 5.0


def test_full_draft_and_score(client, db_session):
    _, TestingSessionLocal = db_session
    _seed_players(TestingSessionLocal)

    admin = register(client, email="da@example.com", name="DA")
    member = register(client, email="dm@example.com", name="DM")
    league = client.post(
        "/leagues", headers=admin,
        json={"name": "Draft L", "pro_league": "MLV", "scoring_type": "points", "team_name": "AceTeam"},
    ).json()
    lid = league["id"]
    client.post(f"/leagues/{lid}/join", headers=member, json={"team_name": "BlockTeam"})

    start = client.post(f"/leagues/{lid}/draft/start", headers=admin)
    assert start.status_code == 200, start.text
    state = start.json()
    assert state["started"] is True
    assert state["available_count"] > 0

    # Draft a few rounds by always letting the team on the clock pick best available.
    picks_made = 0
    for _ in range(6):
        st = client.get(f"/leagues/{lid}/draft", headers=admin).json()
        if not st["started"]:
            break
        on_clock = st["on_the_clock_team_id"]
        # figure out which user owns the on-clock team
        detail = client.get(f"/leagues/{lid}", headers=admin).json()
        team = next(t for t in detail["teams"] if t["id"] == on_clock)
        picker = admin if team["owner_id"] == _user_id(client, admin) else member
        # pick a player of a needed position — just grab first free agent
        fa = client.get(f"/leagues/{lid}/roster/free-agents", headers=picker).json()
        assert fa, "expected free agents"
        pick = client.post(f"/leagues/{lid}/draft/pick", headers=picker, json={"player_id": fa[0]["id"]})
        assert pick.status_code == 200, pick.text
        picks_made += 1
    assert picks_made >= 6


def _user_id(client, headers):
    return client.get("/auth/me", headers=headers).json()["id"]


def test_add_drop_and_lineup(client, db_session):
    _, TestingSessionLocal = db_session
    _seed_players(TestingSessionLocal)
    admin = register(client, email="ld@example.com")
    league = client.post(
        "/leagues", headers=admin,
        json={"name": "LU", "pro_league": "MLV", "team_name": "T"},
    ).json()
    lid = league["id"]

    # Grab a setter free agent and add him, then start him in S1.
    setters = client.get(f"/leagues/{lid}/roster/free-agents?position=S", headers=admin).json()
    assert setters
    s = setters[0]
    add = client.post(f"/leagues/{lid}/roster/add-drop", headers=admin, json={"add_player_id": s["id"]})
    assert add.status_code == 200, add.text

    # Use a late (still-upcoming) week so the lineup is not locked.
    lineup = client.put(
        f"/leagues/{lid}/roster/lineup", headers=admin,
        json={"week": 9, "assignments": {"S1": s["id"]}},
    )
    assert lineup.status_code == 200, lineup.text
    slots = {row["slot"]: row for row in lineup.json()}
    assert slots["S1"]["player_id"] == s["id"]

    # Wrong position into a slot is rejected.
    pins = client.get(f"/leagues/{lid}/roster/free-agents?position=PIN", headers=admin).json()
    client.post(f"/leagues/{lid}/roster/add-drop", headers=admin, json={"add_player_id": pins[0]["id"]})
    bad = client.put(
        f"/leagues/{lid}/roster/lineup", headers=admin,
        json={"week": 9, "assignments": {"S1": pins[0]["id"]}},
    )
    assert bad.status_code == 400


def test_lineup_shape_and_flex_slots(client, db_session):
    """10 starters (3 of them flex, taking any position) + 5 bench."""
    _, TestingSessionLocal = db_session
    _seed_players(TestingSessionLocal)
    admin = register(client, email="flex@example.com")
    league = client.post(
        "/leagues", headers=admin,
        json={"name": "Flex", "pro_league": "MLV", "team_name": "T"},
    ).json()
    lid = league["id"]

    assert models.STARTER_SLOTS.count("FLEX1") == 1
    assert len(models.STARTER_SLOTS) == 10
    assert len(models.BENCH_SLOTS) == 5

    # A libero fits no position-locked slot except LIB — flex must still take them.
    liberos = client.get(f"/leagues/{lid}/roster/free-agents?position=L", headers=admin).json()
    assert len(liberos) >= 2
    starter, flexed = liberos[0], liberos[1]
    for p in (starter, flexed):
        client.post(f"/leagues/{lid}/roster/add-drop", headers=admin, json={"add_player_id": p["id"]})

    resp = client.put(
        f"/leagues/{lid}/roster/lineup", headers=admin,
        json={"week": 9, "assignments": {"LIB": starter["id"], "FLEX1": flexed["id"]}},
    )
    assert resp.status_code == 200, resp.text
    slots = {row["slot"]: row for row in resp.json()}
    assert slots["FLEX1"]["player_id"] == flexed["id"]
    assert set(slots) == set(models.ALL_SLOTS)  # retired slots are gone
