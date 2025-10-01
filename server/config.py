# server/config.py
from typing import Literal
from datetime import timedelta

from pydantic import AnyHttpUrl, EmailStr, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # ---- LLM / tools ----
    OPENAI_API_KEY: SecretStr
    OLLAMA_HOST: AnyHttpUrl

    LOG_LEVEL: Literal["debug", "info", "warning", "error"] = "info"

    # Accept single origin or comma-separated list
    CORS_ORIGINS: list[AnyHttpUrl] | list[str] = ["http://localhost:3001"]

    # ---- Langfuse ----
    LANGFUSE_HOST: AnyHttpUrl | None = None
    LANGFUSE_PUBLIC_KEY: str | None = None
    LANGFUSE_SECRET_KEY: SecretStr | None = None
    LANGFUSE_PORT: int | None = 3030
    LANGFUSE_URL: AnyHttpUrl | None = None
    # Optional separate Postgres URL for Langfuse service (if you run a
    # dedicated DB for Langfuse). If not provided, the app may use the
    # main `DATABASE_URL` for its needs.
    LANGFUSE_DATABASE_URL: str | None = None

    # ---- Databases / ports ----
    POSTGRES_PORT: int = 5432
    CLICKHOUSE_HTTP_PORT: int = 8123
    CLICKHOUSE_TCP_PORT: int = 9000

    # ---- Security / crypto ----
    SALT: str
    ENCRYPTION_KEY: SecretStr
    NEXTAUTH_SECRET: SecretStr

    # ---- Redis ----
    REDIS_HOST: str
    REDIS_PORT: int = 6379
    REDIS_AUTH: str | None = None
    REDIS_TLS_ENABLED: bool = False

    # ---- S3 / MinIO ----
    S3_BUCKET: str
    S3_REGION: str = "us-east-1"
    MINIO_ROOT_USER: str
    MINIO_ROOT_PASSWORD: SecretStr

    # ---- Auth service (FastAPI) ----
    # Primary application database URL. (Renamed from DATABASE_URL to APP_DATABASE_URL.)
    APP_DATABASE_URL: str

    # ---- JWT & cookie settings ----
    JWT_SECRET: SecretStr
    JWT_ALG: Literal["HS256", "RS256", "ES256"] = "HS256"
    ACCESS_TTL_MIN: int = 15
    REFRESH_TTL_DAYS: int = 30
    RESET_TTL_MIN: int = 30

    APP_BASE_URL: AnyHttpUrl = "http://localhost:3001"
    # For local development, leave COOKIE_DOMAIN unset (None). Setting Domain=localhost
    # can cause browsers to reject the cookie. Configure this in production if needed.
    COOKIE_DOMAIN: str | None = None
    COOKIE_SECURE: bool = False

    # Optional mail "from" (you had this in your earlier code)
    MAIL_FROM: EmailStr = "no-reply@example.com"

    ENABLE_SIGNUP: bool = False

    # ---- pydantic-settings v2 config ----
    # Allow extra environment variables (for example Docker/compose injects
    # several variables like COMPOSE_PROJECT_NAME and DATABASE_URL). We still
    # read from a local .env file and keep case-sensitive keys.
    model_config = SettingsConfigDict(
        env_file=".env",
        env_prefix="",         # your keys are already uppercase exact
        case_sensitive=True,    # keep strict since your keys are UPPERCASE
        extra="ignore",       # allow unrelated env keys to be present
    )

    # ---- Normalizers ----
    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_cors(cls, v):
        """
        Allow:
          - CORS_ORIGINS=http://localhost:3001
          - CORS_ORIGINS=http://localhost:3001,http://localhost:3002
        """
        if isinstance(v, str):
            parts = [p.strip() for p in v.split(",") if p.strip()]
            return parts
        return v

    @field_validator("APP_DATABASE_URL", mode="before")
    @classmethod
    def _normalize_db_url(cls, v):
        """Ensure localhost is converted to 127.0.0.1 to avoid IPv6 (::1) resolution issues.

        Some setups expose Postgres only on IPv4 127.0.0.1 so psycopg's attempt
        to connect via ::1 (when using host 'localhost') can fail with a confusing
        error even though the service is healthy. Normalizing keeps behavior
        consistent across environments while still respecting the original .env
        value if it already specifies an explicit address or container hostname.
        """
        if not isinstance(v, str):
            return v
        try:
            from urllib.parse import urlparse, urlunparse
            p = urlparse(v)
            if p.scheme.startswith("postgres") and p.hostname == "localhost":
                # Rebuild netloc preserving credentials & port
                userinfo = ""
                if p.username:
                    userinfo = p.username
                    if p.password:
                        userinfo += f":{p.password}"
                    userinfo += "@"
                host = "127.0.0.1"
                port = f":{p.port}" if p.port else ""
                new_netloc = f"{userinfo}{host}{port}"
                v = urlunparse(p._replace(netloc=new_netloc))
        except Exception:
            # Best effort; fall back to original value
            return v
        return v


def _load_settings_with_legacy_support() -> Settings:
    """Instantiate Settings, supporting legacy DATABASE_URL env var.

    If APP_DATABASE_URL isn't provided but legacy DATABASE_URL is, promote it so
    existing local .env files or deployment configs continue to function.
    """
    import os
    if 'APP_DATABASE_URL' not in os.environ and 'DATABASE_URL' in os.environ:
        os.environ['APP_DATABASE_URL'] = os.environ['DATABASE_URL']
    return Settings()


settings = _load_settings_with_legacy_support()

# Derived timedeltas (your existing pattern)
ACCESS_EXPIRES = timedelta(minutes=settings.ACCESS_TTL_MIN)
REFRESH_EXPIRES = timedelta(days=settings.REFRESH_TTL_DAYS)
RESET_EXPIRES = timedelta(minutes=settings.RESET_TTL_MIN)
