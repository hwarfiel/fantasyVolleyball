"""SQLAlchemy ORM models for Fantasy Volleyball."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# --- Constant "enum" vocabularies (kept as plain strings for SQLite friendliness) ---

# Roles
ROLE_USER = "user"
ROLE_DEVELOPER = "developer"

# Pro leagues you can play with
LEAGUE_MLV = "MLV"          # Major League Volleyball
LEAGUE_NCAAM = "NCAAM"      # NCAA Division I Men's
LEAGUE_NCAAW = "NCAAW"      # NCAA Division I Women's
PRO_LEAGUES = {LEAGUE_MLV, LEAGUE_NCAAM, LEAGUE_NCAAW}

# Scoring types
SCORING_POINTS = "points"       # per-stat point formula, weekly leaderboard
SCORING_CATEGORIES = "categories"  # 5-category head-to-head

# League lifecycle
STATUS_SETUP = "setup"
STATUS_DRAFTING = "drafting"
STATUS_ACTIVE = "active"
STATUS_COMPLETED = "completed"

# Player positions
POS_PIN = "PIN"   # outside / opposite / pin hitters
POS_MB = "MB"     # middle blocker
POS_S = "S"       # setter
POS_L = "L"       # libero
POSITIONS = {POS_PIN, POS_MB, POS_S, POS_L}

# Starting-lineup slot template: 1 setter, 3 pins, 2 MBs, 1 libero, 3 flex, 5 bench.
# Flex slots take any position; every starter slot (flex included) scores, bench
# never does. Both scoring types read the same template.
STARTER_SLOTS = ["S1", "PIN1", "PIN2", "PIN3", "MB1", "MB2", "LIB", "FLEX1", "FLEX2", "FLEX3"]
FLEX_SLOTS = ["FLEX1", "FLEX2", "FLEX3"]
BENCH_SLOTS = ["BENCH1", "BENCH2", "BENCH3", "BENCH4", "BENCH5"]
ALL_SLOTS = STARTER_SLOTS + BENCH_SLOTS

SLOT_POSITION = {  # which player position a starter slot accepts; flex/bench: any
    "S1": POS_S,
    "PIN1": POS_PIN, "PIN2": POS_PIN, "PIN3": POS_PIN,
    "MB1": POS_MB, "MB2": POS_MB,
    "LIB": POS_L,
}

# Real match status
MATCH_SCHEDULED = "scheduled"
MATCH_LIVE = "live"
MATCH_FINAL = "final"

# Trade status
TRADE_PENDING = "pending"
TRADE_ACCEPTED = "accepted"
TRADE_REJECTED = "rejected"
TRADE_CANCELLED = "cancelled"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String, unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String)
    display_name: Mapped[str] = mapped_column(String)
    role: Mapped[str] = mapped_column(String, default=ROLE_USER)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    reset_token: Mapped[str | None] = mapped_column(String, nullable=True)
    reset_token_expires: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    teams: Mapped[list["Team"]] = relationship(back_populates="owner")


class Player(Base):
    """A real-world volleyball athlete."""
    __tablename__ = "players"

    id: Mapped[int] = mapped_column(primary_key=True)
    external_id: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    name: Mapped[str] = mapped_column(String, index=True)
    pro_league: Mapped[str] = mapped_column(String, index=True)  # MLV / NCAAM / NCAAW
    real_team: Mapped[str] = mapped_column(String)
    position: Mapped[str] = mapped_column(String)  # PIN / MB / S / L
    photo_url: Mapped[str | None] = mapped_column(String, nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    stats: Mapped[list["PlayerGameStat"]] = relationship(back_populates="player")


class AppConfig(Base):
    """Tiny key/value store for runtime-settable operational config.

    Lets a developer flip live settings (e.g. the active stats provider) from the
    in-app console without a redeploy, and persists the choice across restarts so
    a deploy doesn't silently revert to the ``STATS_PROVIDER`` env default.
    """
    __tablename__ = "app_config"

    key: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[str] = mapped_column(String)


class RealMatch(Base):
    """A real-world match between two real teams."""
    __tablename__ = "real_matches"

    id: Mapped[int] = mapped_column(primary_key=True)
    external_id: Mapped[str | None] = mapped_column(String, index=True, nullable=True)
    pro_league: Mapped[str] = mapped_column(String, index=True)
    season_year: Mapped[int] = mapped_column(Integer, index=True)
    week: Mapped[int] = mapped_column(Integer, index=True)
    home_team: Mapped[str] = mapped_column(String)
    away_team: Mapped[str] = mapped_column(String)
    start_time: Mapped[datetime] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(String, default=MATCH_SCHEDULED)
    home_sets: Mapped[int] = mapped_column(Integer, default=0)
    away_sets: Mapped[int] = mapped_column(Integer, default=0)

    stats: Mapped[list["PlayerGameStat"]] = relationship(back_populates="match")


class PlayerGameStat(Base):
    """A single player's box-score line for a single real match."""
    __tablename__ = "player_game_stats"
    __table_args__ = (UniqueConstraint("match_id", "player_id", name="uq_stat_match_player"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("real_matches.id"), index=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id"), index=True)

    kills: Mapped[int] = mapped_column(Integer, default=0)
    blocks: Mapped[int] = mapped_column(Integer, default=0)
    aces: Mapped[int] = mapped_column(Integer, default=0)
    digs: Mapped[int] = mapped_column(Integer, default=0)
    assists: Mapped[int] = mapped_column(Integer, default=0)
    errors: Mapped[int] = mapped_column(Integer, default=0)  # attack + service + reception errors

    match: Mapped["RealMatch"] = relationship(back_populates="stats")
    player: Mapped["Player"] = relationship(back_populates="stats")


class League(Base):
    __tablename__ = "leagues"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String)
    admin_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    pro_league: Mapped[str] = mapped_column(String)  # which real league it draws from
    season_year: Mapped[int] = mapped_column(Integer, default=2026)
    scoring_type: Mapped[str] = mapped_column(String, default=SCORING_POINTS)
    is_public: Mapped[bool] = mapped_column(Boolean, default=True)
    passcode: Mapped[str | None] = mapped_column(String, nullable=True)
    max_teams: Mapped[int] = mapped_column(Integer, default=8)
    status: Mapped[str] = mapped_column(String, default=STATUS_SETUP)

    draft_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    draft_randomize_order: Mapped[bool] = mapped_column(Boolean, default=True)
    draft_started: Mapped[bool] = mapped_column(Boolean, default=False)
    current_pick_number: Mapped[int] = mapped_column(Integer, default=0)
    pick_deadline: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    admin: Mapped["User"] = relationship()
    teams: Mapped[list["Team"]] = relationship(back_populates="league", cascade="all, delete-orphan")
    scoring: Mapped["ScoringSettings"] = relationship(
        back_populates="league", uselist=False, cascade="all, delete-orphan"
    )


class ScoringSettings(Base):
    """Point values (points mode) and enabled categories (categories mode)."""
    __tablename__ = "scoring_settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"), unique=True)

    kill_pts: Mapped[float] = mapped_column(Float, default=2.0)
    block_pts: Mapped[float] = mapped_column(Float, default=3.0)
    ace_pts: Mapped[float] = mapped_column(Float, default=4.0)
    dig_pts: Mapped[float] = mapped_column(Float, default=1.0)
    assist_pts: Mapped[float] = mapped_column(Float, default=0.5)
    error_pts: Mapped[float] = mapped_column(Float, default=-1.0)

    # Categories mode: comma-separated subset of kills,aces,assists,digs,blocks
    categories: Mapped[str] = mapped_column(String, default="kills,aces,assists,digs,blocks")

    league: Mapped["League"] = relationship(back_populates="scoring")


class Team(Base):
    """A fantasy roster owned by a user within a league."""
    __tablename__ = "teams"
    __table_args__ = (UniqueConstraint("league_id", "owner_id", name="uq_team_league_owner"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"), index=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String)
    draft_position: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # A co-commissioner shares day-to-day league management with the commissioner
    # (edit settings, schedule, resolve weeks) but can't reassign who runs the league.
    is_co_commissioner: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    league: Mapped["League"] = relationship(back_populates="teams")
    owner: Mapped["User"] = relationship(back_populates="teams")
    roster_players: Mapped[list["RosterPlayer"]] = relationship(
        back_populates="team", cascade="all, delete-orphan"
    )

    @property
    def owner_name(self) -> str:
        """Display name of the user controlling this roster (for API output)."""
        return self.owner.display_name if self.owner else ""


class RosterPlayer(Base):
    """Ownership: a player belongs to at most one team per league."""
    __tablename__ = "roster_players"
    __table_args__ = (
        UniqueConstraint("league_id", "player_id", name="uq_roster_league_player"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"), index=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id"), index=True)
    acquired_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    team: Mapped["Team"] = relationship(back_populates="roster_players")
    player: Mapped["Player"] = relationship()


class LineupSlot(Base):
    """A weekly starting-lineup assignment for one owned player."""
    __tablename__ = "lineup_slots"
    __table_args__ = (
        UniqueConstraint("team_id", "week", "slot", name="uq_lineup_team_week_slot"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), index=True)
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id"))
    week: Mapped[int] = mapped_column(Integer, index=True)
    slot: Mapped[str] = mapped_column(String)  # one of ALL_SLOTS
    locked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    player: Mapped["Player"] = relationship()


class DraftPick(Base):
    __tablename__ = "draft_picks"

    id: Mapped[int] = mapped_column(primary_key=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"), index=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    player_id: Mapped[int] = mapped_column(ForeignKey("players.id"))
    round: Mapped[int] = mapped_column(Integer)
    pick_number: Mapped[int] = mapped_column(Integer)  # overall pick, 1-indexed
    auto_picked: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Matchup(Base):
    """A weekly head-to-head between two fantasy teams in a league."""
    __tablename__ = "matchups"

    id: Mapped[int] = mapped_column(primary_key=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"), index=True)
    week: Mapped[int] = mapped_column(Integer, index=True)
    home_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    away_team_id: Mapped[int | None] = mapped_column(ForeignKey("teams.id"), nullable=True)  # None = bye
    is_playoff: Mapped[bool] = mapped_column(Boolean, default=False)
    winner_team_id: Mapped[int | None] = mapped_column(ForeignKey("teams.id"), nullable=True)


class Trade(Base):
    __tablename__ = "trades"

    id: Mapped[int] = mapped_column(primary_key=True)
    league_id: Mapped[int] = mapped_column(ForeignKey("leagues.id"), index=True)
    from_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    to_team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"))
    # comma-separated player ids
    offered_player_ids: Mapped[str] = mapped_column(String, default="")
    requested_player_ids: Mapped[str] = mapped_column(String, default="")
    status: Mapped[str] = mapped_column(String, default=TRADE_PENDING)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
