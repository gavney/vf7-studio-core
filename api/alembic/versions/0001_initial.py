"""Initial schema for Sber Games

Revision ID: 0001_initial
Create Date: 2026-12-11
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("nickname", sa.String(40), nullable=False, unique=True),
        sa.Column("role", sa.String(24), nullable=False),
        sa.Column("parent_link_code", sa.String(16), nullable=True),
        sa.Column("parent_pin", sa.String(12), nullable=False),
        sa.Column("coins", sa.Integer(), nullable=False, default=350),
        sa.Column("daily_ai_used", sa.Integer(), nullable=False, default=0),
        sa.Column("daily_ai_limit", sa.Integer(), nullable=False, default=5),
        sa.Column("uploads_allowed", sa.Integer(), nullable=False, default=1),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "games",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("author_nick", sa.String(40), nullable=False),
        sa.Column("template", sa.String(16), nullable=False),
        sa.Column("theme", sa.String(16), nullable=False),
        sa.Column("current_version_id", sa.Integer(), nullable=True),
        sa.Column("plays", sa.Integer(), nullable=False, default=0),
        sa.Column("completions", sa.Integer(), nullable=False, default=0),
        sa.Column("likes", sa.Integer(), nullable=False, default=0),
        sa.Column("rating", sa.Integer(), nullable=False, default=85),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "game_versions",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("game_id", sa.String(64), sa.ForeignKey("games.id"), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("parent_version_id", sa.Integer(), nullable=True),
        sa.Column("remixed_from_game_id", sa.String(64), nullable=True),
        sa.Column("manifest_json", sa.Text(), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("game_versions")
    op.drop_table("games")
    op.drop_table("users")
