"""Pluggable stats-provider layer.

The rest of the app never talks to a data source directly; it talks to a
``StatsProvider``. That makes the *source* of players/matches/box-scores
swappable.

Providers
---------
- ``NCAAStatsProvider`` (**default**): REAL players, matches, and box scores for
                      NCAA Division I women's/men's volleyball, from the
                      maintained ``ncaavolleyballr`` dataset. No simulation — when
                      the configured season has no games yet, it serves nothing.
- ``RosterProvider``: real players loaded from a roster file (``ROSTER_FILE`` or
                      the bundled JSON). Does **not** simulate matches/stats;
                      those arrive via the real feed or manual entry.
- ``PreseasonProvider``: composite — players from a roster file (draftable before
                      the season) + matches/box scores from the live NCAA feed
                      (once games are played). Enables a pre-season draft that
                      flows into live scoring with no re-draft. No simulation.
- ``SeedProvider``  : fully fabricated players/matches/box scores. Local
                      dev/demo/tests only — never real data.
- Manual ingestion  : the developer/admin account enters or CSV-uploads box
                      scores through the admin API (app/routers/admin.py) — the
                      always-works override that depends on no third party.
"""
from __future__ import annotations

from ..config import get_settings
from .base import MatchDTO, PlayerDTO, StatDTO, StatsProvider
from .ncaa_stats import NCAAStatsProvider
from .preseason_provider import PreseasonProvider
from .roster_provider import RosterProvider
from .seed_provider import SeedProvider

__all__ = [
    "StatsProvider",
    "PlayerDTO",
    "MatchDTO",
    "StatDTO",
    "NCAAStatsProvider",
    "PreseasonProvider",
    "RosterProvider",
    "SeedProvider",
    "get_provider",
    "set_runtime_provider",
    "runtime_override",
    "active_provider_name",
    "PROVIDERS",
]

# Providers an operator may select at runtime from the developer console.
PROVIDERS = ["ncaa", "preseason", "roster", "seed", "manual"]

# Live override set from the admin console (and restored from app_config on
# startup). ``None`` means "use the STATS_PROVIDER env default".
_runtime_provider: str | None = None


def set_runtime_provider(name: str | None) -> None:
    """Override the active provider process-wide (None clears the override)."""
    global _runtime_provider
    _runtime_provider = name.lower().strip() if name else None


def runtime_override() -> str | None:
    """The live override, or None when following the env default."""
    return _runtime_provider


def active_provider_name() -> str:
    """The provider name currently in effect: override if set, else env default."""
    return _runtime_provider or get_settings().stats_provider.lower()


def get_provider(name: str | None = None) -> StatsProvider:
    name = (name or active_provider_name()).lower()
    if name == "seed":
        return SeedProvider()
    if name == "roster":
        return RosterProvider()
    if name == "preseason":
        return PreseasonProvider()
    # "ncaa" (default) and "manual" both use the real feed for ingestion; manual
    # simply relies on hand-entered box scores layered on top via the admin API.
    return NCAAStatsProvider()
