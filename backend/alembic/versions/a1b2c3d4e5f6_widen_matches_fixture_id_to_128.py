"""widen matches.fixture_id to 128

The real S3 feed keys a fixture by a `match_id` slug (league:date:home:away) that can
exceed the original 64-char limit (observed up to ~80). Widen the column so Postgres
accepts the real natural key. SQLite ignores VARCHAR length, so this is a no-op there,
but the migration keeps both backends in step.

Revision ID: a1b2c3d4e5f6
Revises: 700f9ec25593
Create Date: 2026-12-17
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, None] = "700f9ec25593"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("matches", schema=None) as batch_op:
        batch_op.alter_column(
            "fixture_id",
            existing_type=sa.String(length=64),
            type_=sa.String(length=128),
            existing_nullable=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("matches", schema=None) as batch_op:
        batch_op.alter_column(
            "fixture_id",
            existing_type=sa.String(length=128),
            type_=sa.String(length=64),
            existing_nullable=False,
        )
