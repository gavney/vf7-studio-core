from __future__ import annotations

from collections import defaultdict, deque
from contextlib import asynccontextmanager
import time
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select

from app.config import get_settings
from app.db.models import BannedWord, CuratedCollection, Game, GameVersion, User
from app.db.session import SessionLocal, init_db
from app.providers.mock import MockLlmProvider
from app.routers.platform import router as platform_router
from app.services.auth import hash_password
from app.storage.files import LocalHashStorage


def seed_demo_data() -> None:
    db = SessionLocal()
    try:
        demo_users = [
            ("kosmokot", "child_senior", 350, "123456"),
            ("masha_09", "child_junior", 180, "123456"),
            ("parent_demo", "parent", 0, "1234"),
            ("mod_demo", "moderator", 0, "123456"),
            ("senior_mod", "senior_moderator", 0, "123456"),
            ("curator_demo", "curator", 0, "123456"),
            ("admin_demo", "admin", 0, "123456"),
        ]
        changed_users = False
        for nick, role, coins, demo_pw in demo_users:
            existing = db.scalar(select(User).where(User.nickname == nick))
            if not existing:
                db.add(
                    User(
                        nickname=nick,
                        role=role,
                        coins=coins,
                        password_hash=hash_password(demo_pw),
                        parent_nick="parent_demo" if role in ("child_junior", "child_senior") else None,
                    )
                )
                changed_users = True
            else:
                if not existing.password_hash:
                    existing.password_hash = hash_password(demo_pw)
                    changed_users = True
                if role in ("child_junior", "child_senior") and not existing.parent_nick:
                    existing.parent_nick = "parent_demo"
                    changed_users = True
                if existing.role != role and nick in (
                    "parent_demo",
                    "mod_demo",
                    "senior_mod",
                    "curator_demo",
                    "admin_demo",
                ):
                    existing.role = role
                    changed_users = True
        if changed_users:
            db.commit()

        if not db.scalars(select(BannedWord)).first():
            for w in ("казино", "ставки", "оружие", "рулетка"):
                db.add(BannedWord(word=w, added_by="system"))
            db.commit()

        if not db.scalars(select(CuratedCollection)).first():
            db.add_all(
                [
                    CuratedCollection(
                        id="col-space-week",
                        title="Космическая неделя",
                        theme="space",
                        description="Подборка паркуров, квестов и кликеров про орбиту и роботов",
                        game_ids_json='["g-starmap","g-clicker-drone"]',
                        curator_nick="curator_demo",
                    ),
                    CuratedCollection(
                        id="col-clickers",
                        title="Кликеры и стройка дня",
                        theme="forest",
                        description="Игры с накоплением ресурсов и улучшениями",
                        game_ids_json='["g-clicker-drone","g-builder-outpost"]',
                        curator_nick="curator_demo",
                    ),
                ]
            )
            db.commit()

        existing_games = db.scalars(select(Game)).all()
        if not existing_games:
            llm = MockLlmProvider()
            samples = [
                ("g-custom-drift", "sber_pro", "custom", "Ночной дрифт боком по трассе с заносом", 1124, 289, 95),
                ("g-custom-tactical", "admin_demo", "custom", "Тактический лазертаг спецагентов на большой карте", 1310, 390, 96),
                ("g-3d-parkour", "lisa_art", "game3d", "Космический 3D паркур с платформами и прыжками", 963, 315, 94),
                ("g-3d-drift", "timur_k", "game3d", "Ночная 3D гонка с дрифтом и нитро", 870, 240, 93),
            ]
            for gid, author, tpl, idea, plays, likes, rating in samples:
                manifest = llm.generate_game(tpl, idea)  # type: ignore[arg-type]
                game = Game(
                    id=gid,
                    author_nick=author,
                    template=tpl,
                    theme=manifest.theme,  # type: ignore[union-attr]
                    plays=plays,
                    likes=likes,
                    rating=rating,
                )
                db.add(game)
                db.flush()
                ver = GameVersion(
                    game_id=game.id,
                    version_number=1,
                    manifest_json=manifest.model_dump_json(by_alias=True),
                    status="published",
                )
                db.add(ver)
                db.flush()
                game.current_version_id = ver.id
            db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    init_db()
    LocalHashStorage(settings.storage_dir)
    seed_demo_data()
    yield


app = FastAPI(
    title="Сбер Игры API",
    version="0.1.0",
    description="Бэкенд детской платформы коротких 2D-игр и ИИ-студии",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    settings = get_settings()
    limit = settings.platform_rate_limit_per_min
    if limit > 0 and request.url.path.startswith("/api/studio/"):
        key = request.client.host if request.client else "local"
        now = time.monotonic()
        bucket = _rate_buckets[key]
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= limit:
            return JSONResponse(
                status_code=429,
                content={"detail": "Слишком много запросов к ИИ-студии, подождите минуту"},
            )
        bucket.append(now)
    return await call_next(request)


app.include_router(platform_router)
