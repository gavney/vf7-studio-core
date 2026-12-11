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
    # Мягкая миграция существующей локальной SQLite БД при добавлении колонки completions
    if eng.dialect.name == "sqlite":
        with eng.begin() as conn:
            cols = {row[1] for row in conn.execute(text("PRAGMA table_info(games)")).fetchall()}
            if cols and "completions" not in cols:
                conn.execute(
                    text("ALTER TABLE games ADD COLUMN completions INTEGER DEFAULT 0")
                )


def get_db():
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()
