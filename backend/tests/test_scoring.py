from app import models
from app.scoring import (
    StatLine,
    TeamWeekResult,
    decide_categories_matchup,
    points_for_stat,
    score_team_week,
)


def default_settings():
    return models.ScoringSettings(
        kill_pts=2.0, block_pts=3.0, ace_pts=4.0, dig_pts=1.0, assist_pts=0.5, error_pts=-1.0,
        categories="kills,aces,assists,digs,blocks",
    )


def test_points_formula_matches_spec():
    s = default_settings()
    line = StatLine(kills=5, blocks=2, aces=1, digs=3, assists=0, errors=2)
    # 5*2 + 2*3 + 1*4 + 3*1 + 0 - 2 = 10+6+4+3-2 = 21
    assert points_for_stat(line, s) == 21.0


def test_score_team_week_sums_starters():
    s = default_settings()
    starters = {
        1: StatLine(kills=3),   # 6
        2: StatLine(blocks=1),  # 3
    }
    res = score_team_week(starters, s, team_id=99)
    assert res.team_id == 99
    assert res.points == 9.0
    assert res.per_player[1] == 6.0
    assert res.categories.kills == 3
    assert res.categories.blocks == 1


def test_categories_matchup_winner():
    home = TeamWeekResult(team_id=1, categories=StatLine(kills=30, aces=5, assists=40, digs=50, blocks=8))
    away = TeamWeekResult(team_id=2, categories=StatLine(kills=25, aces=6, assists=35, digs=55, blocks=8))
    hw, aw = decide_categories_matchup(home, away, ["kills", "aces", "assists", "digs", "blocks"])
    # kills home, aces away, assists home, digs away, blocks tie
    assert (hw, aw) == (2, 2)
