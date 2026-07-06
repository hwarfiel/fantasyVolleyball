"""Player trades between teams in a league."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/leagues/{league_id}/trades", tags=["trades"])


def _ids_to_str(ids: list[int]) -> str:
    return ",".join(str(i) for i in ids)


def _str_to_ids(s: str) -> list[int]:
    return [int(x) for x in s.split(",") if x.strip()]


def _my_team(db: Session, league_id: int, user: models.User) -> models.Team:
    team = db.scalar(select(models.Team).where(models.Team.league_id == league_id, models.Team.owner_id == user.id))
    if not team:
        raise HTTPException(status_code=404, detail="You have no team in this league")
    return team


def _owns_all(db: Session, team_id: int, player_ids: list[int]) -> bool:
    if not player_ids:
        return True
    owned = set(
        db.scalars(
            select(models.RosterPlayer.player_id).where(
                models.RosterPlayer.team_id == team_id, models.RosterPlayer.player_id.in_(player_ids)
            )
        ).all()
    )
    return owned == set(player_ids)


@router.post("", response_model=schemas.TradeOut, status_code=201)
def propose_trade(
    league_id: int,
    payload: schemas.TradeProposeRequest,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    from_team = _my_team(db, league_id, user)
    to_team = db.get(models.Team, payload.to_team_id)
    if not to_team or to_team.league_id != league_id:
        raise HTTPException(status_code=404, detail="Target team not in this league")
    if to_team.id == from_team.id:
        raise HTTPException(status_code=400, detail="Cannot trade with yourself")
    if not _owns_all(db, from_team.id, payload.offered_player_ids):
        raise HTTPException(status_code=400, detail="You don't own all offered players")
    if not _owns_all(db, to_team.id, payload.requested_player_ids):
        raise HTTPException(status_code=400, detail="Target team doesn't own all requested players")

    trade = models.Trade(
        league_id=league_id,
        from_team_id=from_team.id,
        to_team_id=to_team.id,
        offered_player_ids=_ids_to_str(payload.offered_player_ids),
        requested_player_ids=_ids_to_str(payload.requested_player_ids),
    )
    db.add(trade)
    db.commit()
    db.refresh(trade)
    return trade


@router.get("", response_model=list[schemas.TradeOut])
def list_trades(league_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    my_team = _my_team(db, league_id, user)
    return db.scalars(
        select(models.Trade).where(
            models.Trade.league_id == league_id,
            (models.Trade.from_team_id == my_team.id) | (models.Trade.to_team_id == my_team.id),
        ).order_by(models.Trade.created_at.desc())
    ).all()


def _transfer(db: Session, league_id: int, team_id: int, new_team_id: int, player_ids: list[int]) -> None:
    for pid in player_ids:
        rp = db.scalar(
            select(models.RosterPlayer).where(
                models.RosterPlayer.team_id == team_id, models.RosterPlayer.player_id == pid
            )
        )
        if rp:
            rp.team_id = new_team_id
            # remove from old team's lineup
            db.query(models.LineupSlot).filter(
                models.LineupSlot.team_id == team_id, models.LineupSlot.player_id == pid
            ).delete()


@router.post("/{trade_id}/accept", response_model=schemas.TradeOut)
def accept_trade(league_id: int, trade_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    trade = db.get(models.Trade, trade_id)
    if not trade or trade.league_id != league_id:
        raise HTTPException(status_code=404, detail="Trade not found")
    if trade.status != models.TRADE_PENDING:
        raise HTTPException(status_code=400, detail="Trade is not pending")
    to_team = db.get(models.Team, trade.to_team_id)
    if to_team.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Only the receiving team can accept")

    offered = _str_to_ids(trade.offered_player_ids)
    requested = _str_to_ids(trade.requested_player_ids)
    # Re-validate ownership (rosters may have changed since proposal).
    if not _owns_all(db, trade.from_team_id, offered) or not _owns_all(db, trade.to_team_id, requested):
        trade.status = models.TRADE_REJECTED
        db.commit()
        raise HTTPException(status_code=400, detail="Rosters changed; trade auto-rejected")

    _transfer(db, league_id, trade.from_team_id, trade.to_team_id, offered)
    _transfer(db, league_id, trade.to_team_id, trade.from_team_id, requested)
    trade.status = models.TRADE_ACCEPTED
    db.commit()
    db.refresh(trade)
    return trade


@router.post("/{trade_id}/reject", response_model=schemas.TradeOut)
def reject_trade(league_id: int, trade_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    trade = db.get(models.Trade, trade_id)
    if not trade or trade.league_id != league_id:
        raise HTTPException(status_code=404, detail="Trade not found")
    to_team = db.get(models.Team, trade.to_team_id)
    from_team = db.get(models.Team, trade.from_team_id)
    if user.id not in (to_team.owner_id, from_team.owner_id):
        raise HTTPException(status_code=403, detail="Not your trade")
    if trade.status != models.TRADE_PENDING:
        raise HTTPException(status_code=400, detail="Trade is not pending")
    # Proposer rejecting their own = cancel; receiver rejecting = reject.
    trade.status = models.TRADE_CANCELLED if user.id == from_team.owner_id else models.TRADE_REJECTED
    db.commit()
    db.refresh(trade)
    return trade
