"""Pluggable stats-provider layer.

The rest of the app never talks to a data source directly; it talks to a
``StatsProvider``. That makes the *source* of players/matches/box-scores
swappable and keeps the app fully functional offline.

Providers
---------
- ``SeedProvider``  : deterministically generates realistic players, a match
                      schedule, and box scores. Always works, no network. This
                      powers development, demos, and tests.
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
from .seed_provider import SeedProvider

__all__ = [
    "StatsProvider",
    "PlayerDTO",
    "MatchDTO",
    "StatDTO",
    "SeedProvider",
    "NCAAScraper",
    "get_provider",
]


def get_provider(name: str | None = None) -> StatsProvider:
    name = (name or get_settings().stats_provider).lower()
    if name == "ncaa":
        return NCAAScraper()
    # "manual" reads box scores straight from the DB, so ingestion there is a
    # no-op provider; the seed provider is the sensible default fallback.
    return SeedProvider()
