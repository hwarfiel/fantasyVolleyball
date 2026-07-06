"""Sync data from a StatsProvider into the database (idempotent upserts)."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .providers import StatsProvider, get_provider
from .providers.base import MatchDTO, StatDTO


def sync_players(db: Session, pro_league: str, provider: StatsProvider | None = None) -> int:
    provider = provider or get_provider()
    count = 0
    for dto in provider.list_players(pro_league):
        existing = db.scalar(select(models.Player).where(models.Player.external_id == dto.external_id))
        if existing:
            existing.name = dto.name
            existing.real_team = dto.real_team
            existing.position = dto.position
            existing.photo_url = dto.photo_url
        else:
            db.add(
                models.Player(
                    external_id=dto.external_id,
                    name=dto.name,
                    pro_league=dto.pro_league,
                    real_team=dto.real_team,
                    position=dto.position,
                    photo_url=dto.photo_url,
                )
            )
            count += 1
    db.commit()
    return count


def _upsert_match(db: Session, dto: MatchDTO) -> models.RealMatch:
    match = db.scalar(select(models.RealMatch).where(models.RealMatch.external_id == dto.external_id))
    if match is None:
        match = models.RealMatch(external_id=dto.external_id)
        db.add(match)
    match.pro_league = dto.pro_league
    match.season_year = dto.season_year
    match.week = dto.week
    match.home_team = dto.home_team
    match.away_team = dto.away_team
    match.start_time = dto.start_time.replace(tzinfo=None)
    match.status = dto.status
    match.home_sets = dto.home_sets
    match.away_sets = dto.away_sets
    db.flush()
    return match


def _upsert_stat(db: Session, match_id: int, player_id: int, s: StatDTO) -> None:
    stat = db.scalar(
        select(models.PlayerGameStat).where(
            models.PlayerGameStat.match_id == match_id,
            models.PlayerGameStat.player_id == player_id,
        )
    )
    if stat is None:
        stat = models.PlayerGameStat(match_id=match_id, player_id=player_id)
        db.add(stat)
    stat.kills = s.kills
    stat.blocks = s.blocks
    stat.aces = s.aces
    stat.digs = s.digs
    stat.assists = s.assists
    stat.errors = s.errors


def sync_matches(db: Session, pro_league: str, season_year: int, provider: StatsProvider | None = None) -> int:
    provider = provider or get_provider()
    # index players by external id for stat linking
    players = db.scalars(select(models.Player).where(models.Player.pro_league == pro_league)).all()
    by_ext = {p.external_id: p for p in players}

    count = 0
    for dto in provider.list_matches(pro_league, season_year):
        match = _upsert_match(db, dto)
        count += 1
        for s in dto.stats:
            player = by_ext.get(s.player_external_id)
            if player is None:
                continue
            _upsert_stat(db, match.id, player.id, s)
    db.commit()
    return count


def sync_all(db: Session, season_year: int, provider: StatsProvider | None = None) -> dict[str, int]:
    provider = provider or get_provider()
    result: dict[str, int] = {}
    for pro_league in models.PRO_LEAGUES:
        result[f"{pro_league}_players"] = sync_players(db, pro_league, provider)
        result[f"{pro_league}_matches"] = sync_matches(db, pro_league, season_year, provider)
    return result
