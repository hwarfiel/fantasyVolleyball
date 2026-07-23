"""First-boot bootstrap: seed data + developer account on a fresh deploy.

Runs automatically on startup when ``AUTO_SEED`` is enabled (default). This is
how a fresh Railway/Postgres deploy populates itself, since the managed database
is only reachable from inside Railway's network (we can't seed it from a laptop).

Idempotent:
- Player/match sync only runs when the players table is empty.
- The developer account is created/updated only when ``DEVELOPER_PASSWORD`` is set,
  so no known-credential admin account is ever created by accident.
"""
from __future__ import annotations

import logging

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models
from .config import get_settings
from .ingest import sync_all
from .security import hash_password

logger = logging.getLogger(__name__)


def bootstrap(db: Session) -> None:
    settings = get_settings()

    player_count = db.scalar(select(func.count()).select_from(models.Player)) or 0
    if player_count == 0:
        logger.info("Bootstrap: seeding players/matches via provider '%s'", settings.stats_provider)
        result = sync_all(db, settings.stats_season_year)
        logger.info("Bootstrap sync result: %s", result)
    else:
        logger.info("Bootstrap: %s players already present, skipping sync", player_count)

    _ensure_developer(db, settings)


def _ensure_developer(db: Session, settings) -> None:
    dev_email = settings.developer_email.lower().strip()
    if not dev_email:
        return

    user = db.scalar(select(models.User).where(func.lower(models.User.email) == dev_email))

    if user is None:
        if not settings.developer_password:
            logger.info(
                "Bootstrap: developer account not created (set DEVELOPER_PASSWORD to "
                "auto-create, or sign up with %s in the app to claim the role).",
                dev_email,
            )
            return
        user = models.User(
            email=dev_email,
            hashed_password=hash_password(settings.developer_password),
            display_name="Developer",
            role=models.ROLE_DEVELOPER,
        )
        db.add(user)
        db.commit()
        logger.info("Bootstrap: created developer account %s", dev_email)
    else:
        changed = False
        if user.role != models.ROLE_DEVELOPER:
            user.role = models.ROLE_DEVELOPER
            changed = True
        # If a password is provided, (re)set it so the operator can always log in.
        if settings.developer_password:
            user.hashed_password = hash_password(settings.developer_password)
            changed = True
        if changed:
            db.commit()
            logger.info("Bootstrap: updated developer account %s", dev_email)
