import os
import logging
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("biophyto")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_SQLITE_PATH = os.path.join(BASE_DIR, "biophyto.db").replace("\\", "/")

_INSECURE_SECRET_MARKERS = (
    "replace-with",
    "change-me",
    "dev-only",
    "secret",
    "password",
    "123456",
)


def normalize_async_db_url(url: str) -> str:
    """Normalize PostgreSQL URLs (e.g. Render postgres://) for SQLAlchemy asyncpg."""
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+asyncpg://" + cleaned[len("postgres://"):]
    if cleaned.startswith("postgresql://") and "+asyncpg" not in cleaned:
        return "postgresql+asyncpg://" + cleaned[len("postgresql://"):]
    return cleaned


def normalize_sync_db_url(url: str) -> str:
    """Normalize database URLs for synchronous Alembic migrations."""
    cleaned = url.strip()
    if cleaned.startswith("sqlite+aiosqlite:///"):
        return "sqlite:///" + cleaned[len("sqlite+aiosqlite:///"):]
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg2://" + cleaned[len("postgres://"):]
    if cleaned.startswith("postgresql+asyncpg://"):
        return "postgresql+psycopg2://" + cleaned[len("postgresql+asyncpg://"):]
    if cleaned.startswith("postgresql://") and "+psycopg2" not in cleaned:
        return "postgresql+psycopg2://" + cleaned[len("postgresql://"):]
    return cleaned


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=os.path.join(BASE_DIR, ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ENVIRONMENT: str = "development"
    DATABASE_URL: str = f"sqlite+aiosqlite:///{DEFAULT_SQLITE_PATH}"
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:3000,http://127.0.0.1:3000,"
        "https://biopytho-9oigsesgo-harshavardhan-patils-projects.vercel.app"
    )
    MAX_UPLOAD_SIZE_MB: int = 5
    AUTH_RATE_LIMIT_PER_MINUTE: int = 15
    TRUSTED_PROXIES: str = ""
    REDIS_URL: str = ""

    @property
    def trusted_proxies_list(self) -> List[str]:
        return [p.strip() for p in self.TRUSTED_PROXIES.split(",") if p.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() == "production"

    @property
    def async_database_url(self) -> str:
        return normalize_async_db_url(self.DATABASE_URL)

    @property
    def sync_database_url(self) -> str:
        return normalize_sync_db_url(self.DATABASE_URL)

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    def get_secret_key(self) -> str:
        if self.SECRET_KEY and len(self.SECRET_KEY) >= 16:
            if self.is_production:
                lower = self.SECRET_KEY.lower()
                if len(self.SECRET_KEY) < 32 or any(m in lower for m in _INSECURE_SECRET_MARKERS):
                    raise RuntimeError(
                        "SECRET_KEY in production must be at least 32 characters and must not use a placeholder value."
                    )
            return self.SECRET_KEY
        if self.is_production:
            raise RuntimeError(
                "SECRET_KEY environment variable must be set to a strong random secret (>=32 chars) in production."
            )
        logger.warning(
            "SECRET_KEY is not set in environment; using an ephemeral development key. "
            "Set SECRET_KEY in backend/.env for persistent sessions."
        )
        return "dev-only-biophyto-secret-key-do-not-use-in-prod"

    def validate_startup(self) -> None:
        """Fail fast at startup if required production configuration is missing or unsafe."""
        self.get_secret_key()
        if self.is_production:
            origins = self.cors_origins_list
            if not origins or "*" in origins:
                raise RuntimeError(
                    "CORS_ORIGINS must list explicit frontend origins (no wildcard '*') in production."
                )
            if "sqlite" in self.async_database_url.lower():
                logger.warning(
                    "Running in production with SQLite. PostgreSQL is strongly recommended for production deployments."
                )


settings = Settings()
