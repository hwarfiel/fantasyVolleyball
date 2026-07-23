"""Real-roster data source.

Loads real volleyball rosters and serves them as the player pool. By default it
reads the bundled ``app/data/real_rosters.json``, but you can point it at your
own hand-maintained roster file with the ``ROSTER_FILE`` env var — this is the
reliable way to supply every athlete for the season instead of depending on
scraped/auto-compiled data.

Two file formats are supported, auto-detected by extension:

- **CSV** (easiest to maintain in a spreadsheet). One row per athlete with the
  header ``league,team,name,position`` — e.g.::

      league,team,name,position
      MLV,Atlanta Vibe,Taylor Smith,Outside Hitter
      NCAAW,Nebraska,Rebekah Allick,Middle Blocker

- **JSON** — the nested ``{"leagues": {"MLV": [{"team": ..., "players":
  [{"n": ..., "p": ...}]}]}}`` shape used by the bundled file.

This class subclasses :class:`SeedProvider` purely to reuse the match-schedule
and box-score *generation* — those games are simulated, but they are simulated
over the **real athletes** loaded here. There is no public per-match stat feed
that maps cleanly onto a season-long fantasy schedule, so gameplay stats stay
synthetic (or are entered manually via the admin box-score API) while player
identities/rosters are real.

Player positions on the source rosters use many spellings (Outside Hitter, OH,
Opposite, OPP, RS, DS, Libero, ...). :func:`map_position` collapses them to the
four app positions (PIN / MB / S / L). Players whose position cannot be
determined are dropped rather than guessed.
"""
from __future__ import annotations

import csv
import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from .. import models
from ..config import get_settings
from .base import PlayerDTO
from .seed_provider import SeedProvider

DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "real_rosters.json"

# First-token (primary) position spelling -> app position.
_POSITION_MAP = {
    # Setter
    "s": models.POS_S,
    "set": models.POS_S,
    "setter": models.POS_S,
    # Libero / defensive specialist
    "l": models.POS_L,
    "lib": models.POS_L,
    "libero": models.POS_L,
    "ds": models.POS_L,
    "def": models.POS_L,
    "defensive specialist": models.POS_L,
    # Middle blocker
    "mb": models.POS_MB,
    "m": models.POS_MB,
    "middle": models.POS_MB,
    "middle blocker": models.POS_MB,
    "mid": models.POS_MB,
    # Pins (outside + opposite/right-side)
    "oh": models.POS_PIN,
    "outside": models.POS_PIN,
    "outside hitter": models.POS_PIN,
    "opp": models.POS_PIN,
    "opposite": models.POS_PIN,
    "opposite hitter": models.POS_PIN,
    "rs": models.POS_PIN,
    "right side": models.POS_PIN,
    "right": models.POS_PIN,
    "pin": models.POS_PIN,
    "pin hitter": models.POS_PIN,
    "ph": models.POS_PIN,
    "oppo": models.POS_PIN,
}


def map_position(raw: str) -> str | None:
    """Map a source position string to an app position (PIN/MB/S/L).

    Multi-position players ("OH/OPP", "Setter/Opposite", "Outside Hitter, Libero")
    are mapped by their **primary** (first-listed) position. Returns ``None`` when
    the position can't be recognized so the caller can drop the player.
    """
    if not raw:
        return None
    primary = re.split(r"[/,]", raw.strip())[0].strip().lower()
    return _POSITION_MAP.get(primary)


def _slug(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")


def _resolve_roster_path() -> Path:
    """Where to read rosters from: ``ROSTER_FILE`` if set, else the bundled file."""
    configured = get_settings().roster_file.strip()
    return Path(configured).expanduser() if configured else DATA_FILE


def _load_json(path: Path) -> dict[str, list[dict]]:
    with path.open(encoding="utf-8") as fh:
        return json.load(fh).get("leagues", {})


def _load_csv(path: Path) -> dict[str, list[dict]]:
    """Parse a flat ``league,team,name,position`` CSV into the nested league shape."""
    # team_by_league[league][team] -> the team entry, so rows for the same team
    # accumulate onto one roster regardless of ordering in the file.
    team_by_league: dict[str, dict[str, dict]] = {}
    # utf-8-sig tolerates the BOM that Excel/Sheets prepend on export.
    with path.open(newline="", encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            league = (row.get("league") or "").strip().upper()
            team = (row.get("team") or "").strip()
            name = (row.get("name") or "").strip()
            position = (row.get("position") or "").strip()
            if not (league and team and name):
                continue  # skip blank/incomplete rows
            teams = team_by_league.setdefault(league, {})
            entry = teams.setdefault(team, {"team": team, "players": []})
            entry["players"].append({"n": name, "p": position})
    return {league: list(teams.values()) for league, teams in team_by_league.items()}


@lru_cache(maxsize=1)
def _load_leagues() -> dict[str, list[dict]]:
    path = _resolve_roster_path()
    if path.suffix.lower() == ".csv":
        return _load_csv(path)
    return _load_json(path)


class RosterProvider(SeedProvider):
    """Serves real rosters from a file. Never simulates matches or box scores.

    Subclasses :class:`SeedProvider` only to reuse ``teams_for``; ``list_matches``
    is overridden to return nothing so no fabricated games/stats are produced.
    Real matches/stats come from the live feed (:class:`NCAAStatsProvider`) or
    manual admin entry.
    """

    def __init__(self, base_start=None) -> None:
        super().__init__(base_start=base_start)
        self._leagues: dict[str, list[dict]] = _load_leagues()

    def list_matches(self, pro_league: str, season_year: int) -> list:
        return []  # no simulation — real games only

    def teams_for(self, pro_league: str) -> list[str]:
        return [t["team"] for t in self._leagues.get(pro_league, [])]

    def list_players(self, pro_league: str) -> list[PlayerDTO]:
        players: list[PlayerDTO] = []
        seen: set[str] = set()  # normalized name -> drafted once per league
        for team_entry in self._leagues.get(pro_league, []):
            team = team_entry["team"]
            for row in team_entry.get("players", []):
                name = row["n"].strip()
                position = map_position(row.get("p", ""))
                if position is None:
                    continue  # unknown position: skip rather than fabricate one
                key = _slug(name)
                if key in seen:
                    continue  # same athlete already listed on another team this league
                seen.add(key)
                players.append(
                    PlayerDTO(
                        external_id=f"{pro_league}:{_slug(team)}:{key}",
                        name=name,
                        pro_league=pro_league,
                        real_team=team,
                        position=position,
                    )
                )
        return players
