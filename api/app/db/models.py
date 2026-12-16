from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nickname: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    password_hash: Mapped[str | None] = mapped_column(String(256), nullable=True)
    role: Mapped[str] = mapped_column(String(24), default="child_senior")
    # child_junior | child_senior | parent | moderator | senior_moderator | curator | admin
    parent_nick: Mapped[str | None] = mapped_column(String(40), nullable=True)
    parent_link_code: Mapped[str | None] = mapped_column(String(16), nullable=True)
    parent_pin: Mapped[str] = mapped_column(String(12), default="1234")
    coins: Mapped[int] = mapped_column(Integer, default=350)
    daily_ai_used: Mapped[int] = mapped_column(Integer, default=0)
    daily_ai_limit: Mapped[int] = mapped_column(Integer, default=20)
    daily_token_used: Mapped[int] = mapped_column(Integer, default=0)
    daily_token_limit: Mapped[int] = mapped_column(Integer, default=25000)
    subscription_tier: Mapped[str] = mapped_column(String(24), default="free")
    # free | plus | pro
    subscription_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    uploads_allowed: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Game(Base):
    __tablename__ = "games"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    author_nick: Mapped[str] = mapped_column(String(40), index=True)
    template: Mapped[str] = mapped_column(String(16), index=True)
    theme: Mapped[str] = mapped_column(String(16))
    current_version_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    plays: Mapped[int] = mapped_column(Integer, default=0)
    completions: Mapped[int] = mapped_column(Integer, default=0)
    likes: Mapped[int] = mapped_column(Integer, default=0)
    rating: Mapped[int] = mapped_column(Integer, default=85)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    versions: Mapped[list["GameVersion"]] = relationship(
        back_populates="game", cascade="all, delete-orphan"
    )


class GameVersion(Base):
    __tablename__ = "game_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    game_id: Mapped[str] = mapped_column(ForeignKey("games.id"), index=True)
    version_number: Mapped[int] = mapped_column(Integer, default=1)
    parent_version_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    remixed_from_game_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    manifest_json: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(24), default="draft")
    # draft | candidate | published | hidden
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    game: Mapped[Game] = relationship(back_populates="versions")


class Asset(Base):
    __tablename__ = "assets"

    hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    kind: Mapped[str] = mapped_column(String(24), default="sprite")
    source: Mapped[str] = mapped_column(String(24), default="uploaded")
    uploader_nick: Mapped[str] = mapped_column(String(40))
    prompt: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="pending_review")
    # pending_review | approved | rejected
    fallback_hash: Mapped[str] = mapped_column(String(64), default="library_default")
    moderation_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    mime_type: Mapped[str] = mapped_column(String(40), default="image/png")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class ModerationLog(Base):
    __tablename__ = "moderation_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target_type: Mapped[str] = mapped_column(String(24))  # input | game | asset | report
    target_id: Mapped[str] = mapped_column(String(64))
    verdict: Mapped[str] = mapped_column(String(24))  # ok | review | block | approved | rejected
    reason: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class BannedWord(Base):
    __tablename__ = "banned_words"

    word: Mapped[str] = mapped_column(String(64), primary_key=True)
    added_by: Mapped[str] = mapped_column(String(40), default="senior_mod")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class CuratedCollection(Base):
    __tablename__ = "curated_collections"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    title: Mapped[str] = mapped_column(String(80))
    theme: Mapped[str] = mapped_column(String(24), default="space")
    description: Mapped[str] = mapped_column(String(180))
    game_ids_json: Mapped[str] = mapped_column(Text, default="[]")
    curator_nick: Mapped[str] = mapped_column(String(40), default="curator_demo")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class AssistantChatMessage(Base):
    __tablename__ = "assistant_chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_nick: Mapped[str] = mapped_column(String(40), index=True)
    mode: Mapped[str] = mapped_column(String(16), default="create")
    role: Mapped[str] = mapped_column(String(16))  # user | assistant
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class UserAchievement(Base):
    __tablename__ = "user_achievements"
    __table_args__ = (
        UniqueConstraint("user_nick", "game_id", "achievement_id", name="uq_user_game_ach"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_nick: Mapped[str] = mapped_column(String(40), index=True)
    game_id: Mapped[str] = mapped_column(String(64), index=True)
    game_title: Mapped[str] = mapped_column(String(80), default="")
    achievement_id: Mapped[str] = mapped_column(String(48))
    title: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(String(180), default="")
    reward_coins: Mapped[int] = mapped_column(Integer, default=15)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
