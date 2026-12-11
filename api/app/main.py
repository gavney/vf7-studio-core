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
from app.storage.files import LocalHashStorage


def seed_demo_data() -> None:
    db = SessionLocal()
    try:
        demo_users = [
            ("kosmokot", "child_senior", 350),
            ("masha_09", "child_junior", 180),
            ("parent_demo", "parent", 0),
            ("mod_demo", "moderator", 0),
            ("senior_mod", "senior_moderator", 0),
            ("curator_demo", "curator", 0),
            ("admin_demo", "admin", 0),
        ]
        changed_users = False
        for nick, role, coins in demo_users:
            existing = db.scalar(select(User).where(User.nickname == nick))
            if not existing:
                db.add(User(nickname=nick, role=role, coins=coins))
                changed_users = True
            elif existing.role != role and nick in (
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
                        game_ids_json='["g-crater","g-starmap","g-clicker-drone"]',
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
                ("g-crater", "kirill.dev", "obby", "Паркур над кратером Гейла", 1482, 342, 92),
                ("g-starmap", "lisa_art", "quest", "Потерянная звёздная карта в космосе", 1124, 289, 89),
                ("g-greenhouse", "masha_09", "merge", "Синтез образцов в оранжерее", 963, 315, 94),
                ("g-clicker-drone", "timur_k", "clicker", "Зарядка орбитальных дронов", 1310, 390, 95),
                ("g-runner-rails", "egor_rostov", "runner", "Сбор батарей на монорельсе", 870, 210, 88),
                ("g-match-pairs", "sonya_11", "match", "Сортировка модулей связи", 640, 175, 90),
                ("g-dressup-orbit", "anya.m", "dressup", "Экипировка команды на вылет", 520, 148, 86),
                ("g-builder-outpost", "nikita.b", "builder", "Аванпост на границе леса", 790, 232, 91),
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
