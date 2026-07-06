"""Player browsing endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db

router = APIRouter(prefix="/players", tags=["players"])


@router.get("", response_model=list[schemas.PlayerOut])
def list_players(
    pro_league: str | None = None,
    position: str | None = None,
    q: str | None = Query(default=None, description="name search"),
    limit: int = Query(default=100, le=500),
    offset: int = 0,
    db: Session = Depends(get_db),
):
    stmt = select(models.Player).where(models.Player.active.is_(True))
    if pro_league:
        stmt = stmt.where(models.Player.pro_league == pro_league)
    if position:
        stmt = stmt.where(models.Player.position == position)
    if q:
        stmt = stmt.where(models.Player.name.ilike(f"%{q}%"))
    stmt = stmt.order_by(models.Player.name).limit(limit).offset(offset)
    return db.scalars(stmt).all()


@router.get("/{player_id}", response_model=schemas.PlayerOut)
def get_player(player_id: int, db: Session = Depends(get_db)):
    from fastapi import HTTPException

    player = db.get(models.Player, player_id)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    return player
