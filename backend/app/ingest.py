"""Sync data from a StatsProvider into the database (idempotent upserts)."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .providers import StatsProvider, get_provider
from .providers.base import MatchDTO, StatDTO


def reconcile_feed(matches: list[MatchDTO], pool_ids: set[str]) -> dict:
    """Compare a feed's box-score rows against the drafted pool's external_ids.

    The composite (``preseason``) provider links live stats to drafted roster
    players by ``external_id``. When a roster file's team/player name spellings
    drift from the feed's, ``sync_matches`` silently drops those stat rows
    (``ingest.py`` ``by_ext.get(...)`` returns ``None``) and real production goes
    unscored. This surfaces exactly those rows.

    Pure and offline — no DB or network. Returns the distinct feed player count,
    how many mapped to a pool player, the sorted list of unmatched feed
    ``external_id``s (real stats with no home), and how many pool players drew no
    feed stats at all (often benign — a bench player or a not-yet-played roster).
    """
    feed_counts: dict[str, int] = {}
    for match in matches:
        for s in match.stats:
            feed_counts[s.player_external_id] = feed_counts.get(s.player_external_id, 0) + 1
    unmatched = sorted(ext for ext in feed_counts if ext not in pool_ids)
    matched = sum(1 for ext in feed_counts if ext in pool_ids)
    roster_without_feed = sum(1 for ext in pool_ids if ext not in feed_counts)
    return {
        "feed_stat_players": len(feed_counts),
        "matched": matched,
        "unmatched": unmatched,
        "roster_without_feed": roster_without_feed,
    }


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


def reset_and_sync_all(db: Session, season_year: int, provider: StatsProvider | None = None) -> dict[str, int]:
    """Wipe the entire player pool (and everything derived from it) and re-sync.

    Use this to swap one data source for another — e.g. replacing seeded
    placeholder players with real rosters. Because player ids change, anything
    that references a player must go: drafted rosters, lineups, draft picks,
    box scores, matches, matchups, and pending trades. Leagues, teams, and users
    survive, but every league is reset to pre-draft ``setup`` so it can re-draft
    from the fresh pool.
    """
    provider = provider or get_provider()

    # Delete player-dependent rows first (children before parents).
    db.query(models.LineupSlot).delete(synchronize_session=False)
    db.query(models.DraftPick).delete(synchronize_session=False)
    db.query(models.RosterPlayer).delete(synchronize_session=False)
    db.query(models.Trade).delete(synchronize_session=False)
    db.query(models.Matchup).delete(synchronize_session=False)
    db.query(models.PlayerGameStat).delete(synchronize_session=False)
    db.query(models.RealMatch).delete(synchronize_session=False)
    db.query(models.Player).delete(synchronize_session=False)

    # Reset every league back to a re-draftable state.
    for league in db.scalars(select(models.League)).all():
        league.draft_started = False
        league.status = models.STATUS_SETUP
        league.current_pick_number = 0
        league.pick_deadline = None
    for team in db.scalars(select(models.Team)).all():
        team.draft_position = None
    db.commit()

    return sync_all(db, season_year, provider)
