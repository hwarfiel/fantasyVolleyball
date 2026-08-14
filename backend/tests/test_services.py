"""Service-layer test: real stats -> weekly score -> matchup winner -> standings."""
from datetime import datetime, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models, services
from app.database import Base


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    s = Session()
    try:
        yield s
    finally:
        s.close()


def _mk_player(db, name, pos, team="Team A"):
    p = models.Player(external_id=name, name=name, pro_league=models.LEAGUE_MLV, real_team=team, position=pos)
    db.add(p)
    db.flush()
    return p


def test_full_scoring_and_standings(db):
    user_a = models.User(email="a@x.com", hashed_password="x", display_name="A")
    user_b = models.User(email="b@x.com", hashed_password="x", display_name="B")
    db.add_all([user_a, user_b])
    db.flush()

    league = models.League(name="L", admin_id=user_a.id, pro_league=models.LEAGUE_MLV, season_year=2026, scoring_type=models.SCORING_POINTS)
    db.add(league)
    db.flush()
    db.add(models.ScoringSettings(league_id=league.id))
    team_a = models.Team(league_id=league.id, owner_id=user_a.id, name="Aces")
    team_b = models.Team(league_id=league.id, owner_id=user_b.id, name="Blocks")
    db.add_all([team_a, team_b])
    db.flush()

    # One real match in week 1 with a box score.
    match = models.RealMatch(
        external_id="m1", pro_league=models.LEAGUE_MLV, season_year=2026, week=1,
        home_team="Team A", away_team="Team B",
        start_time=datetime.now() - timedelta(days=1), status=models.MATCH_FINAL, home_sets=3, away_sets=1,
    )
    db.add(match)
    db.flush()

    star_a = _mk_player(db, "Star A", models.POS_PIN)
    star_b = _mk_player(db, "Star B", models.POS_PIN)
    # Star A: 10 kills = 20 pts. Star B: 3 kills = 6 pts.
    db.add(models.PlayerGameStat(match_id=match.id, player_id=star_a.id, kills=10))
    db.add(models.PlayerGameStat(match_id=match.id, player_id=star_b.id, kills=3))

    # Ownership + starting lineup for week 1.
    db.add(models.RosterPlayer(league_id=league.id, team_id=team_a.id, player_id=star_a.id))
    db.add(models.RosterPlayer(league_id=league.id, team_id=team_b.id, player_id=star_b.id))
    db.add(models.LineupSlot(team_id=team_a.id, player_id=star_a.id, week=1, slot="PIN1"))
    db.add(models.LineupSlot(team_id=team_b.id, player_id=star_b.id, week=1, slot="PIN1"))

    matchup = models.Matchup(league_id=league.id, week=1, home_team_id=team_a.id, away_team_id=team_b.id)
    db.add(matchup)
    db.commit()

    # Team A scores 20, Team B scores 6.
    res_a = services.score_team(db, team_a, 1)
    res_b = services.score_team(db, team_b, 1)
    assert res_a.points == 20.0
    assert res_b.points == 6.0

    services.resolve_matchup(db, league, matchup)
    db.commit()
    assert matchup.winner_team_id == team_a.id

    standings = services.compute_standings(db, league)
    assert standings[0]["team_id"] == team_a.id
    assert standings[0]["wins"] == 1
    assert standings[1]["losses"] == 1


def test_bench_players_do_not_score(db):
    user = models.User(email="c@x.com", hashed_password="x", display_name="C")
    db.add(user)
    db.flush()
    league = models.League(name="L2", admin_id=user.id, pro_league=models.LEAGUE_MLV, season_year=2026)
    db.add(league)
    db.flush()
    db.add(models.ScoringSettings(league_id=league.id))
    team = models.Team(league_id=league.id, owner_id=user.id, name="T")
    db.add(team)
    db.flush()

    match = models.RealMatch(external_id="m2", pro_league=models.LEAGUE_MLV, season_year=2026, week=1,
                             home_team="Team A", away_team="Team B", start_time=datetime.now(), status=models.MATCH_FINAL)
    db.add(match)
    db.flush()
    benched = _mk_player(db, "Benched", models.POS_PIN)
    db.add(models.PlayerGameStat(match_id=match.id, player_id=benched.id, kills=100))
    db.add(models.RosterPlayer(league_id=league.id, team_id=team.id, player_id=benched.id))
    # Assign to a BENCH slot -> must not score.
    db.add(models.LineupSlot(team_id=team.id, player_id=benched.id, week=1, slot="BENCH1"))
    db.commit()

    res = services.score_team(db, team, 1)
    assert res.points == 0.0


@pytest.mark.parametrize("scoring_type", [models.SCORING_POINTS, models.SCORING_CATEGORIES])
def test_flex_starters_score_in_both_scoring_types(db, scoring_type):
    """A flex slot scores like any other starter, whatever the position."""
    user = models.User(email=f"f-{scoring_type}@x.com", hashed_password="x", display_name="F")
    db.add(user)
    db.flush()
    league = models.League(
        name=f"L-{scoring_type}", admin_id=user.id, pro_league=models.LEAGUE_MLV,
        season_year=2026, scoring_type=scoring_type,
    )
    db.add(league)
    db.flush()
    db.add(models.ScoringSettings(league_id=league.id))
    team = models.Team(league_id=league.id, owner_id=user.id, name="T")
    db.add(team)
    db.flush()

    match = models.RealMatch(external_id=f"m-{scoring_type}", pro_league=models.LEAGUE_MLV, season_year=2026,
                             week=1, home_team="Team A", away_team="Team B",
                             start_time=datetime.now(), status=models.MATCH_FINAL)
    db.add(match)
    db.flush()

    # A libero in a flex slot — no position-locked slot would take them here.
    flexed = _mk_player(db, f"Flexed {scoring_type}", models.POS_L)
    db.add(models.PlayerGameStat(match_id=match.id, player_id=flexed.id, digs=10))
    db.add(models.RosterPlayer(league_id=league.id, team_id=team.id, player_id=flexed.id))
    db.add(models.LineupSlot(team_id=team.id, player_id=flexed.id, week=1, slot="FLEX1"))
    db.commit()

    res = services.score_team(db, team, 1)
    assert res.points > 0.0            # points leagues count it
    assert res.categories.digs == 10   # category leagues count it too
