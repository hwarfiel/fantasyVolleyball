"""Background pipeline that keeps real stats flowing during the season.

When ``STATS_REFRESH_ENABLED`` is on, the app starts one asyncio task that
periodically re-pulls the real feed and upserts new matches/box scores. This is
what makes the deployment hands-off: once the NCAA season starts, freshly played
games appear automatically without anyone triggering a sync.

It is intentionally simple and safe:
- ``sync_all`` only upserts (never wipes), so refreshing is idempotent.
- The pull runs in a worker thread (the CSV fetch/parse is blocking).
- Any failure is logged and swallowed; the next tick tries again.
"""
from __future__ import annotations

import asyncio
import logging

from .config import get_settings
from .database import SessionLocal
from .ingest import sync_all

logger = logging.getLogger(__name__)


def _run_sync_once() -> dict[str, int]:
    settings = get_settings()
    db = SessionLocal()
    try:
        return sync_all(db, settings.stats_season_year)
    finally:
        db.close()


async def _refresh_loop() -> None:
    settings = get_settings()
    interval = max(1, settings.stats_refresh_interval_hours) * 3600
    logger.info(
        "Stats refresh pipeline on: provider=%s season=%s every %sh",
        settings.stats_provider, settings.stats_season_year, settings.stats_refresh_interval_hours,
    )
    while True:
        try:
            result = await asyncio.to_thread(_run_sync_once)
            logger.info("Stats refresh synced: %s", result)
        except asyncio.CancelledError:
            raise
        except Exception:  # a bad pull must not kill the loop
            logger.exception("Stats refresh tick failed; will retry next interval")
        await asyncio.sleep(interval)


def start_refresh_task() -> asyncio.Task | None:
    """Start the refresh loop if enabled; return the task (or None)."""
    if not get_settings().stats_refresh_enabled:
        return None
    return asyncio.create_task(_refresh_loop())
