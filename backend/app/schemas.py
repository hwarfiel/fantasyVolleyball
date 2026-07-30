"""Pydantic request/response schemas."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Auth ---
class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    display_name: str = Field(min_length=1, max_length=60)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(ORMModel):
    id: int
    email: EmailStr
    display_name: str
    role: str
    created_at: datetime


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str = Field(min_length=8)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=60)


# --- Players / matches ---
class PlayerOut(ORMModel):
    id: int
    name: str
    pro_league: str
    real_team: str
    position: str
    photo_url: str | None = None
    active: bool


class StatOut(ORMModel):
    player_id: int
    kills: int
    blocks: int
    aces: int
    digs: int
    assists: int
    errors: int


class MatchOut(ORMModel):
    id: int
    pro_league: str
    season_year: int
    week: int
    home_team: str
    away_team: str
    start_time: datetime
    status: str
    home_sets: int
    away_sets: int


class MatchDetailOut(MatchOut):
    stats: list[StatOut] = []


# --- Scoring ---
class ScoringSettingsIn(BaseModel):
    kill_pts: float = 2.0
    block_pts: float = 3.0
    ace_pts: float = 4.0
    dig_pts: float = 1.0
    assist_pts: float = 0.5
    error_pts: float = -1.0
    categories: str = "kills,aces,assists,digs,blocks"


class ScoringSettingsOut(ORMModel):
    kill_pts: float
    block_pts: float
    ace_pts: float
    dig_pts: float
    assist_pts: float
    error_pts: float
    categories: str


# --- Leagues ---
class LeagueCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    pro_league: str
    scoring_type: str = "points"
    is_public: bool = True
    passcode: str | None = None
    max_teams: int = Field(default=8, ge=2, le=20)
    season_year: int = 2026
    team_name: str = Field(default="My Team", max_length=60)
    scoring: ScoringSettingsIn | None = None


class LeagueUpdate(BaseModel):
    name: str | None = None
    is_public: bool | None = None
    passcode: str | None = None
    max_teams: int | None = Field(default=None, ge=2, le=20)
    draft_time: datetime | None = None
    draft_randomize_order: bool | None = None
    scoring_type: str | None = None
    scoring: ScoringSettingsIn | None = None


class LeagueOut(ORMModel):
    id: int
    name: str
    admin_id: int
    pro_league: str
    season_year: int
    scoring_type: str
    is_public: bool
    max_teams: int
    status: str
    draft_time: datetime | None
    draft_randomize_order: bool
    draft_started: bool
    current_pick_number: int
    created_at: datetime


class TeamOut(ORMModel):
    id: int
    league_id: int
    owner_id: int
    name: str
    owner_name: str = ""
    draft_position: int | None
    is_co_commissioner: bool = False


class LeagueDetailOut(LeagueOut):
    teams: list[TeamOut] = []
    scoring: ScoringSettingsOut | None = None


class JoinLeagueRequest(BaseModel):
    passcode: str | None = None
    team_name: str = Field(default="My Team", max_length=60)


class TeamNameUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=60)


class CommissionerAssign(BaseModel):
    """Target a league member (by user id) for a commissioner-role change."""
    user_id: int


# --- Roster / lineup ---
class RosterPlayerOut(BaseModel):
    player: PlayerOut
    season_points: float = 0.0


class LineupSlotOut(BaseModel):
    slot: str
    player_id: int | None = None
    player: PlayerOut | None = None
    locked: bool = False


class SetLineupRequest(BaseModel):
    week: int
    assignments: dict[str, int]  # slot -> player_id


class AddDropRequest(BaseModel):
    add_player_id: int | None = None
    drop_player_id: int | None = None


# --- Draft ---
class DraftPickRequest(BaseModel):
    player_id: int


class DraftPickOut(ORMModel):
    id: int
    team_id: int
    player_id: int
    round: int
    pick_number: int
    auto_picked: bool


class DraftStateOut(BaseModel):
    league_id: int
    started: bool
    current_pick_number: int
    on_the_clock_team_id: int | None
    pick_deadline: datetime | None
    order: list[int]  # team ids in pick order for current round
    picks: list[DraftPickOut]
    available_count: int


# --- Trades ---
class TradeProposeRequest(BaseModel):
    to_team_id: int
    offered_player_ids: list[int]
    requested_player_ids: list[int]


class TradeOut(ORMModel):
    id: int
    league_id: int
    from_team_id: int
    to_team_id: int
    offered_player_ids: str
    requested_player_ids: str
    status: str
    created_at: datetime


# --- Matchups / standings ---
class MatchupOut(ORMModel):
    id: int
    league_id: int
    week: int
    home_team_id: int
    away_team_id: int | None
    is_playoff: bool
    winner_team_id: int | None


class TeamScoreOut(BaseModel):
    team_id: int
    team_name: str
    points: float
    categories: dict[str, int]


class StandingRow(BaseModel):
    team_id: int
    team_name: str
    wins: int
    losses: int
    points_for: float


# --- Admin / dev dashboard ---
class AdminBoxScoreEntry(BaseModel):
    player_id: int
    kills: int = 0
    blocks: int = 0
    aces: int = 0
    digs: int = 0
    assists: int = 0
    errors: int = 0


class AdminBoxScoreUpload(BaseModel):
    match_id: int
    status: str | None = None  # optionally update match status
    home_sets: int | None = None
    away_sets: int | None = None
    entries: list[AdminBoxScoreEntry]


class AdminStatsOut(BaseModel):
    total_users: int
    total_leagues: int
    active_leagues: int
    total_teams: int
    total_players: int
    most_drafted: list[dict]


class AdminUserLeagueOut(BaseModel):
    """One league a user belongs to, from the admin's point of view."""
    league_id: int
    league_name: str
    team_id: int
    team_name: str
    pro_league: str
    status: str
    is_admin: bool  # True if the user runs (admins) this league


class AdminUserDetailOut(UserOut):
    team_count: int
    admin_league_count: int  # leagues this user administers
    leagues: list[AdminUserLeagueOut] = []


class AdminLeagueOut(BaseModel):
    """A league row for the developer's league-management console."""
    id: int
    name: str
    pro_league: str
    status: str
    scoring_type: str
    is_public: bool
    max_teams: int
    team_count: int
    admin_id: int
    admin_name: str
    created_at: datetime


class AdminUnmatchedLeagueOut(BaseModel):
    """Roster-vs-feed reconciliation for one pro league.

    ``unmatched_feed`` lists feed players who recorded real stats but map to no
    drafted pool player — the tell-tale of name/team spelling drift that makes
    live box scores silently fail to score. ``suspect_teams`` groups those ids
    by their team slug, since drift usually clusters on one misspelled team.
    """
    pro_league: str
    pool_players: int               # players in the DB pool for this league
    feed_stat_players: int          # distinct players carrying stats in the live feed
    matched: int                    # feed players that map to a pool player
    unmatched_feed: list[str]       # feed external_ids WITH stats but NO pool player (sampled)
    unmatched_feed_count: int       # true total, even if unmatched_feed is truncated
    suspect_teams: list[str]        # team slugs implicated in the unmatched ids
    roster_without_feed_count: int  # pool players with zero feed stats (often benign)


class AdminUnmatchedOut(BaseModel):
    season_year: int
    provider: str
    leagues: list[AdminUnmatchedLeagueOut]


class AdminProviderOut(BaseModel):
    """Current stats-provider selection for the developer console."""
    active: str            # provider in effect right now
    env_default: str       # STATS_PROVIDER env value (fallback when no override)
    overridden: bool       # True when a live override is in effect
    available: list[str]   # selectable provider names


class AdminProviderSet(BaseModel):
    provider: str
