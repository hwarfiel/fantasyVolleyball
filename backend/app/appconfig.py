"""Read/write the ``app_config`` key/value store (runtime operational settings).

Currently used to persist the developer's live stats-provider override so it
survives restarts. Deliberately tiny — values are plain strings.
"""
from __future__ import annotations

from sqlalchemy.orm import Session

from . import models

# Persisted override for the active stats provider (empty/absent -> use the env
# default ``STATS_PROVIDER``). See app/providers/__init__.py.
PROVIDER_KEY = "stats_provider"


def get_config(db: Session, key: str, default: str | None = None) -> str | None:
    row = db.get(models.AppConfig, key)
    return row.value if row else default


def set_config(db: Session, key: str, value: str) -> None:
    row = db.get(models.AppConfig, key)
    if row is None:
        db.add(models.AppConfig(key=key, value=value))
    else:
        row.value = value
    db.commit()
