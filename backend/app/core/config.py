"""Application settings — 12-factor, env-driven.

Everything configurable is read from the environment (or a local `.env` during
development). Nothing here hard-codes a secret. Settings are built once and cached so
the whole app shares a single immutable config object.
"""
from __future__ import annotations

from functools import lru_cache

from pydantic import Field, computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # ---- App ----
    app_env: str = "development"
    api_v1_prefix: str = "/api"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # ---- Database ----
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_user: str = "football"
    postgres_password: str = "change-me-in-dotenv"
    postgres_db: str = "football_predictor"
    # Full override (sync form). Blank => build from the parts above.
    database_url: str = ""

    # ---- Auth / JWT ----
    jwt_secret: str = "change-me-generate-a-long-random-value"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7
    # Days of Pro after signup. 0 = no trial (PreSport spec: guest / free / Pro only).
    trial_days: int = 0

    # ---- Redis / Celery ----
    redis_url: str = "redis://localhost:6379/0"
    celery_broker_url: str = "redis://localhost:6379/0"
    celery_result_backend: str = "redis://localhost:6379/1"

    # ---- Ingest (S3) ----
    predictions_s3_bucket: str = ""
    aws_region: str = "us-east-1"
    predictions_s3_prefix: str = ""
    predictions_latest_key: str = "predictions.csv"
    predictions_graded_key: str = "track_record.csv"
    predictions_log_key: str = "prediction_log.csv"
    predictions_manifest_key: str = "manifest.json"
    ingest_local_csv: str = ""
    # Bot JSON files read by /api/live and /api/leagues (same bucket and prefix).
    live_json_key: str = "live.json"
    predictions_json_key: str = "predictions.json"
    live_cache_seconds: float = 30.0
    # A live fixture the bot has not refreshed for this long is treated as stale and dropped.
    live_stale_minutes: int = 15
    meta_cache_seconds: float = 600.0
    # Sidecar file recording the sha256 of each file last ingested, so an unchanged file
    # (per the S3 manifest) is skipped next run. Best-effort: if it is unwritable the
    # ingest still runs, just without the skip optimisation.
    ingest_state_file: str = ".ingest_state.json"
    # AWS credentials. Prefer an IAM role in deploy (leave these blank and boto3 uses
    # the role); set them for local dev. pydantic-settings does NOT export .env values
    # to os.environ, so boto3 only sees creds that are declared here.
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""

    # ---- Payments ----
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_publishable_key: str = ""
    billing_provider: str = "stripe"
    billing_currency: str = "usd"
    stripe_price_monthly: str = "price_monthly_todo"
    stripe_price_quarterly: str = "price_quarterly_todo"
    stripe_price_yearly: str = "price_yearly_todo"
    checkout_success_url: str = "http://localhost:5173/account?checkout=success"
    checkout_cancel_url: str = "http://localhost:5173/pricing?checkout=cancel"

    # ---- Derived ----
    @computed_field  # type: ignore[prop-decorator]
    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @computed_field  # type: ignore[prop-decorator]
    @property
    def sync_database_url(self) -> str:
        """Sync SQLAlchemy URL (used by Alembic). psycopg3 driver."""
        if self.database_url:
            return self.database_url
        return (
            f"postgresql+psycopg://{self.postgres_user}:{self.postgres_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    @computed_field  # type: ignore[prop-decorator]
    @property
    def async_database_url(self) -> str:
        """Async SQLAlchemy URL (used by the app runtime)."""
        url = self.sync_database_url
        # psycopg3 supports async with the same +psycopg scheme; sqlite needs aiosqlite.
        if url.startswith("sqlite"):
            return url.replace("sqlite://", "sqlite+aiosqlite://", 1)
        return url

    @computed_field  # type: ignore[prop-decorator]
    @property
    def plan_price_ids(self) -> dict[str, str]:
        return {
            "monthly": self.stripe_price_monthly,
            "quarterly": self.stripe_price_quarterly,
            "yearly": self.stripe_price_yearly,
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
