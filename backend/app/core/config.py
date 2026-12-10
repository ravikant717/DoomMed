from functools import lru_cache
import json
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Hospital Appointment Booking API"
    api_v1_prefix: str = "/api/v1"
    debug: bool = True

    # Staff auth settings (override in .env for production)
    auth_secret_key: str = "dev-staff-secret-change-in-production"
    auth_token_ttl_minutes: int = 480

    # Defaults to local SQLite for quick setup; set DATABASE_URL in .env for PostgreSQL.
    database_url: str = "sqlite:///./hospital.db"

    # Fallback defaults when CORS_ORIGINS / CORS_ORIGIN_REGEX env vars are not set.
    cors_origins: Annotated[list[str], NoDecode] = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
    ]
    cors_origin_regex: str | None = r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return []
            if raw.startswith("["):
                parsed = json.loads(raw)
                if not isinstance(parsed, list):
                    raise ValueError("CORS_ORIGINS JSON value must be a list.")
                items = [str(origin) for origin in parsed]
            else:
                items = raw.split(",")
        else:
            items = [str(origin) for origin in value]

        return [
            cleaned
            for item in items
            if (cleaned := item.strip().strip("'\"").rstrip("/"))
        ]

    @field_validator("cors_origin_regex", mode="before")
    @classmethod
    def empty_regex_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str) and not value.strip():
            return None
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
