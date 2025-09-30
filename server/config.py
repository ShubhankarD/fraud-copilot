# server/config.py
from typing import Literal
from datetime import timedelta

from pydantic import AnyHttpUrl, EmailStr, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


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
    DATABASE_URL: str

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
    model_config = SettingsConfigDict(
        env_file=".env",
        env_prefix="",         # your keys are already uppercase exact
        case_sensitive=True,   # keep strict since your keys are UPPERCASE
        extra="forbid",        # catch unexpected/typo keys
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


settings = Settings()

# Derived timedeltas (your existing pattern)
ACCESS_EXPIRES = timedelta(minutes=settings.ACCESS_TTL_MIN)
REFRESH_EXPIRES = timedelta(days=settings.REFRESH_TTL_DAYS)
RESET_EXPIRES = timedelta(minutes=settings.RESET_TTL_MIN)
