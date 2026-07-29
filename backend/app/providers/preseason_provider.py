"""Composite provider: real rosters now, real box scores when games start.

This is the source that makes a **pre-season draft** possible. It combines the
two real-data providers so a league can draft weeks before the first serve and
then flow straight into live scoring with no re-draft and no data wipe:

- ``list_players`` comes from :class:`RosterProvider` (a roster file), so the
  full player pool is available immediately, before any game is played.
- ``list_matches`` comes from :class:`NCAAStatsProvider` (the live ncaavolleyballr
  feed), which returns nothing until the season has published games and then
  serves real matches + box scores.

The two halves line up **by construction**: both providers build a player's
``external_id`` as ``f"{pro_league}:{slug(team)}:{slug(name)}"`` with the same
``_slug``. So when a real box score arrives, ``ingest.sync_matches`` links it to
the already-drafted roster player by id automatically — *provided the roster
file's team/player name spellings match the feed's* (name drift is the only way
the link breaks; an ``/admin/unmatched`` diagnostic is the intended safety net).

Neither half simulates anything: no data is invented for a player who has not
actually played. Point ``ROSTER_FILE`` at the season's real roster to drive the
pool; the bundled ``real_rosters.json`` is only a fallback.
"""
from __future__ import annotations

from .base import MatchDTO, PlayerDTO, StatsProvider
from .ncaa_stats import NCAAStatsProvider
from .roster_provider import RosterProvider


class PreseasonProvider(StatsProvider):
    """Rosters from a file for players; the live NCAA feed for matches/stats."""

    def __init__(self, roster: RosterProvider | None = None, stats: NCAAStatsProvider | None = None) -> None:
        self._roster = roster or RosterProvider()
        self._stats = stats or NCAAStatsProvider()

    def list_players(self, pro_league: str) -> list[PlayerDTO]:
        # Real rosters — available pre-season, before any game is played.
        return self._roster.list_players(pro_league)

    def list_matches(self, pro_league: str, season_year: int) -> list[MatchDTO]:
        # Real games/box scores from the live feed; empty until the season starts.
        return self._stats.list_matches(pro_league, season_year)

    def teams_for(self, pro_league: str) -> list[str]:
        return self._roster.teams_for(pro_league)
