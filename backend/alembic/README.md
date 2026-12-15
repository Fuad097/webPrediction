# Alembic migrations

- Config lives in `alembic.ini`; the DB URL and model metadata are injected from
  `app.core.config` / `app.core.db` by `env.py` (no credentials in git).
- Generate a migration after changing models:
  `alembic revision --autogenerate -m "describe change"`
- Apply: `alembic upgrade head` · Roll back one: `alembic downgrade -1`
- SQLite (tests) uses batch mode automatically for ALTERs.
