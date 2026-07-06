"""Provider interface and transfer objects."""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime


@dataclass
class PlayerDTO:
    external_id: str
    name: str
    pro_league: str
    real_team: str
    position: str  # PIN / MB / S / L
    photo_url: str | None = None


@dataclass
class StatDTO:
    player_external_id: str
    kills: int = 0
    blocks: int = 0
    aces: int = 0
    digs: int = 0
    assists: int = 0
    errors: int = 0


@dataclass
class MatchDTO:
    external_id: str
    pro_league: str
    season_year: int
    week: int
    home_team: str
    away_team: str
    start_time: datetime
    status: str  # scheduled / live / final
    home_sets: int = 0
    away_sets: int = 0
    stats: list[StatDTO] = field(default_factory=list)


class StatsProvider(ABC):
    """A source of real players, matches, and box-score stats."""

    @abstractmethod
    def list_players(self, pro_league: str) -> list[PlayerDTO]:
        ...

    @abstractmethod
    def list_matches(self, pro_league: str, season_year: int) -> list[MatchDTO]:
        """Return matches including box-score stats for finished/live matches."""
        ...
