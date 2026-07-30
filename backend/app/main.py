"""FastAPI application entrypoint."""
from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles

import logging

from .config import get_settings
from .database import SessionLocal, init_db
from .legal import PRIVACY_POLICY, TERMS_OF_SERVICE
from .routers import admin, auth, draft, leagues, matches, players, rosters, trades

settings = get_settings()
logger = logging.getLogger("fantasy_volleyball")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Fail fast in production rather than silently signing tokens with a public,
    # well-known default secret (which would let anyone forge access tokens).
    if settings.is_production and settings.secret_is_insecure:
        raise RuntimeError(
            "SECRET_KEY is unset or using the insecure default in production. "
            "Set a strong SECRET_KEY environment variable before starting."
        )
    if settings.secret_is_insecure:
        logger.warning(
            "Running with the insecure default SECRET_KEY. Set SECRET_KEY before "
            "deploying to production."
        )
    init_db()

    # Restore any live stats-provider override the developer set from the console,
    # so a restart/redeploy doesn't silently revert to the STATS_PROVIDER default.
    from . import appconfig, providers

    db = SessionLocal()
    try:
        override = appconfig.get_config(db, appconfig.PROVIDER_KEY)
        if override:
            providers.set_runtime_provider(override)
            logger.info("Active stats provider overridden to '%s' (from app_config)", override)
    except Exception:  # a missing table on first boot must not crash startup
        logger.exception("Could not load stats-provider override; using env default")
    finally:
        db.close()

    if settings.auto_seed:
        from .bootstrap import bootstrap

        db = SessionLocal()
        try:
            bootstrap(db)
        except Exception:  # never let seeding crash startup
            logger.exception("Bootstrap failed; continuing without seed data")
        finally:
            db.close()

    # Live pipeline: periodically re-pull the real feed so new games flow in.
    from .refresh import start_refresh_task

    refresh_task = start_refresh_task()
    try:
        yield
    finally:
        if refresh_task is not None:
            refresh_task.cancel()


app = FastAPI(
    title="Fantasy Volleyball API",
    version="1.0.0",
    description="Draft real volleyball players, set lineups, and compete in weekly leagues.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=settings.cors_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Security headers applied to every response (including the static frontend).
_SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "geolocation=(), microphone=(), camera=()",
}


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    for header, value in _SECURITY_HEADERS.items():
        response.headers.setdefault(header, value)
    # HSTS only makes sense over HTTPS; enable it in production.
    if settings.is_production:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    return response


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/privacy", response_class=PlainTextResponse, tags=["legal"])
def privacy():
    return PRIVACY_POLICY


@app.get("/terms", response_class=PlainTextResponse, tags=["legal"])
def terms():
    return TERMS_OF_SERVICE


app.include_router(auth.router)
app.include_router(players.router)
app.include_router(matches.router)
app.include_router(leagues.router)
app.include_router(rosters.router)
app.include_router(draft.router)
app.include_router(trades.router)
app.include_router(admin.router)


# Serve the built Expo web frontend (populated by the Docker build at app/static).
# Mounted last so it only handles paths the API routers above don't claim.
# Guarded so backend-only local dev (no build present) still starts.
FRONTEND_DIR = Path(__file__).resolve().parent / "static"
if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
