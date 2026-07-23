"""Pluggable stats-provider layer.

The rest of the app never talks to a data source directly; it talks to a
``StatsProvider``. That makes the *source* of players/matches/box-scores
swappable and keeps the app fully functional offline.

Providers
---------
- ``RosterProvider``: serves **real** rosters and simulates the schedule/box
                      scores over those real athletes. Reads app/data/real_rosters.json
                      by default, or your own CSV/JSON roster file via the
                      ``ROSTER_FILE`` env var. This is the default provider so
                      drafts use real, current players.
- ``SeedProvider``  : deterministically generates fictional players, a match
                      schedule, and box scores. Always works, no network, no data
                      file. Used by the test suite and as a fallback.
- ``NCAAScraper``   : best-effort scraper for stats.ncaa.org (NCAA D-I M/W).
- Manual ingestion  : the developer/admin account enters or CSV-uploads box
                      scores through the admin API. This is the production-
                      *reliable* path because it depends on no third party.
                      (See app/routers/admin.py and app/providers/manual.py.)
"""
from __future__ import annotations

from ..config import get_settings
from .base import MatchDTO, PlayerDTO, StatDTO, StatsProvider
from .ncaa_scraper import NCAAScraper
from .roster_provider import RosterProvider
from .seed_provider import SeedProvider

__all__ = [
    "StatsProvider",
    "PlayerDTO",
    "MatchDTO",
    "StatDTO",
    "RosterProvider",
    "SeedProvider",
    "NCAAScraper",
    "get_provider",
]


def get_provider(name: str | None = None) -> StatsProvider:
    name = (name or get_settings().stats_provider).lower()
    if name == "ncaa":
        return NCAAScraper()
    if name == "seed":
        return SeedProvider()
    # "roster" (default) serves real bundled rosters. "manual" reads box scores
    # straight from the DB, so its ingestion is a no-op over the real roster pool.
    return RosterProvider()
