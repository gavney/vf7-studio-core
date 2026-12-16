from __future__ import annotations

from pathlib import Path
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session

from app.config import get_settings
from app.db.models import Base


def build_engine(database_url: str | None = None):
    url = database_url or get_settings().database_url
    if url.startswith("sqlite:///"):
        db_path = Path(url.replace("sqlite:///", "", 1))
        db_path.parent.mkdir(parents=True, exist_ok=True)
        return create_engine(url, connect_args={"check_same_thread": False})
    return create_engine(url)


engine = build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def init_db(target_engine=None) -> None:
    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    # Мягкая миграция существующей локальной SQLite БД
    if eng.dialect.name == "sqlite":
        with eng.begin() as conn:
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(games)")).fetchall()}
            if cols and "completions" not in cols:
                conn.execute(
                    text("ALTER TABLE games ADD COLUMN completions INTEGER DEFAULT 0")
                )
            user_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()}
            if user_cols and "password_hash" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN password_hash VARCHAR(256)")
                )
            if user_cols and "parent_nick" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN parent_nick VARCHAR(40)")
                )
            if user_cols and "daily_token_used" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN daily_token_used INTEGER DEFAULT 0")
                )
            if user_cols and "daily_token_limit" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN daily_token_limit INTEGER DEFAULT 25000")
                )
            if user_cols and "subscription_tier" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN subscription_tier VARCHAR(24) DEFAULT 'free'")
                )
            if user_cols and "subscription_expires_at" not in user_cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN subscription_expires_at DATETIME")
                )


def get_db():
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()
