"""Higher-level domain services: weekly scoring, standings, lineup locking."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models, scoring
from .scoring import StatLine, TeamWeekResult


def _naive_utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def week_statlines_for_team(db: Session, team: models.Team, week: int, starters_only: bool = True) -> dict[int, StatLine]:
    """Sum each rostered player's stats across all real matches in a given week.

    If ``starters_only`` we restrict to players assigned to a starter slot in
    that team's lineup for the week (bench never scores).
    """
    league = db.get(models.League, team.league_id)

    # Which players count?
    if starters_only:
        slots = db.scalars(
            select(models.LineupSlot).where(
                models.LineupSlot.team_id == team.id,
                models.LineupSlot.week == week,
                models.LineupSlot.slot.in_(models.STARTER_SLOTS),
            )
        ).all()
        player_ids = [s.player_id for s in slots]
    else:
        player_ids = [rp.player_id for rp in team.roster_players]

    if not player_ids:
        return {}

    # Real matches in this week for this league's pro league.
    match_ids = db.scalars(
        select(models.RealMatch.id).where(
            models.RealMatch.pro_league == league.pro_league,
            models.RealMatch.season_year == league.season_year,
            models.RealMatch.week == week,
        )
    ).all()
    if not match_ids:
        return {pid: StatLine() for pid in player_ids}

    stats = db.scalars(
        select(models.PlayerGameStat).where(
            models.PlayerGameStat.match_id.in_(match_ids),
            models.PlayerGameStat.player_id.in_(player_ids),
        )
    ).all()

    result: dict[int, StatLine] = {pid: StatLine() for pid in player_ids}
    for s in stats:
        result[s.player_id].add(s)
    return result


def score_team(db: Session, team: models.Team, week: int) -> TeamWeekResult:
    league = db.get(models.League, team.league_id)
    lines = week_statlines_for_team(db, team, week, starters_only=True)
    return scoring.score_team_week(lines, league.scoring, team.id)


def season_points_for_player(db: Session, league: models.League, player_id: int) -> float:
    match_ids = db.scalars(
        select(models.RealMatch.id).where(
            models.RealMatch.pro_league == league.pro_league,
            models.RealMatch.season_year == league.season_year,
        )
    ).all()
    if not match_ids:
        return 0.0
    stats = db.scalars(
        select(models.PlayerGameStat).where(
            models.PlayerGameStat.match_id.in_(match_ids),
            models.PlayerGameStat.player_id == player_id,
        )
    ).all()
    total = 0.0
    for s in stats:
        total += scoring.points_for_stat(s, league.scoring)
    return round(total, 2)


def resolve_matchup(db: Session, league: models.League, matchup: models.Matchup) -> None:
    """Compute and persist the winner of a head-to-head matchup for the week."""
    home = db.get(models.Team, matchup.home_team_id)
    if matchup.away_team_id is None:  # bye
        matchup.winner_team_id = matchup.home_team_id
        return
    away = db.get(models.Team, matchup.away_team_id)
    home_res = score_team(db, home, matchup.week)
    away_res = score_team(db, away, matchup.week)

    if league.scoring_type == models.SCORING_CATEGORIES:
        cats = scoring.parse_categories(league.scoring)
        hw, aw = scoring.decide_categories_matchup(home_res, away_res, cats)
        if hw > aw:
            matchup.winner_team_id = home.id
        elif aw > hw:
            matchup.winner_team_id = away.id
        else:
            matchup.winner_team_id = None
    else:
        if home_res.points > away_res.points:
            matchup.winner_team_id = home.id
        elif away_res.points > home_res.points:
            matchup.winner_team_id = away.id
        else:
            matchup.winner_team_id = None


def compute_standings(db: Session, league: models.League) -> list[dict]:
    teams = {t.id: t for t in league.teams}
    rows: dict[int, dict] = {
        tid: {"team_id": tid, "team_name": t.name, "wins": 0, "losses": 0, "points_for": 0.0}
        for tid, t in teams.items()
    }
    matchups = db.scalars(select(models.Matchup).where(models.Matchup.league_id == league.id)).all()
    for m in matchups:
        # accumulate points_for regardless of result
        for tid in (m.home_team_id, m.away_team_id):
            if tid is None or tid not in rows:
                continue
            rows[tid]["points_for"] += score_team(db, teams[tid], m.week).points
        if m.winner_team_id is None:
            continue
        loser = m.away_team_id if m.winner_team_id == m.home_team_id else m.home_team_id
        if m.winner_team_id in rows:
            rows[m.winner_team_id]["wins"] += 1
        if loser in rows:
            rows[loser]["losses"] += 1

    result = list(rows.values())
    for r in result:
        r["points_for"] = round(r["points_for"], 2)
    result.sort(key=lambda r: (r["wins"], r["points_for"]), reverse=True)
    return result


def player_is_locked(db: Session, league: models.League, player_id: int, week: int) -> bool:
    """A player is locked once their real match for the week has started."""
    now = _naive_utcnow()
    # Find any match this week involving the player's real team that has started.
    player = db.get(models.Player, player_id)
    if player is None:
        return False
    started = db.scalars(
        select(models.RealMatch).where(
            models.RealMatch.pro_league == league.pro_league,
            models.RealMatch.season_year == league.season_year,
            models.RealMatch.week == week,
            models.RealMatch.start_time <= now,
        )
    ).all()
    for m in started:
        if player.real_team in (m.home_team, m.away_team):
            return True
    return False
