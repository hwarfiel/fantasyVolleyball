"""FastAPI application entrypoint."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse

from .config import get_settings
from .database import init_db
from .legal import PRIVACY_POLICY, TERMS_OF_SERVICE
from .routers import admin, auth, draft, leagues, matches, players, rosters, trades

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Fantasy Volleyball API",
    version="1.0.0",
    description="Draft real volleyball players, set lineups, and compete in weekly leagues.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
