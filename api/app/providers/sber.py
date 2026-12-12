from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import time
import uuid
from pathlib import Path
from typing import Any

import httpx

from app.config import Settings
from app.providers.base import ModerationVerdict
from app.providers.mock import MockLlmProvider
from app.schemas.manifest import GameManifest, GenerationRefusal, TemplateType
from app.services.safety import sanitize_user_input

_ASSETS_CATALOG_CACHE: list[dict[str, Any]] | None = None


def load_assets_catalog() -> list[dict[str, Any]]:
    global _ASSETS_CATALOG_CACHE
    if _ASSETS_CATALOG_CACHE is not None:
        return _ASSETS_CATALOG_CACHE
    catalog_path = Path(__file__).resolve().parents[1] / "data" / "assets_catalog.json"
    try:
        payload = json.loads(catalog_path.read_text(encoding="utf-8"))
        _ASSETS_CATALOG_CACHE = list(payload.get("assets") or [])
    except Exception:
        _ASSETS_CATALOG_CACHE = []
    return _ASSETS_CATALOG_CACHE


def search_assets_for_idea(idea: str, limit: int = 24) -> dict[str, list[dict[str, Any]]]:
    """Ищет релевантные текстуры и спрайты по метаданным для контекста GigaChat."""
    catalog = load_assets_catalog()
    tokens = [w for w in re.split(r"[\s,.;:!?]+", idea.lower()) if len(w) >= 2]

    def score_item(item: dict[str, Any]) -> int:
        hay = " ".join(
            [
                str(item.get("id", "")),
                str(item.get("name", "")),
                str(item.get("category", "")),
                " ".join(item.get("tags") or []),
            ]
        ).lower()
        sc = 0
        for tok in tokens:
            if tok in hay:
                sc += 10
            elif len(tok) >= 4 and tok[:4] in hay:
                sc += 5
        return sc

    textures = [a for a in catalog if a.get("kind") == "texture"]
    sprites = [a for a in catalog if a.get("kind") in ("sprite", "meme")]
    scored_tex = [(score_item(a), a) for a in textures]
    scored_spr = [(score_item(a), a) for a in sprites]
    scored_tex.sort(key=lambda pair: pair[0], reverse=True)
    scored_spr.sort(key=lambda pair: pair[0], reverse=True)
    pos_tex = [a for sc, a in scored_tex if sc > 0]
    pos_spr = [a for sc, a in scored_spr if sc > 0]
    return {
        "textures": (pos_tex if len(pos_tex) >= 2 else [a for _, a in scored_tex])[:8],
        "sprites": (pos_spr if len(pos_spr) >= 3 else [a for _, a in scored_spr])[:limit],
    }


GIGACHAT_OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth"
GIGACHAT_CHAT_URL = "https://gigachat.devices.sberbank.ru/api/v1/chat/completions"

KNOWN_SPRITES = [
    ("car-green", "Зелёный спорткар игрока (вид сверху)"),
    ("car-red", "Красный гоночный болид соперника"),
    ("car-blue", "Синий гоночный болид"),
    ("car-police", "Перехватчик / спецмашина"),
    ("nitro-boost", "Баллон нитро-ускорения"),
    ("cone-road", "Дорожный конус-препятствие"),
    ("flag-finish", "Финишный флаг"),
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
    ("meme-lenya", "Персонаж-мем Лёня Воронин"),
    ("meme-67", "Мем-спрайт 67"),
    ("meme-mognu", "Мем-кот Могну"),
    ("meme-chinas", "Мем Чиназес"),
    ("meme-altushka", "Мем Альтушка"),
    ("doc-hero", "Добрый врач / доктор"),
]

CUSTOM_JS_SDK_PROMPT = f"""Ты — главный игровой разработчик платформы Сбер Игры. Ты пишешь ПОЛНОЦЕННЫЕ, увлекательные 2D-игры с нуля на языке SberScript (JavaScript + HTML5 Canvas 2D SDK) под ЛЮБУЮ задумку ребёнка (гонки с физикой и рулением, футбол, арканоид, змейку, защиту башни, лабиринт, тамагочи, скролл-шутер, ритм-игру и т.д.).

Верни ответ СТРОГО в двух блоках (без лишнего текста):

Блок 1 — метаданные в ```json (БЕЗ поля code):
```json
{{
  "schema": 1,
  "template": "custom",
  "title": "Короткое название игры (до 42 символов)",
  "theme": "robots",
  "custom": {{
    "description": "Понятное описание целей игры на русском",
    "controlsHint": "Как управлять (напр. A/D — поворот, W — газ, Space — нитро)",
    "touchPreset": "racing",
    "assetsUsed": ["car-green", "car-red", "item-coin"]
  }}
}}
```
(touchPreset может быть: "racing" | "dpad" | "arcade" | "pointer" | "click")

Блок 2 — чистый JavaScript код игры в ```js:
```js
let player = {{}};
function init(api) {{ ... }}
function update(api, dt) {{ ... }}
function draw(api, ctx) {{ ... }}
```

Документация движка SberScript JS SDK (доступен объект api в init/update/draw):
- Экран: api.width (800), api.height (480), api.time (секунды), dt (дельта кадра в секундах, ~0.016).
- Ввод (автоматически дублируется кнопками на телефоне!):
  - api.keys.ArrowLeft / ArrowRight / ArrowUp / ArrowDown / a / d / w / s / Space / f / j (boolean)
  - api.mouse.x, api.mouse.y (координаты 0..800, 0..480), api.mouse.down (boolean), api.mouse.clicked (boolean на кадр клика)
- Отрисовка готовых моделей и картинок (верхний левый угол x, y, ширина w, высота h, поворот angleRad опционально):
  api.drawModel(modelId, x, y, w, h, angleRad)
  Поддерживаются и базовые модели, и любые id из каталога ассетов (hd-*, meme-*).
- Отрисовка бесшовных тайловых текстур (для фона, дороги, травы, стен, полов, воды, лавы):
  api.drawTexture(textureId, x, y, w, h, tileSizePx)
  Доступные textureId: tex-asphalt, tex-grass, tex-football-pitch, tex-cyber-grid, tex-space-stars, tex-brick-castle, tex-brick-red, tex-wood-plank, tex-clinic-tile, tex-sand, tex-snow, tex-ice, tex-lava, tex-water, tex-metal-bunker, tex-mud-farm, tex-checker-finish, tex-gold-treasure, tex-carpet-mansion, tex-sber-neon.
  Все базовые modelId:
{chr(10).join(f"  * {sid}: {desc}" for sid, desc in KNOWN_SPRITES)}
- Звуки: api.playSound('pickup' | 'shoot' | 'hit' | 'jump' | 'win' | 'lose' | 'boost')
- Интерфейс/HUD: api.setHud({{ score: number, hp: number, progress: 0..100, label: 'текст статуса' }})
- Завершение игры: api.win(score, 'поздравление') и api.lose(score, 'подсказка попробовать ещё раз')

ЖЁСТКИЕ ТРЕБОВАНИЯ К КОДУ В "code":
1. Напиши самодостаточный чистый ES6+ JS без внешних библиотек: объявляй ВСЕ массивы и объекты состояния через let вверху скрипта (например `let coins = []; let rivals = []; let meteors = [];`) и реализуй `init(api)`, `update(api, dt)`, `draw(api, ctx)`.
2. У объекта `api` НЕТ свойств `api.assets`, `api.entities`, `api.removeAsset`, `api.objects`, `api.sprites`! Нельзя обращаться к `api.assets.length` — храни свои игровые массивы в своих `let`-переменных и инициализируй их в `init(api)`.
3. Свойства `api.keys.ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Space`, `w`, `a`, `s`, `d` — это ТОЛЬКО boolean (`true`/`false`), НИКОГДА не массивы! ЗАПРЕЩЕНО писать `api.keys.ArrowRight[index]`! Соперников (`rivals`) двигай их собственным ИИ (скоростями/поворотами), а для игрока проверяй ОБЕ клавиши: `const dx = (api.keys.ArrowRight || api.keys.d ? 1 : 0) - (api.keys.ArrowLeft || api.keys.a ? 1 : 0);` (не пиши `api.keys.ArrowRight ? 1 : -1`).
4. Все скорости и ускорения задавай в пикселях в секунду (например скорость `220..380`, ускорение `450..900`) и умножай на `dt` (~0.016), НИКОГДА не ставь `speed = 5` или `acc = 0.1` при умножении на `dt` и не пиши `api.time * dt`.
5. Игра должна быть реально интересной и законченной: с движением, препятствиями/соперниками/целями, очками, прогрессом и достижимым `api.win(...)` / `api.lose(...)`. Вызывай `api.setHud(...)` каждый кадр (score, hp, progress, label).
6. Активно используй `api.drawModel(...)` и `api.drawTexture(...)` только с существующими ID из каталога (финишная полоса — это `api.drawTexture('tex-checker-finish', x, y, w, h, 32)` или `api.drawModel('flag-finish', ...)`, не `hd-checker-finish`). Не закрашивай весь экран 800×480 непрозрачной текстурой поверх космоса/фона.
7. ЗАПРЕЩЕНО использовать fetch, XMLHttpRequest, WebSocket, eval, Function, window.parent, document, localStorage, внешние URL http/https."""


def _verify_custom_js_in_node(code: str) -> tuple[bool, str]:
    """Быстрая smoke-проверка SberScript JS в Node.js без браузерных хаков."""
    if re.search(r"\bapi\.keys\.[A-Za-z0-9_]+\s*\[", code):
        return False, "api.keys.* — это boolean, нельзя индексировать [i] как массив"
    if re.search(r"\b(?:maxSpeed|speed|speedX|speedY)\s*[:=]\s*[1-9](?:\.\d+)?\s*[;,}\n]", code) and "* dt" in code:
        return False, "Скорости задаются в px/sec (например 240), при <=9 * dt объект не двигается"
    known_ids = {sid for sid, _ in KNOWN_SPRITES} | {str(a["id"]) for a in load_assets_catalog()}
    for call_id in re.findall(r"api\.(?:drawModel|drawTexture)\(\s*['\"]([a-zA-Z0-9_-]+)['\"]", code):
        if call_id not in known_ids:
            return False, f"Несуществующий ID ассета/текстуры '{call_id}'. Используй ID из каталога (например tex-checker-finish, flag-finish, car-green)"
    node_bin = shutil.which("node")
    if not node_bin:
        return True, "node not installed"
    harness = r"""
const userCode = Buffer.from(process.env.SBERSCRIPT_B64 || '', 'base64').toString('utf8');
let drawCalls = 0;
const api = {
  width: 800,
  height: 480,
  time: 0,
  keys: {},
  mouse: { x: 400, y: 240, down: false, clicked: false },
  drawModel() { drawCalls++; },
  drawTexture() { drawCalls++; },
  playSound() {},
  setHud() {},
  win() {},
  lose() {},
};
const grad = { addColorStop() {} };
const noop = () => {};
const ctx = new Proxy({
  fillStyle: '#000',
  strokeStyle: '#000',
  lineWidth: 1,
  font: '14px sans-serif',
  textAlign: 'left',
  globalAlpha: 1,
  createLinearGradient: () => grad,
  createRadialGradient: () => grad,
  measureText: () => ({ width: 40 }),
}, {
  get(target, prop) {
    if (prop in target) return target[prop];
    return noop;
  },
  set(target, prop, value) {
    target[prop] = value;
    return true;
  },
});
try {
  const runner = new Function(
    'api',
    'ctx',
    userCode +
      '\nif (typeof update !== "function") throw new Error("update(api, dt) is not defined");' +
      '\nif (typeof draw !== "function") throw new Error("draw(api, ctx) is not defined");' +
      '\nif (typeof init === "function") init(api);' +
      '\nfor (let f = 0; f < 10; f++) {' +
      '\n  api.time += 0.016;' +
      '\n  if (f === 3) { api.keys.ArrowRight = true; api.keys.ArrowUp = true; api.keys.Space = true; api.keys.d = true; api.keys.w = true; }' +
      '\n  if (f === 6) { api.keys.ArrowRight = false; api.keys.ArrowLeft = true; api.keys.d = false; api.keys.a = true; api.mouse.down = true; api.mouse.clicked = true; }' +
      '\n  else { api.mouse.clicked = false; }' +
      '\n  update(api, 0.016);' +
      '\n  draw(api, ctx);' +
      '\n}'
  );
  runner(api, ctx);
  if (drawCalls === 0) {
    console.error('drawModel/drawTexture never called');
    process.exit(2);
  }
} catch (err) {
  console.error(err && err.message ? err.message : String(err));
  process.exit(1);
}
"""
    env = {**os.environ, "SBERSCRIPT_B64": base64.b64encode(code.encode("utf-8")).decode("ascii")}
    try:
        proc = subprocess.run(
            [node_bin, "-e", harness],
            env=env,
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
    except Exception as exc:
        return False, str(exc)
    if proc.returncode == 0:
        return True, "ok"
    err = (proc.stderr or proc.stdout or f"exit {proc.returncode}").strip()
    return False, err[:240]

ASSET_CONTEXT_GUIDE = "\n".join(f"- {sid}: {desc}" for sid, desc in KNOWN_SPRITES)

PLACE_SYSTEM_PROMPT = f"""Ты — движок-генератор игровых плейсов для детской платформы Сбер Игры.
Твоя задача: по описанию пользователя собрать полноценный, проходимый игровой проект и вернуть ТОЛЬКО валидный JSON (без markdown-обёрток ```json, без пояснений до или после JSON).

Доступные шаблоны (pole "template"):
- "custom" (САМЫЙ МОЩНЫЙ универсальный JS+Canvas режим: используй для ГОНОК, футбола, змейки, арканоида, tower defense, лабиринтов, выживания, любых уникальных игр! Тогда заполняй "custom": {{"description", "controlsHint", "touchPreset", "assetsUsed", "code"}})
- "arcade" (готовый платформер/шутер с уровнями и тайлами)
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
    fence = re.search(r"```json\s*([\s\S]*?)```", text, re.I) or re.search(
        r"```\s*(\{[\s\S]*?\})\s*```", text
    )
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


def _extract_custom_response(raw: str, idea: str) -> dict[str, Any]:
    """Разбирает ответ GigaChat с метаданными JSON и блоком чистого JS-кода."""
    normalized = re.sub(
        r"```(?:json|js|javascript)\s*\n+\s*(```(?:json|js|javascript))",
        r"\1",
        raw,
        flags=re.I,
    )
    js_blocks = re.findall(
        r"```(?:js|javascript)\s*\n([\s\S]*?)(?:```|$)", normalized, re.I
    )
    code = max(js_blocks, key=len).strip() if js_blocks else ""
    try:
        meta = _extract_json_block(normalized)
    except Exception:
        title_match = re.search(r'"title"\s*:\s*"([^"]+)"', normalized)
        desc_match = re.search(r'"description"\s*:\s*"([^"]+)"', normalized)
        meta = {
            "schema": 1,
            "template": "custom",
            "title": (title_match.group(1) if title_match else idea[:36]) or "Кастомная игра",
            "theme": "robots",
            "custom": {
                "description": (desc_match.group(1) if desc_match else f"Игра от ГигаЧата: {idea[:120]}"),
            },
        }
    if not isinstance(meta.get("custom"), dict):
        meta["custom"] = {}
    if code:
        meta["custom"]["code"] = code
    meta.setdefault("template", "custom")
    meta["custom"].setdefault("description", f"Игра от ГигаЧата: {idea[:120]}")
    meta["custom"].setdefault("controlsHint", "Стрелки / W A S D, Space, мышь")
    if meta["custom"].get("touchPreset") not in ("racing", "dpad", "arcade", "pointer", "click"):
        meta["custom"]["touchPreset"] = (
            "racing"
            if any(w in idea.lower() for w in ("гон", "машин", "дрифт", "трек", "ралли"))
            else "arcade"
        )
    if not isinstance(meta["custom"].get("assetsUsed"), list):
        meta["custom"]["assetsUsed"] = []
    return meta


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
        "custom",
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

        use_custom_prompt = template == "custom" or any(
            k in sanitized.cleaned_text.lower()
            for k in (
                "кастом",
                "скрипт",
                "с нуля",
                "гон",
                "дрифт",
                "футбол",
                "змейк",
                "арканоид",
                "башн",
                "тамагоч",
                "ритм",
            )
        )
        sys_prompt = CUSTOM_JS_SDK_PROMPT if use_custom_prompt else PLACE_SYSTEM_PROMPT
        target_tpl: TemplateType = "custom" if use_custom_prompt else template

        matched = search_assets_for_idea(sanitized.cleaned_text, limit=18)
        tex_hint = ", ".join(
            f"{t['id']} ({t['name']})" for t in matched["textures"][:6]
        )
        spr_hint = ", ".join(
            f"{s['id']} ({s['name']})" for s in matched["sprites"][:14]
        )
        user_prompt = (
            f"Создай полноценный игровой плейс на базе шаблона '{target_tpl}'. "
            f"Идея пользователя: «{sanitized.cleaned_text}». "
            + (
                f"\nПодходящие текстуры (api.drawTexture): {tex_hint}.\nПодходящие ассеты (api.drawModel): {spr_hint}."
                if (tex_hint or spr_hint)
                else ""
            )
            + "\nВерни ответ строго по заданному формату."
        )
        raw = self._chat_completion(
            messages=[
                {"role": "system", "content": sys_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.45 if use_custom_prompt else 0.4,
            max_tokens=2600 if use_custom_prompt else 1700,
        )
        parsed = (
            _extract_custom_response(raw, sanitized.cleaned_text)
            if use_custom_prompt
            else _extract_json_block(raw)
        )
        repaired = _repair_manifest_payload(parsed, target_tpl, sanitized.cleaned_text)
        try:
            manifest = GameManifest.model_validate(repaired)
            from app.services.safety import verify_game_reachability

            ok_reach, _ = verify_game_reachability(manifest)
            if ok_reach:
                if manifest.template == "custom" and manifest.custom:
                    ok_js, js_err = _verify_custom_js_in_node(manifest.custom.code)
                    if not ok_js:
                        fix_prompt = (
                            f"Предыдущий JS-код для игры «{sanitized.cleaned_text}» упал при запуске с ошибкой:\n"
                            f"{js_err}\n\n"
                            "Исправь код строго по SberScript SDK: у api НЕТ api.assets/api.entities/api.removeAsset; "
                            "объяви все массивы (coins, rivals, obstacles) как let сверху скрипта и вызови api.drawModel / api.drawTexture.\n"
                            "Верни исправленный JSON и ```js блок целиком."
                        )
                        fixed_raw = self._chat_completion(
                            messages=[
                                {"role": "system", "content": sys_prompt},
                                {"role": "user", "content": user_prompt},
                                {"role": "assistant", "content": raw},
                                {"role": "user", "content": fix_prompt},
                            ],
                            temperature=0.25,
                            max_tokens=2600,
                        )
                        fixed_parsed = _extract_custom_response(fixed_raw, sanitized.cleaned_text)
                        fixed_repaired = _repair_manifest_payload(
                            fixed_parsed, "custom", sanitized.cleaned_text
                        )
                        fixed_manifest = GameManifest.model_validate(fixed_repaired)
                        ok_fix_reach, _ = verify_game_reachability(fixed_manifest)
                        if (
                            ok_fix_reach
                            and fixed_manifest.custom
                            and _verify_custom_js_in_node(fixed_manifest.custom.code)[0]
                        ):
                            return fixed_manifest
                    else:
                        return manifest
                else:
                    return manifest
        except Exception:
            pass

        base = MockLlmProvider().generate_game(
            repaired.get("template", target_tpl),  # type: ignore[arg-type]
            repaired.get("title") or sanitized.cleaned_text,
        )
        if isinstance(base, GameManifest):
            return base.model_copy(
                update={
                    "title": repaired.get("title") or base.title,
                    "theme": repaired.get("theme") or base.theme,
                }
            )
        raise RuntimeError("Не удалось собрать игровой манифест")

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
  "template_hint": "custom" | "arcade" | "builder" | "clicker" | "clinic" | "quest" | "obby" | "runner" | "dressup" | "merge" | "match",
  "recommended_ids": ["id1", "id2"],
  "quick_replies": ["вариант 1", "вариант 2", "вариант 3"]
}}

Важно: для гонок, футбола, змейки, арканоида, tower defense, выживания и любых нестандартных игр ставь "template_hint": "custom" (тогда движок ГигаЧата сам напишет полноценный игровой скрипт с модельками машин, БПЛА, мемов и т.д.).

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
