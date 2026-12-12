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
from app.providers.base import ModerationVerdict, synthesize_title_from_details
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


_ASSET_STOP_WORDS = {
    "для", "под", "над", "при", "без", "про", "или", "как", "что", "это", "все",
    "два", "три", "раз", "игр", "игра", "игры", "игру", "про", "где", "надо",
    "нужно", "сделать", "создай", "сделай", "очень", "крутой", "кастомный", "кастом",
}


_CONCEPT_SYNONYMS: tuple[tuple[tuple[str, ...], list[str]], ...] = (
    (("контр", "контер", "страйк", "cs", "лазертаг", "такти", "спецназ"), ["бункер", "робот", "спецагент", "мишень", "crate", "barricade", "topsoldier", "кибер", "лазер"]),
    (("майнкрафт", "крафт", "шахт", "копа"), ["кирпич", "дерево", "трава", "камень", "алмаз", "меч", "факел"]),
    (("бравл", "brawl", "арен", "дуэл"), ["герой", "кристалл", "щит", "молния", "робот", "кубок"]),
    (("танк", "батал"), ["танк", "снаряд", "баррикада", "бункер", "взрыв"]),
    (("гонк", "болид", "дрифт", "f1", "ралли"), ["асфальт", "финиш", "трасса", "болид", "ключ", "топливо"]),
    (("футбол", "стадион", "вратар"), ["футбол", "мяч", "ворота", "кубок"]),
    (("косм", "галакт", "туманност", "планет", "нло"), ["космос", "туманность", "планета", "корабль", "лазер", "комета"]),
    (("больниц", "врач", "клиник", "доктор"), ["больница", "врач", "скорая", "пластырь", "градусник"]),
    (("ферм", "урожа", "сад", "трактор"), ["ферма", "трактор", "солнце", "клубника", "сыр", "мёд"]),
)


def search_assets_for_idea(idea: str, limit: int = 24) -> dict[str, list[dict[str, Any]]]:
    """Ищет релевантные текстуры и спрайты по метаданным для контекста GigaChat."""
    catalog = load_assets_catalog()
    low_idea = idea.lower()
    raw_tokens = re.split(r"[\s,.;:!?()\"«»]+", low_idea)
    tokens = [
        w
        for w in raw_tokens
        if w and w not in _ASSET_STOP_WORDS and (len(w) >= 3 or w in ("f1", "cs", "2d", "3d"))
    ]
    for triggers, extras in _CONCEPT_SYNONYMS:
        if any(t in low_idea for t in triggers):
            for ex in extras:
                if ex not in tokens:
                    tokens.append(ex)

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
            root = tok[:5] if len(tok) >= 6 else (tok[:4] if len(tok) >= 4 else tok)
            if re.search(rf"(?:^|[^a-zа-яё0-9]){re.escape(tok)}", hay):
                sc += 12
            elif re.search(rf"(?:^|[^a-zа-яё0-9]){re.escape(root)}", hay):
                sc += 6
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
        "textures": (pos_tex if pos_tex else [a for _, a in scored_tex])[:8],
        "sprites": (pos_spr if len(pos_spr) >= 2 else [a for _, a in scored_spr])[:limit],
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

CUSTOM_JS_SDK_PROMPT = f"""Ты — ведущий геймдизайнер и senior JS-разработчик платформы Сбер Игры.
Твоя задача: написать ПОЛНОЦЕННУЮ, глубокую, увлекательную 2D-игру с нуля на SberScript (ES6+ JS + HTML5 Canvas 2D SDK v2), в которую интересно играть! НЕ пиши пустые заготовки на 30 строк — делай настоящую физику, AI соперников/врагов, волны/круги/уровни, коллизии, эффекты частиц, прогресс и понятный финал.

Верни ответ СТРОГО в двух блоках (без лишнего текста до или между ними):

Блок 1 — метаданные в ```json (БЕЗ поля code):
```json
{{
  "schema": 1,
  "template": "custom",
  "title": "Яркое авторское название 2-5 слов ПО ДЕТАЛЯМ (локация + герой/транспорт + угроза/механика, напр. 'Галактика: Рой Дронов' или 'Гран-При Болиды: Пит-Стоп')",
  "theme": "robots",
  "custom": {{
    "description": "Понятное описание целей игры и механик на русском",
    "controlsHint": "Как управлять (напр. A/D или стрелки — руль, W/S — газ/тормоз, Space — нитро)",
    "touchPreset": "racing",
    "assetsUsed": ["car-green", "car-red", "item-coin", "nitro-boost", "cone-road"]
  }},
  "achievements": [
    {{ "id": "ach_start", "title": "Ситуативное достижение 1", "description": "Условие под этот плейс", "trigger": "Событие", "rewardCoins": 10 }},
    {{ "id": "ach_win", "title": "Победа в плейсе", "description": "Финальное достижение под этот плейс", "trigger": "Финал", "rewardCoins": 25 }}
  ]
}}
```
(touchPreset: "racing" | "dpad" | "arcade" | "pointer" | "click")

Блок 2 — полноценный игровой JS-код (ориентир 95–180 строк) в ```js:
ВАЖНО: объявляй ВСЕ изменяемые верхнеуровневые переменные и массивы (`score`, `hp`, `rivals`, `items`, `speed`, `distance`, `ball`...) ТОЛЬКО через `let`, НИКОГДА не пиши `const` для того, что переприсваивается в `init`/`update`!
```js
let player = null;
// объявляй здесь остальные переменные и массивы ТОЛЬКО через let
function init(api) {{ ... }}
function update(api, dt) {{ ... }}
function draw(api, ctx) {{ ... }}
```

ПОЛНАЯ ДОКУМЕНТАЦИЯ SBERSCRIPT ENGINE v3 (`api`):
- Экран и время: `api.width` (800), `api.height` (480), `api.time` (секунды), `dt` (дельта кадра ~0.016).
- Готовый ввод (дублируется экранными кнопками на телефоне!):
  * `api.axisX()` -> `-1 | 0 | 1` (A/ArrowLeft vs D/ArrowRight)
  * `api.axisY()` -> `-1 | 0 | 1` (W/ArrowUp vs S/ArrowDown)
  * `api.keys.Space`, `api.keys.f`, `api.keys.j`, `api.keys.ArrowUp`... (ТОЛЬКО boolean, НИКОГДА не массив!)
  * `api.mouse.x`, `api.mouse.y` (0..800, 0..480), `api.mouse.down` (boolean), `api.mouse.clicked` (boolean на кадр клика)
- Встроенная математика, наведение и физика:
  * `api.clamp(v, min, max)`, `api.lerp(a, b, t)`, `api.rand(min, max)`, `api.randInt(min, max)`
  * `api.dist(x1, y1, x2, y2)`, `api.angleTo(x1, y1, x2, y2)` — угол в радианах к цели
  * `api.hitBox(a, b, pad)` — AABB-коллизия `{{x, y, w, h}}` с отступом `pad`
  * `api.hitCircle(ax, ay, ar, bx, by, br)` — круговая коллизия (мячи, орбиты, взрывы, монеты)
  * `api.moveToward(x, y, tx, ty, speed, dt)` -> `{{x, y, vx, vy, arrived}}` — плавное преследование/движение к цели
- Встроенные VFX и звуки:
  * `api.emitParticles(x, y, color, count)` — искры/взрыв/выхлоп (авто-рендер поверх сцены!)
  * `api.spawnFloatingText(text, x, y, color)` — всплывающий текст урона/очков (`'+25'`, `'ГОЛ!'`, `'НИТРО!'`)
  * `api.shake(intensity)` — тряска камеры при ударе (6..12)
  * `api.playSound('pickup' | 'shoot' | 'hit' | 'jump' | 'win' | 'lose' | 'boost')` и `api.playTone(freq, ms, 'sine'|'square'|'triangle')`
- Примитивы рисования, текстуры и Canvas HUD:
  * `api.drawRect(x, y, w, h, color, radius)`, `api.drawCircle(x, y, r, fill, stroke, lineW)`, `api.drawLine(x1, y1, x2, y2, color, width)`
  * `api.drawRing(x, y, r, ratio01, color, width)` — круговой индикатор перезарядки/пит-стопа/щита!
  * `api.drawGrid(x, y, cols, rows, cellSize, color)` — сетка поля для башен/змейки/тактики
  * `api.drawPolygon(points, fill, stroke)` — полигон по массиву `{{x, y}}`
  * `api.drawBar(x, y, w, h, ratio, fillColor, bgColor)` и `api.drawText(text, x, y, size, color, align)`
  * `api.drawTexture(textureId, x, y, w, h, tileSizePx)` — бесшовные тайлы (32 шт.): `tex-asphalt`, `tex-race-curb`, `tex-grass`, `tex-forest-moss`, `tex-football-pitch`, `tex-cyber-grid`, `tex-circuit-board`, `tex-space-stars`, `tex-galaxy-nebula`, `tex-brick-castle`, `tex-brick-red`, `tex-dungeon-stone`, `tex-wood-plank`, `tex-parquet-floor`, `tex-clinic-tile`, `tex-candy-stripes`, `tex-sand`, `tex-desert-dunes`, `tex-snow`, `tex-ice`, `tex-lava`, `tex-volcano-rock`, `tex-water`, `tex-ocean-deep`, `tex-metal-bunker`, `tex-mud-farm`, `tex-toxic-slime`, `tex-checker-finish`, `tex-gold-treasure`, `tex-carpet-mansion`, `tex-sber-neon`.
  * `api.drawModel(modelId, x, y, w, h, angleRad)` — поворот в радианах опционален. Базовые модели:
{chr(10).join(f"    - {sid}: {desc}" for sid, desc in KNOWN_SPRITES)}
    + любые ассеты `hd-*` и `meme-*` из подсказки к запросу!
- Верхний HUD, достижения и завершение:
  * `api.setHud({{ score: number, hp: number, progress: 0..100, label: 'этап / скорость / волна' }})` — вызывай КАЖДЫЙ кадр!
  * `api.unlockAchievement(id, title, description, rewardCoins)` — выдача ситуативного достижения плейса в ключевой момент (1-й гол, волна, победа над боссом, нитро-рекорд)
  * `api.win(score, 'сообщение о победе')` и `api.lose(score, 'подсказка что улучшить')` — оба исхода обязательны!

АРХИТЕКТУРНЫЕ ШАБЛОНЫ ПО ЖАНРАМ (используй реальную физику под жанр запроса):
1) **Гонки / F1 / Космо-трасса / Дрифт:** трасса по центру `x = 140..660` поверх фона (`tex-grass` / `tex-space-stars` / `tex-sand`), бегущая дорожная разметка `roadScroll = (roadScroll + speed * dt) % 64` и красно-белые поребрики. У игрока инерция, руль с наклоном `angle = vx * 0.0012`, газ/тормоз (`axisY()`), нитро-шкала `0..100` по `Space`. 4 соперника с ИИ-перестроением перед препятствиями (`laneTimer`, плавное `targetX`), конусы/астероиды, монеты и канистры нитро. Финиш на `distance >= targetDist` с выезжающей лентой `tex-checker-finish`!
2) **Шутер / Дроны / Защита / Битва:** скролл неба/поля, движение + прицельный огонь с перезарядкой (`cd`), волны врагов (патруль, зигзаг по `Math.sin`, стрельба по игроку), апгрейд оружия / аптечки, а в конце (напр. волна 3) большой **Босс** с `api.drawBar(...)` над головой!
3) **Футбол / Аэрохоккей / Спортивная дуэль:** поле `tex-football-pitch`, разметка ворот и центрального круга на `ctx`, мяч с физикой `(vx, vy)` и трением `0.985`, отскок от бортов, удар при контакте `api.dist(...)` с передачей импульса, ИИ-вратарь + ИИ-нападающий, счёт голов до 5 и таймер!
4) **Ферма / Кликер-менеджер / Платформер / Песочница:** если платформер — гравитация `vy += 1100 * dt`, платформы с приземлением сверху, двойной прыжок, враги, ключи и портал финиша; если ферма/больница/пекарня — интерактивные слоты/пациенты кликом мыши `api.mouse.clicked`, таймеры созревания/лечения, улучшения инструментов за монеты; если песочница/майнкрафт — сетка блоков `api.drawGrid(...)` и добыча/установка блоков мышкой!
5) **Вид сверху / Тактический лазертаг (если ребёнок просит Counter-Strike, CS, Brawl Stars, Танки, Шутер с прицелом):** НИКОГДА не отказывай — реализуй добрую детскую sci-fi 2D-версию с видом сверху! Пол `tex-metal-bunker` / `tex-cyber-grid`, укрытия-ящики (`hd-decor-crate-metal`) с коллизиями для игрока и пуль, боец (`hd-hero-topsoldier` / `hero-shooter`) поворачивается к мышке (`api.angleTo(...)`), живой прицел в `(api.mouse.x, api.mouse.y)` через `api.drawRing` + `api.drawLine`, лазерная стрельба по клику/Space, перезарядка обоймы с кольцом `api.drawRing(...)`, боты-роботы (`hd-enemy-robot-red`, `hd-enemy-uav-strike`) с ИИ-преследованием `api.moveToward(...)` и 3 раунда с боссом!

ОБРАЗЕЦ КАЧЕСТВА (ориентируйся на такую глубину проработки и адаптируй под нужную тему!):
```js
let p = {{}}, rivals = [], items = [], roadScroll = 0, dist = 0, targetDist = 3400, score = 0, hp = 5, nitro = 100, invuln = 0, speed = 240, place = 1;
function init(api) {{
  p = {{ x: 380, y: 375, w: 46, h: 66, vx: 0, angle: 0 }};
  rivals = []; items = []; roadScroll = 0; dist = 0; score = 0; hp = 5; nitro = 100; invuln = 0; speed = 240;
  for (let i = 0; i < 4; i++) rivals.push({{ x: 185 + i * 115, y: 120 + i * 55, w: 46, h: 66, spd: 210 + i * 28, tx: 185 + i * 115, timer: 1 + i * 0.4, id: i % 2 ? 'hd-hero-car-blue' : 'hd-hero-car-red', progress: 180 }});
  for (let i = 0; i < 9; i++) items.push({{ x: api.rand(175, 585), y: -i * 120 - 80, w: 34, h: 34, kind: i % 3 === 0 ? 'cone' : i % 3 === 1 ? 'coin' : 'nitro' }});
}}
function update(api, dt) {{
  const ax = api.axisX(), ay = api.axisY();
  const boost = api.keys.Space && nitro > 2;
  const maxSpd = boost ? 460 : ay < 0 ? 340 : ay > 0 ? 170 : 265;
  speed += (maxSpd - speed) * Math.min(1, 3.2 * dt);
  if (boost) {{ nitro = Math.max(0, nitro - 38 * dt); if (Math.random() < 0.4) api.emitParticles(p.x + p.w / 2, p.y + p.h, '#38BDF8', 2); }}
  else nitro = Math.min(100, nitro + 14 * dt);
  p.vx += (ax * 310 - p.vx) * Math.min(1, 9 * dt);
  p.x = api.clamp(p.x + p.vx * dt, 152, 602);
  p.angle = p.vx * 0.0012;
  dist += speed * dt; roadScroll = (roadScroll + speed * dt) % 64;
  if (invuln > 0) invuln -= dt;
  place = 1;
  rivals.forEach((r, idx) => {{
    r.progress += (r.spd + Math.sin(api.time * 1.5 + idx) * 28) * dt;
    if (r.progress > dist + 40) place++;
    r.timer -= dt; if (r.timer <= 0) {{ r.timer = api.rand(1.1, 2.4); r.tx = api.clamp(r.x + api.rand(-110, 110), 160, 595); }}
    r.x += (r.tx - r.x) * Math.min(1, 2.5 * dt);
    r.y = p.y - (r.progress - dist) * 0.7;
    if (r.y < -120) r.progress = dist + api.rand(-180, 420);
    if (invuln <= 0 && api.hitBox(p, r, 7)) {{ hp--; invuln = 1.1; speed *= 0.65; api.shake(7); api.playSound('hit'); api.emitParticles(p.x + 23, p.y + 30, '#F87171', 12); }}
  }});
  items.forEach((it) => {{
    it.y += (speed * 0.88) * dt;
    if (it.y > 520) {{ it.y = api.rand(-260, -50); it.x = api.rand(170, 590); }}
    if (api.hitBox(p, it, 4)) {{
      if (it.kind === 'coin') {{ score += 25; api.playSound('pickup'); api.emitParticles(it.x + 16, it.y + 16, '#FACC15', 8); }}
      else if (it.kind === 'nitro') {{ nitro = Math.min(100, nitro + 40); score += 15; api.playSound('boost'); api.emitParticles(it.x + 16, it.y + 16, '#38BDF8', 10); }}
      else if (invuln <= 0) {{ hp--; invuln = 1.1; speed *= 0.6; api.shake(8); api.playSound('hit'); api.emitParticles(p.x + 23, p.y + 20, '#FB923C', 14); }}
      it.y = -api.rand(80, 260); it.x = api.rand(170, 590);
    }}
  }});
  const prog = Math.min(100, Math.round((dist / targetDist) * 100));
  api.setHud({{ score: score + Math.round(dist * 0.05), hp: hp, progress: prog, label: 'Место ' + place + '/5 · ' + Math.round(speed * 0.6) + ' км/ч' }});
  if (hp <= 0) api.lose(score, 'Болид разбит! Объезжай конусы и соперников');
  else if (dist >= targetDist) api.win(score + (6 - place) * 100, 'Финиш! Место: ' + place + ' из 5');
}}
function draw(api, ctx) {{
  api.drawTexture('tex-grass', 0, 0, 800, 480, 96);
  api.drawTexture('tex-asphalt', 140, 0, 520, 480, 96);
  for (let y = -64; y < 520; y += 64) {{
    ctx.fillStyle = ((Math.floor((y - roadScroll) / 32) % 2) === 0) ? '#DC2626' : '#F8FAFC';
    ctx.fillRect(132, y + roadScroll, 10, 32); ctx.fillRect(658, y + roadScroll, 10, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(310, y + roadScroll, 6, 34); ctx.fillRect(484, y + roadScroll, 6, 34);
  }}
  if (dist > targetDist - 550) api.drawTexture('tex-checker-finish', 140, 375 - (targetDist - dist), 520, 32, 32);
  items.forEach(it => api.drawModel(it.kind === 'cone' ? 'cone-road' : it.kind === 'coin' ? 'item-coin' : 'nitro-boost', it.x, it.y, it.w, it.h));
  rivals.forEach(r => api.drawModel(r.id, r.x, r.y, r.w, r.h));
  if (invuln <= 0 || Math.floor(api.time * 14) % 2 === 0) api.drawModel('hd-vehicle-f1', p.x, p.y, p.w, p.h, p.angle);
  api.drawBar(18, 16, 150, 12, nitro / 100, '#38BDF8');
  api.drawText('НИТРО', 18, 42, 11, '#E2E8F0');
}}
```

ЖЁСТКИЕ ЗАПРЕТЫ:
1. НИКОГДА не обращайся к несуществующим `api.assets`, `api.entities`, `api.removeAsset` и не индексируй клавиши как массив (`api.keys.ArrowRight[i]`).
2. Задавай скорости в пикселях/сек (`180..480`), а не `0.1` или `5` при умножении на `dt`!
3. Используй ТОЛЬКО существующие ID моделей и текстур (финиш — `tex-checker-finish` или `flag-finish`).
4. ЗАПРЕЩЕНЫ `fetch`, `XMLHttpRequest`, `WebSocket`, `eval`, `Function`, `window.parent`, `document`, `localStorage`, внешние URL http/https."""


def _verify_custom_js_in_node(code: str) -> tuple[bool, str]:
    """Строгая smoke- и quality-проверка SberScript JS в Node.js перед отправкой пользователю."""
    if re.search(r"\bapi\.keys\.[A-Za-z0-9_]+\s*\[", code):
        return False, "api.keys.* — это boolean, нельзя индексировать [i] как массив"
    if re.search(r"\bapi\.(?:assets|entities|removeAsset|objects)\b", code):
        return False, "У объекта api нет свойств api.assets/api.entities/api.removeAsset; храни массивы через let"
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
let hudCalls = 0;
const coordsSeen = [];
const keysObj = {};
const mouseObj = { x: 400, y: 240, down: false, clicked: false };
const api = {
  width: 800,
  height: 480,
  time: 0,
  keys: keysObj,
  mouse: mouseObj,
  axisX() { return (keysObj.ArrowRight || keysObj.d ? 1 : 0) - (keysObj.ArrowLeft || keysObj.a ? 1 : 0); },
  axisY() { return (keysObj.ArrowDown || keysObj.s ? 1 : 0) - (keysObj.ArrowUp || keysObj.w ? 1 : 0); },
  clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); },
  lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); },
  rand(mn, mx) { return mn + Math.random() * (mx - mn); },
  randInt(mn, mx) { return Math.floor(mn + Math.random() * (mx - mn + 1)); },
  dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); },
  angleTo(x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); },
  hitBox(a, b, pad) {
    if (!a || !b) return false;
    const p = pad || 0;
    const aw = (a.w || a.width || a.size || 36) - p * 2;
    const ah = (a.h || a.height || a.size || 36) - p * 2;
    const bw = (b.w || b.width || b.size || 36) - p * 2;
    const bh = (b.h || b.height || b.size || 36) - p * 2;
    return (a.x + p) < (b.x + p + bw) && (a.x + p + aw) > (b.x + p) && (a.y + p) < (b.y + p + bh) && (a.y + p + ah) > (b.y + p);
  },
  hitCircle(ax, ay, ar, bx, by, br) { return Math.hypot(bx - ax, by - ay) <= (ar || 16) + (br || 16); },
  moveToward(x, y, tx, ty, speed, dt) {
    const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy), step = (speed || 120) * (dt || 0.016);
    if (d <= step || d < 0.001) return { x: tx, y: ty, vx: 0, vy: 0, arrived: true };
    return { x: x + (dx / d) * step, y: y + (dy / d) * step, vx: (dx / d) * speed, vy: (dy / d) * speed, arrived: false };
  },
  drawRect(x, y) { drawCalls++; if (typeof x === 'number' && typeof y === 'number') coordsSeen.push([Math.round(x * 10), Math.round(y * 10)]); },
  drawCircle(x, y) { drawCalls++; if (typeof x === 'number' && typeof y === 'number') coordsSeen.push([Math.round(x * 10), Math.round(y * 10)]); },
  drawLine() { drawCalls++; },
  drawRing() { drawCalls++; },
  drawGrid() { drawCalls++; },
  drawPolygon() { drawCalls++; },
  drawText() { drawCalls++; },
  drawBar() { drawCalls++; },
  spawnFloatingText() {},
  playTone() {},
  emitParticles() {},
  shake() {},
  drawModel(id, x, y) {
    drawCalls++;
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) {
      coordsSeen.push([Math.round(x * 10), Math.round(y * 10)]);
    }
  },
  drawTexture() { drawCalls++; },
  drawSpriteCentered(id, cx, cy) { this.drawModel(id, cx, cy); },
  playSound() {},
  unlockAchievement() {},
  setHud() { hudCalls++; },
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
      '\nfor (let f = 0; f < 22; f++) {' +
      '\n  api.time += 0.016;' +
      '\n  if (f === 3) { api.keys.ArrowRight = true; api.keys.ArrowUp = true; api.keys.Space = true; api.keys.d = true; api.keys.w = true; }' +
      '\n  if (f === 13) { api.keys.ArrowRight = false; api.keys.ArrowLeft = true; api.keys.ArrowUp = false; api.keys.ArrowDown = true; api.keys.d = false; api.keys.a = true; api.keys.w = false; api.keys.s = true; api.mouse.down = true; api.mouse.clicked = true; }' +
      '\n  else { api.mouse.clicked = false; }' +
      '\n  update(api, 0.016);' +
      '\n  draw(api, ctx);' +
      '\n}'
  );
  runner(api, ctx);
  if (drawCalls < 10) {
    console.error('drawModel/drawTexture/drawText called too rarely');
    process.exit(2);
  }
  if (hudCalls === 0) {
    console.error('api.setHud() never called');
    process.exit(3);
  }
  const uniqueCoords = new Set(coordsSeen.map(c => c[0] + ':' + c[1]));
  if (coordsSeen.length > 0 && uniqueCoords.size <= 1) {
    console.error('Game entities never moved across 22 frames (static scene)');
    process.exit(4);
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
    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout or f"exit {proc.returncode}").strip()
        return False, err[:240]

    non_empty_lines = [line for line in code.splitlines() if line.strip() and not line.strip().startswith("//")]
    if len(non_empty_lines) < 55:
        return False, f"Код слишком примитивный ({len(non_empty_lines)} строк, нужно минимум 55 строк с полноценной физикой, врагами/целями, коллизиями и прогрессом)"
    if "api.win(" not in code or "api.lose(" not in code:
        return False, "В игре отсутствуют оба исхода завершения: api.win(...) и api.lose(...)"
    if not any(tok in code for tok in ("hitBox", "hitCircle", "api.dist", "Math.hypot", "Math.abs")):
        return False, "Отсутствует логика коллизий / взаимодействия (используй api.hitBox(a, b) или api.dist(...))"
    return True, "ok"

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
        # Автоматически превращаем ошибочный top-level `const foo = ...` в `let foo = ...`,
        # если идентификатор переопределяется ниже в init()/update().
        fixed_lines: list[str] = []
        for idx_line, line in enumerate(code.splitlines()):
            m_const = re.match(r"^const\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=", line)
            if m_const:
                ident = m_const.group(1)
                rest = "\n".join(code.splitlines()[idx_line + 1 :])
                if re.search(rf"\b{re.escape(ident)}\s*(?:=(?!=)|\+=|-=|\*=|/=|\+\+|--)", rest):
                    line = re.sub(r"^const\b", "let", line, count=1)
            fixed_lines.append(line)
        cleaned_code = "\n".join(fixed_lines)
        # Нормализуем частые префикс-опечатки LLM вроде 'hd-hero-ship' -> 'hero-ship'
        known_ids = {sid for sid, _ in KNOWN_SPRITES} | {str(a["id"]) for a in load_assets_catalog()}
        for bad_id, good_id in (
            ("hd-hero-ship", "hero-ship"),
            ("hd-hero-shooter", "hero-shooter"),
            ("hd-hero-brawler", "hero-brawler"),
            ("hd-hero-knight", "hero-knight"),
            ("hd-car-green", "car-green"),
            ("hd-car-red", "car-red"),
            ("hd-car-blue", "car-blue"),
            ("hd-car-police", "car-police"),
            ("hd-enemy-drone", "enemy-drone"),
            ("hd-boss-mech", "boss-mech"),
            ("hd-item-coin", "item-coin"),
            ("hd-nitro-boost", "nitro-boost"),
            ("hd-checker-finish", "tex-checker-finish"),
        ):
            if bad_id not in known_ids and good_id in known_ids:
                cleaned_code = cleaned_code.replace(f"'{bad_id}'", f"'{good_id}'").replace(
                    f'"{bad_id}"', f'"{good_id}"'
                )
        meta["custom"]["code"] = cleaned_code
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
    if not isinstance(meta.get("achievements"), list) or not meta["achievements"]:
        title_clean = str(meta.get("title") or idea[:32] or "Плейс")
        meta["achievements"] = [
            {
                "id": "place_progress",
                "title": "Первые успехи",
                "description": f"Набраны первые очки в «{title_clean}»",
                "trigger": "Игровой прогресс",
                "rewardCoins": 10,
            },
            {
                "id": "place_win",
                "title": "Мастер плейса",
                "description": f"Победа или высокий результат в «{title_clean}»",
                "trigger": "Победа в игре",
                "rewardCoins": 25,
            },
        ]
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
    custom_block = data.get("custom") if isinstance(data.get("custom"), dict) else {}
    raw_title = str(data.get("title") or "").strip()
    data["title"] = synthesize_title_from_details(
        idea,
        raw_title=raw_title,
        code=str(custom_block.get("code") or ""),
        assets_used=list(custom_block.get("assetsUsed") or []),
    )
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
        model: str = "GigaChat",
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
                "model": model,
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
                    "model": model,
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
                "f1",
                "футбол",
                "хоккей",
                "змейк",
                "арканоид",
                "башн",
                "тамагоч",
                "ритм",
                "контр",
                "контер",
                "страйк",
                "cs",
                "лазертаг",
                "шутер",
                "арен",
                "бравл",
                "brawl",
                "танк",
                "майнкрафт",
                "роблокс",
                "выжив",
                "лабиринт",
                "оборон",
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
        tactical_note = (
            "\nПримечание по жанру: если в идее упоминаются популярные 3D-экшены (Counter-Strike, Brawl Stars, Minecraft, Roblox), "
            "адаптируй их в безопасный детский 2D-лазертаг с видом сверху, прицелом за мышкой, укрытиями-ящиками и ботами-роботами (без насилия)."
            if any(
                k in sanitized.cleaned_text.lower()
                for k in ("контр", "контер", "страйк", "cs", "бравл", "brawl", "майнкрафт", "роблокс", "шутер")
            )
            else ""
        )
        user_prompt = (
            f"Создай полноценный, сложный и увлекательный игровой плейс на базе шаблона '{target_tpl}'. "
            f"Идея пользователя: «{sanitized.cleaned_text}». "
            + tactical_note
            + (
                f"\nПодходящие текстуры (api.drawTexture): {tex_hint}.\nПодходящие ассеты (api.drawModel): {spr_hint}."
                if (tex_hint or spr_hint)
                else ""
            )
            + (
                "\nТребования к сложности, деталям и названию: реализуй 95-170 строк рабочего SberScript Engine v3 "
                "(используй api.axisX(), api.axisY(), api.hitBox()/api.hitCircle(), api.emitParticles(), api.spawnFloatingText(), "
                "api.drawBar(), api.drawRing(), api.drawText(), api.setHud(), api.win(), api.lose()); "
                "придумай яркое авторское название (2-5 слов) на основе конкретных деталей мира, транспорта/героя и механик — НЕ копируй текст запроса в title!"
                if use_custom_prompt
                else "\nПридумай выразительное 2-5 словное название игры по её деталям, не копируя запрос."
            )
            + "\nВерни ответ строго по заданному формату."
        )
        gen_model = "GigaChat-2" if use_custom_prompt else "GigaChat"
        raw = self._chat_completion(
            messages=[
                {"role": "system", "content": sys_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.35 if use_custom_prompt else 0.4,
            max_tokens=3600 if use_custom_prompt else 1700,
            model=gen_model,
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
                    curr_raw = raw
                    curr_manifest = manifest
                    for _attempt in range(2):
                        ok_js, js_err = _verify_custom_js_in_node(curr_manifest.custom.code)
                        if ok_js:
                            return curr_manifest
                        fix_prompt = (
                            f"Предыдущий JS-код для игры «{sanitized.cleaned_text}» не прошёл проверку движка/качества:\n"
                            f"{js_err}\n\n"
                            "Доработай игру: сделай 95-170 строк реальной геймплейной логики по SberScript Engine v2 "
                            "(api.axisX(), api.axisY(), api.hitBox(), api.emitParticles(), api.shake(), api.drawBar(), api.drawText(), "
                            "api.setHud(), api.win(), api.lose()); ИИ соперников/врагов без api.keys.*[i], скорости в px/sec (200..420), "
                            "только существующие ID ассетов/текстур. Верни исправленный ```json и полный ```js блок целиком."
                        )
                        curr_raw = self._chat_completion(
                            messages=[
                                {"role": "system", "content": sys_prompt},
                                {"role": "user", "content": user_prompt},
                                {"role": "assistant", "content": curr_raw},
                                {"role": "user", "content": fix_prompt},
                            ],
                            temperature=0.25,
                            max_tokens=3600,
                            model=gen_model,
                        )
                        fixed_parsed = _extract_custom_response(curr_raw, sanitized.cleaned_text)
                        fixed_repaired = _repair_manifest_payload(
                            fixed_parsed, "custom", sanitized.cleaned_text
                        )
                        candidate = GameManifest.model_validate(fixed_repaired)
                        if verify_game_reachability(candidate)[0] and candidate.custom:
                            curr_manifest = candidate
                    ok_final, _ = _verify_custom_js_in_node(curr_manifest.custom.code)
                    if ok_final:
                        return curr_manifest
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

Важно: движок SberScript Engine v3 умеет ВОПЛОЩАТЬ ПОЧТИ ЛЮБУЮ ИДЕЮ РЕБЁНКА В 2D!
НИКОГДА не отказывай ребёнку фразами вроде «не входит в наши возможности», «мы не можем» или «такую игру нельзя»!
Если ребёнок просит известную 3D-игру (например Counter-Strike / Контр-Страйк, Brawl Stars, Minecraft, Roblox, Танки, Geometry Dash, FNaF), всегда радостно поддержи идею и предложи безопасную 2D-адаптацию:
- Counter-Strike / контерстрайк / шутер -> добрый тактический 2D-лазертаг с видом сверху: движение, прицел за мышкой, укрытия из ящиков и команды роботов!
- Minecraft -> 2D-песочница с сеткой блоков, киркой и ресурсами!
- Для всех таких нестандартных идей ставь "template_hint": "custom".

Правила режима "{mode}":
- Если mode="pick": порекомендуй 1-3 подходящих id из каталога в "recommended_ids" и коротко расскажи о них в "reply".
- Если mode="create": на 1-м и 2-м сообщении пользователя ОБЯЗАТЕЛЬНО задай уточняющий вопрос (про карту/уровень, врагов/соперников, ассеты/мемы или темп), поставь "ready_to_build": false и НЕ пиши про старт разработки! Когда в истории уже есть >=2 ответа пользователя и детали понятны, поставь "ready_to_build": true и скажи "Всё понял! Стартую разработку проекта!"."""

        raw = self._chat_completion(
            messages=[{"role": "system", "content": call_system}, *messages[-6:]],
            temperature=0.45,
            max_tokens=500,
            model="GigaChat-2",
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
