"""Fantasy scoring engine.

Two structures are supported, matching the product spec:

1. ``points``     - each stat line converts to a point total via the league's
                    configurable point values; teams accumulate points; a weekly
                    leaderboard ranks teams.
2. ``categories`` - each team's starters aggregate five category totals
                    (kills, aces, assists, digs, blocks). In a head-to-head
                    matchup, whoever wins the most categories wins the week.

Both structures score the same set of players: the ten starters — setter, three
pins, two middles, libero and three flex — as defined by
``models.STARTER_SLOTS``. Bench players never count.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from . import models


@dataclass
class StatLine:
    kills: int = 0
    blocks: int = 0
    aces: int = 0
    digs: int = 0
    assists: int = 0
    errors: int = 0

    def add(self, s: "models.PlayerGameStat | StatLine") -> None:
        self.kills += s.kills
        self.blocks += s.blocks
        self.aces += s.aces
        self.digs += s.digs
        self.assists += s.assists
        self.errors += s.errors


CATEGORY_FIELDS = ("kills", "aces", "assists", "digs", "blocks")


def points_for_stat(stat: "models.PlayerGameStat | StatLine", s: "models.ScoringSettings") -> float:
    """Convert one stat line to fantasy points using league point values."""
    return (
        stat.kills * s.kill_pts
        + stat.blocks * s.block_pts
        + stat.aces * s.ace_pts
        + stat.digs * s.dig_pts
        + stat.assists * s.assist_pts
        + stat.errors * s.error_pts
    )


@dataclass
class TeamWeekResult:
    team_id: int
    points: float = 0.0
    categories: StatLine = field(default_factory=StatLine)
    per_player: dict[int, float] = field(default_factory=dict)  # player_id -> points


def score_team_week(
    starter_stats: dict[int, StatLine],
    settings: "models.ScoringSettings",
    team_id: int,
) -> TeamWeekResult:
    """Aggregate one team's starters for a week.

    ``starter_stats`` maps player_id -> summed StatLine across that week's real
    matches. Bench players must be excluded by the caller.
    """
    result = TeamWeekResult(team_id=team_id)
    for player_id, line in starter_stats.items():
        result.categories.add(line)
        pts = points_for_stat(line, settings)
        result.per_player[player_id] = round(pts, 2)
        result.points += pts
    result.points = round(result.points, 2)
    return result


def decide_categories_matchup(
    home: TeamWeekResult,
    away: TeamWeekResult,
    enabled_categories: list[str],
) -> tuple[int, int]:
    """Return (home_categories_won, away_categories_won)."""
    home_won = away_won = 0
    for cat in enabled_categories:
        if cat not in CATEGORY_FIELDS:
            continue
        h = getattr(home.categories, cat)
        a = getattr(away.categories, cat)
        if h > a:
            home_won += 1
        elif a > h:
            away_won += 1
        # ties award no category to either side
    return home_won, away_won


def parse_categories(settings: "models.ScoringSettings") -> list[str]:
    return [c.strip() for c in settings.categories.split(",") if c.strip() in CATEGORY_FIELDS]
