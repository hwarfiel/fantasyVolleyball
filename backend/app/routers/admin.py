"""Developer/admin dashboard and manual stat ingestion.

The developer account (email == DEVELOPER_EMAIL) can:
  - see platform-wide metrics (users, leagues, most-drafted player)
  - list all users (never passwords)
  - manually enter/override box scores  <-- the production-reliable stats path
  - trigger a provider sync (seed/NCAA)
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import appconfig, ingest, models, providers, schemas, services
from ..config import get_settings
from ..database import get_db
from ..deps import require_developer
from ..providers import get_provider

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats", response_model=schemas.AdminStatsOut)
def platform_stats(_: models.User = Depends(require_developer), db: Session = Depends(get_db)):
    total_users = db.scalar(select(func.count()).select_from(models.User))
    total_leagues = db.scalar(select(func.count()).select_from(models.League))
    active_leagues = db.scalar(
        select(func.count()).select_from(models.League).where(models.League.status == models.STATUS_ACTIVE)
    )
    total_teams = db.scalar(select(func.count()).select_from(models.Team))
    total_players = db.scalar(select(func.count()).select_from(models.Player))

    most_drafted_rows = db.execute(
        select(models.DraftPick.player_id, func.count().label("n"))
        .group_by(models.DraftPick.player_id)
        .order_by(func.count().desc())
        .limit(10)
    ).all()
    most_drafted = []
    for player_id, n in most_drafted_rows:
        player = db.get(models.Player, player_id)
        most_drafted.append({"player_id": player_id, "name": player.name if player else "?", "times_drafted": n})

    return schemas.AdminStatsOut(
        total_users=total_users,
        total_leagues=total_leagues,
        active_leagues=active_leagues,
        total_teams=total_teams,
        total_players=total_players,
        most_drafted=most_drafted,
    )


@router.get("/users", response_model=list[schemas.UserOut])
def list_users(_: models.User = Depends(require_developer), db: Session = Depends(get_db)):
    return db.scalars(select(models.User).order_by(models.User.created_at.desc())).all()


@router.get("/users/{user_id}", response_model=schemas.AdminUserDetailOut)
def get_user(user_id: int, _: models.User = Depends(require_developer), db: Session = Depends(get_db)):
    """A single user's profile plus every league they play in (and which they run)."""
    user = db.get(models.User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    leagues = []
    for team in user.teams:
        league = db.get(models.League, team.league_id)
        if not league:
            continue
        leagues.append(
            schemas.AdminUserLeagueOut(
                league_id=league.id,
                league_name=league.name,
                team_id=team.id,
                team_name=team.name,
                pro_league=league.pro_league,
                status=league.status,
                is_admin=league.admin_id == user.id,
            )
        )
    leagues.sort(key=lambda lg: (not lg.is_admin, lg.league_name.lower()))

    return schemas.AdminUserDetailOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        role=user.role,
        created_at=user.created_at,
        team_count=len(leagues),
        admin_league_count=sum(1 for lg in leagues if lg.is_admin),
        leagues=leagues,
    )


@router.delete("/users/{user_id}", status_code=204)
def delete_user(
    user_id: int,
    dev: models.User = Depends(require_developer),
    db: Session = Depends(get_db),
):
    """Delete a user account. Leagues they run are torn down; teams they joined
    elsewhere are removed. Developers can't delete their own account (self-lockout
    guard)."""
    user = db.get(models.User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == dev.id:
        raise HTTPException(status_code=400, detail="You can't delete your own developer account")
    services.delete_user(db, user)
    db.commit()


@router.get("/leagues", response_model=list[schemas.AdminLeagueOut])
def list_leagues(_: models.User = Depends(require_developer), db: Session = Depends(get_db)):
    """Every league on the platform, for the developer management console."""
    leagues = db.scalars(select(models.League).order_by(models.League.created_at.desc())).all()
    out = []
    for lg in leagues:
        out.append(
            schemas.AdminLeagueOut(
                id=lg.id,
                name=lg.name,
                pro_league=lg.pro_league,
                status=lg.status,
                scoring_type=lg.scoring_type,
                is_public=lg.is_public,
                max_teams=lg.max_teams,
                team_count=len(lg.teams),
                admin_id=lg.admin_id,
                admin_name=lg.admin.display_name if lg.admin else "—",
                created_at=lg.created_at,
            )
        )
    return out


@router.post("/sync")
def trigger_sync(season_year: int | None = None, _: models.User = Depends(require_developer), db: Session = Depends(get_db)):
    """Pull players + matches from the configured provider into the DB (upsert).

    This is the manual trigger for the real feed; the background pipeline calls
    the same path on a schedule. Defaults to the configured season.
    """
    season_year = season_year or get_settings().stats_season_year
    return ingest.sync_all(db, season_year)


@router.post("/resync")
def trigger_resync(season_year: int | None = None, _: models.User = Depends(require_developer), db: Session = Depends(get_db)):
    """Replace the whole player pool with the configured provider's data.

    Wipes existing players and everything derived from them (drafts, rosters,
    lineups, box scores, matches), resets leagues to pre-draft, then re-syncs.
    Use this once to migrate a database off the old seeded placeholder players
    onto the real rosters.
    """
    season_year = season_year or get_settings().stats_season_year
    return ingest.reset_and_sync_all(db, season_year)


def _provider_state() -> schemas.AdminProviderOut:
    return schemas.AdminProviderOut(
        active=providers.active_provider_name(),
        env_default=get_settings().stats_provider.lower(),
        overridden=providers.runtime_override() is not None,
        available=providers.PROVIDERS,
    )


@router.get("/provider", response_model=schemas.AdminProviderOut)
def get_active_provider(_: models.User = Depends(require_developer)):
    """Which stats provider is in effect (and whether it's a live override)."""
    return _provider_state()


@router.post("/provider", response_model=schemas.AdminProviderOut)
def set_active_provider(
    payload: schemas.AdminProviderSet,
    _: models.User = Depends(require_developer),
    db: Session = Depends(get_db),
):
    """Switch the active stats provider live (persisted across restarts).

    Changes only the *source* for future syncs — it does not itself re-pull data.
    Follow with a Sync to load the new provider's pool. (Switching between ``ncaa``
    and ``preseason`` keeps the same live match/stat feed; only the player-pool
    source differs.)
    """
    name = payload.provider.lower().strip()
    if name not in providers.PROVIDERS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown provider '{name}'. Choose one of: {', '.join(providers.PROVIDERS)}",
        )
    providers.set_runtime_provider(name)
    appconfig.set_config(db, appconfig.PROVIDER_KEY, name)
    return _provider_state()


@router.get("/unmatched", response_model=schemas.AdminUnmatchedOut)
def unmatched_stats(
    season_year: int | None = None,
    sample_limit: int = 50,
    _: models.User = Depends(require_developer),
    db: Session = Depends(get_db),
):
    """Reconcile the live stat feed against the drafted player pool (read-only).

    For each pro league it pulls the feed's matches and checks every stat row's
    ``player_external_id`` against the pool's ``external_id`` values. Rows that
    match no pool player are real box scores that would silently NOT score — the
    signature of name/team spelling drift between the roster file and the feed
    that the composite ``preseason`` provider relies on. It fetches but never
    ingests, so it's safe to hit anytime. Pre-season (no games yet) it's empty.
    """
    settings = get_settings()
    season_year = season_year or settings.stats_season_year
    provider = get_provider()

    leagues = []
    for pro_league in sorted(models.PRO_LEAGUES):
        pool_ids = {
            ext
            for ext in db.scalars(
                select(models.Player.external_id).where(models.Player.pro_league == pro_league)
            ).all()
            if ext
        }
        result = ingest.reconcile_feed(provider.list_matches(pro_league, season_year), pool_ids)
        unmatched = result["unmatched"]
        suspect_teams = sorted({ext.split(":")[1] for ext in unmatched if ext.count(":") >= 2})
        leagues.append(
            schemas.AdminUnmatchedLeagueOut(
                pro_league=pro_league,
                pool_players=len(pool_ids),
                feed_stat_players=result["feed_stat_players"],
                matched=result["matched"],
                unmatched_feed=unmatched[:sample_limit],
                unmatched_feed_count=len(unmatched),
                suspect_teams=suspect_teams,
                roster_without_feed_count=result["roster_without_feed"],
            )
        )

    return schemas.AdminUnmatchedOut(
        season_year=season_year,
        provider=settings.stats_provider,
        leagues=leagues,
    )


@router.post("/box-score")
def upload_box_score(
    payload: schemas.AdminBoxScoreUpload,
    _: models.User = Depends(require_developer),
    db: Session = Depends(get_db),
):
    """Manually enter/override a match's box score — the reliable ingestion path.

    This is what makes the app independent of any third-party feed: an operator
    can key in (or CSV-import via a script that calls this) real box scores.
    """
    match = db.get(models.RealMatch, payload.match_id)
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    if payload.status:
        match.status = payload.status
    if payload.home_sets is not None:
        match.home_sets = payload.home_sets
    if payload.away_sets is not None:
        match.away_sets = payload.away_sets

    for entry in payload.entries:
        player = db.get(models.Player, entry.player_id)
        if not player:
            raise HTTPException(status_code=400, detail=f"Player {entry.player_id} not found")
        stat = db.scalar(
            select(models.PlayerGameStat).where(
                models.PlayerGameStat.match_id == match.id,
                models.PlayerGameStat.player_id == entry.player_id,
            )
        )
        if stat is None:
            stat = models.PlayerGameStat(match_id=match.id, player_id=entry.player_id)
            db.add(stat)
        stat.kills = entry.kills
        stat.blocks = entry.blocks
        stat.aces = entry.aces
        stat.digs = entry.digs
        stat.assists = entry.assists
        stat.errors = entry.errors

    db.commit()
    return {"message": "Box score saved", "match_id": match.id, "entries": len(payload.entries)}
