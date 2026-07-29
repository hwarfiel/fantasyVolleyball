"""Application configuration loaded from environment / .env file."""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


INSECURE_DEFAULT_SECRET = "dev-insecure-secret-change-me"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"  # "development" | "production"
    database_url: str = "sqlite:///./fantasy_volleyball.db"
    secret_key: str = INSECURE_DEFAULT_SECRET
    access_token_expire_minutes: int = 60 * 24 * 7  # one week
    algorithm: str = "HS256"
    cors_origins: str = "*"
    developer_email: str = "haydenwarfield19@gmail.com"
    developer_password: str = ""  # if set, first-boot bootstrap creates the dev account
    # Data source for players/matches/stats:
    #   "ncaa"   (default) — REAL NCAA D-I box scores (no simulation) from the
    #                        maintained ncaavolleyballr dataset; empty until the
    #                        configured season has published games.
    #   "roster" — real players from a file (roster_file), no matches until real
    #              stats arrive (also no simulation).
    #   "preseason" — composite: players from roster_file (draftable before the
    #              season) + real matches/stats from the live NCAA feed once games
    #              are played. Use this to run a pre-season draft. No simulation.
    #   "seed"   — fully fabricated offline data, for local dev/demo/tests only.
    stats_provider: str = "ncaa"
    # Which season the real feed pulls (NCAA women's runs Aug–Dec of this year).
    stats_season_year: int = 2026
    # Git ref of the ncaavolleyballr data repo; "main" tracks the latest refresh.
    stats_data_ref: str = "main"
    # Background pipeline: periodically re-pull the real feed so new matches/stats
    # flow in during the season. Off by default; enable on the deployed server.
    stats_refresh_enabled: bool = False
    stats_refresh_interval_hours: int = 12

    # Path to a roster file (CSV or JSON) for the "roster" provider. Empty -> the
    # bundled app/data/real_rosters.json. Lets you feed your own hand-maintained
    # roster instead of the live feed.
    roster_file: str = ""
    auto_seed: bool = True  # seed players/matches (+ dev account) on first boot

    # Rate limiting (per client IP, fixed window).
    rate_limit_enabled: bool = True
    auth_rate_limit: int = 10        # login / password-reset attempts ...
    signup_rate_limit: int = 20      # ... and signups ...
    rate_limit_window_seconds: int = 60  # ... allowed per this many seconds

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() in ("production", "prod")

    @property
    def secret_is_insecure(self) -> bool:
        return not self.secret_key or self.secret_key == INSECURE_DEFAULT_SECRET

    @property
    def cors_origin_list(self) -> list[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def cors_allow_credentials(self) -> bool:
        # The wildcard origin cannot be combined with credentials (browsers reject
        # it, and it would be unsafe). The app authenticates via bearer tokens in
        # the Authorization header, so credentialed cookies are not required.
        return self.cors_origin_list != ["*"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
