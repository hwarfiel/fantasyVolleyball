"""Snake draft: start, view state, make a pick, auto-pick on timeout."""
from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/leagues/{league_id}/draft", tags=["draft"])

PICK_SECONDS = 120  # auto-pick after two minutes, per spec
ROSTER_SIZE = len(models.ALL_SLOTS)  # one round per roster spot (15)


def _naive_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _get_league(db: Session, league_id: int) -> models.League:
    league = db.get(models.League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    return league


def _draft_order(teams: list[models.Team]) -> list[int]:
    """Base round order = teams sorted by their assigned draft_position."""
    ordered = sorted(teams, key=lambda t: (t.draft_position if t.draft_position is not None else 999, t.id))
    return [t.id for t in ordered]


def _team_on_the_clock(base_order: list[int], pick_number: int) -> int | None:
    """Snake: odd rounds forward, even rounds reversed. pick_number is 1-indexed."""
    n = len(base_order)
    if n == 0:
        return None
    idx = pick_number - 1
    rnd = idx // n
    pos = idx % n
    order = base_order if rnd % 2 == 0 else list(reversed(base_order))
    return order[pos]


@router.post("/start", response_model=schemas.DraftStateOut)
def start_draft(league_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    league = _get_league(db, league_id)
    if league.admin_id != user.id and user.role != models.ROLE_DEVELOPER:
        raise HTTPException(status_code=403, detail="Only the admin can start the draft")
    if league.draft_started:
        raise HTTPException(status_code=400, detail="Draft already started")
    teams = list(league.teams)
    if len(teams) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 teams")

    # Assign draft order.
    positions = list(range(1, len(teams) + 1))
    if league.draft_randomize_order or any(t.draft_position is None for t in teams):
        random.shuffle(positions)
    for team, pos in zip(teams, positions):
        team.draft_position = pos

    league.draft_started = True
    league.status = models.STATUS_DRAFTING
    league.current_pick_number = 1
    league.pick_deadline = _naive_now() + timedelta(seconds=PICK_SECONDS)
    db.commit()
    return _state(db, league)


def _available_players(db: Session, league: models.League):
    taken = db.scalars(select(models.RosterPlayer.player_id).where(models.RosterPlayer.league_id == league.id)).all()
    return select(models.Player).where(
        models.Player.pro_league == league.pro_league,
        models.Player.id.notin_(taken or [-1]),
    )


def _state(db: Session, league: models.League) -> schemas.DraftStateOut:
    teams = list(league.teams)
    base_order = _draft_order(teams)
    on_clock = _team_on_the_clock(base_order, league.current_pick_number) if league.draft_started else None
    picks = db.scalars(
        select(models.DraftPick).where(models.DraftPick.league_id == league.id).order_by(models.DraftPick.pick_number)
    ).all()
    avail = db.scalars(_available_players(db, league)).all()
    return schemas.DraftStateOut(
        league_id=league.id,
        started=league.draft_started,
        current_pick_number=league.current_pick_number,
        on_the_clock_team_id=on_clock,
        pick_deadline=league.pick_deadline,
        order=base_order,
        picks=[schemas.DraftPickOut.model_validate(p) for p in picks],
        available_count=len(avail),
    )


@router.get("", response_model=schemas.DraftStateOut)
def draft_state(league_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    league = _get_league(db, league_id)
    _maybe_autopick(db, league)
    return _state(db, league)


def _make_pick(db: Session, league: models.League, team: models.Team, player: models.Player, auto: bool) -> None:
    n = len(league.teams)
    total_picks = n * ROSTER_SIZE
    rnd = (league.current_pick_number - 1) // n + 1
    db.add(
        models.DraftPick(
            league_id=league.id,
            team_id=team.id,
            player_id=player.id,
            round=rnd,
            pick_number=league.current_pick_number,
            auto_picked=auto,
        )
    )
    db.add(models.RosterPlayer(league_id=league.id, team_id=team.id, player_id=player.id))

    if league.current_pick_number >= total_picks:
        # Draft complete.
        league.draft_started = False
        league.status = models.STATUS_ACTIVE
        league.pick_deadline = None
    else:
        league.current_pick_number += 1
        league.pick_deadline = _naive_now() + timedelta(seconds=PICK_SECONDS)


def _best_available(db: Session, league: models.League) -> models.Player | None:
    # Simple heuristic auto-pick: first available by name (deterministic).
    return db.scalars(_available_players(db, league).order_by(models.Player.id)).first()


def _maybe_autopick(db: Session, league: models.League) -> None:
    """If the clock expired, auto-pick best available and advance — possibly repeatedly."""
    if not league.draft_started or not league.pick_deadline:
        return
    guard = 0
    while league.draft_started and league.pick_deadline and league.pick_deadline < _naive_now() and guard < 500:
        guard += 1
        base_order = _draft_order(list(league.teams))
        team_id = _team_on_the_clock(base_order, league.current_pick_number)
        team = db.get(models.Team, team_id) if team_id else None
        player = _best_available(db, league)
        if not team or not player:
            break
        _make_pick(db, league, team, player, auto=True)
    db.commit()


@router.post("/pick", response_model=schemas.DraftStateOut)
def make_pick(
    league_id: int,
    payload: schemas.DraftPickRequest,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    league = _get_league(db, league_id)
    _maybe_autopick(db, league)
    if not league.draft_started:
        raise HTTPException(status_code=400, detail="Draft is not active")

    base_order = _draft_order(list(league.teams))
    on_clock_id = _team_on_the_clock(base_order, league.current_pick_number)
    my_team = db.scalar(
        select(models.Team).where(models.Team.league_id == league_id, models.Team.owner_id == user.id)
    )
    if not my_team:
        raise HTTPException(status_code=403, detail="You have no team in this league")
    if my_team.id != on_clock_id and user.role != models.ROLE_DEVELOPER:
        raise HTTPException(status_code=400, detail="It is not your turn to pick")

    player = db.get(models.Player, payload.player_id)
    if not player or player.pro_league != league.pro_league:
        raise HTTPException(status_code=400, detail="Invalid player for this league")
    taken = db.scalar(
        select(models.RosterPlayer).where(
            models.RosterPlayer.league_id == league_id, models.RosterPlayer.player_id == payload.player_id
        )
    )
    if taken:
        raise HTTPException(status_code=400, detail="Player already drafted")

    pick_team = db.get(models.Team, on_clock_id)
    _make_pick(db, league, pick_team, player, auto=False)
    db.commit()
    return _state(db, league)


@router.post("/order", response_model=schemas.DraftStateOut)
def set_order(
    league_id: int,
    order: list[int],
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Admin sets an explicit draft order (list of team ids, first picks first)."""
    league = _get_league(db, league_id)
    if league.admin_id != user.id and user.role != models.ROLE_DEVELOPER:
        raise HTTPException(status_code=403, detail="Only the admin can set the order")
    if league.draft_started:
        raise HTTPException(status_code=400, detail="Draft already started")
    team_ids = {t.id for t in league.teams}
    if set(order) != team_ids:
        raise HTTPException(status_code=400, detail="Order must contain exactly each team id once")
    for pos, tid in enumerate(order, start=1):
        db.get(models.Team, tid).draft_position = pos
    league.draft_randomize_order = False
    db.commit()
    return _state(db, league)
