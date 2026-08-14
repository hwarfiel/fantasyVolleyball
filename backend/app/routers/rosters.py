"""Roster viewing, weekly lineup setting (with per-player locking), add/drop."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas, services
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/leagues/{league_id}/roster", tags=["roster"])


def _my_team(db: Session, league_id: int, user: models.User) -> models.Team:
    team = db.scalar(
        select(models.Team).where(models.Team.league_id == league_id, models.Team.owner_id == user.id)
    )
    if not team:
        raise HTTPException(status_code=404, detail="You have no team in this league")
    return team


@router.get("", response_model=list[schemas.RosterPlayerOut])
def get_roster(league_id: int, team_id: int | None = None, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """Your roster (or another team's if team_id given) with season points per player."""
    league = db.get(models.League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    if team_id is None:
        team = _my_team(db, league_id, user)
    else:
        team = db.get(models.Team, team_id)
        if not team or team.league_id != league_id:
            raise HTTPException(status_code=404, detail="Team not found in this league")

    out: list[schemas.RosterPlayerOut] = []
    for rp in team.roster_players:
        pts = services.season_points_for_player(db, league, rp.player_id)
        out.append(schemas.RosterPlayerOut(player=schemas.PlayerOut.model_validate(rp.player), season_points=pts))
    return out


@router.get("/lineup/{week}", response_model=list[schemas.LineupSlotOut])
def get_lineup(league_id: int, week: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    league = db.get(models.League, league_id)
    team = _my_team(db, league_id, user)
    slots = db.scalars(
        select(models.LineupSlot).where(models.LineupSlot.team_id == team.id, models.LineupSlot.week == week)
    ).all()
    by_slot = {s.slot: s for s in slots}

    result: list[schemas.LineupSlotOut] = []
    for slot in models.ALL_SLOTS:
        s = by_slot.get(slot)
        if s:
            locked = services.player_is_locked(db, league, s.player_id, week)
            result.append(
                schemas.LineupSlotOut(
                    slot=slot,
                    player_id=s.player_id,
                    player=schemas.PlayerOut.model_validate(db.get(models.Player, s.player_id)),
                    locked=locked,
                )
            )
        else:
            result.append(schemas.LineupSlotOut(slot=slot, player_id=None, player=None, locked=False))
    return result


@router.put("/lineup", response_model=list[schemas.LineupSlotOut])
def set_lineup(
    league_id: int,
    payload: schemas.SetLineupRequest,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Set the starting lineup for a week.

    Rules enforced:
      - every player must be on your roster
      - a position-locked starter slot only accepts that position; flex and
        bench slots take anyone
      - a player already locked (their real game started) cannot be moved
    """
    league = db.get(models.League, league_id)
    team = _my_team(db, league_id, user)
    owned = {rp.player_id for rp in team.roster_players}

    # Validate assignments up front.
    seen_players: set[int] = set()
    for slot, player_id in payload.assignments.items():
        if slot not in models.ALL_SLOTS:
            raise HTTPException(status_code=400, detail=f"Unknown slot '{slot}'")
        if player_id not in owned:
            raise HTTPException(status_code=400, detail=f"Player {player_id} is not on your roster")
        if player_id in seen_players:
            raise HTTPException(status_code=400, detail=f"Player {player_id} assigned to two slots")
        seen_players.add(player_id)
        player = db.get(models.Player, player_id)
        req_pos = models.SLOT_POSITION.get(slot)
        if req_pos and player.position != req_pos:
            raise HTTPException(
                status_code=400,
                detail=f"Slot {slot} requires a {req_pos}; {player.name} is a {player.position}",
            )

    existing = {
        s.slot: s
        for s in db.scalars(
            select(models.LineupSlot).where(models.LineupSlot.team_id == team.id, models.LineupSlot.week == payload.week)
        ).all()
    }

    # Locking: cannot change a slot whose current player is locked, nor move a locked player in.
    for slot, s in existing.items():
        if slot in payload.assignments and payload.assignments[slot] != s.player_id:
            if services.player_is_locked(db, league, s.player_id, payload.week):
                raise HTTPException(status_code=400, detail=f"{slot} is locked; its game has started")
    for slot, player_id in payload.assignments.items():
        if services.player_is_locked(db, league, player_id, payload.week):
            cur = existing.get(slot)
            if not cur or cur.player_id != player_id:
                raise HTTPException(status_code=400, detail=f"Player {player_id} is locked; their game has started")

    # Apply: clear this week's slots, then re-create.
    db.query(models.LineupSlot).filter(
        models.LineupSlot.team_id == team.id, models.LineupSlot.week == payload.week
    ).delete()
    for slot, player_id in payload.assignments.items():
        db.add(models.LineupSlot(team_id=team.id, player_id=player_id, week=payload.week, slot=slot))
    db.commit()
    return get_lineup(league_id, payload.week, db, user)


@router.post("/add-drop", response_model=list[schemas.RosterPlayerOut])
def add_drop(
    league_id: int,
    payload: schemas.AddDropRequest,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Add a free agent and/or drop a rostered player.

    A player can only be added if no team in the league already owns them.
    """
    league = db.get(models.League, league_id)
    team = _my_team(db, league_id, user)

    if payload.drop_player_id is not None:
        rp = db.scalar(
            select(models.RosterPlayer).where(
                models.RosterPlayer.team_id == team.id, models.RosterPlayer.player_id == payload.drop_player_id
            )
        )
        if not rp:
            raise HTTPException(status_code=400, detail="You don't own that player")
        db.delete(rp)
        db.query(models.LineupSlot).filter(
            models.LineupSlot.team_id == team.id, models.LineupSlot.player_id == payload.drop_player_id
        ).delete()

    if payload.add_player_id is not None:
        player = db.get(models.Player, payload.add_player_id)
        if not player or player.pro_league != league.pro_league:
            raise HTTPException(status_code=400, detail="Player not available in this league's pool")
        taken = db.scalar(
            select(models.RosterPlayer).where(
                models.RosterPlayer.league_id == league_id, models.RosterPlayer.player_id == payload.add_player_id
            )
        )
        if taken:
            raise HTTPException(status_code=400, detail="Player is already on a roster in this league")
        # roster size cap: 15 (10 starters incl. 3 flex + 5 bench)
        if len(team.roster_players) >= len(models.ALL_SLOTS):
            raise HTTPException(status_code=400, detail="Roster is full; drop a player first")
        db.add(models.RosterPlayer(league_id=league_id, team_id=team.id, player_id=payload.add_player_id))

    db.commit()
    db.refresh(team)
    return get_roster(league_id, team.id, db, user)


@router.get("/free-agents", response_model=list[schemas.PlayerOut])
def free_agents(
    league_id: int,
    position: str | None = None,
    limit: int | None = None,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    """Every undrafted player in the league's pool.

    A real league pool runs well over 100 players, so this returns the full list
    by default (the draft board needs all of them); pass ``limit`` to cap it.
    """
    league = db.get(models.League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found")
    taken = db.scalars(select(models.RosterPlayer.player_id).where(models.RosterPlayer.league_id == league_id)).all()
    stmt = select(models.Player).where(
        models.Player.pro_league == league.pro_league,
        models.Player.id.notin_(taken or [-1]),
    )
    if position:
        stmt = stmt.where(models.Player.position == position)
    stmt = stmt.order_by(models.Player.name)
    if limit is not None:
        stmt = stmt.limit(limit)
    return db.scalars(stmt).all()
