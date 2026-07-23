from app import models
from app.providers import roster_provider
from app.providers.roster_provider import RosterProvider, map_position
from app.providers.seed_provider import SeedProvider


def test_seed_players_positions():
    p = SeedProvider()
    players = p.list_players(models.LEAGUE_MLV)
    assert len(players) > 0
    positions = {pl.position for pl in players}
    assert positions <= models.POSITIONS
    # each team should have at least one setter and libero
    assert any(pl.position == models.POS_S for pl in players)
    assert any(pl.position == models.POS_L for pl in players)


def test_seed_is_deterministic():
    a = SeedProvider().list_players(models.LEAGUE_NCAAW)
    b = SeedProvider().list_players(models.LEAGUE_NCAAW)
    assert [x.external_id for x in a] == [x.external_id for x in b]
    assert [x.name for x in a] == [x.name for x in b]


def test_seed_matches_have_boxscores():
    matches = SeedProvider().list_matches(models.LEAGUE_MLV, 2026)
    assert len(matches) > 0
    finished = [m for m in matches if m.status == models.MATCH_FINAL]
    assert finished, "expected some finished matches"
    assert any(m.stats for m in finished), "finished matches should carry box scores"


CSV_ROSTER = (
    "league,team,name,position\n"
    "MLV,Atlanta Vibe,Taylor Smith,Outside Hitter\n"
    "MLV,Atlanta Vibe,Gabrielle Benda,Setter\n"
    "mlv,Atlanta Vibe,Khori Louis,MB\n"  # lowercase league + team continues
    "NCAAW,Nebraska,Lexi Rodriguez,Libero\n"
    ",,,,\n"  # blank row is ignored
    "MLV,Grand Rapids Rise,Alexis Hart,Opposite\n"
)


def test_roster_provider_loads_user_csv(tmp_path, monkeypatch):
    """A user-supplied CSV pointed to by ROSTER_FILE becomes the player pool."""
    from app.config import get_settings

    csv_file = tmp_path / "rosters.csv"
    csv_file.write_text(CSV_ROSTER, encoding="utf-8")
    # Point the existing (cached) settings object at the CSV — monkeypatch auto-
    # restores the attribute so we don't disturb the settings the app holds.
    monkeypatch.setattr(get_settings(), "roster_file", str(csv_file))
    # _load_leagues() is cached; clear it around the test so it re-reads the file.
    roster_provider._load_leagues.cache_clear()
    try:
        provider = RosterProvider()
        mlv = provider.list_players(models.LEAGUE_MLV)
        names = {p.name for p in mlv}
        assert {"Taylor Smith", "Gabrielle Benda", "Khori Louis", "Alexis Hart"} <= names
        # both teams from the CSV are present, and rows for the same team merged
        assert set(provider.teams_for(models.LEAGUE_MLV)) == {"Atlanta Vibe", "Grand Rapids Rise"}
        assert {p.position for p in mlv} <= models.POSITIONS
        assert provider.list_players(models.LEAGUE_NCAAW)[0].name == "Lexi Rodriguez"
    finally:
        roster_provider._load_leagues.cache_clear()


def test_map_position_uses_primary_and_drops_unknown():
    assert map_position("Outside Hitter") == models.POS_PIN
    assert map_position("OH/OPP") == models.POS_PIN  # primary token wins
    assert map_position("Libero") == models.POS_L
    assert map_position("") is None
    assert map_position("Coach") is None
