"""League lifecycle: create, join, configure, schedule, standings."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/leagues", tags=["leagues"])


def _get_league_or_404(db: Session, league_id: int) -> models.League:
    league = db.get(models.League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    return league


def _require_commissioner(league: models.League, user: models.User) -> None:
    """Commissioner-only powers: delete the league, reassign who runs it."""
    if league.admin_id != user.id and user.role != models.ROLE_DEVELOPER:
        raise HTTPException(status_code=403, detail="Only the commissioner can do this")


def _require_manager(db: Session, league: models.League, user: models.User) -> None:
    """Day-to-day management: commissioner, a co-commissioner, or a developer."""
    if not services.is_league_manager(db, league, user):
        raise HTTPException(status_code=403, detail="Only a league commissioner can do this")


def _member_team_or_400(db: Session, league: models.League, user_id: int) -> models.Team:
    team = db.scalar(
        select(models.Team).where(
            models.Team.league_id == league.id,
            models.Team.owner_id == user_id,
        )
    )
    if not team:
        raise HTTPException(status_code=400, detail="That user is not a member of this league")
    return team


@router.post("", response_model=schemas.LeagueDetailOut, status_code=201)
def create_league(
    payload: schemas.LeagueCreate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    if payload.pro_league not in models.PRO_LEAGUES:
        raise HTTPException(status_code=400, detail=f"pro_league must be one of {sorted(models.PRO_LEAGUES)}")
    if payload.scoring_type not in (models.SCORING_POINTS, models.SCORING_CATEGORIES):
        raise HTTPException(status_code=400, detail="scoring_type must be 'points' or 'categories'")

    league = models.League(
        name=payload.name,
        admin_id=user.id,
        pro_league=payload.pro_league,
        season_year=payload.season_year,
        scoring_type=payload.scoring_type,
        is_public=payload.is_public,
        passcode=payload.passcode,
        max_teams=payload.max_teams,
        status=models.STATUS_SETUP,
    )
    db.add(league)
    db.flush()

    s = payload.scoring or schemas.ScoringSettingsIn()
    db.add(models.ScoringSettings(league_id=league.id, **s.model_dump()))

    # Creator gets the first team.
    db.add(models.Team(league_id=league.id, owner_id=user.id, name=payload.team_name))
    db.commit()
    db.refresh(league)
    return league


@router.get("", response_model=list[schemas.LeagueOut])
def list_leagues(
    mine: bool = False,
    public_only: bool = False,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    stmt = select(models.League)
    if mine:
        team_league_ids = db.scalars(select(models.Team.league_id).where(models.Team.owner_id == user.id)).all()
        stmt = stmt.where(models.League.id.in_(team_league_ids or [-1]))
    elif public_only:
        stmt = stmt.where(models.League.is_public.is_(True))
    return db.scalars(stmt.order_by(models.League.created_at.desc())).all()


@router.get("/{league_id}", response_model=schemas.LeagueDetailOut)
def get_league(league_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    return _get_league_or_404(db, league_id)


@router.patch("/{league_id}", response_model=schemas.LeagueDetailOut)
def update_league(
    league_id: int,
    payload: schemas.LeagueUpdate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    league = _get_league_or_404(db, league_id)
    _require_manager(db, league, user)
    # Scoring is locked once the league starts.
    scoring_locked = league.status in (models.STATUS_ACTIVE, models.STATUS_COMPLETED)

    data = payload.model_dump(exclude_unset=True)
    scoring_in = data.pop("scoring", None)
    scoring_type = data.get("scoring_type")
    if (scoring_in is not None or scoring_type is not None) and scoring_locked:
        raise HTTPException(status_code=400, detail="Scoring is locked after the league starts")

    for field, value in data.items():
        setattr(league, field, value)
    if scoring_in is not None:
        for f, v in scoring_in.items():
            setattr(league.scoring, f, v)
    db.commit()
    db.refresh(league)
    return league


@router.delete("/{league_id}", status_code=204)
def delete_league(
    league_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Permanently delete a league and everything in it.

    Allowed for the commissioner or any developer. Irreversible: teams, rosters,
    lineups, draft picks, trades, and the schedule all go with it.
    """
    league = _get_league_or_404(db, league_id)
    _require_commissioner(league, user)
    services.delete_league(db, league)
    db.commit()


@router.post("/{league_id}/commissioner", response_model=schemas.LeagueDetailOut)
def transfer_commissioner(
    league_id: int,
    payload: schemas.CommissionerAssign,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Hand the commissioner role to another member of the league.

    Commissioner (or developer) only. The new commissioner is promoted from the
    league's members; if they were a co-commissioner that flag is cleared, since
    they now hold the top role outright.
    """
    league = _get_league_or_404(db, league_id)
    _require_commissioner(league, user)
    if payload.user_id == league.admin_id:
        raise HTTPException(status_code=400, detail="That member is already the commissioner")
    team = _member_team_or_400(db, league, payload.user_id)
    league.admin_id = payload.user_id
    team.is_co_commissioner = False
    db.commit()
    db.refresh(league)
    return league


@router.post("/{league_id}/co-commissioners", response_model=schemas.LeagueDetailOut)
def add_co_commissioner(
    league_id: int,
    payload: schemas.CommissionerAssign,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Grant a member co-commissioner rights (shared day-to-day management)."""
    league = _get_league_or_404(db, league_id)
    _require_commissioner(league, user)
    if payload.user_id == league.admin_id:
        raise HTTPException(status_code=400, detail="The commissioner already manages the league")
    team = _member_team_or_400(db, league, payload.user_id)
    team.is_co_commissioner = True
    db.commit()
    db.refresh(league)
    return league


@router.delete("/{league_id}/co-commissioners/{user_id}", response_model=schemas.LeagueDetailOut)
def remove_co_commissioner(
    league_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Revoke a member's co-commissioner rights."""
    league = _get_league_or_404(db, league_id)
    _require_commissioner(league, user)
    team = _member_team_or_400(db, league, user_id)
    team.is_co_commissioner = False
    db.commit()
    db.refresh(league)
    return league


@router.post("/{league_id}/join", response_model=schemas.TeamOut, status_code=201)
def join_league(
    league_id: int,
    payload: schemas.JoinLeagueRequest,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    league = _get_league_or_404(db, league_id)
    if league.status != models.STATUS_SETUP:
        raise HTTPException(status_code=400, detail="League is no longer open to join")

    existing = db.scalar(
        select(models.Team).where(models.Team.league_id == league_id, models.Team.owner_id == user.id)
    )
    if existing:
        raise HTTPException(status_code=400, detail="You already have a team in this league")

    if len(league.teams) >= league.max_teams:
        raise HTTPException(status_code=400, detail="League is full")

    if not league.is_public:
        if not league.passcode or payload.passcode != league.passcode:
            raise HTTPException(status_code=403, detail="Invalid passcode for private league")

    team_name = payload.team_name.strip() or f"{user.display_name}'s Team"
    team = models.Team(league_id=league_id, owner_id=user.id, name=team_name)
    db.add(team)
    db.commit()
    db.refresh(team)
    return team


@router.patch("/{league_id}/team", response_model=schemas.TeamOut)
def rename_team(
    league_id: int,
    payload: schemas.TeamNameUpdate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    league = _get_league_or_404(db, league_id)
    # Roster names are editable only before the draft starts.
    if league.status != models.STATUS_SETUP:
        raise HTTPException(status_code=400, detail="Roster name is locked once the draft starts")

    team = db.scalar(
        select(models.Team).where(models.Team.league_id == league_id, models.Team.owner_id == user.id)
    )
    if not team:
        raise HTTPException(status_code=404, detail="You have no team in this league")
    team.name = payload.name.strip() or team.name
    db.commit()
    db.refresh(team)
    return team


@router.post("/{league_id}/schedule", response_model=list[schemas.MatchupOut])
def generate_schedule(
    league_id: int,
    weeks: int = 10,
    playoff_weeks: int = 2,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Round-robin regular season + a simple end-of-season playoff bracket."""
    league = _get_league_or_404(db, league_id)
    _require_manager(db, league, user)
    teams = list(league.teams)
    if len(teams) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 teams to schedule")

    # wipe old schedule
    db.query(models.Matchup).filter(models.Matchup.league_id == league_id).delete()

    ids = [t.id for t in teams]
    if len(ids) % 2 == 1:
        ids.append(None)  # bye marker (circle method)
    n = len(ids)
    rounds = []
    arr = ids[:]
    for _ in range(n - 1):
        pairs = [(arr[i], arr[n - 1 - i]) for i in range(n // 2)]
        rounds.append(pairs)
        arr = [arr[0]] + [arr[-1]] + arr[1:-1]  # rotate

    week = 1
    created: list[models.Matchup] = []
    while week <= weeks:
        for pairs in rounds:
            if week > weeks:
                break
            for home, away in pairs:
                if home is None and away is None:
                    continue
                if home is None:
                    home, away = away, None
                m = models.Matchup(league_id=league_id, week=week, home_team_id=home, away_team_id=away)
                db.add(m)
                created.append(m)
            week += 1

    # Simple playoff: top-4 seeds by standings meet in single-elimination.
    standings = services.compute_standings(db, league)
    seeds = [r["team_id"] for r in standings[:4]]
    pw = weeks + 1
    if len(seeds) >= 4:
        db.add(models.Matchup(league_id=league_id, week=pw, home_team_id=seeds[0], away_team_id=seeds[3], is_playoff=True))
        db.add(models.Matchup(league_id=league_id, week=pw, home_team_id=seeds[1], away_team_id=seeds[2], is_playoff=True))

    db.commit()
    return db.scalars(select(models.Matchup).where(models.Matchup.league_id == league_id).order_by(models.Matchup.week)).all()


@router.get("/{league_id}/matchups", response_model=list[schemas.MatchupOut])
def list_matchups(league_id: int, week: int | None = None, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    stmt = select(models.Matchup).where(models.Matchup.league_id == league_id)
    if week is not None:
        stmt = stmt.where(models.Matchup.week == week)
    return db.scalars(stmt.order_by(models.Matchup.week)).all()


@router.post("/{league_id}/matchups/{week}/resolve")
def resolve_week(league_id: int, week: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    league = _get_league_or_404(db, league_id)
    _require_manager(db, league, user)
    matchups = db.scalars(
        select(models.Matchup).where(models.Matchup.league_id == league_id, models.Matchup.week == week)
    ).all()
    for m in matchups:
        services.resolve_matchup(db, league, m)
    db.commit()
    return {"resolved": len(matchups)}


@router.get("/{league_id}/standings", response_model=list[schemas.StandingRow])
def standings(league_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    league = _get_league_or_404(db, league_id)
    return services.compute_standings(db, league)


@router.get("/{league_id}/leaderboard/{week}", response_model=list[schemas.TeamScoreOut])
def weekly_leaderboard(league_id: int, week: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    league = _get_league_or_404(db, league_id)
    rows: list[schemas.TeamScoreOut] = []
    for team in league.teams:
        res = services.score_team(db, team, week)
        rows.append(
            schemas.TeamScoreOut(
                team_id=team.id,
                team_name=team.name,
                points=res.points,
                categories={
                    "kills": res.categories.kills,
                    "aces": res.categories.aces,
                    "assists": res.categories.assists,
                    "digs": res.categories.digs,
                    "blocks": res.categories.blocks,
                },
            )
        )
    rows.sort(key=lambda r: r.points, reverse=True)
    return rows
