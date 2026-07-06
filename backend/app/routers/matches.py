"""Real-match browsing + the home dashboard (live / recent / upcoming)."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db

router = APIRouter(prefix="/matches", tags=["matches"])


@router.get("", response_model=list[schemas.MatchOut])
def list_matches(
    pro_league: str | None = None,
    week: int | None = None,
    status: str | None = None,
    season_year: int = 2026,
    db: Session = Depends(get_db),
):
    stmt = select(models.RealMatch).where(models.RealMatch.season_year == season_year)
    if pro_league:
        stmt = stmt.where(models.RealMatch.pro_league == pro_league)
    if week is not None:
        stmt = stmt.where(models.RealMatch.week == week)
    if status:
        stmt = stmt.where(models.RealMatch.status == status)
    stmt = stmt.order_by(models.RealMatch.start_time)
    return db.scalars(stmt).all()


@router.get("/dashboard")
def dashboard(pro_league: str | None = None, season_year: int = 2026, db: Session = Depends(get_db)):
    """Live matches, recently finished, and upcoming — for the home screen."""
    base = select(models.RealMatch).where(models.RealMatch.season_year == season_year)
    if pro_league:
        base = base.where(models.RealMatch.pro_league == pro_league)

    live = db.scalars(base.where(models.RealMatch.status == models.MATCH_LIVE).order_by(models.RealMatch.start_time)).all()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    finished = db.scalars(
        base.where(models.RealMatch.status == models.MATCH_FINAL)
        .order_by(models.RealMatch.start_time.desc())
        .limit(10)
    ).all()
    upcoming = db.scalars(
        base.where(models.RealMatch.status == models.MATCH_SCHEDULED, models.RealMatch.start_time >= now)
        .order_by(models.RealMatch.start_time)
        .limit(10)
    ).all()

    def ser(ms):
        return [schemas.MatchOut.model_validate(m).model_dump() for m in ms]

    return {"live": ser(live), "finished": ser(finished), "upcoming": ser(upcoming)}


@router.get("/{match_id}", response_model=schemas.MatchDetailOut)
def get_match(match_id: int, db: Session = Depends(get_db)):
    match = db.get(models.RealMatch, match_id)
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    return match
