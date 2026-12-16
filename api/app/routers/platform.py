from __future__ import annotations

from datetime import timedelta
import json
import re
import uuid
from typing import Literal
from fastapi import APIRouter, Depends, File, Header, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db.models import (
    Asset,
    AssistantChatMessage,
    BannedWord,
    CuratedCollection,
    Game,
    GameVersion,
    ModerationLog,
    User,
    UserAchievement,
    utc_now,
)
from app.db.session import get_db
from app.providers.factory import (
    get_image_provider,
    get_llm_provider,
    get_moderation_provider,
    get_stt_provider,
)
from app.schemas.manifest import GameManifest, GenerationRefusal, TemplateType
from app.services.auth import create_auth_token, decode_auth_token, hash_password, verify_password
from app.services.safety import (
    check_strict_kids_safety,
    get_library_fallback_manifest,
    sanitize_user_input,
    validate_manifest_safety,
    verify_game_reachability,
)
from app.storage.files import LocalHashStorage

router = APIRouter(prefix="/api")
_runtime_overrides: dict[str, float | int] = {}


def get_storage(settings: Settings = Depends(get_settings)) -> LocalHashStorage:
    return LocalHashStorage(settings.storage_dir)


def _matches_dynamic_banned(text: str, banned_words: list[str]) -> bool:
    normalized = (text or "").lower().replace("ё", "е")
    for w in banned_words:
        cw = w.strip().lower().replace("ё", "е")
        if cw and re.search(rf"(?:^|[^а-яa-z0-9]){re.escape(cw)}", normalized):
            return True
    return False


def _extract_token(authorization: str | None, x_auth_token: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip() or None
    if x_auth_token:
        return x_auth_token.strip() or None
    return None


def get_current_user(
    authorization: str | None = Header(default=None),
    x_auth_token: str | None = Header(default=None),
    x_user_nick: str | None = Header(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    token = _extract_token(authorization, x_auth_token)
    token_nick = decode_auth_token(token) if token else None
    raw_nick = (x_user_nick or "").strip().lstrip("@")
    nick = token_nick or (raw_nick if raw_nick and raw_nick.lower() != "guest" else "kosmokot")
    user = db.scalar(select(User).where(User.nickname == nick))
    if not user:
        user = User(
            nickname=nick,
            role="child_senior",
            daily_ai_limit=settings.daily_ai_limit,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def require_auth_user(
    authorization: str | None = Header(default=None),
    x_auth_token: str | None = Header(default=None),
    x_user_nick: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    """Строгая проверка авторизации для генерации, редактирования, публикации и управления."""
    token = _extract_token(authorization, x_auth_token)
    if token:
        token_nick = decode_auth_token(token)
        if not token_nick:
            raise HTTPException(status_code=401, detail="Сессия истекла или недействительна. Войдите снова.")
        user = db.scalar(select(User).where(User.nickname == token_nick))
        if not user:
            raise HTTPException(status_code=401, detail="Аккаунт не найден. Войдите в систему.")
        return user

    raw_nick = (x_user_nick or "").strip().lstrip("@")
    if not raw_nick or raw_nick.lower() == "guest":
        raise HTTPException(
            status_code=401,
            detail="Доступ только для авторизованных пользователей. Войдите или зарегистрируйтесь.",
        )
    user = db.scalar(select(User).where(User.nickname == raw_nick))
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Пользователь не найден. Выполните вход по логину и паролю.",
        )
    return user


# ---------------- SCHEMAS ----------------
_NICK_RE = re.compile(r"^[a-zA-Z0-9_а-яА-ЯёЁ-]+$")


class LoginRequest(BaseModel):
    nickname: str = Field(min_length=2, max_length=32)
    password: str | None = Field(default=None, min_length=4, max_length=64)
    role: Literal[
        "child_junior",
        "child_senior",
        "parent",
        "moderator",
        "senior_moderator",
        "curator",
        "admin",
    ] = "child_senior"
    pin: str | None = None


class RegisterRequest(BaseModel):
    nickname: str = Field(min_length=2, max_length=32)
    password: str = Field(min_length=4, max_length=64)
    role: Literal[
        "child_junior",
        "child_senior",
        "parent",
        "moderator",
        "senior_moderator",
        "curator",
        "admin",
    ] = "child_senior"
    pin: str | None = None
    # Подтверждение родителя (обязательно для child_junior / child_senior)
    parent_nickname: str | None = None
    parent_password: str | None = None
    # Либо одновременное создание нового аккаунта родителя вместе с ребёнком
    new_parent_nickname: str | None = None
    new_parent_password: str | None = None
    new_parent_pin: str | None = None


class ParentRegisterChildRequest(BaseModel):
    child_nickname: str = Field(min_length=2, max_length=32)
    child_password: str = Field(min_length=4, max_length=64)
    child_role: Literal["child_junior", "child_senior"] = "child_junior"
    daily_ai_limit: int = Field(default=10, ge=1, le=20)
    uploads_allowed: bool = True


class GenerateRequest(BaseModel):
    template: TemplateType = "quest"
    idea: str = Field(min_length=2, max_length=280)


class PublishGameRequest(BaseModel):
    manifest: GameManifest
    parent_pin: str | None = None
    remixed_from_game_id: str | None = None


class EditGameRequest(BaseModel):
    manifest: GameManifest
    parent_pin: str | None = None


class ModerationDecisionRequest(BaseModel):
    target_type: Literal["asset", "game"]
    target_id: str
    decision: Literal["approved", "rejected"]
    reason: str = Field(default="Проверено модератором", max_length=160)


class ParentLimitRequest(BaseModel):
    child_nick: str
    daily_ai_limit: int = Field(ge=1, le=20)
    uploads_allowed: bool = True


# ---------------- HEALTH & SCHEMA ----------------
@router.get("/health")
def health(settings: Settings = Depends(get_settings)):
    return {
        "status": "ok",
        "providers": {
            "llm": settings.provider_llm,
            "image": settings.provider_image,
            "stt": settings.provider_stt,
            "tts": settings.provider_tts,
            "moderation": settings.provider_moderation,
        },
    }


@router.get("/schema")
def manifest_schema():
    return GameManifest.model_json_schema()


@router.get("/assets/catalog")
def get_searchable_assets_catalog(
    q: str = "",
    kind: str = "",
    limit: int = 80,
):
    from app.providers.sber import load_assets_catalog
    from app.providers.world3d_builder import load_3d_assets_catalog
    from app.services.asset_vectors import vector_search

    if kind == "model3d":
        items = load_3d_assets_catalog()
    else:
        items = load_assets_catalog()
        if kind:
            items = [a for a in items if a.get("kind") == kind]
    query = q.strip()
    if query:
        scope = "3d" if kind == "model3d" else "2d"
        by_id = {str(a.get("id")): a for a in items}
        ranked = vector_search(query, scope=scope, limit=2000)
        items = [by_id[str(r["id"])] for r in ranked if str(r["id"]) in by_id]
    return {"total": len(items), "assets": items[: max(1, min(limit, 3000))]}


@router.get("/assets/search")
def vector_search_assets_endpoint(
    q: str = "",
    scope: Literal["all", "2d", "3d"] = "all",
    role: str = "",
    limit: int = 40,
):
    from app.services.asset_vectors import vector_search

    results = vector_search(
        q,
        scope=scope,
        limit=max(1, min(limit, 200)),
        role_filter=(role.strip() or None),
    )
    return {"query": q, "scope": scope, "count": len(results), "results": results}


# ---------------- AUTH (логин + пароль, без ПДн) ----------------
def _get_default_token_limit(settings: Settings) -> int:
    return int(_runtime_overrides.get("default_daily_token_limit", settings.default_daily_token_limit))


def _get_max_tokens_per_request(settings: Settings) -> int:
    return int(_runtime_overrides.get("max_tokens_per_request", settings.max_tokens_per_request))


def _enforce_user_token_quota(user: User) -> None:
    if user.daily_token_limit <= 0 or user.daily_token_used >= user.daily_token_limit:
        raise HTTPException(
            status_code=429,
            detail=f"Превышен дневной лимит токенов (@{user.nickname}: {user.daily_token_used}/{user.daily_token_limit}). Обратитесь к администратору.",
        )


def _estimate_spent_tokens(input_text: str, output_text: str, max_cap: int, base_cost: int = 350) -> int:
    est = base_cost + (len(input_text) + len(output_text)) // 3
    return max(120, min(max_cap, est))


def _serialize_auth_user(user: User, include_token: bool = False) -> dict:
    payload = {
        "nickname": user.nickname,
        "role": user.role,
        "coins": user.coins,
        "daily_ai_used": user.daily_ai_used,
        "daily_ai_limit": user.daily_ai_limit,
        "daily_token_used": user.daily_token_used,
        "daily_token_limit": user.daily_token_limit,
        "subscription_tier": user.subscription_tier,
        "subscription_expires_at": (
            user.subscription_expires_at.isoformat() if user.subscription_expires_at else None
        ),
        "uploads_allowed": bool(user.uploads_allowed),
        "parent_link_code": user.parent_link_code,
        "parent_nick": user.parent_nick,
    }
    if include_token:
        payload["token"] = create_auth_token(user.nickname, user.role)
    return payload


def _validate_new_nickname(raw_nick: str) -> str:
    nick = raw_nick.strip().lstrip("@")
    if len(nick) < 2 or len(nick) > 32:
        raise HTTPException(
            status_code=400,
            detail="Логин должен содержать от 2 до 32 символов.",
        )
    if not _NICK_RE.match(nick):
        raise HTTPException(
            status_code=400,
            detail="Логин должен содержать только буквы, цифры, «_» или «-».",
        )
    ok_safe, reasons = check_strict_kids_safety(nick)
    if not ok_safe:
        raise HTTPException(
            status_code=400,
            detail="; ".join(reasons) or "Недопустимый логин для детской платформы.",
        )
    return nick


@router.post("/auth/register")
def register_account(
    body: RegisterRequest,
    authorization: str | None = Header(default=None),
    x_auth_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    nick = _validate_new_nickname(body.nickname)
    if body.role == "parent" and body.pin and len(body.pin.strip()) < 4:
        raise HTTPException(status_code=400, detail="PIN родителя должен быть не короче 4 символов.")
    existing = db.scalar(select(User).where(User.nickname == nick))
    if existing:
        raise HTTPException(
            status_code=409,
            detail="Аккаунт с таким логином уже существует. Войдите по паролю.",
        )

    resolved_parent_nick: str | None = None
    resolved_parent_pin: str = body.pin or "1234"
    created_parent: User | None = None

    if body.role in ("child_junior", "child_senior"):
        # 1) Проверяем, авторизован ли сам родитель по Bearer-токену
        tok = _extract_token(authorization, x_auth_token)
        tok_nick = decode_auth_token(tok) if tok else None
        if tok_nick:
            auth_parent = db.scalar(select(User).where(User.nickname == tok_nick))
            if auth_parent and auth_parent.role in ("parent", "admin"):
                resolved_parent_nick = auth_parent.nickname
                resolved_parent_pin = auth_parent.parent_pin

        # 2) Либо переданы логин + пароль существующего родителя
        if not resolved_parent_nick and body.parent_nickname:
            p_nick = body.parent_nickname.strip().lstrip("@")
            parent_user = db.scalar(select(User).where(User.nickname == p_nick))
            if not parent_user or parent_user.role not in ("parent", "admin"):
                raise HTTPException(
                    status_code=403,
                    detail="Аккаунт родителя не найден. Ребёнка можно зарегистрировать только через родителя.",
                )
            if not body.parent_password or not verify_password(body.parent_password, parent_user.password_hash):
                raise HTTPException(
                    status_code=403,
                    detail="Неверный пароль родителя для регистрации ребёнка.",
                )
            resolved_parent_nick = parent_user.nickname
            resolved_parent_pin = parent_user.parent_pin

        # 3) Либо создаём нового родителя и ребёнка одновременно
        if not resolved_parent_nick and body.new_parent_nickname:
            if not body.new_parent_password or len(body.new_parent_password) < 4:
                raise HTTPException(
                    status_code=400,
                    detail="Пароль родителя должен содержать минимум 4 символа.",
                )
            p_nick = _validate_new_nickname(body.new_parent_nickname)
            if p_nick.lower() == nick.lower():
                raise HTTPException(
                    status_code=400,
                    detail="Логины родителя и ребёнка должны отличаться.",
                )
            if db.scalar(select(User).where(User.nickname == p_nick)):
                raise HTTPException(
                    status_code=409,
                    detail="Такой логин родителя уже существует — войдите в него или подтвердите паролем.",
                )
            p_pin = (body.new_parent_pin or "1234").strip()
            created_parent = User(
                nickname=p_nick,
                password_hash=hash_password(body.new_parent_password),
                role="parent",
                parent_pin=p_pin,
                coins=0,
                daily_ai_limit=settings.daily_ai_limit,
            )
            db.add(created_parent)
            db.flush()
            resolved_parent_nick = created_parent.nickname
            resolved_parent_pin = p_pin

        if not resolved_parent_nick:
            raise HTTPException(
                status_code=403,
                detail="Регистрация ребёнка возможна только через аккаунт родителя.",
            )

    user = User(
        nickname=nick,
        password_hash=hash_password(body.password),
        role=body.role,
        parent_nick=resolved_parent_nick,
        parent_pin=resolved_parent_pin,
        coins=200 if body.role in ("child_junior", "child_senior") else 0,
        daily_ai_limit=_get_default_token_limit(settings) and int(_runtime_overrides.get("daily_ai_limit", settings.daily_ai_limit)),
        daily_token_limit=_get_default_token_limit(settings),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    res = _serialize_auth_user(user, include_token=True)
    if created_parent:
        res["created_parent"] = _serialize_auth_user(created_parent, include_token=False)
    return res


@router.post("/auth/login")
def login_by_nickname(
    body: LoginRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    nick = body.nickname.strip().lstrip("@")
    user = db.scalar(select(User).where(User.nickname == nick))
    if not user:
        if body.password is not None:
            raise HTTPException(
                status_code=401,
                detail="Пользователь не найден. Проверьте логин или зарегистрируйтесь.",
            )
        user = User(
            nickname=nick,
            role=body.role,
            parent_pin=body.pin or "1234",
            daily_ai_limit=settings.daily_ai_limit,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif user.password_hash:
        if not body.password or not verify_password(body.password, user.password_hash):
            raise HTTPException(
                status_code=401,
                detail="Неверный логин или пароль.",
            )
    elif body.password:
        # Если у сидированного/старого аккаунта ещё не было пароля, не пускаем без совпадения или при первом задании?
        # Безопаснее не принимать произвольный пароль для чужого существующего аккаунта.
        raise HTTPException(
            status_code=401,
            detail="Для этого аккаунта не задан пароль. Обратитесь к администратору или создайте новый.",
        )
    return _serialize_auth_user(user, include_token=True)


@router.get("/auth/me")
def auth_me(user: User = Depends(require_auth_user)):
    return _serialize_auth_user(user, include_token=False)


# ---------------- STUDIO & AI PIPELINE ----------------
@router.post("/studio/generate")
def studio_generate(
    body: GenerateRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _enforce_user_token_quota(user)
    sanitized = sanitize_user_input(body.idea)
    if sanitized.had_pii:
        db.add(
            ModerationLog(
                target_type="input",
                target_id="anonymous",
                verdict="block",
                reason=f"удалены ПДн: {', '.join(sanitized.reasons)}",
            )
        )
        db.commit()

    mod = get_moderation_provider(settings)
    mod_verdict = mod.check_text(sanitized.cleaned_text)
    dynamic_banned = [w.word.lower() for w in db.scalars(select(BannedWord)).all()]
    hit_dynamic = _matches_dynamic_banned(sanitized.cleaned_text, dynamic_banned)
    if mod_verdict.verdict == "block" or hit_dynamic:
        db.add(
            ModerationLog(
                target_type="input",
                target_id="anonymous",
                verdict="block",
                reason="; ".join(mod_verdict.reasons) or "слово из стоп-листа",
            )
        )
        db.commit()
        return GenerationRefusal(
            status="refused",
            message="Запрос содержит контакты или запрещённую для детей тему. Попробуй другую идею.",
            safe_themes=[
                "Космический паркур с чекпоинтами",
                "Поиск звёздной карты в руинах",
                "Слияние кристаллов в оранжерее",
            ],
        ).model_dump()

    effective_settings = Settings(
        database_url=settings.database_url,
        storage_dir=settings.storage_dir,
        provider_llm=settings.provider_llm,
        provider_image=settings.provider_image,
        provider_stt=settings.provider_stt,
        provider_tts=settings.provider_tts,
        provider_moderation=settings.provider_moderation,
        mock_failure_rate=_runtime_overrides.get(
            "mock_failure_rate", settings.mock_failure_rate
        ),
        daily_ai_limit=_runtime_overrides.get(
            "daily_ai_limit", settings.daily_ai_limit
        ),
        sber_gigachat_credentials=settings.sber_gigachat_credentials,
        sber_gigachat_client_id=settings.sber_gigachat_client_id,
        sber_gigachat_scope=settings.sber_gigachat_scope,
        sber_speech_key=settings.sber_speech_key,
    )
    llm = get_llm_provider(effective_settings)
    fallback_used = False
    result: GameManifest | GenerationRefusal | None = None

    # Повтор при сбое; для GigaChat ошибку возвращаем честно без подмены на шаблон
    last_error: str = ""
    for _attempt in range(2):
        try:
            result = llm.generate_game(body.template, sanitized.cleaned_text)
            break
        except Exception as exc:
            last_error = str(exc)
            result = None

    if result is None:
        if settings.provider_llm in ("sber", "gigachat"):
            raise HTTPException(
                status_code=503,
                detail=f"Нейросеть не ответила или не смогла собрать игру: {last_error[:240]}",
            )
        fallback_used = True
        result = get_library_fallback_manifest(
            body.template, title=sanitized.cleaned_text[:40] or "Космическая заготовка"
        )

    if isinstance(result, GenerationRefusal):
        return result.model_dump()

    safe_out, safe_out_reason = validate_manifest_safety(result, extra_banned=dynamic_banned)
    if not safe_out:
        db.add(
            ModerationLog(
                target_type="game",
                target_id="generated_draft",
                verdict="block",
                reason=safe_out_reason,
            )
        )
        db.commit()
        return GenerationRefusal(
            status="refused",
            message="Сгенерированная игра не прошла детскую проверку безопасности. Попробуй другую добрую тему!",
            safe_themes=[
                "Космический паркур с чекпоинтами",
                "Весёлые гонки на суперкарах",
                "Сортировка кристаллов в волшебном саду",
            ],
        ).model_dump()

    serialized_manifest = result.model_dump(by_alias=True)
    spent_tokens = _estimate_spent_tokens(
        sanitized.cleaned_text,
        json.dumps(serialized_manifest, ensure_ascii=False),
        _get_max_tokens_per_request(settings),
        base_cost=800,
    )
    user.daily_ai_used += 1
    user.daily_token_used += spent_tokens
    db.commit()

    reachable, reach_msg = verify_game_reachability(result)
    return {
        "status": "ok",
        "fallback_used": fallback_used,
        "pii_stripped": sanitized.had_pii,
        "reachable": reachable,
        "reachability_message": reach_msg,
        "manifest": serialized_manifest,
        "daily_ai_left": max(0, user.daily_ai_limit - user.daily_ai_used),
        "daily_token_used": user.daily_token_used,
        "daily_token_limit": user.daily_token_limit,
        "spent_tokens": spent_tokens,
    }


class EditCustomRequest(BaseModel):
    manifest: GameManifest
    instruction: str = Field(min_length=2, max_length=600)


@router.post("/studio/edit-custom")
def studio_edit_custom_game(
    body: EditCustomRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _enforce_user_token_quota(user)
    sanitized = sanitize_user_input(body.instruction)
    dynamic_banned = [w.word.lower() for w in db.scalars(select(BannedWord)).all()]
    mod = get_moderation_provider(settings)
    if (
        mod.check_text(sanitized.cleaned_text).verdict == "block"
        or _matches_dynamic_banned(sanitized.cleaned_text, dynamic_banned)
    ):
        return {
            "status": "refused",
            "message": "Давай добавим в игру только безопасные детали и механики.",
        }

    llm = get_llm_provider(settings)
    edit_fn = getattr(llm, "edit_custom_game", None)
    try:
        if callable(edit_fn):
            updated = edit_fn(body.manifest, sanitized.cleaned_text)
        else:
            from app.providers.mock import MockLlmProvider
            updated = MockLlmProvider().edit_custom_game(body.manifest, sanitized.cleaned_text)
    except Exception:
        from app.providers.mock import MockLlmProvider
        updated = MockLlmProvider().edit_custom_game(body.manifest, sanitized.cleaned_text)

    safe_out, safe_out_reason = validate_manifest_safety(updated, extra_banned=dynamic_banned)
    if not safe_out:
        return {
            "status": "refused",
            "message": f"Правка не прошла детскую проверку безопасности: {safe_out_reason}",
        }

    reachable, reach_msg = verify_game_reachability(updated)
    if not reachable:
        raise HTTPException(status_code=400, detail=reach_msg)
    out_manifest = updated.model_dump(by_alias=True)
    user.daily_token_used += _estimate_spent_tokens(
        sanitized.cleaned_text,
        json.dumps(out_manifest, ensure_ascii=False),
        _get_max_tokens_per_request(settings),
        base_cost=450,
    )
    db.commit()
    return {
        "status": "ok",
        "manifest": out_manifest,
        "reachability_message": reach_msg,
    }


@router.post("/studio/voice-mock")
def studio_voice_to_text(
    settings: Settings = Depends(get_settings),
):
    stt = get_stt_provider(settings)
    try:
        text = stt.recognize(b"")
    except Exception:
        text = "Космический паркур с чекпоинтами"
    return {"text": text, "audio_saved": False}


class CallAssistantMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=600)


class CallAssistantRequest(BaseModel):
    mode: Literal["create", "pick", "edit"] = "create"
    messages: list[CallAssistantMessage] = Field(min_length=1, max_length=12)
    catalog_summary: list[dict[str, str]] = Field(default_factory=list, max_length=40)


@router.get("/studio/assistant/history")
def get_assistant_history(
    mode: Literal["create", "pick", "edit"] | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(AssistantChatMessage).where(
        AssistantChatMessage.user_nick == user.nickname
    )
    if mode:
        stmt = stmt.where(AssistantChatMessage.mode == mode)
    rows = db.scalars(stmt.order_by(AssistantChatMessage.id.asc()).limit(60)).all()
    return {
        "messages": [
            {
                "id": r.id,
                "mode": r.mode,
                "role": r.role,
                "content": r.content,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.delete("/studio/assistant/history")
def clear_assistant_history(
    mode: Literal["create", "pick", "edit"] | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(AssistantChatMessage).where(
        AssistantChatMessage.user_nick == user.nickname
    )
    if mode:
        stmt = stmt.where(AssistantChatMessage.mode == mode)
    for row in db.scalars(stmt).all():
        db.delete(row)
    db.commit()
    return {"cleared": True}


@router.post("/studio/assistant")
def studio_call_assistant(
    body: CallAssistantRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    _enforce_user_token_quota(user)
    all_user_text = " ".join(
        sanitize_user_input(m.content).cleaned_text
        for m in body.messages
        if m.role == "user"
    )
    last_text = body.messages[-1].content
    sanitized = sanitize_user_input(last_text)
    dynamic_banned = [w.word.lower() for w in db.scalars(select(BannedWord)).all()]
    mod = get_moderation_provider(settings)
    if (
        mod.check_text(all_user_text).verdict == "block"
        or _matches_dynamic_banned(all_user_text, dynamic_banned)
    ):
        return {
            "reply": "Эту тему нельзя использовать в детских играх. Давай придумаем добрую игру — например, космические гонки, ферму или квест с роботами!",
            "ready_to_build": False,
            "template_hint": "custom",
            "recommended_ids": [],
            "quick_replies": [],
            "provider": "safety",
        }

    def _save_pair(payload: dict) -> dict:
        db.add(
            AssistantChatMessage(
                user_nick=user.nickname,
                mode=body.mode,
                role="user",
                content=sanitized.cleaned_text,
            )
        )
        db.add(
            AssistantChatMessage(
                user_nick=user.nickname,
                mode=body.mode,
                role="assistant",
                content=str(payload.get("reply", "")),
            )
        )
        user.daily_token_used += _estimate_spent_tokens(
            sanitized.cleaned_text,
            str(payload.get("reply", "")),
            _get_max_tokens_per_request(settings),
            base_cost=180,
        )
        db.commit()
        return payload

    llm = get_llm_provider(settings)
    assist_fn = getattr(llm, "assist_call", None)
    if callable(assist_fn):
        try:
            clean_msgs = [
                {
                    "role": m.role,
                    "content": sanitize_user_input(m.content).cleaned_text,
                }
                for m in body.messages
            ]
            return _save_pair(assist_fn(body.mode, clean_msgs, body.catalog_summary))
        except Exception as exc:
            if settings.provider_llm in ("sber", "gigachat"):
                raise HTTPException(
                    status_code=503,
                    detail=f"Ассистент GigaChat временно недоступен: {str(exc)[:220]}",
                )

    if settings.provider_llm in ("sber", "gigachat"):
        raise HTTPException(status_code=503, detail="Ассистент GigaChat не подключён.")

    user_turns = sum(1 for m in body.messages if m.role == "user")
    from app.providers.world3d_builder import is_3d_idea
    all_user_txt = " ".join(m.content for m in body.messages if m.role == "user")
    hint_tpl = "game3d" if is_3d_idea(all_user_txt) else "custom"
    if body.mode == "edit":
        return _save_pair(
            {
                "reply": f"Принял правку: «{sanitized.cleaned_text[:60]}»! Обновляю твою игру.",
                "ready_to_build": True,
                "template_hint": hint_tpl,
                "recommended_ids": [],
                "quick_replies": [],
                "provider": "mock",
            }
        )
    if body.mode == "pick":
        return _save_pair(
            {
                "reply": f"Нашла отличные игры по запросу «{sanitized.cleaned_text[:60]}». Посмотри подборку ниже или уточни жанр!",
                "ready_to_build": False,
                "template_hint": hint_tpl,
                "recommended_ids": [
                    item.get("id", "") for item in body.catalog_summary[:3] if item.get("id")
                ],
                "quick_replies": [],
                "provider": "mock",
            }
        )

    if user_turns <= 1:
        return _save_pair(
            {
                "reply": (
                    f"Супер, сделаем 3D-игру «{sanitized.cleaned_text[:60]}» на Three.js! Какой мир, врагов и вид камеры (от 1-го или 3-го лица) выберем?"
                    if hint_tpl == "game3d"
                    else f"Крутая идея: «{sanitized.cleaned_text[:60]}»! Какую карту (обычную или большую с камерой), сюжетные диалоги и врагов добавим?"
                ),
                "ready_to_build": False,
                "template_hint": hint_tpl,
                "recommended_ids": [],
                "quick_replies": [],
                "provider": "mock",
            }
        )
    if user_turns == 2:
        return _save_pair(
            {
                "reply": (
                    "Отлично! Добавить в 3D-мир босса, золотые кристаллы и особый финишный портал?"
                    if hint_tpl == "game3d"
                    else "Понял! Добавить несколько уровней, ветвление диалогов или босса в финале?"
                ),
                "ready_to_build": False,
                "template_hint": hint_tpl,
                "recommended_ids": [],
                "quick_replies": [],
                "provider": "mock",
            }
        )
    return _save_pair(
        {
            "reply": (
                "Всё понял! Запускаю нейросетевую сборку 3D-мира с моделями и физикой!"
                if hint_tpl == "game3d"
                else "Всё понял! Стартую двухэтапную разработку игры."
            ),
            "ready_to_build": True,
            "template_hint": hint_tpl,
            "recommended_ids": [],
            "quick_replies": [],
            "provider": "mock",
        }
    )


@router.post("/studio/image")
def studio_generate_image(
    prompt: str,
    slot: str = "hero",
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    storage: LocalHashStorage = Depends(get_storage),
):
    sanitized = sanitize_user_input(prompt)
    mod = get_moderation_provider(settings)
    dynamic_banned = [w.word.lower() for w in db.scalars(select(BannedWord)).all()]
    if (
        mod.check_text(sanitized.cleaned_text).verdict == "block"
        or _matches_dynamic_banned(sanitized.cleaned_text, dynamic_banned)
    ):
        raise HTTPException(
            status_code=400,
            detail="Запрос для картинки содержит запрещённую для детей тему",
        )
    img_provider = get_image_provider(settings)
    fallback_used = False
    try:
        raw_png = img_provider.generate(sanitized.cleaned_text, slot)
    except Exception:
        fallback_used = True
        raw_png = storage.get_bytes("library_default") or b""

    content_hash = storage.save_raw_png(raw_png)
    if not db.get(Asset, content_hash):
        db.add(
            Asset(
                hash=content_hash,
                kind=slot,
                source="library" if fallback_used else "generated",
                uploader_nick=user.nickname,
                prompt=sanitized.cleaned_text[:160],
                status="approved",
            )
        )
        db.commit()
    return {"hash": content_hash, "fallback_used": fallback_used}


# ---------------- GAMES & VERSIONS ----------------
def _resolve_manifest_assets_for_viewer(
    manifest_dict: dict, viewer_nick: str, db: Session
) -> dict:
    assets = manifest_dict.get("assets") or {}
    if not assets:
        return manifest_dict
    patched = dict(manifest_dict)
    patched_assets = {}
    for key, ref in assets.items():
        asset_hash = ref.get("hash")
        asset = db.get(Asset, asset_hash) if asset_hash else None
        if asset and asset.status != "approved" and asset.uploader_nick != viewer_nick:
            patched_assets[key] = {
                **ref,
                "hash": asset.fallback_hash,
                "status": "approved",
                "replaced_from_pending": True,
            }
        else:
            patched_assets[key] = ref
    patched["assets"] = patched_assets
    return patched


@router.get("/games")
def list_games(
    x_user_nick: str = Header(default="kosmokot"),
    db: Session = Depends(get_db),
):
    viewer = x_user_nick.strip().lstrip("@") or "kosmokot"
    games = db.scalars(select(Game).order_by(Game.created_at.desc(), Game.likes.desc())).all()
    out = []
    for g in games:
        ver = (
            db.get(GameVersion, g.current_version_id)
            if g.current_version_id
            else None
        )
        if not ver or ver.status != "published":
            continue
        manifest_dict = _resolve_manifest_assets_for_viewer(
            json.loads(ver.manifest_json), viewer, db
        )
        out.append(
            {
                "id": g.id,
                "author_nick": g.author_nick,
                "template": g.template,
                "theme": g.theme,
                "version": f"v{ver.version_number}",
                "version_number": ver.version_number,
                "plays": g.plays,
                "likes": g.likes,
                "rating": g.rating,
                "status": ver.status,
                "manifest": manifest_dict,
            }
        )
    return out


@router.post("/games")
def publish_game(
    body: PublishGameRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    manifest = body.manifest
    # Проверка на ПДн и запрещённые темы перед публикацией
    dynamic_banned = [w.word.lower() for w in db.scalars(select(BannedWord)).all()]
    mod = get_moderation_provider(settings)
    text_to_check = manifest.title
    if manifest.quest:
        text_to_check += " " + " ".join(n.dialog for n in manifest.quest.nodes.values())
    verdict = mod.check_text(text_to_check)
    safe_manifest, safe_manifest_reason = validate_manifest_safety(
        manifest, extra_banned=dynamic_banned
    )
    if verdict.verdict == "block" or not safe_manifest:
        reason_str = "; ".join(verdict.reasons) if verdict.verdict == "block" else safe_manifest_reason
        db.add(
            ModerationLog(
                target_type="game",
                target_id="draft",
                verdict="block",
                reason=reason_str,
            )
        )
        db.commit()
        raise HTTPException(
            status_code=400,
            detail=f"Публикация отклонена: {reason_str}",
        )

    reachable, reach_msg = verify_game_reachability(manifest)
    if not reachable:
        raise HTTPException(status_code=400, detail=f"Автотест не пройден: {reach_msg}")

    if user.role == "child_junior" and body.parent_pin != user.parent_pin:
        raise HTTPException(
            status_code=403,
            detail="Для публикации младшего ребёнка требуется подтверждение родителя (PIN)",
        )

    game_id = f"g-{uuid.uuid4().hex[:8]}"
    game = Game(
        id=game_id,
        author_nick=user.nickname,
        template=manifest.template,
        theme=manifest.theme,
        plays=1,
        likes=1,
        rating=90,
    )
    db.add(game)
    db.flush()

    ver = GameVersion(
        game_id=game.id,
        version_number=1,
        remixed_from_game_id=body.remixed_from_game_id,
        manifest_json=manifest.model_dump_json(by_alias=True),
        status="published",
    )
    db.add(ver)
    db.flush()

    game.current_version_id = ver.id
    db.commit()
    return {
        "id": game.id,
        "version": f"v{ver.version_number}",
        "version_id": ver.id,
        "status": ver.status,
        "reachability": reach_msg,
    }


@router.put("/games/{game_id}/edit")
def edit_game(
    game_id: str,
    body: EditGameRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Игра не найдена")
    if game.author_nick != user.nickname and user.role != "admin":
        raise HTTPException(status_code=403, detail="Редактировать может только автор")

    dynamic_banned = [w.word.lower() for w in db.scalars(select(BannedWord)).all()]
    mod = get_moderation_provider(settings)
    safe_manifest, _ = validate_manifest_safety(body.manifest, extra_banned=dynamic_banned)
    if mod.check_text(body.manifest.title).verdict == "block" or not safe_manifest:
        raise HTTPException(status_code=400, detail="Текст не прошёл модерацию")

    reachable, reach_msg = verify_game_reachability(body.manifest)
    if not reachable:
        raise HTTPException(status_code=400, detail=reach_msg)

    prev_ver = db.get(GameVersion, game.current_version_id) if game.current_version_id else None
    next_num = (prev_ver.version_number + 1) if prev_ver else 1

    new_ver = GameVersion(
        game_id=game.id,
        version_number=next_num,
        parent_version_id=prev_ver.id if prev_ver else None,
        manifest_json=body.manifest.model_dump_json(by_alias=True),
        status="published",
    )
    db.add(new_ver)
    db.flush()

    game.current_version_id = new_ver.id
    db.commit()
    return {
        "id": game.id,
        "version": f"v{new_ver.version_number}",
        "version_number": new_ver.version_number,
        "parent_version_id": new_ver.parent_version_id,
        "manifest": json.loads(new_ver.manifest_json),
    }


@router.delete("/games/{game_id}")
def delete_game(
    game_id: str,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Игра не найдена")
    is_staff = user.role in ("admin", "moderator", "senior_moderator")
    if not is_staff and game.author_nick != user.nickname:
        raise HTTPException(
            status_code=403,
            detail="Удалять игру может администратор, модератор или автор",
        )
    game.current_version_id = None
    db.flush()
    db.add(
        ModerationLog(
            target_type="game",
            target_id=game.id,
            verdict="deleted",
            reason=f"Удалено пользователем @{user.nickname} ({user.role})",
        )
    )
    db.delete(game)
    db.commit()
    return {"deleted": True, "game_id": game_id, "by_role": user.role}


@router.post("/games/{game_id}/like")
def like_game(game_id: str, db: Session = Depends(get_db)):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Игра не найдена")
    game.likes += 1
    db.commit()
    return {"id": game.id, "likes": game.likes}


class PlayEventRequest(BaseModel):
    completed: bool = False


@router.post("/games/{game_id}/play")
def record_game_play(
    game_id: str,
    body: PlayEventRequest,
    db: Session = Depends(get_db),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Игра не найдена")
    game.plays += 1
    if body.completed:
        game.completions += 1
    db.commit()
    return {"id": game.id, "plays": game.plays, "completions": game.completions}


@router.get("/games/{game_id}/lineage")
def game_lineage(game_id: str, db: Session = Depends(get_db)):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Игра не найдена")
    current_ver = (
        db.get(GameVersion, game.current_version_id)
        if game.current_version_id
        else None
    )
    remixed_from = None
    if current_ver and current_ver.remixed_from_game_id:
        parent_game = db.get(Game, current_ver.remixed_from_game_id)
        if parent_game and parent_game.current_version_id:
            pver = db.get(GameVersion, parent_game.current_version_id)
            if pver:
                remixed_from = {
                    "id": parent_game.id,
                    "title": json.loads(pver.manifest_json).get("title", parent_game.id),
                    "author_nick": parent_game.author_nick,
                }
    child_vers = db.scalars(
        select(GameVersion).where(GameVersion.remixed_from_game_id == game_id)
    ).all()
    remixes = []
    seen: set[str] = set()
    for cv in child_vers:
        if cv.game_id in seen:
            continue
        seen.add(cv.game_id)
        cg = db.get(Game, cv.game_id)
        if cg:
            remixes.append(
                {
                    "id": cg.id,
                    "title": json.loads(cv.manifest_json).get("title", cg.id),
                    "author_nick": cg.author_nick,
                }
            )
    return {"game_id": game_id, "remixed_from": remixed_from, "remixes": remixes}


@router.get("/games/{game_id}/versions")
def list_game_versions(game_id: str, db: Session = Depends(get_db)):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Игра не найдена")
    versions = db.scalars(
        select(GameVersion)
        .where(GameVersion.game_id == game_id)
        .order_by(GameVersion.version_number.desc())
    ).all()
    return {
        "game_id": game.id,
        "current_version_id": game.current_version_id,
        "versions": [
            {
                "id": v.id,
                "version": f"v{v.version_number}",
                "version_number": v.version_number,
                "parent_version_id": v.parent_version_id,
                "status": v.status,
                "title": json.loads(v.manifest_json).get("title", ""),
            }
            for v in versions
        ],
    }


@router.post("/games/{game_id}/rollback/{version_id}")
def rollback_game_version(
    game_id: str,
    version_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Игра не найдена")
    if game.author_nick != user.nickname and user.role != "admin":
        raise HTTPException(status_code=403, detail="Откат доступен только автору")
    ver = db.get(GameVersion, version_id)
    if not ver or ver.game_id != game_id:
        raise HTTPException(status_code=404, detail="Версия не найдена")
    game.current_version_id = ver.id
    db.commit()
    return {
        "id": game.id,
        "current_version_id": game.current_version_id,
        "version": f"v{ver.version_number}",
        "manifest": json.loads(ver.manifest_json),
    }


class ReportGameRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=120)


@router.post("/games/{game_id}/report")
def report_game(
    game_id: str,
    body: ReportGameRequest,
    db: Session = Depends(get_db),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Игра не найдена")
    db.add(
        ModerationLog(
            target_type="report",
            target_id=game.id,
            verdict="review",
            reason=body.reason,
        )
    )
    db.commit()
    return {"status": "queued", "game_id": game.id}


class ParentLinkRequest(BaseModel):
    child_nick: str = Field(min_length=2, max_length=40)
    link_code: str = Field(min_length=4, max_length=16)


@router.post("/parent/link")
def link_parent_to_child(
    body: ParentLinkRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role not in ("parent", "admin"):
        raise HTTPException(status_code=403, detail="Привязку выполняет аккаунт родителя")
    child = db.scalar(select(User).where(User.nickname == body.child_nick))
    if not child:
        raise HTTPException(status_code=404, detail="Аккаунт ребёнка не найден")
    child.parent_link_code = body.link_code
    db.commit()
    return {"child_nick": child.nickname, "parent_link_code": child.parent_link_code}


# ---------------- ASSETS & MODERATION ----------------
@router.post("/assets/upload")
async def upload_asset(
    file: UploadFile = File(...),
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    storage: LocalHashStorage = Depends(get_storage),
):
    if not user.uploads_allowed:
        raise HTTPException(status_code=403, detail="Родитель запретил загрузку картинок")

    raw_bytes = await file.read()
    mod = get_moderation_provider(settings)
    img_verdict = mod.check_image(raw_bytes)
    if img_verdict.verdict == "block":
        raise HTTPException(status_code=400, detail="; ".join(img_verdict.reasons))

    try:
        content_hash, _ = storage.save_image_strip_exif(raw_bytes)
    except Exception:
        raise HTTPException(status_code=400, detail="Некорректный формат изображения")

    asset = db.get(Asset, content_hash)
    if not asset:
        asset = Asset(
            hash=content_hash,
            kind="sprite",
            source="uploaded",
            uploader_nick=user.nickname,
            status="pending_review",
            fallback_hash="library_default",
        )
        db.add(asset)
        db.commit()

    return {
        "hash": asset.hash,
        "status": asset.status,
        "fallback_hash": asset.fallback_hash,
    }


@router.get("/assets/{content_hash}")
def get_asset(
    content_hash: str,
    x_user_nick: str = Header(default="kosmokot"),
    db: Session = Depends(get_db),
    storage: LocalHashStorage = Depends(get_storage),
):
    viewer = x_user_nick.strip().lstrip("@") or "kosmokot"
    asset = db.get(Asset, content_hash)
    effective_hash = content_hash

    if asset and asset.status != "approved" and asset.uploader_nick != viewer:
        # Пока файл не одобрен, другим игрокам отдаётся замена из библиотеки
        effective_hash = asset.fallback_hash

    data = storage.get_bytes(effective_hash)
    if data is None:
        raise HTTPException(status_code=404, detail="Файл не найден")
    return Response(content=data, media_type="image/png")


def _require_moderator(user: User) -> None:
    if user.role not in ("moderator", "senior_moderator", "admin"):
        raise HTTPException(
            status_code=403,
            detail="Недостаточно прав: требуется роль модератора",
        )


@router.get("/moderation/queue")
def moderation_queue(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_moderator(user)
    pending_assets = db.scalars(
        select(Asset).where(Asset.status == "pending_review")
    ).all()
    recent_reports = db.scalars(
        select(ModerationLog)
        .where(ModerationLog.target_type == "report")
        .order_by(ModerationLog.id.desc())
        .limit(20)
    ).all()
    all_games = db.scalars(select(Game).order_by(Game.created_at.desc()).limit(30)).all()
    game_items = []
    for g in all_games:
        ver = db.get(GameVersion, g.current_version_id) if g.current_version_id else None
        if not ver:
            continue
        title = json.loads(ver.manifest_json).get("title", g.id)
        game_items.append(
            {
                "id": g.id,
                "title": title,
                "template": g.template,
                "status": ver.status,
            }
        )

    # Модератор видит очередь без личных данных автора
    return {
        "assets": [
            {
                "hash": a.hash,
                "kind": a.kind,
                "source": a.source,
                "status": a.status,
            }
            for a in pending_assets
        ],
        "reports": [
            {
                "id": r.id,
                "target_id": r.target_id,
                "reason": r.reason,
                "verdict": r.verdict,
            }
            for r in recent_reports
        ],
        "games": game_items,
    }


@router.post("/moderation/decide")
def moderation_decide(
    body: ModerationDecisionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_moderator(user)
    if body.target_type == "asset":
        asset = db.get(Asset, body.target_id)
        if not asset:
            raise HTTPException(status_code=404, detail="Ассет не найден")
        asset.status = body.decision
        asset.moderation_reason = body.reason
        db.add(
            ModerationLog(
                target_type="asset",
                target_id=asset.hash,
                verdict=body.decision,
                reason=body.reason,
            )
        )
        db.commit()
        return {"hash": asset.hash, "status": asset.status}

    if body.target_type == "game":
        game = db.get(Game, body.target_id)
        if not game or not game.current_version_id:
            raise HTTPException(status_code=404, detail="Игра не найдена")
        ver = db.get(GameVersion, game.current_version_id)
        if not ver:
            raise HTTPException(status_code=404, detail="Версия не найдена")
        ver.status = "published" if body.decision == "approved" else "hidden"
        db.add(
            ModerationLog(
                target_type="game",
                target_id=game.id,
                verdict=body.decision,
                reason=body.reason,
            )
        )
        db.commit()
        return {"game_id": game.id, "status": ver.status}

    raise HTTPException(status_code=400, detail="Неподдерживаемый тип объекта")


class BannedWordRequest(BaseModel):
    word: str = Field(min_length=2, max_length=48)


@router.get("/moderation/banned")
def list_banned_words(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_moderator(user)
    words = db.scalars(select(BannedWord).order_by(BannedWord.word)).all()
    return {"words": [{"word": w.word, "added_by": w.added_by} for w in words]}


@router.post("/moderation/banned")
def add_banned_word(
    body: BannedWordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role not in ("senior_moderator", "admin"):
        raise HTTPException(
            status_code=403,
            detail="Вести стоп-лист может только старший модератор или администратор",
        )
    clean = body.word.strip().lower()
    if not db.get(BannedWord, clean):
        db.add(BannedWord(word=clean, added_by=user.nickname))
        db.commit()
    return {"word": clean}


@router.delete("/moderation/banned/{word}")
def delete_banned_word(
    word: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role not in ("senior_moderator", "admin"):
        raise HTTPException(status_code=403, detail="Недостаточно прав")
    row = db.get(BannedWord, word.strip().lower())
    if row:
        db.delete(row)
        db.commit()
    return {"deleted": word}


class CollectionCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=64)
    theme: str = Field(default="space", max_length=24)
    description: str = Field(min_length=2, max_length=160)
    game_ids: list[str] = Field(default_factory=list)


@router.get("/collections")
def list_collections(db: Session = Depends(get_db)):
    cols = db.scalars(
        select(CuratedCollection).order_by(CuratedCollection.created_at.desc())
    ).all()
    return {
        "collections": [
            {
                "id": c.id,
                "title": c.title,
                "theme": c.theme,
                "description": c.description,
                "game_ids": json.loads(c.game_ids_json),
            }
            for c in cols
        ]
    }


@router.post("/collections")
def create_collection(
    body: CollectionCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role not in ("curator", "admin"):
        raise HTTPException(status_code=403, detail="Подборки создаёт куратор контента")
    col = CuratedCollection(
        id=f"col-{uuid.uuid4().hex[:8]}",
        title=body.title.strip(),
        theme=body.theme,
        description=body.description.strip(),
        game_ids_json=json.dumps(body.game_ids),
        curator_nick=user.nickname,
    )
    db.add(col)
    db.commit()
    return {"id": col.id, "title": col.title}


class AdminSettingsRequest(BaseModel):
    mock_failure_rate: float = Field(ge=0.0, le=1.0)
    daily_ai_limit: int = Field(ge=1, le=200)
    default_daily_token_limit: int | None = Field(default=None, ge=0, le=1_000_000)
    max_tokens_per_request: int | None = Field(default=None, ge=200, le=20_000)
    apply_token_limit_to_all: bool = False


@router.get("/admin/overview")
def admin_overview(
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Доступ только для администратора")
    logs = db.scalars(
        select(ModerationLog).order_by(ModerationLog.id.desc()).limit(25)
    ).all()
    all_games = db.scalars(select(Game)).all()
    all_users = db.scalars(select(User)).all()
    total_plays = sum(g.plays for g in all_games)
    total_completions = sum(g.completions for g in all_games)
    total_tokens_used = sum(u.daily_token_used for u in all_users)
    return {
        "providers": {
            "llm": settings.provider_llm,
            "image": settings.provider_image,
            "stt": settings.provider_stt,
            "tts": settings.provider_tts,
            "moderation": settings.provider_moderation,
        },
        "metrics": {
            "total_games": len(all_games),
            "total_plays": total_plays,
            "total_completions": total_completions,
            "total_tokens_used": total_tokens_used,
            "estimated_cost_per_game_rub": 0.42,
        },
        "mock_failure_rate": float(
            _runtime_overrides.get("mock_failure_rate", settings.mock_failure_rate)
        ),
        "daily_ai_limit": int(
            _runtime_overrides.get("daily_ai_limit", settings.daily_ai_limit)
        ),
        "default_daily_token_limit": _get_default_token_limit(settings),
        "max_tokens_per_request": _get_max_tokens_per_request(settings),
        "logs": [
            {
                "id": l.id,
                "target_type": l.target_type,
                "verdict": l.verdict,
                "reason": l.reason,
            }
            for l in logs
        ],
    }


@router.post("/admin/settings")
def update_admin_settings(
    body: AdminSettingsRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Доступ только для администратора")
    _runtime_overrides["mock_failure_rate"] = body.mock_failure_rate
    _runtime_overrides["daily_ai_limit"] = body.daily_ai_limit
    if body.default_daily_token_limit is not None:
        _runtime_overrides["default_daily_token_limit"] = body.default_daily_token_limit
    if body.max_tokens_per_request is not None:
        _runtime_overrides["max_tokens_per_request"] = body.max_tokens_per_request
    if body.apply_token_limit_to_all and body.default_daily_token_limit is not None:
        for u in db.scalars(select(User)).all():
            u.daily_token_limit = body.default_daily_token_limit
        db.add(
            ModerationLog(
                target_type="system",
                target_id="token_limit_all",
                verdict="updated",
                reason=f"Лимит {body.default_daily_token_limit} токенов/день применён ко всем (@{user.nickname})",
            )
        )
        db.commit()
    return {
        "mock_failure_rate": body.mock_failure_rate,
        "daily_ai_limit": body.daily_ai_limit,
        "default_daily_token_limit": _get_default_token_limit(settings),
        "max_tokens_per_request": _get_max_tokens_per_request(settings),
    }


class AdminUserRoleRequest(BaseModel):
    nickname: str = Field(min_length=2, max_length=32)
    role: Literal[
        "child_junior",
        "child_senior",
        "parent",
        "moderator",
        "senior_moderator",
        "curator",
        "admin",
    ]


class AdminUserLimitsRequest(BaseModel):
    nickname: str = Field(min_length=2, max_length=32)
    daily_token_limit: int = Field(ge=0, le=1_000_000)
    daily_ai_limit: int | None = Field(default=None, ge=1, le=200)
    reset_usage: bool = False


@router.get("/admin/users")
def list_users_for_admin(
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Доступ только для администратора")
    users = db.scalars(select(User).order_by(User.id.asc())).all()
    return {
        "users": [
            {
                "nickname": u.nickname,
                "role": u.role,
                "coins": u.coins,
                "daily_ai_used": u.daily_ai_used,
                "daily_ai_limit": u.daily_ai_limit,
                "daily_token_used": u.daily_token_used,
                "daily_token_limit": u.daily_token_limit,
                "subscription_tier": u.subscription_tier,
                "uploads_allowed": bool(u.uploads_allowed),
            }
            for u in users
        ]
    }


@router.post("/admin/users/role")
def set_user_role_by_admin(
    body: AdminUserRoleRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Доступ только для администратора")
    target = db.scalar(select(User).where(User.nickname == body.nickname.strip().lstrip("@")))
    if not target:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    target.role = body.role
    db.add(
        ModerationLog(
            target_type="user",
            target_id=target.nickname,
            verdict="role_updated",
            reason=f"Роль @{target.nickname} изменена на {body.role} админом @{user.nickname}",
        )
    )
    db.commit()
    return {"nickname": target.nickname, "role": target.role}


@router.post("/admin/users/limits")
def set_user_limits_by_admin(
    body: AdminUserLimitsRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Доступ только для администратора")
    target = db.scalar(select(User).where(User.nickname == body.nickname.strip().lstrip("@")))
    if not target:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    target.daily_token_limit = body.daily_token_limit
    if body.daily_ai_limit is not None:
        target.daily_ai_limit = body.daily_ai_limit
    if body.reset_usage:
        target.daily_token_used = 0
        target.daily_ai_used = 0
    db.add(
        ModerationLog(
            target_type="user",
            target_id=target.nickname,
            verdict="limits_updated",
            reason=(
                f"Токен-лимит @{target.nickname}: {target.daily_token_limit}/день"
                + (" (сброшен расход)" if body.reset_usage else "")
            ),
        )
    )
    db.commit()
    return {
        "nickname": target.nickname,
        "daily_token_used": target.daily_token_used,
        "daily_token_limit": target.daily_token_limit,
        "daily_ai_used": target.daily_ai_used,
        "daily_ai_limit": target.daily_ai_limit,
    }


# ---------------- SUBSCRIPTIONS & SHOP ----------------
SUBSCRIPTION_PLANS: dict[str, dict[str, object]] = {
    "free": {
        "id": "free",
        "title": "Старт",
        "badge": "Базовый",
        "price_rub": 0,
        "price_coins": 0,
        "bonus_coins": 0,
        "daily_token_limit": 25000,
        "daily_ai_limit": 20,
        "features": [
            "25 000 токенов ИИ в день",
            "До 20 генераций игр в сутки",
            "Детский режим и 2D/3D конструктор",
        ],
    },
    "plus": {
        "id": "plus",
        "title": "Сбер Игры Плюс",
        "badge": "×3 токенов",
        "price_rub": 199,
        "price_coins": 150,
        "bonus_coins": 100,
        "daily_token_limit": 75000,
        "daily_ai_limit": 60,
        "features": [
            "75 000 токенов ИИ в день (в 3 раза больше)",
            "До 60 генераций 2D/3D игр в сутки",
            "+100 сберкоинов в подарок при оформлении",
        ],
    },
    "pro": {
        "id": "pro",
        "title": "Создатель Pro",
        "badge": "×8 токенов",
        "price_rub": 399,
        "price_coins": 300,
        "bonus_coins": 250,
        "daily_token_limit": 200000,
        "daily_ai_limit": 150,
        "features": [
            "200 000 токенов ИИ в день (в 8 раз больше)",
            "До 150 генераций 2D/3D игр в сутки",
            "Приоритетные сложные 3D-миры и +250 сберкоинов",
        ],
    },
}


class SubscribeRequest(BaseModel):
    tier: Literal["free", "plus", "pro"]
    payment_method: Literal["demo_card", "coins"] = "demo_card"
    parent_pin: str | None = None


@router.get("/shop/plans")
def list_subscription_plans():
    return {"plans": list(SUBSCRIPTION_PLANS.values())}


@router.post("/shop/subscribe")
def subscribe_plan(
    body: SubscribeRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    plan = SUBSCRIPTION_PLANS[body.tier]
    price_coins = int(plan["price_coins"])
    bonus_coins = int(plan["bonus_coins"])

    if body.tier != "free":
        if body.payment_method == "demo_card":
            if user.role in ("child_junior", "child_senior") and body.parent_pin != user.parent_pin:
                raise HTTPException(
                    status_code=403,
                    detail="Для оплаты подписки с детского аккаунта введите PIN родителя (демо: 1234).",
                )
            user.coins += bonus_coins
        else:
            if user.coins < price_coins:
                raise HTTPException(
                    status_code=400,
                    detail=f"Недостаточно сберкоинов: нужно {price_coins}, сейчас {user.coins}.",
                )
            user.coins -= price_coins

    user.subscription_tier = body.tier
    user.daily_token_limit = int(plan["daily_token_limit"])
    user.daily_ai_limit = int(plan["daily_ai_limit"])
    user.subscription_expires_at = (
        None if body.tier == "free" else utc_now() + timedelta(days=30)
    )
    db.add(
        ModerationLog(
            target_type="subscription",
            target_id=user.nickname,
            verdict=body.tier,
            reason=f"Подписка @{user.nickname}: {plan['title']} ({user.daily_token_limit} ток/день, {body.payment_method})",
        )
    )
    db.commit()
    db.refresh(user)
    return {
        "status": "ok",
        "plan": plan,
        "user": _serialize_auth_user(user, include_token=False),
    }


# ---------------- PARENT DEMO ----------------
@router.get("/parent/children")
def list_parent_children(
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    if user.role not in ("parent", "admin"):
        raise HTTPException(status_code=403, detail="Доступ только для родителя")
    children = db.scalars(
        select(User)
        .where(User.parent_nick == user.nickname)
        .order_by(User.created_at.desc())
    ).all()
    return {
        "parent_nick": user.nickname,
        "children": [
            {
                "nickname": c.nickname,
                "role": c.role,
                "coins": c.coins,
                "daily_ai_used": c.daily_ai_used,
                "daily_ai_limit": c.daily_ai_limit,
                "uploads_allowed": bool(c.uploads_allowed),
            }
            for c in children
        ],
    }


@router.post("/parent/register-child")
def parent_register_child(
    body: ParentRegisterChildRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    if user.role not in ("parent", "admin"):
        raise HTTPException(status_code=403, detail="Регистрировать ребёнка может только аккаунт родителя")
    nick = _validate_new_nickname(body.child_nickname)
    if db.scalar(select(User).where(User.nickname == nick)):
        raise HTTPException(status_code=409, detail="Аккаунт с таким логином уже существует.")
    child = User(
        nickname=nick,
        password_hash=hash_password(body.child_password),
        role=body.child_role,
        parent_nick=user.nickname,
        parent_pin=user.parent_pin,
        coins=200,
        daily_ai_limit=body.daily_ai_limit,
        uploads_allowed=1 if body.uploads_allowed else 0,
    )
    db.add(child)
    db.commit()
    db.refresh(child)
    return _serialize_auth_user(child, include_token=False)


@router.post("/parent/limits")
def update_child_limits(
    body: ParentLimitRequest,
    user: User = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    if user.role not in ("parent", "admin"):
        raise HTTPException(status_code=403, detail="Доступ только для родителя")
    child = db.scalar(select(User).where(User.nickname == body.child_nick))
    if not child:
        raise HTTPException(status_code=404, detail="Аккаунт ребёнка не найден")
    child.daily_ai_limit = body.daily_ai_limit
    child.uploads_allowed = 1 if body.uploads_allowed else 0
    db.commit()
    return {
        "child_nick": child.nickname,
        "daily_ai_limit": child.daily_ai_limit,
        "uploads_allowed": bool(child.uploads_allowed),
    }


# ---------------- PER-ACCOUNT PLACE ACHIEVEMENTS ----------------
class UnlockAchievementRequest(BaseModel):
    game_id: str = Field(min_length=1, max_length=64)
    game_title: str = Field(default="", max_length=80)
    achievement_id: str = Field(min_length=1, max_length=48)
    title: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=180)
    reward_coins: int = Field(default=15, ge=0, le=200)


def _serialize_achievement(row: UserAchievement) -> dict[str, object]:
    return {
        "user_nick": row.user_nick,
        "game_id": row.game_id,
        "game_title": row.game_title,
        "achievement_id": row.achievement_id,
        "title": row.title,
        "description": row.description,
        "reward_coins": row.reward_coins,
        "unlocked_at": row.unlocked_at.isoformat(),
    }


@router.get("/achievements")
def list_user_achievements(
    game_id: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(UserAchievement).where(UserAchievement.user_nick == user.nickname)
    if game_id:
        stmt = stmt.where(UserAchievement.game_id == game_id)
    rows = db.scalars(stmt.order_by(UserAchievement.unlocked_at.desc())).all()
    return {
        "user_nick": user.nickname,
        "coins": user.coins,
        "achievements": [_serialize_achievement(r) for r in rows],
    }


@router.post("/achievements/unlock")
def unlock_user_achievement(
    body: UnlockAchievementRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(UserAchievement).where(
            UserAchievement.user_nick == user.nickname,
            UserAchievement.game_id == body.game_id,
            UserAchievement.achievement_id == body.achievement_id,
        )
    )
    if existing:
        return {
            "newly_unlocked": False,
            "coins": user.coins,
            "achievement": _serialize_achievement(existing),
        }

    row = UserAchievement(
        user_nick=user.nickname,
        game_id=body.game_id,
        game_title=body.game_title,
        achievement_id=body.achievement_id,
        title=body.title,
        description=body.description,
        reward_coins=body.reward_coins,
    )
    db.add(row)
    user.coins += body.reward_coins
    db.commit()
    db.refresh(row)
    db.refresh(user)
    return {
        "newly_unlocked": True,
        "coins": user.coins,
        "achievement": _serialize_achievement(row),
    }
