"""Seed the database: create tables, ingest players/matches, add a demo dev user.

Usage:
    python seed.py
Idempotent — safe to re-run.
"""
from __future__ import annotations

from sqlalchemy import func, select

from app import models
from app.config import get_settings
from app.database import SessionLocal, init_db
from app.ingest import sync_all
from app.security import hash_password

SEASON = 2026


def main() -> None:
    settings = get_settings()
    init_db()
    db = SessionLocal()
    try:
        print("Syncing players and matches from provider:", settings.stats_provider)
        result = sync_all(db, SEASON)
        for k, v in sorted(result.items()):
            print(f"  {k}: +{v}")

        # Ensure a developer account exists for you.
        dev_email = settings.developer_email.lower()
        dev = db.scalar(select(models.User).where(func.lower(models.User.email) == dev_email))
        if not dev:
            dev = models.User(
                email=dev_email,
                hashed_password=hash_password("devpassword123"),
                display_name="Developer",
                role=models.ROLE_DEVELOPER,
            )
            db.add(dev)
            db.commit()
            print(f"Created developer account: {dev_email} / devpassword123 (change this!)")
        else:
            if dev.role != models.ROLE_DEVELOPER:
                dev.role = models.ROLE_DEVELOPER
                db.commit()
            print(f"Developer account present: {dev_email}")

        players = db.scalar(select(func.count()).select_from(models.Player))
        matches = db.scalar(select(func.count()).select_from(models.RealMatch))
        print(f"Total players: {players}, total matches: {matches}")
        print("Done.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
