"""Real NCAA volleyball data — players, matches, and box scores.

This is the **no-simulation** provider. Every player, match, and stat comes from
the maintained, open ``ncaavolleyballr`` dataset
(github.com/JeffreyRStevens/ncaavolleyballr), which publishes real box scores
scraped from stats.ncaa.org as CSV. We read the per-player-per-match file for a
Division I season and turn it into the app's DTOs:

- ``list_players``  -> every athlete who has a box-score line that season
  (their name + primary position), real identities only.
- ``list_matches``  -> real matches (real dates, real opponents) carrying each
  player's real box score. Nothing is invented.

Because players **and** stats are derived from the *same* file, a stat line
always links to a real player (no cross-dataset name matching). When a season's
file does not exist yet (e.g. the upcoming season before its first match), every
method returns an empty list — the app simply has no games yet, rather than
falling back to fabricated data.

The stats.ncaa.org site itself blocks automated requests (HTTP 403), which is why
we consume the maintained mirror rather than scraping team sites directly. See
``scripts``/README for how to refresh.

League coverage: NCAAW -> women's ("wvb"), NCAAM -> men's ("mvb"). The pro league
(MLV) has no free per-match feed and yields nothing here (use manual box scores).
"""
from __future__ import annotations

import csv
import io
import logging
import re
import unicodedata
import urllib.error
import urllib.request
from datetime import date, datetime, timezone

from .. import models
from .base import MatchDTO, PlayerDTO, StatDTO, StatsProvider
from .roster_provider import map_position

logger = logging.getLogger(__name__)

# league -> ncaavolleyballr sport prefix
_SPORT_PREFIX = {
    models.LEAGUE_NCAAW: "wvb",
    models.LEAGUE_NCAAM: "mvb",
}


def _slug(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")


def _to_int(value: str | None) -> int:
    """Coerce a CSV cell to a non-negative int; blanks/NA/floats -> best effort."""
    if not value:
        return 0
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return 0


def player_external_id(pro_league: str, team: str, name: str) -> str:
    return f"{pro_league}:{_slug(team)}:{_slug(name)}"


class NCAAStatsProvider(StatsProvider):
    """Serves real NCAA D-I box scores from the ncaavolleyballr dataset."""

    def __init__(
        self,
        season_year: int | None = None,
        ref: str = "main",
        base_url: str | None = None,
        fetcher=None,
    ) -> None:
        from ..config import get_settings

        settings = get_settings()
        self.season_year = season_year or settings.stats_season_year
        self.ref = ref or settings.stats_data_ref
        self.base_url = base_url or (
            "https://media.githubusercontent.com/media/"
            "JeffreyRStevens/ncaavolleyballr/refs/heads"
        )
        # Injectable for tests; defaults to a real HTTP GET returning CSV text.
        self._fetch = fetcher or self._http_fetch
        self._rows_cache: dict[tuple[str, int], list[dict]] = {}

    # -- source access -----------------------------------------------------
    def _url(self, pro_league: str) -> str | None:
        prefix = _SPORT_PREFIX.get(pro_league)
        if not prefix:
            return None
        return f"{self.base_url}/{self.ref}/data-csv/{prefix}_playermatch_div1_{self.season_year}.csv"

    def _http_fetch(self, url: str) -> str | None:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "FantasyVolleyball/1.0"})
            with urllib.request.urlopen(req, timeout=60) as resp:  # noqa: S310 (pinned host)
                return resp.read().decode("utf-8")
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                logger.info("No %s data yet (404): %s", pro_league_hint(url), url)
            else:
                logger.warning("Fetch failed (%s): %s", exc.code, url)
            return None
        except (urllib.error.URLError, TimeoutError) as exc:
            logger.warning("Fetch error for %s: %s", url, exc)
            return None

    def _rows(self, pro_league: str) -> list[dict]:
        key = (pro_league, self.season_year)
        if key in self._rows_cache:
            return self._rows_cache[key]
        url = self._url(pro_league)
        text = self._fetch(url) if url else None
        rows = list(csv.DictReader(io.StringIO(text))) if text else []
        self._rows_cache[key] = rows
        return rows

    # -- StatsProvider -----------------------------------------------------
    def list_players(self, pro_league: str) -> list[PlayerDTO]:
        players: dict[str, PlayerDTO] = {}
        for row in self._rows(pro_league):
            team = (row.get("Team") or "").strip()
            name = (row.get("Player") or "").strip()
            if not team or not name:
                continue
            position = map_position(row.get("P", ""))
            if position is None:
                continue  # unmappable/blank position: don't guess
            ext = player_external_id(pro_league, team, name)
            # First mappable line wins; a player keeps one identity all season.
            players.setdefault(
                ext,
                PlayerDTO(
                    external_id=ext,
                    name=name,
                    pro_league=pro_league,
                    real_team=team,
                    position=position,
                ),
            )
        return list(players.values())

    def list_matches(self, pro_league: str, season_year: int) -> list[MatchDTO]:
        rows = self._rows(pro_league)
        if not rows:
            return []

        # Group both teams' lines into one match, keyed by date + the unordered
        # team pair. Most rows are one-sided (D-I team vs a non-D-I opponent not
        # in this file); that is fine — we still record the tracked team's real
        # box score.
        grouped: dict[tuple[str, frozenset[str]], list[dict]] = {}
        for row in rows:
            d = (row.get("Date") or "").strip()
            team = (row.get("Team") or "").strip()
            opp = (row.get("Opponent Team") or "").strip()
            if not d or not team:
                continue
            grouped.setdefault((d, frozenset((team, opp))), []).append(row)

        # Season week = 1 + whole weeks since the season's first game.
        all_dates = [self._parse_date(k[0]) for k in grouped]
        season_start = min((x for x in all_dates if x), default=None)
        today = datetime.now(timezone.utc).date()

        matches: list[MatchDTO] = []
        for (d, _pair), lines in grouped.items():
            game_date = self._parse_date(d)
            if game_date is None:
                continue
            home, away = self._sides(lines)
            week = 1 + (game_date - season_start).days // 7 if season_start else 1
            status = models.MATCH_FINAL if game_date <= today else models.MATCH_SCHEDULED
            ext = f"{pro_league}-{season_year}-{d}-{_slug(home)}-{_slug(away)}"
            m = MatchDTO(
                external_id=ext,
                pro_league=pro_league,
                season_year=season_year,
                week=max(1, week),
                home_team=home,
                away_team=away,
                start_time=datetime(game_date.year, game_date.month, game_date.day, tzinfo=timezone.utc),
                status=status,
            )
            if status == models.MATCH_FINAL:
                for row in lines:
                    team = (row.get("Team") or "").strip()
                    name = (row.get("Player") or "").strip()
                    if not team or not name:
                        continue
                    m.stats.append(
                        StatDTO(
                            player_external_id=player_external_id(pro_league, team, name),
                            kills=_to_int(row.get("Kills")),
                            # Solo + assisted blocks both count toward the block total.
                            blocks=_to_int(row.get("BlockSolos")) + _to_int(row.get("BlockAssists")),
                            aces=_to_int(row.get("Aces")),
                            digs=_to_int(row.get("Digs")),
                            assists=_to_int(row.get("Assists")),
                            errors=_to_int(row.get("Errors")),  # attack errors
                        )
                    )
            matches.append(m)
        return matches

    # -- helpers -----------------------------------------------------------
    @staticmethod
    def _parse_date(value: str) -> date | None:
        for fmt in ("%Y-%m-%d", "%m/%d/%Y"):
            try:
                return datetime.strptime(value, fmt).date()
            except ValueError:
                continue
        return None

    @staticmethod
    def _sides(lines: list[dict]) -> tuple[str, str]:
        """Return (home_team, away_team) using the rows' Location column."""
        home = away = None
        for row in lines:
            team = (row.get("Team") or "").strip()
            opp = (row.get("Opponent Team") or "").strip()
            loc = (row.get("Location") or "").strip().lower()
            if loc == "home":
                home, away = team, opp
                break
            if loc == "away":
                home, away = opp, team
                break
        if home is None:  # neutral or unknown: fall back to a stable order
            team = (lines[0].get("Team") or "").strip()
            opp = (lines[0].get("Opponent Team") or "").strip()
            home, away = team, opp
        return home, away


def pro_league_hint(url: str) -> str:
    return "women's" if "/wvb_" in url else ("men's" if "/mvb_" in url else "?")
