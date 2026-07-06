"""Best-effort NCAA Division I stats scraper (stats.ncaa.org).

The NCAA has no public API. This adapter reads the public stats site and maps it
onto the same ``StatsProvider`` interface as everything else. It is intentionally
defensive: the NCAA markup changes and can rate-limit, so on *any* failure this
returns an empty list rather than raising, and callers fall back to seed/manual
data. Treat automated scraping as a convenience, not the source of truth.

To make this the active source set ``STATS_PROVIDER=ncaa`` and wire real
division/sport ids in ``SPORT_CODES`` below. It is stubbed conservatively so the
app never hard-depends on a fragile external site.
"""
from __future__ import annotations

import logging

import httpx

from .. import models
from .base import MatchDTO, PlayerDTO, StatsProvider

logger = logging.getLogger(__name__)

BASE = "https://stats.ncaa.org"

# NCAA sport codes: MWV = men's volleyball, WVB = women's volleyball.
SPORT_CODES = {
    models.LEAGUE_NCAAM: "MWV",
    models.LEAGUE_NCAAW: "WVB",
}


class NCAAScraper(StatsProvider):
    def __init__(self, timeout: float = 10.0) -> None:
        self._timeout = timeout
        self._headers = {
            "User-Agent": (
                "Mozilla/5.0 (compatible; FantasyVolleyball/1.0; "
                "+https://example.com/bot)"
            )
        }

    def _get(self, path: str) -> httpx.Response | None:
        try:
            with httpx.Client(timeout=self._timeout, headers=self._headers) as client:
                resp = client.get(f"{BASE}{path}")
                resp.raise_for_status()
                return resp
        except httpx.HTTPError as exc:  # network error, 4xx/5xx, timeout
            logger.warning("NCAA scrape failed for %s: %s", path, exc)
            return None

    def list_players(self, pro_league: str) -> list[PlayerDTO]:
        if pro_league not in SPORT_CODES:
            return []
        # Real implementation would page through team rosters here. Left as a
        # guarded stub so the app degrades gracefully to seed/manual data.
        logger.info("NCAAScraper.list_players not fully implemented; returning [].")
        return []

    def list_matches(self, pro_league: str, season_year: int) -> list[MatchDTO]:
        if pro_league not in SPORT_CODES:
            return []
        logger.info("NCAAScraper.list_matches not fully implemented; returning [].")
        return []
