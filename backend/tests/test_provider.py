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


# One two-sided match (both teams present) + one one-sided match (opponent not in
# the D-I file). Header mirrors the real ncaavolleyballr player-match schema.
_NCAA_CSV = (
    "Season,Date,Team,Opponent Team,Location,Player,P,Kills,Errors,Assists,Aces,Digs,BlockSolos,BlockAssists\n"
    "2025-2026,2025-08-29,Alpha U,Beta U,Home,Ann Ace,OH,10,2,1,3,5,1,2\n"
    "2025-2026,2025-08-29,Alpha U,Beta U,Home,Bea Block,MB,4,1,0,0,1,2,4\n"
    "2025-2026,2025-08-29,Alpha U,Beta U,Home,Nora NoPos,NA,3,0,0,0,0,0,0\n"  # unmappable -> dropped
    "2025-2026,2025-08-29,Beta U,Alpha U,Away,Sue Setter,S,1,0,40,1,8,0,1\n"
    "2025-2026,2025-09-06,Alpha U,NonDI College,Away,Ann Ace,OH,8,3,0,2,4,0,1\n"
)


def _fake_provider(text):
    from app.providers.ncaa_stats import NCAAStatsProvider

    return NCAAStatsProvider(season_year=2026, fetcher=lambda url: text)


def test_ncaa_provider_parses_real_shape():
    p = _fake_provider(_NCAA_CSV)
    players = p.list_players(models.LEAGUE_NCAAW)
    names = {pl.name for pl in players}
    assert names == {"Ann Ace", "Bea Block", "Sue Setter"}  # NA-position row dropped
    assert {pl.position for pl in players} <= models.POSITIONS

    matches = p.list_matches(models.LEAGUE_NCAAW, 2026)
    assert len(matches) == 2  # one per (date, team-pair)
    two_sided = next(m for m in matches if m.start_time.date().isoformat() == "2025-08-29")
    # Location drives home/away.
    assert two_sided.home_team == "Alpha U" and two_sided.away_team == "Beta U"
    # blocks = solos + assists; errors carried straight through.
    ann = next(s for s in two_sided.stats if s.player_external_id.endswith("ann-ace"))
    assert ann.kills == 10 and ann.aces == 3 and ann.blocks == 1 + 2 and ann.errors == 2

    # Every stat row links to a real player id (single-source guarantee), except
    # the dropped NA-position player whose lines simply aren't emitted as players.
    pids = {pl.external_id for pl in players}
    linkable = [s for m in matches for s in m.stats if not s.player_external_id.endswith("nora-nopos")]
    assert all(s.player_external_id in pids for s in linkable)


def test_ncaa_provider_empty_when_no_data():
    """Missing season file (e.g. before the season starts) -> no fabricated data."""
    p = _fake_provider(None)
    assert p.list_players(models.LEAGUE_NCAAW) == []
    assert p.list_matches(models.LEAGUE_NCAAW, 2026) == []
    # Pro league has no free feed at all.
    p2 = _fake_provider(_NCAA_CSV)
    assert p2.list_players(models.LEAGUE_MLV) == []


def _preseason_provider(text, tmp_path, monkeypatch):
    """A PreseasonProvider wired to a roster CSV + an injectable NCAA feed."""
    from app.config import get_settings
    from app.providers.preseason_provider import PreseasonProvider

    csv_file = tmp_path / "rosters.csv"
    csv_file.write_text(CSV_ROSTER, encoding="utf-8")
    monkeypatch.setattr(get_settings(), "roster_file", str(csv_file))
    roster_provider._load_leagues.cache_clear()
    return PreseasonProvider(roster=RosterProvider(), stats=_fake_provider(text))


def test_preseason_players_from_roster_matches_from_feed(tmp_path, monkeypatch):
    """Players come from the roster file (pre-season); matches from the live feed."""
    try:
        # Feed has no games yet (pre-season): players are still fully draftable.
        pre = _preseason_provider(None, tmp_path, monkeypatch)
        mlv_names = {p.name for p in pre.list_players(models.LEAGUE_MLV)}
        assert {"Taylor Smith", "Gabrielle Benda", "Khori Louis", "Alexis Hart"} <= mlv_names
        assert pre.list_matches(models.LEAGUE_NCAAW, 2026) == []  # empty until games play

        # Once the feed has games, matches/box scores flow through unchanged.
        pre2 = _preseason_provider(_NCAA_CSV, tmp_path, monkeypatch)
        assert {p.name for p in pre2.list_players(models.LEAGUE_MLV)} == mlv_names
        matches = pre2.list_matches(models.LEAGUE_NCAAW, 2026)
        assert len(matches) == 2 and any(m.stats for m in matches)
    finally:
        roster_provider._load_leagues.cache_clear()


def test_reconcile_feed_flags_unmatched_and_counts():
    """reconcile_feed surfaces feed stat rows that map to no pool player (drift)."""
    from datetime import datetime

    from app.ingest import reconcile_feed
    from app.providers.base import MatchDTO, StatDTO

    def match(*ext_ids):
        return MatchDTO(
            external_id="m", pro_league="NCAAW", season_year=2026, week=1,
            home_team="A", away_team="B", start_time=datetime(2026, 8, 29),
            status="final", stats=[StatDTO(player_external_id=e) for e in ext_ids],
        )

    matches = [
        match("NCAAW:nebraska:lexi-rodriguez", "NCAAW:nebraska-cornhuskers:harper-murray"),
        match("NCAAW:nebraska:lexi-rodriguez"),  # same player across two matches
    ]
    pool_ids = {"NCAAW:nebraska:lexi-rodriguez", "NCAAW:nebraska:bergen-reilly"}
    r = reconcile_feed(matches, pool_ids)
    assert r["feed_stat_players"] == 2  # two DISTINCT feed ids despite 3 rows
    assert r["matched"] == 1
    # The drifted-team spelling is the one flagged as unmatched.
    assert r["unmatched"] == ["NCAAW:nebraska-cornhuskers:harper-murray"]
    assert r["roster_without_feed"] == 1  # bergen-reilly rostered but no feed stat


def test_reconcile_feed_all_clean_when_no_games():
    from app.ingest import reconcile_feed

    r = reconcile_feed([], {"NCAAW:nebraska:lexi-rodriguez"})
    assert r == {"feed_stat_players": 0, "matched": 0, "unmatched": [], "roster_without_feed": 1}


def test_preseason_id_scheme_aligns_roster_and_feed():
    """A roster player and the feed's stat rows share the same external_id scheme,
    so live box scores link to the drafted player automatically."""
    from app.providers.ncaa_stats import player_external_id
    from app.providers.roster_provider import RosterProvider, _slug

    # Same (league, team, name) must yield the same id from both sides.
    assert player_external_id("NCAAW", "Nebraska", "Lexi Rodriguez") == f"NCAAW:{_slug('Nebraska')}:{_slug('Lexi Rodriguez')}"
