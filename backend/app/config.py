"""Application configuration loaded from environment / .env file."""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./fantasy_volleyball.db"
    secret_key: str = "dev-insecure-secret-change-me"
    access_token_expire_minutes: int = 60 * 24 * 7  # one week
    algorithm: str = "HS256"
    cors_origins: str = "*"
    developer_email: str = "haydenwarfield19@gmail.com"
    developer_password: str = ""  # if set, first-boot bootstrap creates the dev account
    stats_provider: str = "seed"
    auto_seed: bool = True  # seed players/matches (+ dev account) on first boot

    @property
    def cors_origin_list(self) -> list[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
