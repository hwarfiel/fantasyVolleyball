"""Deterministic offline data source.

Generates a believable set of teams, players, a weekly schedule, and box scores
so the whole app is playable with zero external dependencies. Deterministic:
the same ``season_year`` always yields the same data (seeded RNG), so re-syncing
is idempotent.
"""
from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from .. import models
from .base import MatchDTO, PlayerDTO, StatDTO, StatsProvider

# Real-ish team pools per league.
TEAMS = {
    models.LEAGUE_MLV: [
        "Atlanta Vibe", "Grand Rapids Rise", "Omaha Supernovas", "Orlando Valkyries",
        "Columbus Fury", "Vegas Thrill", "San Diego Mojo", "Indy Ignite",
    ],
    models.LEAGUE_NCAAW: [
        "Nebraska", "Texas", "Wisconsin", "Stanford", "Pittsburgh", "Louisville",
        "Kentucky", "Penn State",
    ],
    models.LEAGUE_NCAAM: [
        "UCLA", "Long Beach State", "Hawaii", "Penn State", "BYU", "Ohio State",
        "UC Irvine", "Pepperdine",
    ],
}

FIRST_NAMES = [
    "Ava", "Maya", "Sofia", "Emma", "Olivia", "Isla", "Nora", "Zoe", "Lily", "Mia",
    "Liam", "Noah", "Ethan", "Mason", "Lucas", "Kai", "Owen", "Leo", "Jack", "Ryan",
]
LAST_NAMES = [
    "Anderson", "Brooks", "Carter", "Diaz", "Evans", "Foster", "Garcia", "Hughes",
    "Ito", "Jensen", "Kim", "Lopez", "Martin", "Novak", "Owens", "Petrov",
    "Quinn", "Reyes", "Silva", "Torres", "Uddin", "Vega", "Walker", "Yamada",
]

# Players generated per real team. The pool has to outlast a full draft — an
# 8-team league now takes 15 rounds (120 players) off a 8-team seed set — so each
# real team carries starters plus depth at every position.
POSITION_PLAN = (
    [models.POS_PIN] * 6 + [models.POS_MB] * 4 + [models.POS_S] * 3 + [models.POS_L] * 3
)

SEASON_WEEKS = 10


class SeedProvider(StatsProvider):
    def __init__(self, base_start: datetime | None = None) -> None:
        # Anchor the season so "now" lands mid-schedule: the earliest weeks are
        # finished, the current week has live matches, and later weeks are still
        # upcoming. This keeps the home dashboard lively and future lineups
        # editable regardless of the real calendar date.
        if base_start is None:
            base_start = datetime.now(timezone.utc) - timedelta(weeks=5)
        self.base_start = base_start

    def _rng(self, *parts: object) -> random.Random:
        return random.Random("|".join(str(p) for p in parts))

    def teams_for(self, pro_league: str) -> list[str]:
        """Real team names for a league. Subclasses (e.g. RosterProvider) can
        override this so the schedule/box-score generation runs over their own
        teams instead of the built-in seed set."""
        return TEAMS.get(pro_league, [])

    def list_players(self, pro_league: str) -> list[PlayerDTO]:
        teams = self.teams_for(pro_league)
        players: list[PlayerDTO] = []
        for team in teams:
            rng = self._rng("players", pro_league, team)
            for i, pos in enumerate(POSITION_PLAN):
                fn = rng.choice(FIRST_NAMES)
                ln = rng.choice(LAST_NAMES)
                ext = f"{pro_league}-{team}-{i}".replace(" ", "_")
                players.append(
                    PlayerDTO(
                        external_id=ext,
                        name=f"{fn} {ln}",
                        pro_league=pro_league,
                        real_team=team,
                        position=pos,
                    )
                )
        return players

    def list_matches(self, pro_league: str, season_year: int) -> list[MatchDTO]:
        teams = self.teams_for(pro_league)
        if len(teams) < 2:
            return []
        players_by_team: dict[str, list[PlayerDTO]] = {}
        for p in self.list_players(pro_league):
            players_by_team.setdefault(p.real_team, []).append(p)

        now = datetime.now(timezone.utc)
        matches: list[MatchDTO] = []
        # Simple round-robin-ish schedule: pair teams each week.
        for week in range(1, SEASON_WEEKS + 1):
            rng = self._rng("sched", pro_league, season_year, week)
            order = teams[:]
            rng.shuffle(order)
            week_start = self.base_start + timedelta(days=7 * (week - 1))
            for gi in range(0, len(order) - 1, 2):
                home, away = order[gi], order[gi + 1]
                start = week_start + timedelta(hours=rng.randint(0, 48))
                ext = f"{pro_league}-{season_year}-W{week}-{home}-{away}".replace(" ", "_")

                if start > now + timedelta(hours=3):
                    status = models.MATCH_SCHEDULED
                elif start <= now <= start + timedelta(hours=2, minutes=30):
                    status = models.MATCH_LIVE
                else:
                    status = models.MATCH_FINAL

                m = MatchDTO(
                    external_id=ext,
                    pro_league=pro_league,
                    season_year=season_year,
                    week=week,
                    home_team=home,
                    away_team=away,
                    start_time=start,
                    status=status,
                )
                if status in (models.MATCH_LIVE, models.MATCH_FINAL):
                    self._fill_boxscore(m, players_by_team, partial=status == models.MATCH_LIVE)
                matches.append(m)
        return matches

    def _fill_boxscore(
        self, m: MatchDTO, players_by_team: dict[str, list[PlayerDTO]], partial: bool
    ) -> None:
        rng = self._rng("box", m.external_id)
        sets_target = rng.choice([3, 4, 5])
        played = max(1, sets_target // 2) if partial else sets_target
        home_sets = rng.randint(0, played) if not partial else rng.randint(0, played)
        away_sets = played - home_sets if not partial else max(0, played - home_sets)
        if not partial:
            # ensure a winner reaches 3 in a completed match
            if max(home_sets, away_sets) < 3:
                if rng.random() < 0.5:
                    home_sets = 3
                else:
                    away_sets = 3
        m.home_sets, m.away_sets = home_sets, away_sets

        for team in (m.home_team, m.away_team):
            for p in players_by_team.get(team, []):
                line = self._player_line(rng, p.position, played)
                if any([line.kills, line.blocks, line.aces, line.digs, line.assists, line.errors]):
                    m.stats.append(StatDTO(player_external_id=p.external_id, **line.__dict__))

    def _player_line(self, rng: random.Random, position: str, sets_played: int):
        from ..scoring import StatLine

        s = StatLine()
        scale = sets_played
        if position == models.POS_PIN:
            s.kills = rng.randint(2, 6) * scale
            s.digs = rng.randint(1, 3) * scale
            s.aces = rng.randint(0, 1) * scale
            s.blocks = rng.randint(0, 1) * scale
            s.errors = rng.randint(1, 3) * scale
        elif position == models.POS_MB:
            s.kills = rng.randint(1, 4) * scale
            s.blocks = rng.randint(1, 3) * scale
            s.errors = rng.randint(0, 2) * scale
        elif position == models.POS_S:
            s.assists = rng.randint(6, 12) * scale
            s.digs = rng.randint(1, 3) * scale
            s.aces = rng.randint(0, 1) * scale
            s.errors = rng.randint(0, 2) * scale
        elif position == models.POS_L:
            s.digs = rng.randint(3, 7) * scale
            s.aces = rng.randint(0, 1) * scale
            s.errors = rng.randint(0, 1) * scale
        return s
