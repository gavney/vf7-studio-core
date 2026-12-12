from __future__ import annotations

import json
import re
import time
import uuid
from typing import Any

import httpx

from app.config import Settings
from app.providers.base import ModerationVerdict
from app.providers.mock import MockLlmProvider
from app.schemas.manifest import GameManifest, GenerationRefusal, TemplateType
from app.services.safety import sanitize_user_input

GIGACHAT_OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth"
GIGACHAT_CHAT_URL = "https://gigachat.devices.sberbank.ru/api/v1/chat/completions"

KNOWN_SPRITES = [
    ("hero-shooter", "Спецагент с бластером (платформер/шутер)"),
    ("hero-brawler", "Боец ближнего боя (уличный экшен)"),
    ("hero-knight", "Рыцарь со щитом и мечом"),
    ("hero-ship", "Космический истребитель-перехватчик"),
    ("enemy-drone", "Летающий БПЛА/дрон-разведчик"),
    ("enemy-brawler", "Кибер-противник (ближний бой)"),
    ("enemy-turret", "Стационарная защитная турель"),
    ("enemy-slime", "Слайм / монстр"),
    ("enemy-flyer", "Парящий штурмовой дрон"),
    ("enemy-asteroid", "Космический астероид"),
    ("boss-mech", "Главный босс Мех / тяжёлый БПЛА"),
    ("tile-brick", "Кирпичная стена / блок"),
    ("tile-grass", "Трава / платформа"),
    ("tile-crate", "Ящик / препятствие"),
    ("hazard-spike", "Опасные шипы / ловушка"),
    ("item-coin", "Золотая монета / бонус"),
    ("item-medkit", "Аптечка (+HP)"),
    ("item-key", "Ключ доступа"),
    ("item-weapon", "Усилитель оружия"),
    ("obj-door", "Дверь уровня"),
    ("obj-portal", "Портал финиша / перехода на уровень"),
    ("bullet-laser", "Лазерный луч"),
    ("bullet-fire", "Огненный снаряд"),
    ("bullet-enemy", "Вражеский снаряд"),
]

ASSET_CONTEXT_GUIDE = "\n".join(f"- {sid}: {desc}" for sid, desc in KNOWN_SPRITES)

PLACE_SYSTEM_PROMPT = f"""Ты — движок-генератор игровых плейсов для детской платформы Сбер Игры.
Твоя задача: по описанию пользователя собрать полноценный, проходимый игровой проект и вернуть ТОЛЬКО валидный JSON (без markdown-обёрток ```json, без пояснений до или после JSON).

Доступные шаблоны (pole "template"):
- "arcade" (предпочтительно для экшенов, шутеров, приключений, БПЛА, боссов, паркура с врагами)
- "construct" (2D платформер с текстурами: grass, stone, metal, ice, clinic, wood)
- "obby" (паркур по координатам платформ [x, y, width])
- "quest" (текстовый квест с развилками и мини-загадками)
- "clicker" (кликер с улучшениями и целью)
- "runner" (раннер по 3-4 полосам, сбор предметов)
- "builder" (стройка и ферма с ресурсами и зданиями)
- "clinic" (симулятор доброго врача с пациентами и инструментами)
- "dressup" (кастомизация/сборка машины или персонажа по слотам)
- "merge" (слияние элементов по уровням 1..targetLevel)
- "match" (поиск пар карточек)

Оформление тем ("theme"): "space", "forest", "castle", "winter", "robots".
Доступные встроенные спрайты ("sprite") и их контекст для arcade:
{ASSET_CONTEXT_GUIDE}

Правила безопасности (обязательно):
- Никакого насилия, крови, запрещённых тем, внешних URL, телефонов или @ников.
- Название короткое и понятное (до 48 символов), текст на русском языке.
- Для "arcade": обязательно укажи:
  "arcade": {{
    "mode": "platformer" | "topdown" | "shooter",
    "gravity": 700 (для topdown/shooter ставь 0),
    "jump": 460,
    "playerSpeed": 230,
    "sprites": [],
    "vars": [{{"name": "score", "initial": 0, "hud": true}}, {{"name": "hp", "initial": 5, "hud": true}}],
    "controls": {{"left": "a", "right": "d", "up": "w", "down": "s", "jump": "space", "melee": "f", "shoot": "j", "dash": "shift", "doubleJump": true, "mouseAim": true, "showTouch": true}},
    "types": [
      {{"id": "player", "name": "Герой", "kind": "player", "sprite": "hero-shooter", "w": 36, "h": 40, "hp": 5, "speed": 230}},
      {{"id": "ground", "name": "Блок", "kind": "solid", "sprite": "tile-grass", "w": 40, "h": 40, "tile": true}},
      {{"id": "enemy1", "name": "Враг", "kind": "enemy", "sprite": "enemy-drone", "w": 34, "h": 34, "hp": 2, "damage": 1, "speed": 95, "ai": "patrol", "score": 25}},
      {{"id": "coin", "name": "Монета", "kind": "pickup", "sprite": "item-coin", "w": 24, "h": 24, "score": 15}},
      {{"id": "portal", "name": "Портал", "kind": "goal", "sprite": "obj-portal", "w": 40, "h": 48}}
    ],
    "levels": [
      {{
        "id": "lvl-1",
        "name": "Уровень 1",
        "width": 960,
        "height": 540,
        "bg": "#101B28",
        "bgStyle": "city",
        "instances": [
          {{"id": "p1", "type": "player", "x": 80, "y": 420}},
          {{"id": "g1", "type": "ground", "x": 0, "y": 480, "w": 960, "h": 60}},
          {{"id": "e1", "type": "enemy1", "x": 420, "y": 430}},
          {{"id": "c1", "type": "coin", "x": 300, "y": 430}},
          {{"id": "f1", "type": "portal", "x": 860, "y": 420}}
        ]
      }}
    ],
    "events": [
      {{"id": "ev-coin", "trigger": {{"kind": "collide", "a": "player", "b": "coin"}}, "actions": [{{"kind": "addVar", "varName": "score", "value": 15}}, {{"kind": "destroyB"}}, {{"kind": "sound", "sound": "pickup"}}]}},
      {{"id": "ev-win", "trigger": {{"kind": "collide", "a": "player", "b": "portal"}}, "actions": [{{"kind": "win"}}, {{"kind": "sound", "sound": "win"}}]}}
    ]
  }}
Всегда возвращай строго ОДИН JSON-объект GameManifest с полем "schema": 1."""


def _extract_json_block(raw: str) -> dict[str, Any]:
    text = raw.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence:
        text = fence.group(1).strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        text = text[start : end + 1]
    parsed = json.loads(text)
    if not isinstance(parsed, dict):
        raise ValueError("Ответ GigaChat не является JSON-объектом")
    return parsed


def _repair_manifest_payload(
    payload: dict[str, Any],
    fallback_template: TemplateType,
    idea: str,
) -> dict[str, Any]:
    """Нормализует сгенерированный GigaChat JSON под строгую Pydantic-схему GameManifest."""
    data = dict(payload)
    data.setdefault("schema", 1)
    if data.get("template") not in (
        "obby",
        "quest",
        "merge",
        "clicker",
        "runner",
        "match",
        "dressup",
        "builder",
        "construct",
        "clinic",
        "arcade",
    ):
        data["template"] = fallback_template
    if data.get("theme") not in ("space", "forest", "castle", "winter", "robots"):
        data["theme"] = "space"
    title = str(data.get("title") or idea[:36] or "Новая игра").strip()[:48]
    data["title"] = title or "Новая игра"
    data.setdefault("hero", {"skin": "sber-bot", "name": "СберБот"})
    data.setdefault("rules", [{"when": "reach:goal", "then": "win"}])
    data.setdefault("limits", {"maxNodes": 16, "maxPlaySeconds": 120})

    valid_sprites = {sid for sid, _ in KNOWN_SPRITES}
    if data["template"] == "arcade" and isinstance(data.get("arcade"), dict):
        arc = dict(data["arcade"])
        arc.setdefault("mode", "platformer")
        arc.setdefault("gravity", 0 if arc["mode"] in ("topdown", "shooter") else 700)
        arc.setdefault("jump", 460)
        arc.setdefault("playerSpeed", 230)
        arc.setdefault("sprites", [])
        if isinstance(arc.get("types"), list):
            for t in arc["types"]:
                if isinstance(t, dict) and t.get("sprite") not in valid_sprites:
                    kind = t.get("kind")
                    t["sprite"] = (
                        "hero-shooter"
                        if kind == "player"
                        else "enemy-drone"
                        if kind == "enemy"
                        else "item-coin"
                        if kind == "pickup"
                        else "obj-portal"
                        if kind == "goal"
                        else "tile-grass"
                    )
        data["arcade"] = arc
    return data


class SberLlmProvider:
    """
    Интеграция с GigaChat API (Сбер) с кэшированием OAuth-токена
    и генерацией игровых плейсов в JSON по каталогу ассетов.
    """

    _cached_token: str = ""
    _token_expires_at: float = 0.0

    def __init__(self, settings: Settings) -> None:
        self.credentials = settings.sber_gigachat_credentials
        self.scope = settings.sber_gigachat_scope or "GIGACHAT_API_PERS"
        # verify=False используется для локальных сред без корневых сертификатов Минцифры
        self.client = httpx.Client(timeout=20.0, verify=False)

    def _get_access_token(self) -> str:
        now = time.time()
        if SberLlmProvider._cached_token and now < SberLlmProvider._token_expires_at - 60:
            return SberLlmProvider._cached_token
        if not self.credentials:
            raise RuntimeError("Не задан GIGACHAT_AUTH_KEY")
        res = self.client.post(
            GIGACHAT_OAUTH_URL,
            headers={
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json",
                "RqUID": str(uuid.uuid4()),
                "Authorization": f"Basic {self.credentials}",
            },
            data={"scope": self.scope},
        )
        res.raise_for_status()
        body = res.json()
        token = body.get("access_token")
        if not token:
            raise RuntimeError("OAuth GigaChat не вернул access_token")
        exp_ms = body.get("expires_at")
        SberLlmProvider._cached_token = token
        SberLlmProvider._token_expires_at = (
            float(exp_ms) / 1000.0 if exp_ms else now + 1500.0
        )
        return token

    def _chat_completion(
        self,
        messages: list[dict[str, str]],
        temperature: float = 0.45,
        max_tokens: int = 1600,
    ) -> str:
        token = self._get_access_token()
        res = self.client.post(
            GIGACHAT_CHAT_URL,
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json",
                "Authorization": f"Bearer {token}",
            },
            json={
                "model": "GigaChat",
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
            },
        )
        if res.status_code == 401:
            SberLlmProvider._cached_token = ""
            token = self._get_access_token()
            res = self.client.post(
                GIGACHAT_CHAT_URL,
                headers={
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "Authorization": f"Bearer {token}",
                },
                json={
                    "model": "GigaChat",
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                },
            )
        res.raise_for_status()
        data = res.json()
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError("GigaChat вернул пустой список ответов")
        return str(choices[0]["message"]["content"])

    def generate_game(
        self, template: TemplateType, idea: str, language: str = "ru"
    ) -> GameManifest | GenerationRefusal:
        _ = language
        sanitized = sanitize_user_input(idea)
        if not self.credentials:
            return MockLlmProvider().generate_game(template, idea)

        user_prompt = (
            f"Создай игровой плейс (шаблон '{template}' или более подходящий из списка, "
            f"если пользователь описал другой жанр). Идея пользователя: «{sanitized.cleaned_text}». "
            "Верни только JSON-объект по схеме GameManifest."
        )
        raw = self._chat_completion(
            messages=[
                {"role": "system", "content": PLACE_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.4,
            max_tokens=1700,
        )
        parsed = _extract_json_block(raw)
        repaired = _repair_manifest_payload(parsed, template, sanitized.cleaned_text)
        try:
            return GameManifest.model_validate(repaired)
        except Exception:
            # Достраиваем безопасной базой выбранного шаблона, сохраняя название/тему от GigaChat
            base = MockLlmProvider().generate_game(
                repaired.get("template", template),  # type: ignore[arg-type]
                repaired.get("title") or sanitized.cleaned_text,
            )
            if isinstance(base, GameManifest):
                patched = base.model_copy(
                    update={
                        "title": repaired.get("title") or base.title,
                        "theme": repaired.get("theme") or base.theme,
                    }
                )
                return patched
            raise

    def assist_call(
        self,
        mode: str,
        messages: list[dict[str, str]],
        catalog_summary: list[dict[str, str]],
    ) -> dict[str, Any]:
        catalog_lines = "\n".join(
            f"- id={item.get('id')} | {item.get('title')} ({item.get('template')}): {item.get('shortHook', '')}"
            for item in catalog_summary[:20]
        )
        call_system = f"""Ты — голосовой помощник ГигаЧат на детской игровой платформе Сбер Игры.
Говоришь кратко, дружелюбно, по-русски (1–3 коротких предложения, удобно для озвучки в звонке).
Знаешь все ассеты конструктора:
{ASSET_CONTEXT_GUIDE}

Игры в каталоге прямо сейчас:
{catalog_lines}

Верни ТОЛЬКО JSON-объект формата:
{{
  "reply": "твой ответ для озвучки в звонке",
  "ready_to_build": false,
  "template_hint": "arcade",
  "recommended_ids": ["id1", "id2"],
  "quick_replies": ["вариант 1", "вариант 2", "вариант 3"]
}}

Правила режима "{mode}":
- Если mode="pick": порекомендуй 1-3 подходящих id из каталога в "recommended_ids" и коротко расскажи о них в "reply".
- Если mode="create": на 1-м и 2-м сообщении пользователя ОБЯЗАТЕЛЬНО задай уточняющий вопрос (про темп игры, врагов, ассеты/мемы или оформление), поставь "ready_to_build": false и НЕ пиши про старт разработки! Когда в истории уже есть >=2 ответа пользователя и детали понятны, поставь "ready_to_build": true и скажи "Всё понял! Стартую разработку проекта!"."""

        raw = self._chat_completion(
            messages=[{"role": "system", "content": call_system}, *messages[-6:]],
            temperature=0.5,
            max_tokens=500,
        )
        parsed = _extract_json_block(raw)
        user_turns = sum(1 for m in messages if m.get("role") == "user")
        ready = bool(parsed.get("ready_to_build", False))
        reply_text = str(parsed.get("reply") or "Понял! Подбираю лучший вариант для тебя.")
        if mode == "create":
            if user_turns < 2:
                ready = False
            elif user_turns >= 3:
                ready = True
                if not any(k in reply_text.lower() for k in ("старту", "разработ", "собира", "готов")):
                    reply_text = "Всё понял! Стартую разработку проекта с подходящими ассетами."
        return {
            "reply": reply_text,
            "ready_to_build": ready,
            "template_hint": str(parsed.get("template_hint") or "arcade"),
            "recommended_ids": [str(x) for x in (parsed.get("recommended_ids") or [])][:3],
            "quick_replies": [] if ready else [str(x) for x in (parsed.get("quick_replies") or [])][:3],
            "provider": "gigachat",
        }


class SberImageProvider:
    def __init__(self, settings: Settings) -> None:
        self.credentials = settings.sber_gigachat_credentials

    def generate(self, prompt: str, slot: str) -> bytes:
        _ = (prompt, slot)
        raise NotImplementedError("SberImageProvider требует настройки и уточнения API.")


class SberSpeechProvider:
    def __init__(self, settings: Settings) -> None:
        self.api_key = settings.sber_speech_key

    def recognize(self, audio: bytes) -> str:
        _ = audio
        raise NotImplementedError("SberSpeechProvider.recognize требует настройки.")

    def say(self, text: str, voice: str = "kind_robot") -> bytes:
        _ = (text, voice)
        raise NotImplementedError("SberSpeechProvider.say требует настройки.")


class SberModerationProvider:
    def __init__(self, settings: Settings) -> None:
        self.credentials = settings.sber_gigachat_credentials

    def check_text(self, text: str) -> ModerationVerdict:
        _ = text
        raise NotImplementedError("SberModerationProvider.check_text требует настройки.")

    def check_image(self, file_bytes: bytes) -> ModerationVerdict:
        _ = file_bytes
        raise NotImplementedError("SberModerationProvider.check_image требует настройки.")
