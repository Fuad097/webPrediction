"""Alembic environment — runs migrations with a SYNC engine.

The target metadata comes from the app's ORM models. The DB URL is resolved in this
order so migrations run in minimal environments too:
  1. `ALEMBIC_DATABASE_URL` env var (explicit override),
  2. `DATABASE_URL` env var,
  3. the app's `settings.sync_database_url` (built from POSTGRES_* parts).
Only step 3 constructs the pydantic settings, so steps 1–2 need no app config at all.
"""
from __future__ import annotations

import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.db import Base
import app.models  # noqa: F401  (imports every model so metadata is complete)


def _resolve_url() -> str:
    url = os.environ.get("ALEMBIC_DATABASE_URL") or os.environ.get("DATABASE_URL")
    if url:
        return url
    from app.core.config import settings  # lazy: only if no env override

    return settings.sync_database_url


DB_URL = _resolve_url()

config = context.config
config.set_main_option("sqlalchemy.url", DB_URL)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _is_sqlite() -> bool:
    return DB_URL.startswith("sqlite")


def run_migrations_offline() -> None:
    context.configure(
        url=DB_URL,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=_is_sqlite(),
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    section = config.get_section(config.config_ini_section, {}) or {}
    section["sqlalchemy.url"] = DB_URL
    connectable = engine_from_config(
        section, prefix="sqlalchemy.", poolclass=pool.NullPool
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=_is_sqlite(),
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
