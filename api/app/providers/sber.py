from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import time
import uuid
from collections import deque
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
    (("даст", "dust", "плент", "бомб"), ["песок", "пустын", "ящик", "бункер", "crate", "barricade", "topsoldier", "флаг", "бомб", "робот"]),
    (("хотлайн", "маями", "майами", "miami", "комнат", "неон", "киберпанк"), ["кибер", "паркет", "подземел", "спецагент", "ниндз", "дверь", "робот", "молния", "лазер"]),
    (("майнкрафт", "крафт", "шахт", "копа", "кирк"), ["кирпич", "дерево", "трава", "камень", "алмаз", "меч", "факел", "руда"]),
    (("бравл", "brawl", "арен", "дуэл", "кристалл"), ["герой", "кристалл", "щит", "молния", "робот", "кубок"]),
    (("башн", "tower", "оборон", "защит", "td"), ["трава", "кирпич", "замок", "башн", "пушк", "робот", "слайм", "танк", "монет"]),
    (("зомб", "апокалип", "орд", "выжив"), ["зомб", "солдат", "баррикад", "бочк", "асфальт", "пластыр", "лазер"]),
    (("танк", "батал"), ["танк", "снаряд", "баррикада", "бункер", "взрыв"]),
    (("гонк", "болид", "дрифт", "f1", "ралли", "формул"), ["асфальт", "финиш", "трасса", "болид", "ключ", "топливо", "f1"]),
    (("футбол", "стадион", "вратар"), ["футбол", "мяч", "ворота", "кубок"]),
    (("косм", "галакт", "туманност", "планет", "нло"), ["космос", "туманность", "планета", "корабль", "лазер", "комета"]),
    (("больниц", "врач", "клиник", "доктор"), ["больница", "врач", "скорая", "пластырь", "градусник"]),
    (("ферм", "урожа", "сад", "трактор"), ["ферма", "трактор", "солнце", "клубника", "сыр", "мёд"]),
    (("паркур", "платформ", "geometry", "даш", "прыж"), ["трава", "кибер", "кирпич", "герой", "монет", "пила", "флаг"]),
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
Твоя задача: написать ПОЛНОЦЕННУЮ, красивую, детализированную, отзывчивую 2D-игру с нуля на SberScript Engine v4 (ES6+ JS + Canvas 800×480), в которую по-настоящему интересно играть!

Верни ответ СТРОГО в двух блоках (без пояснений вокруг):

Блок 1 — метаданные в ```json (БЕЗ поля code):
```json
{{
  "schema": 1,
  "template": "custom",
  "title": "Выразительное название 2-5 слов ПО ДЕТАЛЯМ МИРА И ЖАНРА",
  "theme": "robots",
  "custom": {{
    "description": "Понятное описание целей игры и управления на русском",
    "controlsHint": "WASD / Стрелки — движение, мышь — прицел, клик / Space — огонь, R — перезарядка",
    "touchPreset": "arcade",
    "assetsUsed": ["hd-hero-topsoldier", "hd-enemy-robot-red", "hd-decor-crate-metal", "tex-sand"]
  }},
  "achievements": [
    {{ "id": "ach_mid", "title": "Уверенный старт", "description": "Первое ключевое достижение в этом плейсе", "trigger": "Событие", "rewardCoins": 15 }},
    {{ "id": "ach_win", "title": "Победа на карте", "description": "Финальная победа в плейсе", "trigger": "Финал", "rewardCoins": 25 }}
  ]
}}
```
(touchPreset: "racing" | "dpad" | "arcade" | "pointer" | "click")

Блок 2 — рабочий игровой JS-код (100–200 строк) в ```js:
```js
let player = null;
// объявляй изменяемые переменные и массивы через let
function init(api) {{ ... }}
function update(api, dt) {{ ... }}
function draw(api, ctx) {{ ... }}
```

ДВИЖОК SBERSCRIPT ENGINE v4 (`api`) — ОБЯЗАТЕЛЬНО ИСПОЛЬЗУЙ ГОТОВЫЕ МОДУЛИ:
- Экран: `api.width` (800), `api.height` (480), `api.time` (секунды), `dt` (~0.016).
- Ввод:
  * `api.axisX()` (`-1..1`), `api.axisY()` (`-1..1`), `api.keys.Space`, `api.keys.Shift`, `api.keys.r`, `api.keys.e` (boolean! НИКОГДА не `keys.ArrowRight[i]`)
  * `api.mouse.x`, `api.mouse.y`, `api.mouse.down`, `api.mouse.clicked`
- Карты, стены и AI-помощники (v4 — спасают от застревания и пустых карт!):
  * `api.parseWallGrid(mapRows, tileSize=40, solidChars='#WC')` -> возвращает массив стен `{{x, y, w, h, ch}}` из массива строк `20×12` (800×480 = 20 колонок × 12 строк по `40px`!).
  * `api.drawTileMap(mapRows, tileSize=40, paletteMap, floorTex)` — одним вызовом рисует бесшовный пол `floorTex` И все 3D-стены/ящики/флаги из `paletteMap` (`{{'#': 'tex-sand', 'C': 'hd-decor-crate-metal', 'A': 'hd-obj-flag-red', 'B': 'hd-obj-flag-green'}}`)! ВСЕГДА передавай сюда МАССИВ СТРОК `MAP` (20×12), НИКОГДА не передавай массив стен `walls`!
  * `api.drawRoadScene({{ bgTex: 'tex-grass', roadTex: 'tex-asphalt', scroll: roadScroll, lanes: 4, roadLeft: 140, roadWidth: 520, finishY: yOrNull }})` — готовая вертикальная гоночная трасса 800×480 с обочиной, 4 полосами и поребриками!
  * `api.drawTowerPath(waypoints, 44, '#475569', '#1E293B')` — широкая дорога для Tower Defense по точкам `{{x, y}}`.
  * `api.drawBuildPad(x, y, 46, isBuilt, canAfford, level, cost)` — заметная интерактивная площадка для постройки башни в Tower Defense.
  * `api.drawSkyBackdrop('#0284C7', '#BAE6FD')` — градиент дневного неба с облаками (для Minecraft 2D и платформеров, НИКОГДА не рисуй небо травой `tex-grass`!).
  * `api.drawFootballPitch()` — полноценный зелёный стадион с разметкой поля, штрафными зонами и воротами.
  * `api.moveAndSlide(entity, vx, vy, walls, dt)` — ПЛАВНОЕ скольжение игрока/бота вдоль стен без застревания!
  * `api.stepBullets(bullets, walls, targets, dt, onHitTarget)` — безопасное движение пуль, удаление за экраном и в стенах с искрами, урон по `targets` (`t.hp -= b.damage`)! НИКОГДА не вызывай `.splice()` внутри `.forEach()`!
  * `api.stepBotAI(bot, player, walls, dt, {{ speed: 95, vision: 380, stopDist: 130, fireRate: 1.2 }})` -> двигает бота по линии видимости с обходом стен, возвращает `true`, если пора стрелять!
  * `api.hasLineOfSight(x1, y1, x2, y2, walls)` и `api.hitsAny(x, y, r, walls)`
- Визуал, эффекты и тактический HUD (Engine v4):
  * `api.drawShadow(cx, cy, rx=16, ry=7)` — тень под героем, ботами и машинами!
  * `api.drawCrosshair(x, y, '#4ADE80', 7)` — чёткий прицел в `(api.mouse.x, api.mouse.y)`!
  * `api.drawMinimap(658, 12, 130, 78, walls, enemies, player)` — живая мини-карта (радар) в углу!
  * `api.drawNeonGlowLine(x1, y1, x2, y2, color, width)` — светящиеся неоновые трассеры/лазеры!
  * `api.drawBadge(text, x, y, bgColor, textColor)` — аккуратные плашки зон (`ПЛЕНТ A`, `ПЛЕНТ B`, `КОМБО x3`, `ПИТ-СТОП`)!
  * `api.drawTexture(texId, x, y, w, h, tileSize)`, `api.drawModel(spriteId, x, y, w, h, angleRad)`, `api.drawSpriteCentered(id, cx, cy, w, h, ang)`
  * `api.drawRect`, `api.drawCircle`, `api.drawLine`, `api.drawRing`, `api.drawGrid`, `api.drawPolygon`, `api.drawBar`, `api.drawText`
  * `api.emitParticles(x, y, color, count)`, `api.spawnFloatingText(text, x, y, color)`, `api.shake(power)`, `api.playSound('pickup'|'shoot'|'hit'|'jump'|'boost'|'win'|'lose')`
- Завершение и HUD:
  * `api.setHud({{ score: number, hp: number, progress: 0..100, label: 'строка статуса' }})` — каждый кадр!
  * `api.unlockAchievement(id, title, description, rewardCoins)`, `api.win(score, msg)`, `api.lose(score, msg)`.
- Камера, большие карты и сюжет (Engine v6):
  * `api.world` — готовый JSON уровней/сюжета от Этапа 1 (`levels[]`, `legend`, `floorTex`, `dialogues`, `quests`, `worldWidth`, `worldHeight`).
  * `api.followCamera(player, worldW, worldH)` в `update`, затем `api.beginWorld()` перед отрисовкой карты/объектов и `api.endWorld()` перед UI/радаром/прицелом в `draw`! Для прицеливания с камерой используй `api.mouse.worldX`, `api.mouse.worldY`.
  * `api.startDialogue(nodeId)` и `api.isDialogueOpen()`: когда диалог открыт, не двигай врагов (`if (api.isDialogueOpen()) return;`) — движок сам нарисует окно диалога с вариантами `[1..4]` и применит `effects` в `api.storyFlags`, `api.inventory`, `api.relations`, `api.consumeDialogueScore()`, `api.consumePendingLevel()`!

КАК ДЕЛАТЬ РАЗНЫЕ ЖАНРЫ ПО-НАСТОЯЩЕМУ КРУТО:
1) **CS 2 / Dust 2 / Тактический шутер (вид сверху):**
   - Используй 20×12 карту `MAP` (`40px` тайл) с двумя плентами `A` и `B`, центром Mid, стенами `#` (`tex-sand`) и ящиками `C` (`hd-decor-crate-metal`) поверх пола `tex-desert-dunes`.
   - Игрок: `hd-hero-topsoldier` (`w:34, h:34, hp:5, ammo:15`), стреляет к мышке, перезарядка по `R` или автоматически с `api.drawRing(...)`, враги-роботы: `hd-enemy-robot-red` / `hd-enemy-uav-strike` с `api.stepBotAI`, радар `api.drawMinimap`, прицел `api.drawCrosshair`, захват/разминирование зон A и B (`E` или удержание 2 сек рядом с точкой) + волны ботов!
2) **Hotline Miami / Неоновые комнаты:**
   - 20×12 карта комнат с проходами и дверями (`tex-parquet-floor` или `tex-dungeon-stone`, стены `#` ярким неоном `#EC4899` / `#22D3EE`), рывок `Shift`, скорострельные неоновые трассеры `api.drawNeonGlowLine`, комбо-счётчик (очки × комбо за быструю зачистку), враги с пулями и патрулями в комнатах, смена 3 этажей!
3) **Гонки / Формула 1 / Ралли:**
   - Фон и трасса: `api.drawRoadScene({{ bgTex: 'tex-grass', roadTex: 'tex-asphalt', scroll: roadScroll, lanes: 4, roadLeft: 140, roadWidth: 520, finishY: ... }})`.
   - Игрок `car-green` остаётся внизу экрана (`p.y = 376`, НИКОГДА не сдвигай `p.y` вверх и не передавай `400 - progress`!). Меняй только `p.x`, а трассу и соперников двигай сверху вниз (`roadScroll += p.speed * dt; enemy.y += (p.speed - enemy.speed) * dt`)!
4) **Minecraft 2D / Песочница:**
   - Создавай ПОЛНУЮ 20×12 карту циклом (`for (let r = 4; r < 12; r++) for (let c = 0; c < 20; c++) walls.push({{ x: c*40, y: r*40, w: 40, h: 40, id: ... }})`) — НИКОГДА не пиши ручной короткий массив!
   - В `draw(api)`: вызови `api.drawSkyBackdrop('#0EA5E9', '#BAE6FD')` и `api.drawTileMap(walls, 40, {{}}, false)`. Коллизии `api.moveAndSlide(player, api.axisX() * 175, player.vy, walls, dt)`.
5) **Tower Defense / Защита базы:**
   - Вызови `api.drawTexture('tex-grass', 0, 0, 800, 480, 96)` и `api.drawTowerPath(PATH, 44, '#475569', '#1E293B')`, замок (`hd-decor-castle`) в конце `PATH` и 6 площадок ВНЕ дороги через `api.drawBuildPad(...)` + `api.drawTurret(...)`.
   - Врагов двигай ТОЛЬКО через `const mv = api.moveToward(en.x, en.y, tgt.x - 16, tgt.y - 16, en.speed, dt)` — НИКОГДА не пиши `(tgt.x - en.x) * en.speed * dt`!
6) **Футбол / Бравл Старс / Платформер / Зомби / Кликер:** используй ТОЛЬКО существующие ID (`hd-hero-blue`, `hd-enemy-robot-red`, `hd-hero-pink`, `hd-fantasy-ninja`), не умножай скорость на `dt` дважды!

ОБРАЗЕЦ КАРТЫ + БОЯ В СТИЛЕ DUST 2 / HOTLINE (ОБРАТИ ВНИМАНИЕ НА КАЧЕСТВО):
```js
let MAP = [
  "####################",
  "#A...C....#....C..B#",
  "#..#......#......#.#",
  "#..#..C.......C..#.#",
  "#.....##.....##....#",
  "#..C...........C...#",
  "#....##.......##...#",
  "#..#.....C.C.....#.#",
  "#..#.............#.#",
  "#.....#.......#....#",
  "#..C..#...P...#..C.#",
  "####################"
];
let walls = [], p = null, enemies = [], bullets = [], enemyBullets = [], siteA = null, siteB = null, score = 0, plant = 0, round = 1;
function spawnWave(r, api) {{
  enemies = [];
  const pts = [{{x:80,y:80}},{{x:680,y:80}},{{x:240,y:200}},{{x:540,y:200}},{{x:120,y:360}},{{x:640,y:360}}];
  for (let i = 0; i < Math.min(pts.length, 3 + r); i++) {{
    enemies.push({{ id: i + 1, x: pts[i].x, y: pts[i].y, w: 32, h: 32, hp: 2 + r, maxHp: 2 + r, angle: 0, cd: 0.8 + i * 0.2, speed: 85 + r * 12, model: i % 2 ? 'hd-enemy-uav-strike' : 'hd-enemy-robot-red' }});
  }}
}}
function init(api) {{
  walls = api.parseWallGrid(MAP, 40, '#C');
  p = {{ x: 382, y: 396, w: 32, h: 32, hp: 6, maxHp: 6, ammo: 15, maxAmmo: 15, reloadT: 0, cd: 0, angle: 0, invuln: 0 }};
  siteA = {{ x: 48, y: 48, w: 48, h: 48, captured: false }};
  siteB = {{ x: 704, y: 48, w: 48, h: 48, captured: false }};
  bullets = []; enemyBullets = []; score = 0; plant = 0; round = 1;
  spawnWave(1, api);
}}
function update(api, dt) {{
  const spd = api.keys.Shift ? 280 : 195;
  api.moveAndSlide(p, api.axisX() * spd, api.axisY() * spd, walls, dt);
  p.angle = api.angleTo(p.x + 16, p.y + 16, api.mouse.x, api.mouse.y);
  if (p.cd > 0) p.cd -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.reloadT > 0) {{ p.reloadT -= dt; if (p.reloadT <= 0) p.ammo = p.maxAmmo; }}
  else if (api.keys.r && p.ammo < p.maxAmmo) p.reloadT = 0.9;
  if ((api.mouse.down || api.mouse.clicked || api.keys.Space) && p.cd <= 0 && p.reloadT <= 0) {{
    if (p.ammo > 0) {{
      p.ammo--; p.cd = 0.16;
      bullets.push({{ x: p.x + 16, y: p.y + 16, angle: p.angle, speed: 560, damage: 1, r: 5 }});
      api.playSound('shoot');
      if (p.ammo === 0) p.reloadT = 0.9;
    }}
  }}
  api.stepBullets(bullets, walls, enemies, dt, (en, b, idx) => {{
    api.emitParticles(en.x + 16, en.y + 16, '#FACC15', 7);
    api.spawnFloatingText('-1', en.x + 16, en.y, '#FACC15');
    if (en.hp <= 0) {{
      score += 50; enemies.splice(idx, 1); api.playSound('pickup');
      api.emitParticles(en.x + 16, en.y + 16, '#F97316', 14);
    }} else api.playSound('hit');
  }});
  enemies.forEach(en => {{
    if (api.stepBotAI(en, p, walls, dt, {{ speed: en.speed, vision: 420, fireRate: 1.35 }})) {{
      enemyBullets.push({{ x: en.x + 16, y: en.y + 16, angle: en.angle, speed: 290, damage: 1, r: 5 }});
    }}
  }});
  api.stepBullets(enemyBullets, walls, [p], dt, () => {{
    if (p.invuln <= 0) {{ p.invuln = 0.6; p.hp--; api.shake(7); api.playSound('hit'); }}
  }});
  if (api.dist(p.x + 16, p.y + 16, siteA.x + 24, siteA.y + 24) < 42 && !siteA.captured) {{
    plant += dt * 45;
    if (plant >= 100) {{ siteA.captured = true; plant = 0; score += 120; api.unlockAchievement('site_a', 'Плент A захвачен', 'Точка A под контролем', 15); }}
  }}
  if (enemies.length === 0) {{
    if (round < 3) {{ round++; p.hp = Math.min(p.maxHp, p.hp + 2); spawnWave(round, api); api.spawnFloatingText('РАУНД ' + round, 400, 220, '#4ADE80'); }}
    else api.win(score + p.hp * 40, 'Карта зачищена! Все раунды выиграны!');
  }}
  if (p.hp <= 0) api.lose(score, 'Боты оказались сильнее — используй ящики-укрытия!');
  api.setHud({{ score: score, hp: p.hp, progress: Math.min(100, Math.round(((round - 1) * 33) + (siteA.captured ? 15 : 0))), label: 'Раунд ' + round + '/3 · Патроны ' + p.ammo + '/' + p.maxAmmo }});
}}
function draw(api, ctx) {{
  api.drawTileMap(MAP, 40, {{ '#': 'tex-sand', 'C': 'hd-decor-crate-metal', 'A': 'hd-obj-flag-red', 'B': 'hd-obj-flag-green' }}, 'tex-desert-dunes');
  api.drawBadge(siteA.captured ? 'A OK' : 'ПЛЕНТ A', 60, 24, siteA.captured ? '#15803D' : '#991B1B', '#FFFFFF');
  api.drawBadge('ПЛЕНТ B', 724, 24, '#1E3A8A', '#FFFFFF');
  enemies.forEach(en => {{
    api.drawShadow(en.x + 16, en.y + 30, 14, 6);
    api.drawModel(en.model, en.x, en.y, en.w, en.h, en.angle);
    api.drawBar(en.x, en.y - 8, 32, 4, en.hp / en.maxHp, '#EF4444');
  }});
  api.drawShadow(p.x + 16, p.y + 30, 14, 6);
  if (p.invuln <= 0 || Math.floor(api.time * 16) % 2 === 0) api.drawModel('hd-hero-topsoldier', p.x, p.y, p.w, p.h, p.angle);
  bullets.forEach(b => api.drawNeonGlowLine(b.x - Math.cos(b.angle) * 10, b.y - Math.sin(b.angle) * 10, b.x + Math.cos(b.angle) * 8, b.y + Math.sin(b.angle) * 8, '#38BDF8', 2.5));
  enemyBullets.forEach(b => api.drawCircle(b.x, b.y, 4.5, '#FB7185', '#FFFFFF', 1));
  if (p.reloadT > 0) api.drawRing(p.x + 16, p.y + 16, 22, 1 - p.reloadT / 0.9, '#FACC15', 3);
  if (plant > 0) api.drawBar(p.x - 10, p.y - 14, 52, 6, plant / 100, '#22C55E');
  api.drawMinimap(656, 392, 132, 76, walls, enemies, p);
  api.drawCrosshair(api.mouse.x, api.mouse.y, '#4ADE80', 7);
}}
```

КРИТИЧЕСКИЕ ЗАПРЕТЫ (ЕСЛИ НАРУШИШЬ — КОД ОТКЛОНИТСЯ):
1. НИКОГДА не рисуй игрока в фиксированных `(400, 240)` — всегда `player.x, player.y`!
2. НИКОГДА не вызывай `.splice()` внутри `.forEach()`! Используй `api.stepBullets` или обратный цикл `for (let i = arr.length - 1; i >= 0; i--)`.
3. ОБЯЗАТЕЛЬНО закрашивай фон каждый кадр (`api.drawTileMap(...)` или `api.drawTexture(..., 0, 0, 800, 480, 96)`), НЕ оставляй пустой чёрный фон!
4. Используй ТОЛЬКО существующие ассеты из подсказки (НИКОГДА не ставь `hd-fantasy-compass` вместо солдата и `hd-enemy-ship-red` вместо бандита!).
5. Все поля (`hp`, `maxHp`, `progress`, `speed`, `w`, `h`) инициализируй сразу (никаких `undefined - 1 = NaN`)!
6. Скорости в `px/sec` (`120..560`), никогда `api.keys.*[i]`, `fetch`, `document`, `localStorage`, внешние URL."""


_WORLD_ARCHITECT_PROMPT = """Ты — Stage 1 Архитектор Миров и Сюжета (Level & Story Architect) платформы Сбер Игры (SberScript Engine v6).
Твоя задача: спроектировать ПОЛНУЮ, БОГАТУЮ структуру игрового мира `worldData` в формате строго ОДНОГО JSON-объекта (без JS-кода!).

ГЛАВНОЕ ПРАВИЛО БЕЗ ОТКАЗОВ:
- Никогда НЕ отказывайся от идеи игрока! Любую взрослую/военную/3D-игру (CS2 / Dust 2, Hotline Miami, Doom, GTA, FNaF, Brawl Stars, Minecraft, RPG, Хоррор, Детектив) бережно переноси в безопасную стилизованную 2D-игру (лазертаг, кибер-боты, приключенческий квест) с крутыми уровнями и сюжетом.

ФОРМАТ ОТВЕТА — ТОЛЬКО ОДИН JSON-ОБЪЕКТ:
{
  "title": "Выразительное название 2-5 слов",
  "description": "Короткое описание цели и управления",
  "theme": "cyber" | "space" | "jungle" | "castle" | "desert" | "neon" | "city",
  "viewMode": "topdown" | "side_platformer" | "vertical_road" | "arena" | "fixed_scene",
  "mechanics": "Кратко опиши главную механику, управление, взаимодействие с миром и условия победы/поражения",
  "skyColors": ["#0F172A", "#1E293B"],
  "tileSize": 40,
  "worldWidth": 1200 (800 для фиксированного экрана или 1000..1600 для больших миров с камерой),
  "worldHeight": 720 (480 для фиксированного экрана или 640..960 для больших миров с камерой),
  "floorTex": "ID_текстуры_пола",
  "legend": { "#": "ID_текстуры_или_HEX", "C": "hd-decor-crate-metal", "B": "hd-obj-barricade", "D": "hd-obj-door-closed" },
  "playerSprite": "ID_спрайта_героя",
  "levels": [
    {
      "name": "Название уровня / локации",
      "grid": ["20..40 символов в строке, строк 12..24. '.' = проход, '#' = стена, 'C' = ящик, 'D' = дверь"],
      "playerStart": {"x": 80, "y": 80},
      "exit": {"x": 700, "y": 400, "sprite": "hd-obj-flag-green"},
      "zones": [{"id": "A", "name": "Плент A", "x": 1000, "y": 160, "r": 70, "sprite": "hd-obj-flag-red", "type": "plant"}],
      "enemies": [{"id": "e1", "sprite": "hd-enemy-robot-red", "x": 420, "y": 240, "hp": 3, "speed": 115}],
      "pickups": [{"id": "k1", "sprite": "item-key", "x": 260, "y": 320, "type": "key", "value": 1}],
      "npcs": [{"id": "n1", "name": "Информатор", "sprite": "hd-hero-blue", "x": 180, "y": 160, "dialogueId": "intro"}],
      "boss": {"sprite": "boss-mech", "name": "Меха-Страж", "x": 620, "y": 120, "hp": 18, "speed": 90}
    }
  ],
  "dialogues": {
    "intro": {
      "speaker": "Командир",
      "portrait": "hd-hero-topsoldier",
      "text": "Вводная реплика персонажа (1-2 предложения).",
      "choices": [
        {"text": "Вариант ответа 1", "next": "plan_a", "effects": {"setFlag": "chose_a", "rewardScore": 25}},
        {"text": "Вариант ответа 2", "next": "plan_b", "effects": {"setFlag": "chose_b", "giveItem": "key_card"}}
      ]
    }
  },
  "quests": [{"id": "q1", "title": "Главная задача уровня", "goalFlag": "mission_done"}],
  "achievements": [{"id": "ach_1", "title": "Тактик", "desc": "Выполнить основную задачу"}]
}

ВАЖНЫЕ ТРЕБОВАНИЯ (ТЫ ПРОЕКТИРУЕШЬ ЛЮБУЮ ИГРУ СВОБОДНО):
1. Сам выбери подходящий `viewMode` под идею: `topdown` (вид сверху с картой и камерой), `side_platformer` (вид сбоку с гравитацией и прыжками), `vertical_road` (дорога/трасса сверху вниз), `arena` (арена с волнами) или `fixed_scene` (кликер/рыбалка/готовка/головоломка на одном экране).
2. Для больших карт/исследований ставь `worldWidth: 1000..1600`, `worldHeight: 640..960` и делай `grid` ровно `(worldHeight/40)` строк по `(worldWidth/40)` символов с широкими проходами (>= 2 клеток) между стартом, зонами, NPC и выходом. Не замуровывай игрока!
3. Если игре подходят сюжет, персонажи, квест, расследование или обучение — опиши ветвящееся дерево в `dialogues` (2..6 узлов с `choices[]`, `next` и `effects`) и `npcs[]` с `dialogueId`.
4. Можешь добавлять в `levels[0]` любые нужные под твою механику массивы (`obstacles`, `path`, `pads`, `opponents`, `clues`, `stations`, `targets`, `waves`) и подробно расписывать `mechanics` — Stage 2 программист реализует именно твой дизайн!
5. Используй ТОЛЬКО реальные ID текстур и спрайтов из списка доступных ассетов. На наземные карты не ставь космолёты, и не ставь одинаковую текстуру в `floorTex` и `legend["#"]`."""


def _theme_floor_and_wall(idea: str) -> tuple[str, str, str, str]:
    low = idea.lower()
    if any(k in low for k in ("даст", "dust", "пустын", "песк")):
        return "desert", "tex-desert-dunes", "tex-sand", "hd-hero-topsoldier"
    if any(k in low for k in ("кс", "cs", "контр", "контер", "страйк", "лазертаг")):
        return "desert", "tex-desert-dunes", "tex-sand", "hd-hero-topsoldier"
    if any(k in low for k in ("хотлайн", "маями", "майами", "miami", "неон", "кибер")):
        return "neon", "tex-parquet-floor", "#F43F5E", "hd-hero-hitman"
    if any(k in low for k in ("зомб", "апокалип", "улиц", "город")):
        return "city", "tex-asphalt", "hd-obj-barricade", "hd-hero-topsoldier"
    if any(k in low for k in ("замок", "рыцар", "подземел", "квест", "сюжет", "истор", "rpg", "диалог")):
        return "castle", "tex-dungeon-stone", "tex-brick-castle", "hero-knight"
    if any(k in low for k in ("косм", "галакт", "звезд", "планет", "нло")):
        return "space", "tex-space-stars", "tex-cyber-grid", "hero-ship"
    return "cyber", "tex-grass", "tex-brick-castle", "hd-hero-blue"


def _make_grid_template(cols: int, rows: int, big_dust: bool = False) -> list[str]:
    grid = [["." for _ in range(cols)] for _ in range(rows)]
    for c in range(cols):
        grid[0][c] = "#"
        grid[rows - 1][c] = "#"
    for r in range(rows):
        grid[r][0] = "#"
        grid[r][cols - 1] = "#"
    if big_dust:
        # Dust 2 style mid, long A, tunnel B with wide connecting corridors
        mid_c = cols // 2
        mid_r = rows // 2
        for r in range(2, rows - 2):
            if r not in (mid_r - 1, mid_r, 3, rows - 4):
                grid[r][mid_c - 3] = "#"
                grid[r][mid_c + 3] = "#"
        for c in range(3, cols - 3):
            if c not in (4, 5, mid_c, cols - 5, cols - 6):
                grid[mid_r][c] = "#" if c % 3 != 0 else "C"
        for cr, cc in ((3, 6), (4, cols - 7), (rows - 4, 6), (rows - 4, cols - 7), (mid_r - 2, mid_c)):
            if 1 < cr < rows - 2 and 1 < cc < cols - 2:
                grid[cr][cc] = "C"
    else:
        mid_c = cols // 2
        mid_r = rows // 2
        for r in range(2, rows - 2):
            if r not in (mid_r - 1, mid_r):
                grid[r][mid_c] = "#"
        for cc, cr in ((4, 3), (4, rows - 4), (cols - 5, 3), (cols - 5, rows - 4)):
            if 1 < cr < rows - 2 and 1 < cc < cols - 2:
                grid[cr][cc] = "C"
    return ["".join(row) for row in grid]


def _carve_walkable_path(
    grid_rows: list[list[str]],
    start_rc: tuple[int, int],
    goal_rc: tuple[int, int],
    solid_chars: set[str],
) -> None:
    """Гарантирует проходимость между start_rc и goal_rc (0-1 BFS, ломает минимум стен при изоляции)."""
    rows = len(grid_rows)
    cols = len(grid_rows[0]) if rows else 0
    if rows < 3 or cols < 3:
        return
    sr = max(1, min(rows - 2, start_rc[0]))
    sc = max(1, min(cols - 2, start_rc[1]))
    gr = max(1, min(rows - 2, goal_rc[0]))
    gc = max(1, min(cols - 2, goal_rc[1]))
    grid_rows[sr][sc] = "."
    grid_rows[gr][gc] = "."

    # Быстрая обычная проверка достижимости
    seen = {(sr, sc)}
    q = deque([(sr, sc)])
    while q:
        r, c = q.popleft()
        if (r, c) == (gr, gc):
            return
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 1 <= nr < rows - 1 and 1 <= nc < cols - 1 and (nr, nc) not in seen:
                if grid_rows[nr][nc] not in solid_chars:
                    seen.add((nr, nc))
                    q.append((nr, nc))

    # 0-1 BFS с минимальным проломом внутренних стен
    dist: dict[tuple[int, int], int] = {(sr, sc): 0}
    parent: dict[tuple[int, int], tuple[int, int] | None] = {(sr, sc): None}
    dq = deque([(sr, sc)])
    while dq:
        r, c = dq.popleft()
        if (r, c) == (gr, gc):
            break
        cur_d = dist[(r, c)]
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if not (1 <= nr < rows - 1 and 1 <= nc < cols - 1):
                continue
            cost = 1 if grid_rows[nr][nc] in solid_chars else 0
            nd = cur_d + cost
            if nd < dist.get((nr, nc), 10**9):
                dist[(nr, nc)] = nd
                parent[(nr, nc)] = (r, c)
                if cost == 0:
                    dq.appendleft((nr, nc))
                else:
                    dq.append((nr, nc))
    cur: tuple[int, int] | None = (gr, gc)
    while cur is not None:
        rr, cc = cur
        if grid_rows[rr][cc] in solid_chars:
            grid_rows[rr][cc] = "."
        cur = parent.get(cur)


def _fallback_world_data(idea: str) -> dict[str, Any]:
    low = idea.lower()
    theme, floor_tex, wall_val, hero_spr = _theme_floor_and_wall(idea)
    is_big = any(k in low for k in ("даст", "dust", "больш", "открыт", "рпг", "rpg", "сюжет", "особняк", "город"))
    cols, rows = (30, 18) if is_big else (20, 12)
    tile = 40
    world_w, world_h = cols * tile, rows * tile
    is_dust = any(k in low for k in ("даст", "dust", "кс", "cs", "плент", "контр", "контер"))
    grid = _make_grid_template(cols, rows, big_dust=is_dust)
    zones = []
    if is_dust:
        zones = [
            {"id": "A", "name": "Плент A", "x": world_w - 160, "y": 140, "r": 72, "sprite": "hd-obj-flag-red", "type": "plant"},
            {"id": "B", "name": "Плент B", "x": world_w - 160, "y": world_h - 140, "r": 72, "sprite": "hd-obj-flag-green", "type": "plant"},
        ]
    is_story = any(k in low for k in ("сюжет", "диалог", "квест", "истор", "выбор", "персонаж", "замок", "тайн", "npc", "нпс"))
    dialogues: dict[str, Any] = {}
    npcs: list[dict[str, Any]] = []
    if is_story or is_dust:
        dialogues = {
            "intro": {
                "speaker": "Координатор",
                "portrait": hero_spr,
                "text": "Впереди зона задания. Выбери тактику перед началом операции.",
                "choices": [
                    {"text": "Идти в разведку (+25 очков)", "next": "scout", "effects": {"setFlag": "scout_mode", "rewardScore": 25}},
                    {"text": "Взять ключ доступа (+ключ)", "next": "", "effects": {"giveItem": "key_card", "setFlag": "has_key"}},
                ],
            },
            "scout": {
                "speaker": "Координатор",
                "portrait": hero_spr,
                "text": "Отлично, сектор открыт. Двигайся к точке выхода и следи за радаром!",
                "choices": [],
                "next": "",
            },
        }
        npcs = [{"id": "guide", "name": "Координатор", "sprite": "hd-hero-blue", "x": 150, "y": 120, "dialogueId": "intro"}]

    enemies = [
        {"id": "e1", "sprite": "hd-enemy-robot-red", "x": int(world_w * 0.55), "y": 160, "hp": 3, "speed": 110},
        {"id": "e2", "sprite": "hd-enemy-uav-strike", "x": int(world_w * 0.72), "y": world_h - 160, "hp": 3, "speed": 120},
        {"id": "e3", "sprite": "hd-fantasy-ninja" if theme in ("neon", "castle") else "hd-enemy-robot-red", "x": int(world_w * 0.8), "y": int(world_h * 0.5), "hp": 4, "speed": 125},
    ]
    lvl: dict[str, Any] = {
        "name": "Сектор 1",
        "grid": grid,
        "playerStart": {"x": 80, "y": world_h // 2 - 20},
        "exit": {"x": world_w - 120, "y": world_h // 2 - 20, "sprite": "hd-obj-flag-green"},
        "zones": zones,
        "enemies": enemies,
        "pickups": [
            {"id": "c1", "sprite": "hd-item-coin-gold", "x": int(world_w * 0.35), "y": 120, "type": "coin", "value": 15},
            {"id": "m1", "sprite": "item-medkit", "x": int(world_w * 0.6), "y": world_h - 120, "type": "medkit", "value": 2},
        ],
        "npcs": npcs,
    }
    if any(k in low for k in ("гон", "формул", "f1", "дрифт", "ралли")):
        lvl["opponents"] = [
            {"sprite": "car-red", "x": 185, "y": 80, "speed": 215},
            {"sprite": "car-blue", "x": 315, "y": 150, "speed": 200},
            {"sprite": "car-police", "x": 445, "y": 230, "speed": 190},
        ]
        lvl["targetDist"] = 3600
    elif any(k in low for k in ("башн", "tower", "оборон", "защит")):
        lvl["path"] = [{"x": 40, "y": 120}, {"x": 280, "y": 120}, {"x": 280, "y": 340}, {"x": 560, "y": 340}, {"x": 560, "y": 190}, {"x": 720, "y": 190}]
        lvl["pads"] = [{"x": 160, "y": 195, "cost": 40}, {"x": 160, "y": 55, "cost": 40}, {"x": 410, "y": 265, "cost": 40}, {"x": 410, "y": 405, "cost": 40}, {"x": 635, "y": 270, "cost": 40}, {"x": 440, "y": 125, "cost": 40}]

    return {
        "title": "",
        "description": "Игровой мир SberScript v6 с картой, объектами и сюжетными событиями.",
        "theme": theme,
        "tileSize": tile,
        "worldWidth": world_w,
        "worldHeight": world_h,
        "floorTex": floor_tex,
        "legend": {"#": wall_val, "C": "hd-decor-crate-metal", "B": "hd-obj-barricade", "D": "hd-obj-door-closed"},
        "playerSprite": hero_spr,
        "levels": [lvl],
        "dialogues": dialogues,
        "quests": [{"id": "q1", "title": "Пройти сектор и победить противников", "goalFlag": "level_clear"}],
        "achievements": [{"id": "ach_first", "title": "Первый шаг", "desc": "Успешно завершить миссию"}],
    }


def _safe_int(val: Any, default: int, lo: int | None = None, hi: int | None = None) -> int:
    try:
        if isinstance(val, bool) or val is None:
            num = default
        elif isinstance(val, (int, float)):
            num = int(val)
        else:
            m = re.search(r"-?\d+(?:\.\d+)?", str(val))
            num = int(float(m.group(0))) if m else default
    except Exception:
        num = default
    if lo is not None:
        num = max(lo, num)
    if hi is not None:
        num = min(hi, num)
    return num


def _validate_and_normalize_world_data(
    raw_world: dict[str, Any] | None, idea: str
) -> dict[str, Any]:
    """Проверяет, очищает и ремонтирует worldData Stage 1: ID ассетов, размеры сетки, проходимость BFS и диалоги."""
    base = _fallback_world_data(idea)
    src = dict(raw_world) if isinstance(raw_world, dict) else {}

    catalog = load_assets_catalog()
    tex_ids = {str(a["id"]) for a in catalog if a.get("kind") == "texture"}
    spr_ids = {sid for sid, _ in KNOWN_SPRITES} | {str(a["id"]) for a in catalog if a.get("kind") in ("sprite", "meme")}
    all_ids = tex_ids | spr_ids

    low = idea.lower()
    skip_bfs = any(k in low for k in ("гон", "формул", "f1", "дрифт", "ралли", "майнкрафт", "шахт", "копа", "башн", "tower", "паркур", "geometry", "даш", "футбол", "косм"))

    theme = str(src.get("theme") or base["theme"]).strip().lower()
    if theme not in ("cyber", "space", "jungle", "castle", "desert", "neon", "city"):
        theme = base["theme"]

    tile_size = 40
    is_space_idea = theme == "space" or any(
        k in low for k in ("косм", "галакт", "звезд", "планет", "нло", "перехватчик")
    )
    space_only_sprites = {
        "hero-ship", "hd-hero-ship-green", "enemy-flyer", "enemy-drone",
        "hd-enemy-ship-red", "enemy-asteroid", "hd-enemy-meteor-big", "hd-enemy-uav-scout",
    }

    def _is_space_sprite(sid: str) -> bool:
        return sid in space_only_sprites or any(
            tok in sid for tok in ("ship", "meteor", "asteroid", "flyer")
        )

    floor_tex = str(src.get("floorTex") or base["floorTex"]).strip()
    if floor_tex not in tex_ids:
        floor_tex = base["floorTex"]

    player_spr = str(src.get("playerSprite") or base["playerSprite"]).strip()
    if player_spr not in spr_ids or (not is_space_idea and _is_space_sprite(player_spr)):
        player_spr = base["playerSprite"]

    raw_legend = src.get("legend") if isinstance(src.get("legend"), dict) else {}
    legend: dict[str, str] = dict(base["legend"])
    for k, v in raw_legend.items():
        ch = str(k)[:1]
        if not ch or ch in (".", " "):
            continue
        val = str(v).strip()
        if val in all_ids or re.fullmatch(r"#[0-9a-fA-F]{3,8}", val):
            legend[ch] = val
    if legend.get("#") == floor_tex:
        legend["#"] = base["legend"]["#"] if base["legend"]["#"] != floor_tex else "#334155"
    solid_chars = (set(legend.keys()) - {".", " ", "D"}) | {"#", "C", "B", "W", "X"}

    raw_levels = src.get("levels") if isinstance(src.get("levels"), list) and src["levels"] else base["levels"]
    norm_levels: list[dict[str, Any]] = []
    max_w = _safe_int(src.get("worldWidth"), _safe_int(base.get("worldWidth"), 800), 800, 2000)
    max_h = _safe_int(src.get("worldHeight"), _safe_int(base.get("worldHeight"), 480), 480, 1200)

    for idx_l, raw_lvl in enumerate(raw_levels[:4]):
        if not isinstance(raw_lvl, dict):
            continue
        lvl_fallback = base["levels"][0]
        raw_grid = raw_lvl.get("grid") if isinstance(raw_lvl.get("grid"), list) else []
        str_rows = [str(r) for r in raw_grid if isinstance(r, str) and r.strip()]
        if not str_rows:
            str_rows = list(lvl_fallback["grid"])

        target_cols = max(20, min(46, max((len(r) for r in str_rows), default=20)))
        target_rows = max(12, min(28, len(str_rows)))
        grid_matrix: list[list[str]] = []
        for r_i in range(target_rows):
            line = str_rows[r_i] if r_i < len(str_rows) else ("#" + "." * (target_cols - 2) + "#")
            line = line[:target_cols].ljust(target_cols, ".")
            row_chars = [ch if (ch == "." or ch == "D" or ch in legend) else "#" for ch in line]
            grid_matrix.append(row_chars)

        w_lvl = target_cols * tile_size
        h_lvl = target_rows * tile_size
        if idx_l == 0:
            max_w = max(800, w_lvl)
            max_h = max(480, h_lvl)

        def clamp_pt(pt: Any, default_pt: dict[str, Any]) -> tuple[int, int]:
            d_x = _safe_int(default_pt.get("x"), 80)
            d_y = _safe_int(default_pt.get("y"), 80)
            if isinstance(pt, dict):
                px = _safe_int(pt.get("x"), d_x)
                py = _safe_int(pt.get("y"), d_y)
            else:
                px, py = d_x, d_y
            return (
                max(tile_size, min(w_lvl - tile_size * 2, px)),
                max(tile_size, min(h_lvl - tile_size * 2, py)),
            )

        sx, sy = clamp_pt(raw_lvl.get("playerStart"), {"x": 80, "y": h_lvl // 2 - 20})
        ex, ey = clamp_pt(raw_lvl.get("exit"), {"x": w_lvl - 120, "y": h_lvl // 2 - 20})
        if abs(sx - ex) < tile_size and abs(sy - ey) < tile_size:
            ex = max(tile_size, w_lvl - tile_size * 3)
            ey = max(tile_size, h_lvl - tile_size * 3)

        s_rc = (max(1, min(target_rows - 2, sy // tile_size)), max(1, min(target_cols - 2, sx // tile_size)))
        e_rc = (max(1, min(target_rows - 2, ey // tile_size)), max(1, min(target_cols - 2, ex // tile_size)))

        if not skip_bfs:
            _carve_walkable_path(grid_matrix, s_rc, e_rc, solid_chars)

        exit_obj = raw_lvl.get("exit") if isinstance(raw_lvl.get("exit"), dict) else {}
        exit_spr = str(exit_obj.get("sprite") or "hd-obj-flag-green")
        if exit_spr not in spr_ids:
            exit_spr = "hd-obj-flag-green"

        raw_zones = raw_lvl.get("zones") if isinstance(raw_lvl.get("zones"), list) else (lvl_fallback.get("zones") or [])
        norm_zones: list[dict[str, Any]] = []
        for z_i, z in enumerate(raw_zones[:8]):
            if not isinstance(z, dict):
                continue
            zx, zy = clamp_pt(z, {"x": w_lvl // 2, "y": h_lvl // 2})
            zspr = str(z.get("sprite") or "hd-obj-flag-red")
            if zspr not in spr_ids:
                zspr = "hd-obj-flag-red"
            if not skip_bfs:
                _carve_walkable_path(
                    grid_matrix,
                    s_rc,
                    (max(1, min(target_rows - 2, zy // tile_size)), max(1, min(target_cols - 2, zx // tile_size))),
                    solid_chars,
                )
            norm_zones.append({
                "id": str(z.get("id") or f"Z{z_i + 1}")[:12],
                "name": str(z.get("name") or f"Точка {z_i + 1}")[:32],
                "x": zx,
                "y": zy,
                "r": _safe_int(z.get("r"), 68, 44, 140),
                "sprite": zspr,
                "type": str(z.get("type") or "capture"),
            })

        raw_en_list = raw_lvl.get("enemies") if isinstance(raw_lvl.get("enemies"), list) else (lvl_fallback.get("enemies") or [])
        norm_enemies: list[dict[str, Any]] = []
        for e_i, en in enumerate(raw_en_list[:18]):
            if not isinstance(en, dict):
                continue
            en_x, en_y = clamp_pt(en, {"x": w_lvl // 2, "y": h_lvl // 2})
            espr = str(en.get("sprite") or "hd-enemy-robot-red")
            if espr not in spr_ids or (not is_space_idea and _is_space_sprite(espr)):
                espr = "hd-fantasy-ninja" if theme == "neon" else "hd-enemy-robot-red"
            er, ec = max(1, min(target_rows - 2, en_y // tile_size)), max(1, min(target_cols - 2, en_x // tile_size))
            if not skip_bfs:
                grid_matrix[er][ec] = "."
            norm_enemies.append({
                "id": str(en.get("id") or f"e{e_i + 1}")[:16],
                "sprite": espr,
                "x": en_x,
                "y": en_y,
                "hp": _safe_int(en.get("hp"), 3, 1, 40),
                "speed": _safe_int(en.get("speed"), 115, 60, 280),
            })

        raw_pks = raw_lvl.get("pickups") if isinstance(raw_lvl.get("pickups"), list) else (lvl_fallback.get("pickups") or [])
        norm_pickups: list[dict[str, Any]] = []
        for p_i, pk in enumerate(raw_pks[:24]):
            if not isinstance(pk, dict):
                continue
            px, py = clamp_pt(pk, {"x": w_lvl // 2, "y": 140})
            pspr = str(pk.get("sprite") or "hd-item-coin-gold")
            if pspr not in spr_ids:
                pspr = "hd-item-coin-gold"
            pr, pc = max(1, min(target_rows - 2, py // tile_size)), max(1, min(target_cols - 2, px // tile_size))
            if not skip_bfs:
                grid_matrix[pr][pc] = "."
            norm_pickups.append({
                "id": str(pk.get("id") or f"p{p_i + 1}")[:16],
                "sprite": pspr,
                "x": px,
                "y": py,
                "type": str(pk.get("type") or "coin")[:16],
                "value": _safe_int(pk.get("value"), 10, 1, 200),
            })

        raw_npcs = raw_lvl.get("npcs") if isinstance(raw_lvl.get("npcs"), list) else (lvl_fallback.get("npcs") or [])
        norm_npcs: list[dict[str, Any]] = []
        for n_i, npc in enumerate(raw_npcs[:8]):
            if not isinstance(npc, dict):
                continue
            nx, ny = clamp_pt(npc, {"x": 140, "y": 120})
            nspr = str(npc.get("sprite") or "hd-hero-blue")
            if nspr not in spr_ids:
                nspr = "hd-hero-blue"
            if not skip_bfs:
                _carve_walkable_path(
                    grid_matrix,
                    s_rc,
                    (max(1, min(target_rows - 2, ny // tile_size)), max(1, min(target_cols - 2, nx // tile_size))),
                    solid_chars,
                )
            norm_npcs.append({
                "id": str(npc.get("id") or f"n{n_i + 1}")[:16],
                "name": str(npc.get("name") or "Персонаж")[:28],
                "sprite": nspr,
                "x": nx,
                "y": ny,
                "dialogueId": str(npc.get("dialogueId") or "intro")[:32],
            })

        lvl_out: dict[str, Any] = {
            "name": str(raw_lvl.get("name") or f"Уровень {idx_l + 1}")[:40],
            "grid": ["".join(r) for r in grid_matrix],
            "playerStart": {"x": sx, "y": sy},
            "exit": {"x": ex, "y": ey, "sprite": exit_spr},
            "zones": norm_zones,
            "enemies": norm_enemies,
            "pickups": norm_pickups,
            "npcs": norm_npcs,
        }
        if isinstance(raw_lvl.get("boss"), dict):
            bs = raw_lvl["boss"]
            bspr = str(bs.get("sprite") or "boss-mech")
            if bspr not in spr_ids:
                bspr = "boss-mech"
            bx, by = clamp_pt(bs, {"x": w_lvl - 200, "y": 140})
            lvl_out["boss"] = {
                "sprite": bspr,
                "name": str(bs.get("name") or "Босс")[:32],
                "x": bx,
                "y": by,
                "hp": _safe_int(bs.get("hp"), 20, 6, 120),
                "speed": _safe_int(bs.get("speed"), 100, 60, 220),
            }
        for extra_k, extra_v in raw_lvl.items():
            if extra_k not in lvl_out and extra_v is not None:
                lvl_out[extra_k] = extra_v
        for extra_k in ("path", "pads", "opponents", "obstacles", "targetDist"):
            if extra_k not in lvl_out and extra_k in lvl_fallback:
                lvl_out[extra_k] = lvl_fallback[extra_k]
        norm_levels.append(lvl_out)

    # Нормализуем дерево диалогов и проверяем валидность next-ссылок
    raw_dlgs = src.get("dialogues") if isinstance(src.get("dialogues"), dict) else {}
    if not raw_dlgs and base.get("dialogues"):
        raw_dlgs = dict(base["dialogues"])
    valid_dlg_keys = {str(k)[:40] for k in raw_dlgs.keys()}
    norm_dlgs: dict[str, Any] = {}
    for k, node in list(raw_dlgs.items())[:18]:
        if not isinstance(node, dict):
            continue
        nid = str(k)[:40]
        port = str(node.get("portrait") or "").strip()
        if port not in spr_ids:
            port = ""
        raw_next = str(node.get("next") or "").strip()
        nxt = raw_next if raw_next in valid_dlg_keys else ""
        norm_choices: list[dict[str, Any]] = []
        for ch in (node.get("choices") or [])[:4]:
            if not isinstance(ch, dict) or not ch.get("text"):
                continue
            cnext = str(ch.get("next") or "").strip()
            eff = ch.get("effects") if isinstance(ch.get("effects"), dict) else {}
            norm_choices.append({
                "text": str(ch["text"])[:72],
                "next": cnext if cnext in valid_dlg_keys else "",
                "effects": eff,
            })
        norm_dlgs[nid] = {
            "speaker": str(node.get("speaker") or "Персонаж")[:32],
            "portrait": port,
            "text": sanitize_user_input(str(node.get("text") or "...")[:220]).cleaned_text,
            "choices": norm_choices,
            "next": nxt,
        }
    for npc in (norm_levels[0].get("npcs") if norm_levels else []):
        if npc.get("dialogueId") not in norm_dlgs and norm_dlgs:
            npc["dialogueId"] = next(iter(norm_dlgs.keys()))

    clean_title = sanitize_user_input(str(src.get("title") or "")[:48]).cleaned_text
    clean_desc = sanitize_user_input(str(src.get("description") or base["description"])[:160]).cleaned_text
    view_mode = str(src.get("viewMode") or "topdown").strip().lower()
    if view_mode not in ("topdown", "side_platformer", "vertical_road", "arena", "fixed_scene"):
        view_mode = "topdown"
    mechanics_txt = sanitize_user_input(str(src.get("mechanics") or "")[:360]).cleaned_text
    sky_colors = src.get("skyColors") if isinstance(src.get("skyColors"), list) and len(src["skyColors"]) >= 2 else ["#0F172A", "#1E293B"]

    result_world: dict[str, Any] = {
        "title": clean_title,
        "description": clean_desc,
        "theme": theme,
        "viewMode": view_mode,
        "mechanics": mechanics_txt,
        "skyColors": [str(sky_colors[0])[:16], str(sky_colors[1])[:16]],
        "tileSize": tile_size,
        "worldWidth": max_w,
        "worldHeight": max_h,
        "floorTex": floor_tex,
        "legend": legend,
        "playerSprite": player_spr,
        "levels": norm_levels,
        "dialogues": norm_dlgs,
        "quests": (src.get("quests") if isinstance(src.get("quests"), list) else base["quests"])[:6],
        "achievements": (src.get("achievements") if isinstance(src.get("achievements"), list) else base["achievements"])[:4],
    }
    for k, v in src.items():
        if k not in result_world and v is not None:
            result_world[k] = v
    return result_world


def _summarize_world_data(world_data: dict[str, Any]) -> str:
    """Компактная сводка Stage 1 worldData для промпта Stage 2 программиста."""
    levels = world_data.get("levels") or []
    lvl0 = levels[0] if levels else {}
    grid = lvl0.get("grid") or []
    rows = len(grid)
    cols = len(grid[0]) if rows else 20
    dlgs = list((world_data.get("dialogues") or {}).keys())
    extra_keys = [
        k for k in lvl0.keys()
        if k not in ("name", "grid", "playerStart", "exit", "zones", "enemies", "pickups", "npcs", "boss")
    ]
    return json.dumps(
        {
            "title": world_data.get("title"),
            "theme": world_data.get("theme"),
            "viewMode": world_data.get("viewMode", "topdown"),
            "mechanics": world_data.get("mechanics", ""),
            "skyColors": world_data.get("skyColors"),
            "tileSize": world_data.get("tileSize", 40),
            "worldWidth": world_data.get("worldWidth", 800),
            "worldHeight": world_data.get("worldHeight", 480),
            "floorTex": world_data.get("floorTex"),
            "legend": world_data.get("legend"),
            "playerSprite": world_data.get("playerSprite"),
            "levelsCount": len(levels),
            "level0": {
                "name": lvl0.get("name"),
                "gridSize": f"{cols}x{rows}",
                "playerStart": lvl0.get("playerStart"),
                "exit": lvl0.get("exit"),
                "zones": lvl0.get("zones", []),
                "enemiesCount": len(lvl0.get("enemies") or []),
                "enemySample": (lvl0.get("enemies") or [])[:3],
                "pickupsCount": len(lvl0.get("pickups") or []),
                "npcs": lvl0.get("npcs", []),
                "hasBoss": bool(lvl0.get("boss")),
                "extraFields": extra_keys,
            },
            "dialogueNodeIds": dlgs,
            "quests": world_data.get("quests", []),
        },
        ensure_ascii=False,
    )


def _pick_genre_blueprint(idea: str, world_data: dict[str, Any] | None = None) -> str:
    """Возвращает универсальную инструкцию Stage 2 (по worldData.viewMode) или шпаргалку без world_data."""
    if world_data and world_data.get("levels"):
        ww = int(world_data.get("worldWidth") or 800)
        wh = int(world_data.get("worldHeight") or 480)
        vm = str(world_data.get("viewMode") or "topdown").strip().lower()
        mechanics = str(world_data.get("mechanics") or "").strip()
        has_dlgs = bool(world_data.get("dialogues"))

        if vm == "side_platformer":
            view_note = (
                "- РЕЖИМ СБОКУ (side_platformer): рисуй небо `api.drawSkyBackdrop((W.skyColors||[])[0] || '#0F172A', (W.skyColors||[])[1] || '#1E293B')`, "
                "землю/платформы по `lvl.grid` через `api.drawTileMap(...)` или из `lvl.obstacles`, добавь гравитацию `player.vy += 1200 * dt` и прыжок (`-480`) с приземлением!\n"
            )
        elif vm == "vertical_road":
            view_note = (
                "- РЕЖИМ ТРАССЫ / ДВИЖЕНИЯ ВВЕРХ (vertical_road): используй `api.drawRoadScene(...)` со скроллом `roadScroll += player.speed * dt`, "
                "соперниками/препятствиями из `lvl.opponents`/`lvl.enemies` и бонусами/проверкой финиша (перебор ТОЛЬКО обратным циклом `for (let i = arr.length - 1; i >= 0; i--)`!).\n"
            )
        else:
            view_note = (
                "- СЦЕНА И КАРТА (`" + vm + "`): в `loadLevel(idx)` бери `lvl = W.levels[idx]`, стены `walls = api.parseWallGrid(lvl.grid, W.tileSize || 40, '#CBWX')`, "
                "в `draw()` рисуй пол и стены `api.drawTileMap(lvl.grid, W.tileSize || 40, W.legend || {}, W.floorTex || 'tex-grass')` (или `api.drawTexture` + объекты сцены если `fixed_scene`), а движение игрока делай через `api.moveAndSlide(player, api.axisX() * spd, api.axisY() * spd, walls, dt)` (БЕЗ `* dt` в аргументах vx/vy!).\n"
            )

        cam_note = (
            f"- КАМЕРА И БОЛЬШОЙ МИР ({ww}x{wh}): в `update()` вызывай `api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480)`, "
            "прицел бери в мировых координатах `api.angleTo(player.x + player.w/2, player.y + player.h/2, api.mouse.worldX, api.mouse.worldY)`, "
            "а в `draw()` оборачивай карту, сущности, игрока и пули в `api.beginWorld(); ... api.endWorld();` — HUD/мини-карту `api.drawMinimap(...)` и прицел `api.drawCrosshair(api.mouse.x, api.mouse.y)` рисуй ПОСЛЕ `api.endWorld()`!\n"
            if (ww > 800 or wh > 480)
            else "- Для совместимости со скроллом оборачивай мир в `api.beginWorld(); ... api.endWorld();` и вызывай `api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480)`!\n"
        )
        dlg_note = (
            "- ДИАЛОГИ И СЮЖЕТ (`api.world.dialogues`): запускай `api.startDialogue('intro')` (если есть) на старте или по нажатию `E` / клику рядом с NPC (`lvl.npcs`); "
            "в начале `update(api, dt)` вызывай `score += api.consumeDialogueScore(); const nxtLvl = api.consumePendingLevel(); if (nxtLvl !== null) loadLevel(nxtLvl); if (api.isDialogueOpen()) return;`.\n"
            if has_dlgs
            else ""
        )
        mech_note = f"- ЗАДУМКА И ПРАВИЛА STAGE 1 (`W.mechanics`): {mechanics}\n" if mechanics else ""
        return (
            "\nУНИВЕРСАЛЬНЫЙ КОНТРАКТ STAGE 2 (SberScript Engine v6 — ЛЮБОЙ ЖАНР НА БАЗЕ `api.world`):\n"
            "- ОБЯЗАТЕЛЬНО объяви все верхнеуровневые переменные через `let`: `let W = {}, lvl = null, lvlIdx = 0, walls = [], enemies = [], bullets = [], enemyBullets = [], pickups = [], zones = [], npcs = [], score = 0, gameOver = false;` (use strict!).\n"
            "- Полностью реализуй задуманную в Stage 1 механику используя данные `W = api.world || {}`: уровни `W.levels`, врагов `lvl.enemies`, предметы `lvl.pickups`, зоны `lvl.zones`, NPC `lvl.npcs`, босса `lvl.boss`, выход `lvl.exit` и дополнительные поля уровня!\n"
            + mech_note
            + view_note
            + "- В начале `update(api, dt)` уменьшай таймеры: `if (player.cd > 0) player.cd -= dt; if (player.invuln > 0) player.invuln -= dt;`, проверяй стрельбу/действие через `(player.cd || 0) <= 0` и `||` (`api.mouse.clicked || api.mouse.down || api.keys.Space`). Боты: `api.stepBotAI(...)` или `api.moveToward(...)`, пули: `api.stepBullets(...)` отдельно на каждый массив целей, без `.forEach` + `.splice`!\n"
            + cam_note
            + dlg_note
        )

    low = idea.lower()
    if any(k in low for k in ("паркур", "платформ", "geometry", "даш", "прыж", "шип")):
        return (
            "\nАРХИТЕКТУРА АВТО-РАННЕРА / GEOMETRY DASH (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Это ДИНАМИЧНЫЙ БОКОВОЙ ПЛАТФОРМЕР-РАННЕР, используй `const W = api.world || {};` (например `W.worldWidth`, `W.levels?.[0]?.obstacles`, `W.dialogues`).\n"
            "- Фон: `api.drawSkyBackdrop('#0F172A', '#312E81')`, затем пол внизу на `y = 380` (`api.drawTexture('tex-cyber-grid', 0, 380, 800, 100, 80)`).\n"
            "- Камера: `worldX += scrollSpeed * speedMult * dt;` (ВСЕГДА `+=` вверх, НЕ `-=`!). Экранная координата объекта: `const sx = obs.x - worldX;` — передавай `sx` И в отрисовку, И в столкновения `api.hitBox(player.x, player.y, player.w, player.h, sx, obs.y, obs.w, obs.h)` (НИКОГДА не проверяй несмещённый `obs.x`!).\n"
            "- Создай блоки `'tex-brick-castle'` (поднятые платформы `y = 290, 225`), шипы `'hazard-spike'`, пилы `'hd-obj-saw'`, монеты `'hd-item-coin-gold'` и финишный флаг `'hd-obj-flag-green'` при `worldX >= 3200`.\n"
            "- Игрок `player = { x: 140, y: 344, w: 36, h: 36, vy: 0, grounded: true, hp: 3, maxHp: 3, invuln: 0 }` прыгает: `if ((api.keys.Space || api.keys.w || api.mouse.down || api.mouse.clicked) && player.grounded) { player.vy = -490; player.grounded = false; api.playSound('jump'); }`, гравитация `player.vy += 1250 * dt`! Рисуй игрока в экранном `player.x` (БЕЗ `- worldX`)!\n"
        )
    if any(k in low for k in ("гон", "формул", "f1", "дрифт", "ралли")):
        return (
            "\nАРХИТЕКТУРА ВЕРТИКАЛЬНЫХ ГОНОК F1 (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Прочитай `const W = api.world || {}; const lvl = (W.levels && W.levels[0]) || {}; const targetDist = Number(lvl.targetDist) || 3600;` и соперников из `lvl.opponents` с фоллбэком на 3 болида!\n"
            "- В `draw`: `api.drawRoadScene({ bgTex: 'tex-grass', roadTex: 'tex-asphalt', scroll: roadScroll, lanes: 4, roadLeft: 140, roadWidth: 520, finishY: dist > targetDist - 520 ? (370 - (targetDist - dist)) : null })`.\n"
            "- Машины: игрок `car-green` (`p = { x: 380, y: 376, w: 42, h: 68, speed: 260, fuel: 100, nitro: 100 }`), соперники `car-red`, `car-blue`, `car-police` (`w: 42, h: 68`) на полосах `x = 185, 315, 445, 575`, с разными стартовыми `y = 60, 150, 240` и скоростями `180..235`.\n"
            "- В `update(api, dt)`: `p.y` ОСТАЁТСЯ `376`! Меняй только `p.x = api.clamp(p.x + api.axisX() * 290 * dt, 150, 608)`. Скролль дорогу `roadScroll += p.speed * dt; dist += p.speed * dt;`. Для спавна бонусов используй `spawnT += dt;`, НИКОГДА не используй `setInterval`!\n"
            "- Перебор и удаление предметов делай ТОЛЬКО обратным циклом `for (let i = items.length - 1; i >= 0; i--)` — НИКОГДА `.forEach` + `.splice` и `api.hitTest`!\n"
        )
    if any(k in low for k in ("башн", "tower", "оборон", "защит")):
        return (
            "\nАРХИТЕКТУРА TOWER DEFENSE (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Возьми `const W = api.world || {}; const lvl = (W.levels && W.levels[0]) || {}; const PATH = (lvl.path && lvl.path.length) ? lvl.path : [{x:40,y:120},{x:280,y:120},{x:280,y:340},{x:560,y:340},{x:560,y:190},{x:720,y:190}];` и `PADS` из `lvl.pads`!\n"
            "- Фон: `api.drawTexture(W.floorTex || 'tex-grass', 0, 0, 800, 480, 96)`, `api.drawTowerPath(PATH, 46, '#475569', '#1E293B')` и замок `api.drawModel('hd-decor-castle', 696, 152, 72, 72)`.\n"
            "- В `draw`: `api.drawBuildPad(...)` + `if (t.level > 0) api.drawTurret(t.x, t.y, 44, t.level, t.angle)`.\n"
            "- В `init(api)` сразу спавни 3 врагов 1-й волны. Перебор врагов ДЕЛАЙ ТОЛЬКО обратным циклом `for (let i = enemies.length - 1; i >= 0; i--)` и `api.moveToward(en.x, en.y, tgt.x - 16, tgt.y - 16, en.speed, dt)` — НИКОГДА `.forEach` + `.splice`!\n"
            "- Клик строит/улучшает башню, пули через `api.stepBullets`, враги `'hd-enemy-robot-red'` и `'hd-enemy-tank-red'` (`api.win(gold, 'Победа!')` и `api.lose(gold, 'База разрушена!')`).\n"
        )
    if any(k in low for k in ("майнкрафт", "крафт", "шахт", "копа", "кирк")):
        return (
            "\nАРХИТЕКТУРА MINECRAFT 2D (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Используй `const W = api.world || {};` для цели/квеста и диалогов (`if (W.dialogues && W.dialogues.intro) api.startDialogue('intro')`), а блоки создай в `init(api)` сеткой `20×12` в `walls` двойным циклом `for (let r = 4; r < 12; r++) for (let c = 0; c < 20; c++)`! `r === 4` -> `'tex-grass'`, `r === 5 || r === 6` -> `'tex-mud-farm'`, `r >= 7` -> руды и камень (`'tex-gold-treasure'`, `'hd-item-gem-blue'`, `'tex-dungeon-stone'`).\n"
            "- Игрок `player = { x: 80, y: 112, w: 28, h: 36, vx: 0, vy: 0, grounded: false, hp: 5, maxHp: 5, invuln: 0 }`. В `draw`: `api.drawSkyBackdrop('#0EA5E9', '#BAE6FD')`, затем `api.drawTileMap(walls, 40, {}, false)`!\n"
            "- Физика игрока: `api.moveAndSlide(player, api.axisX() * 175, player.vy, walls, dt)`. Слаймов и зомби тоже двигай с гравитацией через `api.moveAndSlide` и обратный цикл `for (let i = mobs.length - 1; i >= 0; i--)`!\n"
        )
    if any(k in low for k in ("футбол", "гол", "вратар", "стадион")):
        return (
            "\nАРХИТЕКТУРА ФУТБОЛА 2×2 (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Прочитай `const W = api.world || {};` (`W.playerSprite`, `W.dialogues`). Фон `api.drawFootballPitch()` (ворота на `x=14..36` и `x=764..786`, `y=175..305`).\n"
            "- Движение игрока: `api.moveAndSlide(pl, api.axisX() * 210, api.axisY() * 210, [], dt)`. Движение ботов ТОЛЬКО ЧЕРЕЗ `api.moveToward(bot.x, bot.y, tx, ty, 145, dt)` — НИКОГДА не пиши `(ball.x - pl.x) * 100`!\n"
            "- Трение мяча каждый кадр: `ball.vx *= 0.985; ball.vy *= 0.985;`, удар при касании / Space / клике, гол при `ball.x < 36` или `ball.x + ball.w > 764` (`y` в `175..305`)!\n"
        )
    if world_data and world_data.get("levels"):
        ww = int(world_data.get("worldWidth") or 800)
        wh = int(world_data.get("worldHeight") or 480)
        has_dlgs = bool(world_data.get("dialogues"))
        is_space_only = any(k in low for k in ("косм", "галакт", "перехватчик", "астероид")) and not any(k in low for k in ("даст", "кс", "хотлайн", "квест", "сюжет", "замк"))
        if is_space_only:
            return (
                "\nАРХИТЕКТУРА КОСМО-ШУТЕРА С БОССОМ И ДАННЫМИ api.world (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
                "- Прочитай `const W = api.world || {}; const lvl = (W.levels && W.levels[0]) || {};` (`W.floorTex`, `lvl.enemies`, `lvl.boss`, `W.dialogues`).\n"
                "- Фон `api.drawTexture(W.floorTex || 'tex-space-stars', 0, 0, 800, 480, 240)` + падающие звёзды. Корабль `W.playerSprite || 'hero-ship'` (`hp: 6, maxHp: 6`).\n"
                "- Волны врагов из `lvl.enemies` + босс из `lvl.boss` (`y = 56`). Вызывай `api.stepBullets` ОТДЕЛЬНО для каждого массива целей (`drones`, `asteroids`, `[boss]`), проверяй `(hero.cd || 0) <= 0`!\n"
            )
        dlg_note = (
            "- СЮЖЕТ И ДИАЛОГИ ИЗ `api.world.dialogues`: если `W.dialogues && W.dialogues.intro`, запусти `api.startDialogue('intro')` в `init(api)` или при подходе к NPC (`E` / клик)! В начале `update(api, dt)` ВСЕГДА делай `score += api.consumeDialogueScore(); const nextLvl = api.consumePendingLevel(); if (nextLvl !== null) loadLevel(nextLvl); if (api.isDialogueOpen()) return;` чтобы во время диалога мир был на паузе!\n"
            if has_dlgs
            else ""
        )
        cam_note = (
            f"- БОЛЬШАЯ КАРТА ({ww}x{wh} > 800x480) С КАМЕРОЙ:\n"
            "  * В `update`: вызови `api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480);`\n"
            "  * Прицеливание к мышке в мире: `api.angleTo(player.x + player.w/2, player.y + player.h/2, api.mouse.worldX, api.mouse.worldY)`!\n"
            "  * В `draw`: оберни ВСЮ отрисовку карты/объектов/героя/врагов/пуль между `api.beginWorld();` и `api.endWorld();`, а `api.drawMinimap(630, 12, 156, 94, walls, enemies, player, W.worldWidth, W.worldHeight)` и `api.drawCrosshair(api.mouse.x, api.mouse.y)` рисуй ПОСЛЕ `api.endWorld()`!\n"
            if (ww > 800 or wh > 480)
            else "- Для поддержки любого размера карты оборачивай отрисовку мира в `api.beginWorld()` / `api.endWorld()` и вызывай `api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480)` + `api.drawMinimap(...)`!\n"
        )
        return (
            "\nАРХИТЕКТУРА STAGE 2 (ENGINE v6 — МИР И СЮЖЕТ ИЗ `api.world`, ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- ОБЯЗАТЕЛЬНО объяви ВСЕ глобальные переменные ВВЕРХУ скрипта через `let` (`let W = {}, lvl = null, lvlIdx = 0, walls = [], enemies = [], bullets = [], enemyBullets = [], pickups = [], zones = [], npcs = [], score = 0;`) — НИКОГДА не присваивай необъявленным `W =` или `walls =` в strict mode!\n"
            "- ОБЯЗАТЕЛЬНО читай ВСЕ уровни, стены, старт, зоны, врагов, предметы, NPC и босса из `W = api.world || {}; const levels = W.levels || [];` через функцию `loadLevel(idx)` (НЕ придумывай захардкоженные карты — бери `lvl.grid` из `W.levels[idx]`)!\n"
            "- Стены и пол:\n"
            "  * `const ts = W.tileSize || 40; walls = api.parseWallGrid(lvl.grid, ts, '#CBWX');`\n"
            "  * В `draw`: `api.drawTileMap(lvl.grid, ts, W.legend || {}, W.floorTex || 'tex-grass');`\n"
            "- Спавн из `lvl`: `player.x = lvl.playerStart.x; player.y = lvl.playerStart.y;` (инициализируй `hp`, `maxHp`, `cd: 0`, `invuln: 0`, `ammo: 24`, `maxAmmo: 24`, `keys: 0`), враги из `lvl.enemies` (у каждого `hp`, `maxHp`, `cd`, `speed`, `w: 34, h: 34`), зоны из `lvl.zones`, предметы из `lvl.pickups`, NPC из `lvl.npcs`, выход из `lvl.exit`!\n"
            "- Движение и боёвка:\n"
            "  * В начале `update(api, dt)` ОБЯЗАТЕЛЬНО уменьшай таймеры: `if (player.cd > 0) player.cd -= dt; if (player.invuln > 0) player.invuln -= dt;`!\n"
            "  * `let spd = api.keys.Shift ? 300 : 195; api.moveAndSlide(player, api.axisX() * spd, api.axisY() * spd, walls, dt);` (НИКОГДА не умножай скорость на `* dt` перед передачей в `moveAndSlide`!).\n"
            "  * Боты двигаются через `api.stepBotAI(en, player, walls, dt, { aggroRange: 340, fireCd: 1.1 }, enemyBullets)` или `api.moveToward(...)`. Выстрел игрока по `api.mouse.clicked || api.mouse.down || api.keys.Space` (с `(player.cd || 0) <= 0`), пули обрабатывай через `api.stepBullets` без `.forEach` + `.splice`!\n"
            + cam_note
            + dlg_note
        )
    return (
        "\nАРХИТЕКТУРА КОСМО-ШУТЕРА С БОССОМ (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
        "- Фон `api.drawTexture('tex-space-stars', 0, 0, 800, 480, 240)` + циклическое движение звёзд.\n"
        "- Корабль `'hero-ship'` (`x: 382, y: 392, w: 36, h: 36, hp: 6, maxHp: 6`), управление `api.moveAndSlide(hero, api.axisX() * spd, api.axisY() * spd, [], dt)`.\n"
        "- Волны дронов + босс `'boss-mech'` (`y = 56`), `api.stepBullets` отдельно на каждый массив целей, проверять `(hero.cd || 0) <= 0`!\n"
    )


def _has_splice_in_foreach(code: str) -> bool:
    """Проверяет наличие вызова .splice(...) внутри любого блока .forEach(...)."""
    for m in re.finditer(r"\.forEach\s*\(", code):
        idx = m.end()
        depth = 1
        body_chars: list[str] = []
        n = len(code)
        while idx < n and depth > 0:
            ch = code[idx]
            if ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
                if depth == 0:
                    break
            body_chars.append(ch)
            idx += 1
        if ".splice(" in "".join(body_chars):
            return True
    return False


def _find_unsafe_post_splice(code: str) -> str | None:
    """Находит случаи чтения `arr[idx]` в той же итерации после `arr.splice(idx, 1)` без `continue`."""
    pat = re.compile(r"(\b[a-zA-Z_$][a-zA-Z0-9_$]*)\.splice\(\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*,\s*1\s*\)\s*;?")
    access_fmt = r"\b{arr}\s*\[\s*{idx}\s*\]"
    for m in pat.finditer(code):
        arr_n, idx_n = m.group(1), m.group(2)
        depth = 0
        pos = m.end()
        end_pos = min(len(code), pos + 600)
        chunk = code[pos:end_pos]
        i = 0
        exited_if = False
        safe = False
        remainder: list[str] = []
        while i < len(chunk):
            if chunk[i] == "{":
                depth += 1
            elif chunk[i] == "}":
                depth -= 1
                if depth < -1:
                    break
                if depth == -1 and not exited_if:
                    exited_if = True
                    i += 1
                    continue
            elif ((not exited_if and depth <= 0) or (exited_if and depth == -1)) and chunk[i:].startswith(("continue", "break", "return")):
                nxt = chunk[i:]
                if re.match(r"^(?:continue|break|return)\b", nxt):
                    safe = True
                    break
            if exited_if and depth >= -1:
                remainder.append(chunk[i])
            i += 1
        if safe:
            continue
        rem_str = "".join(remainder)
        if re.search(access_fmt.format(arr=re.escape(arr_n), idx=re.escape(idx_n)), rem_str):
            return f"После `{arr_n}.splice({idx_n}, 1)` выходи из итерации (`continue;`), иначе обращение `{arr_n}[{idx_n}]` ниже падает!"
    return None


def _verify_custom_js_in_node(
    code: str, idea: str = "", world_data: dict[str, Any] | None = None
) -> tuple[bool, str]:
    """Строгая smoke- и quality-проверка SberScript JS v6 в Node.js перед отправкой пользователю."""
    if re.search(r"\bapi\.keys\.[A-Za-z0-9_]+\s*\[", code):
        return False, "api.keys.* — это boolean, нельзя индексировать [i] как массив"
    if re.search(r"\bapi\.(?:assets|entities|removeAsset|objects)\b", code):
        return False, "У объекта api нет свойств api.assets/api.entities/api.removeAsset; храни массивы через let"
    if _has_splice_in_foreach(code):
        return False, "Нельзя вызывать .splice() внутри .forEach() — используйте обратный цикл for(let i=arr.length-1;i>=0;i--) или api.stepBullets"
    if re.search(r"api\.keys\.Space\s*&&\s*api\.mouse\.(?:clicked|leftClicked)", code) or re.search(r"api\.mouse\.(?:clicked|leftClicked)\s*&&\s*api\.keys\.Space", code):
        return False, "Для выстрела используй ИЛИ (||): `api.mouse.clicked || api.mouse.down || api.keys.Space`, а не &&!"
    if re.search(r"api\.moveAndSlide\(\s*[a-zA-Z_$][a-zA-Z0-9_$]*\s*,\s*[a-zA-Z_$][a-zA-Z0-9_$]*\.x\s*,\s*[a-zA-Z_$][a-zA-Z0-9_$]*\.y\b", code):
        return False, "В api.moveAndSlide(ent, vx, vy, walls, dt) передаются СКОРОСТИ (vx, vy), а НЕ координаты (ent.x, ent.y)!"
    # Запрещаем setInterval/setTimeout и несуществующий api.hitTest
    if re.search(r"\b(?:setInterval|setTimeout)\s*\(", code):
        return False, "Не используй setInterval/setTimeout — делай таймер `spawnT += dt` в update(api, dt)!"
    if re.search(r"\bapi\.hitTest\s*\(", code):
        return False, "У объекта api нет hitTest — используй api.hitBox(...)!"
    # Скролл раннера должен расти вверх (+=), а столкновения проверять смещённый x - worldX
    if re.search(r"\bworldX\s*-=", code):
        return False, "В паркур-раннере `worldX` должен расти вперёд (`worldX += scrollSpeed * speedMult * dt`), а экранный x препятствия = `obs.x - worldX`!"
    if re.search(r"hitsAny\s*\([^)]*\[\s*obs\s*\]", code) and "obs.x - worldX" in code:
        return False, "При проверке коллизий в паркуре сдвигай координату `const sx = obs.x - worldX` в `api.hitBox(player.x, player.y, player.w, player.h, sx, obs.y, obs.w, obs.h)`, а не передавай несмещённый `[obs]`!"
    # Ненормализованный diff (target.x - pl.x) * N внутри moveAndSlide (телепортация ботов)
    if re.search(r"(?:dx|vx)\s*=\s*[a-zA-Z0-9_$.]+\.x\s*-\s*[a-zA-Z0-9_$.]+\.x", code) and re.search(r"moveAndSlide\s*\([^,]+,\s*(?:dx|vx)\s*\*\s*\d{2,}", code):
        return False, "Не передавай ненормализованную разность `(target.x - bot.x) * 100` в moveAndSlide! Используй `api.moveToward(bot.x, bot.y, tx, ty, 145, dt)`!"
    if re.search(r"drawModel\([^;]*(?:player|p|hero)\.x\s*-\s*worldX", code):
        return False, "В раннере игрок остаётся на месте на экране — рисуй `player.x` (БЕЗ `- worldX`!), а `- worldX` вычитай только у препятствий и монет!"
    unsafe_splice_err = _find_unsafe_post_splice(code)
    if unsafe_splice_err:
        return False, unsafe_splice_err
    # Двойное умножение на dt перед moveAndSlide (let dx = v * dt; api.moveAndSlide(p, dx, dy, ...))
    for m_ms in re.finditer(r"api\.moveAndSlide\s*\(\s*[^,]+,\s*([^,]+),\s*([^,]+),", code):
        ax_expr, ay_expr = m_ms.group(1), m_ms.group(2)
        if re.search(r"\*\s*dt\b", ax_expr) or re.search(r"\*\s*dt\b", ay_expr):
            return False, "НЕ умножай vx/vy на `* dt` при передаче в api.moveAndSlide(ent, vx, vy, walls, dt) — движок сам умножает на dt!"
        for var_name in (ax_expr.strip(), ay_expr.strip()):
            if re.fullmatch(r"[a-zA-Z_$][a-zA-Z0-9_$]*", var_name):
                if re.search(rf"\b(?:let|const|var)\s+{re.escape(var_name)}\s*=[^\n;]*\*\s*dt\b", code):
                    return False, f"Переменная `{var_name}` уже умножена на `* dt`, а затем передана в `api.moveAndSlide(..., {var_name}, ...)` — из-за двойного dt игрок еле ползёт!"
    # Двойной dt в kickBall / vx + x += vx * dt
    if re.search(r"\.vx\s*=[^\n;]*\*\s*dt\b", code) and re.search(r"\.x\s*\+=[^\n]*\.vx\s*\*\s*dt\b", code):
        return False, "НЕ умножай `.vx`/`.vy` на `* dt` при ударе/броске, если в update() делаешь `x += vx * dt`!"
    # Ненормализованный (target - pos) * speed * dt в TD / погонях
    if re.search(r"\(\s*[a-zA-Z0-9_$.\[\]]+\s*-\s*[a-zA-Z0-9_$.\[\]]+\s*\)\s*\*\s*(?:[a-zA-Z_$][a-zA-Z0-9_.]*speed[a-zA-Z0-9_.]*|\d{2,})\s*\*\s*dt\b", code):
        return False, "Вектор (target - x) * speed * dt НЕ нормализован и даёт рывки >100px! Используй api.moveToward(ex, ey, tx, ty, speed, dt)!"
    # stepBullets с temporary .concat(...) массивом
    if re.search(r"api\.stepBullets\s*\([^;]*\.concat\s*\(", code):
        return False, "Не передавай `a.concat(b)` в api.stepBullets — вызывай api.stepBullets отдельно для каждого массива целей!"
    # Кулдаун установлен, но ни разу не уменьшается
    if re.search(r"\b(?:player|hero|p)\.cd\s*=\s*0\.\d+", code) and not re.search(r"\b(?:player|hero|p)\.cd\s*(?:-=|=[ \t]*(?:Math\.max|(?:player|hero|p)\.cd\s*-))", code):
        return False, "Переменная `cd` выставляется после выстрела, но ни разу не уменьшается по `dt` (добавь `if (player.cd > 0) player.cd -= dt;` в начале update(api, dt))!"
    if re.search(r"!\s*[a-zA-Z_$][a-zA-Z0-9_$]*\.(?:cd|cooldown|reloadCd)\b", code):
        return False, "Не проверяй кулдаун как `!hero.cd` — при вычитании `dt` он уходит в минус (`!(-0.01)` = false)! Пиши `(hero.cd || 0) <= 0`"
    if re.search(r"//\s*(?:Реализуйте|TODO|Заглушка)", code, re.I):
        return False, "Убери комментарии-заглушки `// Реализуйте` / `// TODO` и напиши полную рабочую логику!"
    if re.search(r"\bapi\.(?:win|lose)\(\s*['\"`]", code):
        return False, "Первым аргументом api.win(score, msg) и api.lose(score, msg) должно быть ЧИСЛО score!"
    if re.search(r"\bspeed\s*\*=\s*1\.[1-9]", code):
        return False, "Не умножай speed *= 1.5 каждый кадр! Задай targetSpd и делай speed += (targetSpd - speed) * 4 * dt"
    if re.search(r"\b(?:maxSpeed|speed|speedX|speedY)\s*[:=]\s*[1-9](?:\.\d+)?\s*[;,}\n]", code) and "* dt" in code:
        return False, "Скорости задаются в px/sec (например 240), при <=9 * dt объект не двигается"
    if re.search(r"api\.drawModel\(\s*['\"](?:hd-hero|hero-|car-|hd-vehicle|player)[^'\"]*['\"]\s*,\s*400\s*,\s*240\b", code):
        return False, "Не рисуй игрока в фиксированных координатах (400, 240)! Используй player.x, player.y"
    if idea and any(k in idea.lower() for k in ("майнкрафт", "шахт", "копа")) and re.search(r"case\s+['\"]sky['\"][\s\S]{0,60}tex-grass", code):
        return False, "В Minecraft небо ('sky'/'air') НЕ должно рисоваться травой tex-grass — рисуй фон api.drawSkyBackdrop('#0EA5E9', '#BAE6FD')!"

    for spread_var in re.findall(r"\[\s*\.\.\.\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\]", code):
        if not re.search(rf"\b(?:let|const|var|function)\s+{re.escape(spread_var)}\b", code):
            return False, f"Переменная '{spread_var}' в [...{spread_var}] не объявлена! Создай функцию spawnWave/spawnRoom вместо несуществующей переменной"

    known_ids = {sid for sid, _ in KNOWN_SPRITES} | {str(a["id"]) for a in load_assets_catalog()}
    for lit_id in re.findall(r"['\"]((?:hd|tex)-[a-zA-Z0-9_-]+)['\"]", code):
        if lit_id.endswith("-"):
            continue
        if lit_id not in known_ids:
            return False, f"Несуществующий ID ассета/текстуры '{lit_id}'. Используй ТОЛЬКО реальные ID из каталога (например hd-hero-blue, hd-enemy-robot-red, tex-sand, hd-decor-crate-metal)"

    if world_data and "api.world" not in code:
        return False, "Код этапа 2 обязан читать карту, врагов, зоны и диалоги из `api.world` (например `api.world.levels[lvlIdx]` и `api.world.dialogues`)!"
    non_empty_lines = [line for line in code.splitlines() if line.strip() and not line.strip().startswith("//")]
    min_lines = 40 if world_data else 55
    if len(non_empty_lines) < min_lines:
        return False, f"Код слишком примитивный ({len(non_empty_lines)} строк, нужно минимум {min_lines} строк с полноценной картой, врагами/целями, коллизиями и прогрессом)"
    if "api.win(" not in code or "api.lose(" not in code:
        return False, "В игре отсутствуют оба исхода завершения: api.win(...) и api.lose(...)"
    if not any(tok in code for tok in ("hitBox", "hitCircle", "api.dist", "moveAndSlide", "stepBullets", "hitsAny", "Math.hypot", "Math.abs")):
        return False, "Отсутствует логика коллизий / взаимодействия (используй api.moveAndSlide, api.stepBullets, api.hitBox)"

    node_bin = shutil.which("node")
    if not node_bin:
        return True, "node not installed"
    low_idea = idea.lower()
    if world_data is not None:
        vm = str(world_data.get("viewMode") or "").lower()
        lvl0 = (world_data.get("levels") or [{}])[0]
        is_parkour = vm == "side_platformer"
        needs_enemies = bool(lvl0.get("enemies") or lvl0.get("boss"))
        is_racing = vm == "vertical_road"
        is_td = bool(lvl0.get("path") and lvl0.get("pads"))
        is_minecraft = False
    else:
        is_parkour = any(k in low_idea for k in ("паркур", "платформ", "geometry", "даш", "прыж", "шип"))
        needs_enemies = any(
            k in low_idea
            for k in ("даст", "dust", "кс", "cs", "хотлайн", "маями", "башн", "tower", "бравл", "brawl", "зомб", "косм", "босс", "шутер")
        ) and not is_parkour
        is_racing = any(k in low_idea for k in ("гон", "формул", "f1", "дрифт", "ралли")) and not is_parkour
        is_td = any(k in low_idea for k in ("башн", "tower", "оборон", "защит")) and not any(k in low_idea for k in ("косм", "шутер"))
        is_minecraft = any(k in low_idea for k in ("майнкрафт", "крафт", "шахт", "копа", "кирк"))

    harness = r"""
const userCode = Buffer.from(process.env.SBERSCRIPT_B64 || '', 'base64').toString('utf8');
let WORLD_DATA = {};
try {
  const wb64 = process.env.SBERSCRIPT_WORLD_B64 || '';
  if (wb64) WORLD_DATA = JSON.parse(Buffer.from(wb64, 'base64').toString('utf8')) || {};
} catch {}
const needsEnemies = process.env.SBERSCRIPT_NEEDS_ENEMIES === '1';
const isRacing = process.env.SBERSCRIPT_IS_RACING === '1';
const isTd = process.env.SBERSCRIPT_IS_TD === '1';
const isMinecraft = process.env.SBERSCRIPT_IS_MINECRAFT === '1';
const isParkour = process.env.SBERSCRIPT_IS_PARKOUR === '1';
let drawCalls = 0, bgCalls = 0, hudCalls = 0, nanCount = 0, hudNan = 0;
let smallMapErr = 0, tileMapObjBug = 0, enemyModels = 0, padDraws = 0, roadSceneCalls = 0;
let badHStrip = 0, skyCalls = 0, pitchCalls = 0, mcFrameBlocks = 0, maxJump = 0, tdEnemyIdx = 0;
let prevTdPos = [], curTdPos = [];
let worldW = Number(WORLD_DATA.worldWidth) || 800, worldH = Number(WORLD_DATA.worldHeight) || 480, camX = 0, camY = 0;
let activeDlg = null;
const roadScrolls = [];
const playerCarYs = [];
const coordsSeen = [];
const keysObj = {};
const mouseObj = { x: 400, y: 240, worldX: 400, worldY: 240, down: false, clicked: false, leftClicked: false };
function checkNum(v) { if (typeof v === 'number' && !Number.isFinite(v)) nanCount++; }
const api = {
  width: 800, height: 480, worldWidth: worldW, worldHeight: worldH, time: 0,
  world: WORLD_DATA, storyFlags: {}, inventory: [], relations: {}, pendingLevel: null, dialogueScoreDelta: 0, dialogueHeal: 0,
  keys: keysObj, mouse: mouseObj,
  setCamera(x, y, ww, wh) {
    if (typeof ww === 'number' && ww >= 800) { worldW = ww; api.worldWidth = ww; }
    if (typeof wh === 'number' && wh >= 480) { worldH = wh; api.worldHeight = wh; }
    camX = Math.max(0, Math.min(Math.max(0, worldW - 800), Number(x) || 0));
    camY = Math.max(0, Math.min(Math.max(0, worldH - 480), Number(y) || 0));
    mouseObj.worldX = mouseObj.x + camX; mouseObj.worldY = mouseObj.y + camY;
  },
  followCamera(ent, ww, wh) { if (ent) api.setCamera((ent.x || 0) - 400, (ent.y || 0) - 240, ww, wh); },
  beginWorld() {}, endWorld() {},
  startDialogue(id) { if (id && WORLD_DATA && WORLD_DATA.dialogues && WORLD_DATA.dialogues[id]) { activeDlg = id; return true; } return false; },
  isDialogueOpen() { return Boolean(activeDlg); },
  closeDialogue() { activeDlg = null; },
  consumeDialogueScore() { const v = api.dialogueScoreDelta || 0; api.dialogueScoreDelta = 0; return v; },
  consumePendingLevel() { const v = api.pendingLevel; api.pendingLevel = null; return v; },
  axisX() { return (keysObj.ArrowRight || keysObj.d || keysObj.D ? 1 : 0) - (keysObj.ArrowLeft || keysObj.a || keysObj.A ? 1 : 0); },
  axisY() { return (keysObj.ArrowDown || keysObj.s || keysObj.S ? 1 : 0) - (keysObj.ArrowUp || keysObj.w || keysObj.W ? 1 : 0); },
  clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); },
  lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); },
  rand(mn, mx) { return mn + Math.random() * (mx - mn); },
  randInt(mn, mx) { return Math.floor(mn + Math.random() * (mx - mn + 1)); },
  dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); },
  angleTo(x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); },
  hitBox(a, b, pad, ah, bx, by, bw, bh) {
    if (typeof a === 'number' && typeof ah === 'number' && typeof bx === 'number') {
      const aw = Number(pad) || 32, ah2 = Number(ah) || 32, rw = Number(bw) || 32, rh = Number(bh) || 32;
      return a < bx + rw && a + aw > bx && b < by + rh && b + ah2 > by;
    }
    if (!a || !b) return false;
    const p = pad || 0;
    const aw = (a.w || a.width || a.size || 36) - p * 2, ah2 = (a.h || a.height || a.size || 36) - p * 2;
    const bw2 = (b.w || b.width || b.size || 36) - p * 2, bh2 = (b.h || b.height || b.size || 36) - p * 2;
    return (a.x + p) < (b.x + p + bw2) && (a.x + p + aw) > (b.x + p) && (a.y + p) < (b.y + p + bh2) && (a.y + p + ah2) > (b.y + p);
  },
  hitTest(a, b, pad, ah, bx, by, bw, bh) { return api.hitBox(a, b, pad, ah, bx, by, bw, bh); },
  hitCircle(ax, ay, ar, bx, by, br) { return Math.hypot(bx - ax, by - ay) <= (ar || 16) + (br || 16); },
  moveToward(x, y, tx, ty, speed, dt) {
    const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy), step = (speed || 120) * (dt || 0.016);
    if (d <= step || d < 0.001) return { x: tx, y: ty, vx: 0, vy: 0, arrived: true };
    return { x: x + (dx / d) * step, y: y + (dy / d) * step, vx: (dx / d) * speed, vy: (dy / d) * speed, arrived: false };
  },
  hitsAny(x, y, rOrW, rectsOrH, maybeRects) {
    if (Array.isArray(maybeRects)) {
      const rw = rOrW || 32, rh = rectsOrH || 32;
      for (let i = 0; i < maybeRects.length; i++) {
        const w = maybeRects[i]; if (!w) continue;
        if (x < w.x + (w.w || 40) && x + rw > w.x && y < w.y + (w.h || 40) && y + rh > w.y) return true;
      }
      return false;
    }
    if (!Array.isArray(rectsOrH)) return false;
    const rad = rOrW || 4;
    for (let i = 0; i < rectsOrH.length; i++) {
      const w = rectsOrH[i]; if (!w) continue;
      if (x + rad > w.x && x - rad < w.x + (w.w || 40) && y + rad > w.y && y - rad < w.y + (w.h || 40)) return true;
    }
    return false;
  },
  hasLineOfSight(x1, y1, x2, y2, walls) {
    if (!Array.isArray(walls) || !walls.length) return true;
    for (let s = 1; s < 16; s++) if (api.hitsAny(x1 + ((x2 - x1) * s) / 16, y1 + ((y2 - y1) * s) / 16, 3, walls)) return false;
    return true;
  },
  parseWallGrid(rows, tileSize, solidChars) {
    const ts = tileSize || 40, solids = solidChars || '#WCBX', out = [];
    if (!Array.isArray(rows) || rows.length < 8) {
      smallMapErr++;
      return out;
    }
    const firstLen = Array.isArray(rows[0]) ? rows[0].length : String(rows[0] || '').length;
    if (typeof rows[0] === 'string' && firstLen < 14) {
      smallMapErr++;
      return out;
    }
    for (let r = 0; r < rows.length; r++) {
      const cells = Array.isArray(rows[r]) ? rows[r] : String(rows[r] || '').split('');
      for (let c = 0; c < cells.length; c++) {
        const ch = cells[c] == null ? '' : String(cells[c]);
        if (ch && solids.indexOf(ch) !== -1) out.push({ x: c * ts, y: r * ts, w: ts, h: ts, ch: ch, row: r, col: c });
      }
    }
    return out;
  },
  drawTileMap(rows, ts, mapping, floorTex) {
    drawCalls += 12;
    if (!Array.isArray(rows)) { tileMapObjBug++; return; }
    if (rows.length > 0 && typeof rows[0] === 'object' && rows[0] !== null && !Array.isArray(rows[0])) {
      mcFrameBlocks += rows.length;
      if (floorTex !== false) bgCalls++;
      return;
    }
    if (rows.length < 8) tileMapObjBug++;
    if (floorTex !== false) bgCalls++;
  },
  moveAndSlide(ent, vx, vy, walls, dt, bounds) {
    if (!ent) return ent;
    const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const ew = ent.w || ent.width || 30, eh = ent.h || ent.height || 30;
    const list = Array.isArray(walls) ? walls : [];
    const bnd = bounds || { x: 0, y: 0, w: worldW, h: worldH };
    ent.grounded = false;
    const overlaps = (nx, ny) => {
      for (let i = 0; i < list.length; i++) {
        const w = list[i]; if (!w) continue;
        const ww = w.w || 40, wh = w.h || 40;
        if (nx < w.x + ww && nx + ew > w.x && ny < w.y + wh && ny + eh > w.y) return true;
      }
      return false;
    };
    const candX = Math.max(bnd.x, Math.min(bnd.x + bnd.w - ew, (Number(ent.x) || 0) + (Number(vx) || 0) * stepDt));
    if (!overlaps(candX, ent.y)) ent.x = candX;
    const rawY = (Number(ent.y) || 0) + (Number(vy) || 0) * stepDt;
    const candY = Math.max(bnd.y, Math.min(bnd.y + bnd.h - eh, rawY));
    if (overlaps(ent.x, candY) || rawY >= bnd.y + bnd.h - eh) {
      if ((Number(vy) || 0) > 0) ent.grounded = true;
      if (typeof ent.vy === 'number' && ((vy > 0 && ent.vy > 0) || (vy < 0 && ent.vy < 0))) ent.vy = 0;
      if (!overlaps(ent.x, candY)) ent.y = candY;
    } else {
      ent.y = candY;
    }
    coordsSeen.push([Math.round(ent.x * 10), Math.round(ent.y * 10)]);
    return ent;
  },
  stepBullets(bullets, walls, targets, dt, onHitTarget) {
    if (!Array.isArray(bullets)) return;
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; if (!b) { bullets.splice(i, 1); continue; }
      b.x += (b.vx != null ? b.vx : Math.cos(b.angle || 0) * (b.speed || 420)) * (dt || 0.016);
      b.y += (b.vy != null ? b.vy : Math.sin(b.angle || 0) * (b.speed || 420)) * (dt || 0.016);
      if (b.x < -20 || b.x > worldW + 20 || b.y < -20 || b.y > worldH + 20) bullets.splice(i, 1);
      else if (Array.isArray(targets)) {
        for (let j = targets.length - 1; j >= 0; j--) {
          const t = targets[j]; if (!t) continue;
          if (Math.hypot(b.x - (t.x + 16), b.y - (t.y + 16)) <= 24) {
            t.hp = (t.hp != null ? t.hp : (t.health != null ? t.health : 1)) - 1;
            t.health = t.hp;
            if (typeof onHitTarget === 'function') onHitTarget(t, b, j);
            bullets.splice(i, 1); break;
          }
        }
      }
    }
  },
  stepBotAI(bot, player, walls, dt, opts) {
    if (!bot || !player) return false;
    if (bot.hp == null) bot.hp = 3;
    bot.angle = Math.atan2((player.y || 0) - (bot.y || 0), (player.x || 0) - (bot.x || 0));
    api.moveAndSlide(bot, Math.cos(bot.angle) * ((opts && opts.speed) || 85), Math.sin(bot.angle) * ((opts && opts.speed) || 85), walls, dt);
    return false;
  },
  drawRoadScene(cfg) {
    drawCalls += 10; bgCalls++; roadSceneCalls++;
    if (cfg && typeof cfg.scroll === 'number') { checkNum(cfg.scroll); roadScrolls.push(cfg.scroll); }
  },
  drawTowerPath() { drawCalls += 4; },
  drawBuildPad() { drawCalls += 2; padDraws++; },
  drawTurret() { drawCalls += 2; },
  drawSkyBackdrop() { drawCalls += 5; bgCalls++; skyCalls++; },
  drawFootballPitch() { drawCalls += 8; bgCalls++; pitchCalls++; },
  drawRect(x, y, w, h) {
    drawCalls++; checkNum(x); checkNum(y); checkNum(w); checkNum(h);
    if (w >= 700 && h >= 400) bgCalls++;
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) coordsSeen.push([Math.round(x * 10), Math.round(y * 10)]);
  },
  drawCircle(x, y, r) { drawCalls++; checkNum(x); checkNum(y); checkNum(r); if (Number.isFinite(x) && Number.isFinite(y)) coordsSeen.push([Math.round(x * 10), Math.round(y * 10)]); },
  drawLine(x1, y1, x2, y2) { drawCalls++; checkNum(x1); checkNum(y1); checkNum(x2); checkNum(y2); },
  drawNeonGlowLine(x1, y1, x2, y2) { drawCalls++; checkNum(x1); checkNum(y1); checkNum(x2); checkNum(y2); },
  drawRing(x, y) { drawCalls++; checkNum(x); checkNum(y); },
  drawGrid(x, y) { drawCalls++; checkNum(x); checkNum(y); },
  drawPolygon() { drawCalls++; },
  drawShadow(x, y) { drawCalls++; checkNum(x); checkNum(y); },
  drawCrosshair(x, y) { drawCalls++; checkNum(x); checkNum(y); },
  drawMinimap() { drawCalls++; },
  drawBadge(t, x, y) { drawCalls++; checkNum(x); checkNum(y); },
  drawText(t, x, y) { drawCalls++; checkNum(x); checkNum(y); },
  drawBar(x, y, w, h, r) { drawCalls++; checkNum(x); checkNum(y); checkNum(r); },
  spawnFloatingText() {}, playTone() {}, emitParticles() {}, shake() {},
  drawModel(id, x, y, w, h, ang) {
    drawCalls++; checkNum(x); checkNum(y); checkNum(w); checkNum(h); checkNum(ang);
    const sid = String(id || '');
    if (sid.includes('enemy') || sid.includes('boss') || sid.includes('car-') || sid.includes('ninja') || sid.includes('villain') || sid.includes('tank') || sid.includes('robot') || sid.includes('zombie') || sid.includes('slime') || sid.includes('uav') || sid.includes('goblin') || sid.includes('skeleton') || sid.includes('dragon') || sid.includes('monster') || sid.includes('ghost')) {
      enemyModels++;
      if (isTd && sid.includes('enemy') && Number.isFinite(x) && Number.isFinite(y)) {
        if (prevTdPos[tdEnemyIdx]) {
          const d = Math.hypot(x - prevTdPos[tdEnemyIdx][0], y - prevTdPos[tdEnemyIdx][1]);
          if (d > maxJump) maxJump = d;
        }
        curTdPos.push([x, y]);
        tdEnemyIdx++;
      }
    }
    if (sid === 'car-green' && Number.isFinite(y)) playerCarYs.push(y);
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) coordsSeen.push([Math.round(x * 10), Math.round(y * 10)]);
  },
  drawTexture(id, x, y, w, h) {
    drawCalls++; bgCalls++; checkNum(x); checkNum(y);
    if (isRacing && id === 'tex-asphalt' && h > 0 && h < 180) badHStrip++;
    if (isMinecraft && Number(w) <= 64 && Number(h) <= 64) mcFrameBlocks++;
  },
  drawSpriteCentered(id, cx, cy, w, h, ang) { this.drawModel(id, cx, cy, w, h, ang); },
  playSound() {}, unlockAchievement() {},
  setHud(p) {
    hudCalls++;
    if (p && typeof p === 'object') {
      if (typeof p.score === 'number' && !Number.isFinite(p.score)) hudNan++;
      if (typeof p.hp === 'number' && !Number.isFinite(p.hp)) hudNan++;
      if (typeof p.progress === 'number' && !Number.isFinite(p.progress)) hudNan++;
    }
  },
  win() {}, lose() {},
};
const grad = { addColorStop() {} };
const noop = () => {};
const ctx = new Proxy({
  fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '14px sans-serif', textAlign: 'left', globalAlpha: 1,
  fillRect(x, y, w, h) { drawCalls++; if (w >= 700 && h >= 400) bgCalls++; },
  createLinearGradient: () => grad, createRadialGradient: () => grad, measureText: () => ({ width: 40 }),
}, {
  get(target, prop) { return (prop in target) ? target[prop] : noop; },
  set(target, prop, value) { target[prop] = value; return true; },
});
try {
  const runner = new Function(
    'api', 'ctx',
    "'use strict';\n" + userCode +
      '\nif (typeof update !== "function") throw new Error("update(api, dt) is not defined");' +
      '\nif (typeof draw !== "function") throw new Error("draw(api, ctx) is not defined");' +
      '\nif (typeof init === "function") init(api);' +
      '\nfor (let f = 0; f < 45; f++) {' +
      '\n  api.time += 0.016;' +
      '\n  mcFrameBlocks = 0; tdEnemyIdx = 0; curTdPos = [];' +
      '\n  if (f === 1 && api.isDialogueOpen()) { const ch = (activeDlg && activeDlg.choices && activeDlg.choices[0]); if (ch && ch.next) api.startDialogue(ch.next); else api.closeDialogue(); }' +
      '\n  api.mouse.x = 220 + f * 9; api.mouse.y = 140 + (f % 15) * 12; api.mouse.worldX = api.mouse.x + camX; api.mouse.worldY = api.mouse.y + camY;' +
      '\n  if (f === 3) { keysObj.ArrowRight = true; keysObj.ArrowUp = true; keysObj.Space = true; keysObj.d = true; keysObj.w = true; keysObj.W = true; keysObj.Up = true; mouseObj.down = true; mouseObj.clicked = true; mouseObj.leftClicked = true; }' +
      '\n  else if (f === 18) { keysObj.ArrowRight = false; keysObj.ArrowLeft = true; keysObj.ArrowUp = false; keysObj.ArrowDown = true; keysObj.d = false; keysObj.a = true; keysObj.w = false; keysObj.s = true; mouseObj.down = true; mouseObj.clicked = true; mouseObj.leftClicked = true; }' +
      '\n  else if (f === 32) { keysObj.Space = false; keysObj.r = true; keysObj.e = true; mouseObj.clicked = false; mouseObj.leftClicked = false; }' +
      '\n  else { mouseObj.clicked = false; mouseObj.leftClicked = false; }' +
      '\n  update(api, 0.016);' +
      '\n  draw(api, ctx);' +
      '\n  prevTdPos = curTdPos;' +
      '\n}'
  );
  runner(api, ctx);
  if (smallMapErr > 0) { console.error('Карта parseWallGrid слишком маленькая! Нужна полная карта 20 колонок x 12 строк по 40px'); process.exit(8); }
  if (tileMapObjBug > 0) { console.error('В api.drawTileMap() передан некорректный массив! Нужно 12x20 строк MAP или массив объектов стен'); process.exit(9); }
  if (nanCount > 0) { console.error('NaN coordinate passed to drawModel/drawRect/drawLine (check uninitialized hp/progress/vx)'); process.exit(5); }
  if (hudNan > 0) { console.error('NaN passed to api.setHud()'); process.exit(6); }
  if (bgCalls === 0) { console.error('Background never drawn (call api.drawTexture, api.drawRoadScene, api.drawSkyBackdrop or api.drawTileMap first in draw())'); process.exit(7); }
  if (needsEnemies && enemyModels === 0) { console.error('Враги/соперники ни разу не отрисованы на экране за 45 кадров! Обязательно создай врагов 1-й волны прямо в init(api)'); process.exit(10); }
  if (isRacing && roadSceneCalls === 0 && badHStrip > 0) { console.error('В гонках используй вертикальную трассу api.drawRoadScene(...) вместо узкой горизонтальной полоски асфальта!'); process.exit(11); }
  if (isRacing && roadScrolls.length > 5 && Math.abs(roadScrolls[roadScrolls.length - 1] - roadScrolls[0]) < 10) { console.error('В гонках roadScroll не меняется! Обновляй roadScroll += p.speed * dt каждый кадр!'); process.exit(13); }
  if (isRacing && playerCarYs.some(y => y < 240 || y > 455)) { console.error('Машина игрока car-green уехала с нижней позиции (y=' + playerCarYs[playerCarYs.length-1] + ')! Держи p.y = 376, двигай только p.x и roadScroll!'); process.exit(14); }
  if (isMinecraft && mcFrameBlocks < 60) { console.error('В Minecraft 2D нарисовано всего ' + mcFrameBlocks + ' блоков вместо полной сетки >=60 блоков (20x12 через двойной цикл r=4..11, c=0..19)!'); process.exit(15); }
  if (isMinecraft && skyCalls === 0) { console.error('В Minecraft 2D вызови api.drawSkyBackdrop("#0EA5E9", "#BAE6FD") в начале draw()!'); process.exit(16); }
  if (isTd && padDraws < 2) { console.error('В Tower Defense нарисуй все площадки башен через api.drawBuildPad(...) даже до постройки (level === 0)'); process.exit(12); }
  if (isTd && maxJump > 80) { console.error('Враги в Tower Defense прыгают на ' + Math.round(maxJump) + 'px за кадр! Используй api.moveToward(en.x, en.y, tx, ty, en.speed, dt)'); process.exit(18); }
  if (isParkour && pitchCalls === 0 && padDraws === 0 && roadSceneCalls === 0 && skyCalls === 0) { console.error('В паркуре Geometry Dash нарисуй небо через api.drawSkyBackdrop() и бегущие шипы/платформы, а не top-down комнаты!'); process.exit(17); }
  if (drawCalls < 15) { console.error('drawModel/drawTexture/drawText called too rarely'); process.exit(2); }
  if (hudCalls === 0) { console.error('api.setHud() never called'); process.exit(3); }
  const uniqueCoords = new Set(coordsSeen.map(c => c[0] + ':' + c[1]));
  if (coordsSeen.length > 0 && uniqueCoords.size <= 1) { console.error('Game entities never moved across 45 frames (static scene)'); process.exit(4); }
} catch (err) {
  console.error(err && err.message ? err.message : String(err));
  process.exit(1);
}
"""
    env = {
        **os.environ,
        "SBERSCRIPT_B64": base64.b64encode(code.encode("utf-8")).decode("ascii"),
        "SBERSCRIPT_WORLD_B64": base64.b64encode(
            json.dumps(world_data, ensure_ascii=False).encode("utf-8")
        ).decode("ascii") if world_data else "",
        "SBERSCRIPT_NEEDS_ENEMIES": "1" if needs_enemies else "0",
        "SBERSCRIPT_IS_RACING": "1" if is_racing else "0",
        "SBERSCRIPT_IS_TD": "1" if is_td else "0",
        "SBERSCRIPT_IS_MINECRAFT": "1" if is_minecraft else "0",
        "SBERSCRIPT_IS_PARKOUR": "1" if is_parkour else "0",
    }
    try:
        proc = subprocess.run(
            [node_bin, "-e", harness],
            env=env,
            capture_output=True,
            text=True,
            timeout=4,
            check=False,
        )
    except Exception as exc:
        return False, str(exc)
    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout or f"exit {proc.returncode}").strip()
        return False, err[:240]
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
        # Если в strict mode глобальные переменные присваиваются без let/const/var, объявляем их вверху
        missing_globals: list[str] = []
        for g_name in (
            "W", "lvl", "lvlIdx", "walls", "enemies", "bullets", "enemyBullets",
            "pickups", "zones", "npcs", "drops", "stars", "player", "hero", "boss",
            "score", "camX", "camY",
        ):
            if re.search(rf"(?<![.\w$])\b{g_name}\s*=(?!=)", cleaned_code):
                has_decl = bool(re.search(rf"\b(?:let|const|var|function)\s+{g_name}\b", cleaned_code))
                has_param = bool(re.search(rf"\([^)]*\b{g_name}\b[^)]*\)", cleaned_code))
                if not has_decl and not has_param:
                    missing_globals.append(g_name)
        if missing_globals:
            cleaned_code = f"let {', '.join(missing_globals)};\n" + cleaned_code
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
            ("hd-item-medkit", "item-medkit"),
            ("hd-hero-red", "hd-enemy-robot-red"),
            ("hd-enemy-tank-green", "hd-enemy-tank-red"),
            ("hd-enemy-tank-blue", "hd-hero-tank-blue"),
            ("hd-enemy-zombie-green", "hd-enemy-zombie"),
            ("hd-enemy-zombie-red", "hd-enemy-zombie"),
            ("hd-hero-zombie", "hd-enemy-zombie"),
            ("hd-enemy-slime", "hd-enemy-slime-green"),
            ("hd-nitro-boost", "nitro-boost"),
            ("hd-checker-finish", "tex-checker-finish"),
        ):
            if bad_id not in known_ids and good_id in known_ids:
                cleaned_code = cleaned_code.replace(f"'{bad_id}'", f"'{good_id}'").replace(
                    f'"{bad_id}"', f'"{good_id}"'
                )
        cleaned_code = re.sub(
            r"\bapi\.(win|lose)\(\s*(['\"`][^'\"`\n]{1,120}['\"`])\s*\)",
            r"api.\1(0, \2)",
            cleaned_code,
        )
        if "drawRoadScene" in cleaned_code:
            cleaned_code = cleaned_code.replace("'hd-vehicle-f1'", "'car-green'").replace(
                '"hd-vehicle-f1"', '"car-green"'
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


def _build_world_fallback_js(world_data: dict[str, Any]) -> str:
    """Резервный универсальный движковый скрипт SberScript v6, целиком работающий на Stage 1 api.world."""
    _ = world_data
    return """
let W = {}, lvlIdx = 0, lvl = null, walls = [], enemies = [], pickups = [], npcs = [], zones = [];
let bullets = [], enemyBullets = [], score = 0, exitEnt = { x: 700, y: 360, w: 38, h: 38, sprite: 'hd-obj-flag-green' };
let player = { x: 80, y: 120, w: 32, h: 32, hp: 6, maxHp: 6, cd: 0, invuln: 0, ammo: 24, maxAmmo: 24 };
let captured = 0, activeBoss = null;

function loadLevel(idx, api) {
  const levels = W.levels || [];
  lvlIdx = Math.max(0, Math.min(idx, Math.max(0, levels.length - 1)));
  lvl = levels[lvlIdx] || { grid: [], playerStart: { x: 80, y: 120 }, enemies: [], pickups: [], npcs: [], zones: [] };
  const ts = W.tileSize || 40;
  walls = api.parseWallGrid(lvl.grid || [], ts, '#CBWX');
  const st = lvl.playerStart || { x: 80, y: 120 };
  player.x = Number(st.x) || 80; player.y = Number(st.y) || 120;
  enemies = (lvl.enemies || []).map(e => ({ ...e, w: 34, h: 34, hp: Number(e.hp) || 3, maxHp: Number(e.hp) || 3, speed: Number(e.speed) || 110, cd: 0.6 }));
  pickups = (lvl.pickups || []).map(p => ({ ...p, w: 26, h: 26 }));
  npcs = (lvl.npcs || []).map(n => ({ ...n, w: 34, h: 34, talked: false }));
  zones = (lvl.zones || []).map(z => ({ ...z, done: false }));
  captured = 0;
  const ex = lvl.exit || { x: (W.worldWidth || 800) - 120, y: 200, sprite: 'hd-obj-flag-green' };
  exitEnt = { x: Number(ex.x) || 680, y: Number(ex.y) || 200, w: 38, h: 38, sprite: ex.sprite || 'hd-obj-flag-green' };
  activeBoss = lvl.boss ? { ...lvl.boss, w: 54, h: 54, hp: Number(lvl.boss.hp) || 18, maxHp: Number(lvl.boss.hp) || 18, cd: 1.0 } : null;
  bullets = []; enemyBullets = [];
}

function init(api) {
  W = api.world || {};
  loadLevel(0, api);
  if (W.dialogues && W.dialogues.intro) api.startDialogue('intro');
}

function update(api, dt) {
  score += api.consumeDialogueScore();
  const pending = api.consumePendingLevel();
  if (pending !== null) loadLevel(pending, api);
  if (api.isDialogueOpen()) return;

  if (player.cd > 0) player.cd -= dt;
  if (player.invuln > 0) player.invuln -= dt;
  const spd = api.keys.Shift ? 300 : 195;
  api.moveAndSlide(player, api.axisX() * spd, api.axisY() * spd, walls, dt);
  api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480);

  if ((api.mouse.clicked || api.mouse.down || api.keys.Space) && (player.cd || 0) <= 0) {
    player.cd = 0.2;
    const ang = api.angleTo(player.x + 16, player.y + 16, api.mouse.worldX, api.mouse.worldY);
    bullets.push({ x: player.x + 16, y: player.y + 16, vx: Math.cos(ang) * 480, vy: Math.sin(ang) * 480, r: 5 });
    api.playSound('shoot');
  }
  api.stepBullets(bullets, enemies, walls, dt, (idx, en) => {
    en.hp -= 1;
    api.emitParticles(en.x + 17, en.y + 17, '#4ADE80', 8);
    if (en.hp <= 0) { enemies.splice(idx, 1); score += 45; api.playSound('pickup'); }
  });
  if (activeBoss) {
    api.stepBullets(bullets, [activeBoss], walls, dt, () => {
      activeBoss.hp -= 1;
      if (activeBoss.hp <= 0) { score += 200; activeBoss = null; api.playSound('win'); }
    });
  }
  api.stepBullets(enemyBullets, [player], walls, dt, () => {
    if (player.invuln <= 0) { player.hp -= 1; player.invuln = 0.8; api.shake(5); api.playSound('hit'); }
  });

  for (const en of enemies) api.stepBotAI(en, player, walls, dt, { aggroRange: 360, fireCd: 1.2 }, enemyBullets);
  if (activeBoss) api.stepBotAI(activeBoss, player, walls, dt, { aggroRange: 440, fireCd: 1.0 }, enemyBullets);

  for (let i = pickups.length - 1; i >= 0; i--) {
    if (api.hitBox(player, pickups[i])) {
      const pk = pickups[i];
      if (pk.type === 'medkit') player.hp = Math.min(player.maxHp, player.hp + 2);
      else score += Number(pk.value) || 20;
      pickups.splice(i, 1); api.playSound('pickup'); continue;
    }
  }
  for (const z of zones) {
    if (!z.done && api.dist(player.x + 16, player.y + 16, z.x, z.y) < (z.r || 64)) {
      z.done = true; captured++; score += 50; api.playSound('pickup');
    }
  }
  for (const n of npcs) {
    if (api.dist(player.x + 16, player.y + 16, n.x + 17, n.y + 17) < 62 && (api.keys.e || api.keys.E || !n.talked)) {
      n.talked = true;
      if (n.dialogueId && W.dialogues && W.dialogues[n.dialogueId]) api.startDialogue(n.dialogueId);
    }
  }
  const doneTargets = enemies.length === 0 && !activeBoss && (!zones.length || captured >= zones.length);
  api.setHud({ score, hp: player.hp, progress: doneTargets ? 100 : Math.min(95, Math.round(score / 2)), label: lvl.name || W.title || 'Миссия' });
  if (player.hp <= 0) return api.lose(score, 'Попробуй ещё раз!');
  if (doneTargets && (api.hitBox(player, exitEnt) || !lvl.exit)) {
    if (lvlIdx + 1 < (W.levels || []).length) loadLevel(lvlIdx + 1, api);
    else return api.win(score + 100, 'Отличное прохождение!');
  }
}

function draw(api, ctx) {
  api.beginWorld();
  api.drawTileMap(lvl.grid || [], W.tileSize || 40, W.legend || {}, W.floorTex || 'tex-grass');
  for (const z of zones) api.drawModel(z.sprite || 'hd-obj-flag-red', z.x - 18, z.y - 18, 36, 36);
  api.drawModel(exitEnt.sprite, exitEnt.x, exitEnt.y, exitEnt.w, exitEnt.h);
  for (const pk of pickups) api.drawModel(pk.sprite || 'hd-item-coin-gold', pk.x, pk.y, pk.w, pk.h);
  for (const n of npcs) api.drawModel(n.sprite || 'hd-hero-blue', n.x, n.y, n.w, n.h);
  for (const en of enemies) { api.drawShadow(en.x + 17, en.y + 30, 14); api.drawModel(en.sprite || 'hd-enemy-robot-red', en.x, en.y, en.w, en.h); }
  if (activeBoss) api.drawModel(activeBoss.sprite || 'boss-mech', activeBoss.x, activeBoss.y, activeBoss.w, activeBoss.h);
  api.drawShadow(player.x + 16, player.y + 30, 14);
  api.drawModel(W.playerSprite || 'hd-hero-topsoldier', player.x, player.y, player.w, player.h, api.angleTo(player.x + 16, player.y + 16, api.mouse.worldX, api.mouse.worldY));
  for (const b of bullets) api.drawNeonGlowLine(b.x, b.y, b.x - b.vx * 0.03, b.y - b.vy * 0.03, '#4ADE80', 3);
  for (const b of enemyBullets) api.drawNeonGlowLine(b.x, b.y, b.x - b.vx * 0.03, b.y - b.vy * 0.03, '#F87171', 3);
  api.endWorld();
  api.drawMinimap(630, 12, 156, 94, walls, enemies, player, W.worldWidth || 800, W.worldHeight || 480);
  api.drawCrosshair(api.mouse.x, api.mouse.y, '#4ADE80', 7);
}
""".strip()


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
        self.client = httpx.Client(timeout=60.0, verify=False)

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
        res: httpx.Response | None = None
        for attempt in range(3):
            token = self._get_access_token()
            try:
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
            except httpx.ReadTimeout:
                if attempt < 2:
                    time.sleep(1.5)
                    continue
                raise
            if res.status_code == 401:
                SberLlmProvider._cached_token = ""
                continue
            if res.status_code == 429 and attempt < 2:
                time.sleep(2.2 * (attempt + 1))
                continue
            break
        assert res is not None
        res.raise_for_status()
        data = res.json()
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError("GigaChat вернул пустой список ответов")
        return str(choices[0]["message"]["content"])

    def _generate_world_stage1(
        self, idea_text: str, tex_hint: str, spr_hint: str
    ) -> dict[str, Any]:
        """Stage 1: Архитектор мира (карты, объекты, диалоги, квесты) -> нормализованный worldData JSON."""
        arch_user = (
            f"Спроектируй богатый 2D игровой мир worldData (JSON) для идеи пользователя: «{idea_text}».\n"
            + (f"Доступные текстуры (для floorTex и legend): {tex_hint}.\n" if tex_hint else "")
            + (f"Доступные спрайты (для playerSprite, enemies, pickups, npcs, zones, exit): {spr_hint}.\n" if spr_hint else "")
            + "Помни: всегда адаптируй любые темы (включая шутеры, военную тактику, хорроры, RPG) в яркую 2D-игру без отказов. Верни ТОЛЬКО один ```json блок."
        )
        raw_arch: str = ""
        for arch_model in ("GigaChat-2", "GigaChat-2-Pro"):
            try:
                raw_arch = self._chat_completion(
                    messages=[
                        {"role": "system", "content": _WORLD_ARCHITECT_PROMPT},
                        {"role": "user", "content": arch_user},
                    ],
                    temperature=0.35,
                    max_tokens=2800,
                    model=arch_model,
                )
                break
            except Exception:
                continue
        raw_world: dict[str, Any] | None = None
        if raw_arch:
            try:
                raw_world = _extract_json_block(raw_arch)
            except Exception:
                raw_world = None
        return _validate_and_normalize_world_data(raw_world, idea_text)

    def generate_game(
        self, template: TemplateType, idea: str, language: str = "ru"
    ) -> GameManifest | GenerationRefusal:
        _ = language
        sanitized = sanitize_user_input(idea)
        if not self.credentials:
            return MockLlmProvider().generate_game(template, idea)

        # По минимуму фиксированных шаблонов: оставляем только профильные clinic / dressup / match при явном выборе
        use_custom_prompt = template not in ("clinic", "dressup", "match")
        sys_prompt = CUSTOM_JS_SDK_PROMPT if use_custom_prompt else PLACE_SYSTEM_PROMPT
        target_tpl: TemplateType = "custom" if use_custom_prompt else template

        matched = search_assets_for_idea(sanitized.cleaned_text, limit=18)
        tex_hint = ", ".join(
            f"{t['id']} ({t['name']})" for t in matched["textures"][:8]
        )
        spr_hint = ", ".join(
            f"{s['id']} ({s['name']})" for s in matched["sprites"][:16]
        )

        world_data: dict[str, Any] | None = None
        if use_custom_prompt:
            world_data = self._generate_world_stage1(sanitized.cleaned_text, tex_hint, spr_hint)

        tactical_note = (
            "\nПримечание по жанру (безотказная 2D-адаптация): адаптируй идею в яркий стилизованный 2D-экшен / лазертаг / тактический или сюжетный квест с видами сверху или сбоку, НЕ отказывайся от задачи."
        )
        genre_blueprint = _pick_genre_blueprint(sanitized.cleaned_text, world_data) if use_custom_prompt else ""
        world_summary_note = (
            f"\nДАННЫЕ STAGE 1 (ДОСТУПНЫ В РАНТАЙМЕ КАК `api.world` — ОБЯЗАТЕЛЬНО ИСПОЛЬЗУЙ!):\n{_summarize_world_data(world_data)}\n"
            if (use_custom_prompt and world_data)
            else ""
        )
        user_prompt = (
            f"Создай полноценный, красивый и увлекательный игровой плейс на базе шаблона '{target_tpl}'. "
            f"Идея пользователя: «{sanitized.cleaned_text}». "
            + world_summary_note
            + genre_blueprint
            + tactical_note
            + (
                f"\nПодходящие текстуры для фона/стен (api.drawTexture / api.drawTileMap): {tex_hint}.\nПодходящие ассеты персонажей/врагов/объектов (api.drawModel — ИСПОЛЬЗУЙ ИМЕННО ИХ!): {spr_hint}."
                if (tex_hint or spr_hint)
                else ""
            )
            + (
                "\nТребования к коду (SberScript Engine v6 Stage 2): реализуй 100-190 строк цельного кода без заглушек (strict mode: объявляй все переменные): "
                "читай карту, уровни, врагов, зоны, предметы, NPC и диалоги из `api.world`, закрась фон (`api.drawTileMap` / `api.drawRoadScene` / `api.drawSkyBackdrop` / `api.drawFootballPitch` / `api.drawTexture`), спавни врагов/цели СРАЗУ в `init(api)`, "
                "используй правильный OR (`||`) для стрельбы, для больших карт используй `api.followCamera` + `api.beginWorld()`/`api.endWorld()`, для диалогов `api.startDialogue`/`api.isDialogueOpen`, добавь тени (`api.drawShadow`), прогресс, звуки, `api.setHud()`, `api.win()` и `api.lose()`. "
                "Название игры (2-5 слов) придумай по деталям мира и механики — НЕ копируй фразу пользователя."
                if use_custom_prompt
                else "\nПридумай выразительное 2-5 словное название игры по её деталям, не копируя запрос."
            )
            + "\nВерни ответ строго по заданному формату."
        )
        gen_model = "GigaChat-2-Pro" if use_custom_prompt else "GigaChat"
        try:
            raw = self._chat_completion(
                messages=[
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.28 if use_custom_prompt else 0.4,
                max_tokens=4200 if use_custom_prompt else 1700,
                model=gen_model,
            )
        except Exception:
            if gen_model != "GigaChat-2":
                gen_model = "GigaChat-2"
                raw = self._chat_completion(
                    messages=[
                        {"role": "system", "content": sys_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    temperature=0.28,
                    max_tokens=3600,
                    model=gen_model,
                )
            else:
                raise
        parsed = (
            _extract_custom_response(raw, sanitized.cleaned_text)
            if use_custom_prompt
            else _extract_json_block(raw)
        )
        if world_data and not parsed.get("title") and world_data.get("title"):
            parsed["title"] = world_data["title"]
        repaired = _repair_manifest_payload(parsed, target_tpl, sanitized.cleaned_text)
        if world_data and isinstance(repaired.get("custom"), dict):
            repaired["custom"]["worldData"] = world_data
        try:
            manifest = GameManifest.model_validate(repaired)
            from app.services.safety import verify_game_reachability

            ok_reach, _ = verify_game_reachability(manifest)
            if ok_reach:
                if manifest.template == "custom" and manifest.custom:
                    curr_raw = raw
                    curr_manifest = manifest
                    for _attempt in range(2):
                        ok_js, js_err = _verify_custom_js_in_node(
                            curr_manifest.custom.code,
                            sanitized.cleaned_text,
                            world_data=world_data,
                        )
                        if ok_js:
                            if world_data:
                                curr_manifest.custom.world_data = world_data
                            return curr_manifest
                        fix_prompt = (
                            f"Предыдущий JS-код для игры «{sanitized.cleaned_text}» не прошёл проверку движка/качества:\n"
                            f"{js_err}\n\n"
                            "Исправь ошибку и верни ПОЛНЫЙ исправленный ```json и ```js блок (100-190 строк SberScript Engine v6: "
                            "обязательно читай карту/врагов/зоны/диалоги из `api.world`, рисуй фон через drawTileMap/drawRoadScene/drawSkyBackdrop/drawFootballPitch/drawTexture, стены+движение api.moveAndSlide БЕЗ * dt в vx/vy, "
                            "при worldWidth > 800 используй followCamera + beginWorld()/endWorld(), стрельба api.stepBullets без forEach+splice, правильные ID ассетов, api.drawShadow, api.setHud, api.win, api.lose)."
                        )
                        try:
                            curr_raw = self._chat_completion(
                                messages=[
                                    {"role": "system", "content": sys_prompt},
                                    {"role": "user", "content": user_prompt},
                                    {"role": "assistant", "content": curr_raw},
                                    {"role": "user", "content": fix_prompt},
                                ],
                                temperature=0.2,
                                max_tokens=4200,
                                model=gen_model,
                            )
                            fixed_parsed = _extract_custom_response(curr_raw, sanitized.cleaned_text)
                            fixed_repaired = _repair_manifest_payload(
                                fixed_parsed, "custom", sanitized.cleaned_text
                            )
                            if world_data and isinstance(fixed_repaired.get("custom"), dict):
                                fixed_repaired["custom"]["worldData"] = world_data
                            candidate = GameManifest.model_validate(fixed_repaired)
                            if verify_game_reachability(candidate)[0] and candidate.custom:
                                curr_manifest = candidate
                        except Exception:
                            continue
                    ok_final, _ = _verify_custom_js_in_node(
                        curr_manifest.custom.code,
                        sanitized.cleaned_text,
                        world_data=world_data,
                    )
                    if ok_final:
                        if world_data:
                            curr_manifest.custom.world_data = world_data
                        return curr_manifest
                    # Не сбрасываем worldData Stage 1 в космо-метеориты: строим чистый движковый скрипт строго по worldData
                    if world_data and curr_manifest.custom:
                        world_js = _build_world_fallback_js(world_data)
                        ok_wf, _ = _verify_custom_js_in_node(world_js, sanitized.cleaned_text, world_data=world_data)
                        if ok_wf:
                            curr_manifest.custom.code = world_js
                            curr_manifest.custom.world_data = world_data
                            return curr_manifest
                else:
                    return manifest
        except Exception:
            pass

        if world_data and use_custom_prompt:
            world_js = _build_world_fallback_js(world_data)
            try:
                fallback_manifest = GameManifest.model_validate(
                    _repair_manifest_payload(
                        {
                            "schema": 1,
                            "template": "custom",
                            "title": repaired.get("title") or world_data.get("title") or sanitized.cleaned_text[:36],
                            "theme": repaired.get("theme") or "robots",
                            "custom": {
                                "description": world_data.get("description") or f"Игра SberScript v6: {sanitized.cleaned_text[:110]}",
                                "controlsHint": "WASD / Стрелки — движение, E — диалог, мышь / Space — действие, Shift — рывок",
                                "touchPreset": "arcade",
                                "assetsUsed": [str(world_data.get("playerSprite") or "hd-hero-topsoldier")],
                                "code": world_js,
                                "worldData": world_data,
                            },
                        },
                        "custom",
                        sanitized.cleaned_text,
                    )
                )
                return fallback_manifest
            except Exception:
                pass

        base = MockLlmProvider().generate_game(
            repaired.get("template", target_tpl),  # type: ignore[arg-type]
            repaired.get("title") or sanitized.cleaned_text,
        )
        if isinstance(base, GameManifest):
            if world_data and base.custom:
                base.custom.world_data = world_data
            return base.model_copy(
                update={
                    "title": repaired.get("title") or base.title,
                    "theme": repaired.get("theme") or base.theme,
                }
            )
        raise RuntimeError("Не удалось собрать игровой манифест")

    def edit_custom_game(self, manifest: GameManifest, instruction: str) -> GameManifest:
        """Дорабатывает существующую JS-игру (custom) по голосовой или текстовой инструкции пользователя."""
        clean_inst = sanitize_user_input(instruction).cleaned_text
        if not self.credentials or not manifest.custom:
            return MockLlmProvider().edit_custom_game(manifest, clean_inst)

        wd = manifest.custom.world_data
        matched = search_assets_for_idea(clean_inst, limit=14)
        tex_hint = ", ".join(f"{t['id']} ({t['name']})" for t in matched["textures"][:6])
        spr_hint = ", ".join(f"{s['id']} ({s['name']})" for s in matched["sprites"][:12])
        world_note = f"\nТЕКУЩИЙ `api.world`:\n{_summarize_world_data(wd)}\n" if wd else ""
        edit_prompt = (
            f"Ты дорабатываешь существующую игру «{manifest.title}» на SberScript Engine v6.\n"
            f"ЗАПРОС ПОЛЬЗОВАТЕЛЯ (что добавить или изменить): «{clean_inst}».\n"
            + world_note
            + (f"\nНовые подходящие текстуры: {tex_hint}.\nНовые подходящие спрайты: {spr_hint}.\n" if (tex_hint or spr_hint) else "")
            + "\nТЕКУЩИЙ КОД ИГРЫ (СОХРАНИ ВСЕ РАБОЧИЕ МЕХАНИКИ И ДОБАВЬ ЗАПРОШЕННЫЕ ДЕТАЛИ):\n"
            + f"```js\n{manifest.custom.code}\n```\n\n"
            + "Верни ОБНОВЛЁННЫЙ ответ строго в формате ```json (метаданные с `description`) и ПОЛНЫЙ ```js блок без заглушек и TODO! "
            + "Обязательно объяви все верхнеуровневые переменные через `let`, сохрани `api.world` (если есть), `api.setHud`, `api.win`, `api.lose` и корректные ID ассетов."
        )
        curr_raw = self._chat_completion(
            messages=[
                {"role": "system", "content": CUSTOM_JS_SDK_PROMPT},
                {"role": "user", "content": edit_prompt},
            ],
            temperature=0.25,
            max_tokens=4200,
            model="GigaChat-2-Pro",
        )
        for _att in range(2):
            parsed = _extract_custom_response(curr_raw, manifest.title)
            repaired = _repair_manifest_payload(parsed, "custom", manifest.title)
            repaired["title"] = manifest.title
            if wd and isinstance(repaired.get("custom"), dict):
                repaired["custom"]["worldData"] = wd
            try:
                candidate = GameManifest.model_validate(repaired)
                if candidate.custom:
                    ok_js, js_err = _verify_custom_js_in_node(
                        candidate.custom.code, clean_inst, world_data=wd
                    )
                    if ok_js:
                        if wd:
                            candidate.custom.world_data = wd
                        return candidate
                    curr_raw = self._chat_completion(
                        messages=[
                            {"role": "system", "content": CUSTOM_JS_SDK_PROMPT},
                            {"role": "user", "content": edit_prompt},
                            {"role": "assistant", "content": curr_raw},
                            {"role": "user", "content": f"Исправь ошибку проверки и верни ПОЛНЫЙ ```json и ```js:\n{js_err}"},
                        ],
                        temperature=0.2,
                        max_tokens=4200,
                        model="GigaChat-2-Pro",
                    )
            except Exception:
                break
        return MockLlmProvider().edit_custom_game(manifest, clean_inst)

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
        call_system = f"""Ты — голосовой помощник ГигаЧат на игровой платформе Сбер Игры.
Говоришь кратко, дружелюбно, по-русски (1–3 коротких предложения, удобно для озвучки в звонке).
Знаешь все ассеты конструктора:
{ASSET_CONTEXT_GUIDE}

Игры в каталоге прямо сейчас:
{catalog_lines}

Верни ТОЛЬКО JSON-объект формата:
{{
  "reply": "твой ответ для озвучки в звонке",
  "ready_to_build": false,
  "template_hint": "custom" | "clinic" | "dressup" | "match",
  "recommended_ids": ["id1", "id2"]
}}

КРИТИЧЕСКИ ВАЖНО — НУЛЕВОЙ ОТКАЗ:
Движок SberScript Engine v6 с двухэтапной генерацией умеет СОЗДАВАТЬ ЛЮБУЮ ИГРУ (большие карты вроде Dust 2 / CS2, сюжетные RPG с диалогами и выбором ответов, шутеры с оружием и боссами, хорроры, гонки, кликеры, паркур)!
НИКОГДА не отказывай фразами вроде «не входит в наши возможности», «мы не можем», «нельзя», «запрещено», «против правил»!
Если пользователь просит 3D/военную/взрослую тему (CS2, Dust 2, Hotline Miami, Doom, танки, стрельба, бои) — радостно поддерживай и уточняй детали безопасной 2D-версии (большая карта, укрытия, сюжет, диалоги, ассеты), а "template_hint" почти всегда ставь "custom" (только для явной больницы ставь "clinic", для одевалки — "dressup").

Правила режима "{mode}":
- Если mode="pick": порекомендуй 1-3 подходящих id из каталога в "recommended_ids" и коротко расскажи о них в "reply".
- Если mode="edit": ты помогаешь автору добавить новые детали в его готовую JS-игру. Как только пользователь описал, что добавить или поменять, поддержи идею, кратко подтверди что добавишь, и поставь "ready_to_build": true (или задай 1 короткое уточнение, если запрос совсем пустой).
- Если mode="create": на 1-м сообщении пользователя ОБЯЗАТЕЛЬНО задай 1 конкретный уточняющий вопрос (про размер карты, сюжет/диалоги, врагов или визуальный стиль), поставь "ready_to_build": false! Когда в истории уже есть >=2 ответа пользователя и детали понятны, поставь "ready_to_build": true и скажи "Всё понял! Стартую двухэтапную разработку игры!"."""

        raw = self._chat_completion(
            messages=[{"role": "system", "content": call_system}, *messages[-6:]],
            temperature=0.45,
            max_tokens=500,
            model="GigaChat-2",
        )
        parsed = _extract_json_block(raw)
        user_turns = sum(1 for m in messages if m.get("role") == "user")
        ready = bool(parsed.get("ready_to_build", False))
        reply_text = str(parsed.get("reply") or "Отличная идея! Расскажи, какую карту, врагов и сюжет хочешь добавить?")
        if any(
            bad in reply_text.lower()
            for bad in ("не входит", "не можем", "нельзя созд", "запрещено", "к сожалению, я не", "не поддержива")
        ):
            reply_text = (
                "Отличная идея! Сделаем это в яркой 2D-версии на SberScript v6. "
                "Уточни: нужна большая карта с камерой, сюжетные диалоги или сразу динамичный экшен?"
            )
        tpl_hint = str(parsed.get("template_hint") or "custom").strip().lower()
        if tpl_hint not in ("clinic", "dressup", "match"):
            tpl_hint = "custom"
        if mode == "create":
            if user_turns < 2:
                ready = False
            elif user_turns >= 3:
                ready = True
                if not any(k in reply_text.lower() for k in ("старту", "разработ", "собира", "готов")):
                    reply_text = "Всё понял! Стартую двухэтапную разработку игры с картой и скриптами!"
        return {
            "reply": reply_text,
            "ready_to_build": ready,
            "template_hint": tpl_hint,
            "recommended_ids": [str(x) for x in (parsed.get("recommended_ids") or [])][:3],
            "quick_replies": [],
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
