from app import models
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
