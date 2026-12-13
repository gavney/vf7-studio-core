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


def _pick_genre_blueprint(idea: str) -> str:
    """Возвращает компактную архитектурную шпаргалку Engine v5.2 строго под жанр запроса."""
    low = idea.lower()
    if any(k in low for k in ("паркур", "платформ", "geometry", "даш", "прыж", "шип")):
        return (
            "\nАРХИТЕКТУРА АВТО-РАННЕРА / GEOMETRY DASH (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Это ДИНАМИЧНЫЙ БОКОВОЙ ПЛАТФОРМЕР-РАННЕР, НЕ комнаты top-down!\n"
            "- Фон: `api.drawSkyBackdrop('#0F172A', '#312E81')`, затем пол внизу на `y = 380` (`api.drawTexture('tex-cyber-grid', 0, 380, 800, 100, 80)`).\n"
            "- Камера: `worldX += scrollSpeed * speedMult * dt;` (ВСЕГДА `+=` вверх, НЕ `-=`!). Экранная координата объекта: `const sx = obs.x - worldX;` — передавай `sx` И в отрисовку, И в столкновения `api.hitBox(player.x, player.y, player.w, player.h, sx, obs.y, obs.w, obs.h)` (НИКОГДА не проверяй несмещённый `obs.x`!).\n"
            "- Создай блоки `'tex-brick-castle'` (поднятые платформы `y = 290, 225` с приземлением сверху `if (player.vy >= 0 && ...)`), шипы `'hazard-spike'`, пилы `'hd-obj-saw'`, монеты `'hd-item-coin-gold'` и финишный флаг `'hd-obj-flag-green'` при `worldX >= 3200`.\n"
            "- Игрок `player = { x: 140, y: 344, w: 36, h: 36, vy: 0, grounded: true, hp: 3, maxHp: 3, invuln: 0 }` прыгает: `if ((api.keys.Space || api.keys.w || api.mouse.down || api.mouse.clicked) && player.grounded) { player.vy = -490; player.grounded = false; api.playSound('jump'); }`, гравитация `player.vy += 1250 * dt`! Рисуй игрока в экранном `player.x` (БЕЗ `- worldX`)!\n"
        )
    if any(k in low for k in ("хотлайн", "маями", "майами", "miami", "комнат")) or (
        "неон" in low and not any(k in low for k in ("паркур", "гон", "косм"))
    ):
        return (
            "\nАРХИТЕКТУРА HOTLINE MIAMI (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Сделай 2-3 ПОЛНОРАЗМЕРНЫХ этажа комнат `ROOM_MAPS = [ [12 строк по 20 символов], [12 строк по 20 символов] ]`. В каждой строке ровно 20 символов!\n"
            "- В `draw`: `api.drawTileMap(ROOM_MAPS[roomIdx], 40, {'#':'#F43F5E','D':'hd-obj-door-closed','C':'hd-decor-crate-metal'}, 'tex-parquet-floor')`.\n"
            "- Для коллизий: `walls = api.parseWallGrid(ROOM_MAPS[roomIdx], 40, '#C')`.\n"
            "- ДВИЖЕНИЕ: `let spd = api.keys.Shift ? 340 : 195; api.moveAndSlide(player, api.axisX() * spd, api.axisY() * spd, walls, dt);` — НИКОГДА не умножай скорость на `* dt` перед передачей в `api.moveAndSlide` (движок сам умножает на `dt`)!\n"
            "- Игрок ТОЛЬКО спрайтом `'hd-hero-hitman'`, враги `'hd-enemy-robot-red'` и `'hd-fantasy-ninja'` с `hp: 2`, `api.stepBotAI(...)`, трассеры `api.drawNeonGlowLine(...)`, комбо!\n"
        )
    if any(k in low for k in ("даст", "dust", "кс", "cs", "плент", "контр", "контер", "страйк", "лазертаг")):
        return (
            "\nАРХИТЕКТУРА ТАКТИКИ CS2 / DUST 2:\n"
            "- Карта 20×12 по 40px: стены `tex-sand`, пол `tex-desert-dunes`, ящики `hd-decor-crate-metal`, флаги плентов A (`hd-obj-flag-red`) и B (`hd-obj-flag-green`).\n"
            "- Игрок `hd-hero-topsoldier` поворачивается к мышке (`api.angleTo`), движение `api.moveAndSlide(p, api.axisX() * spd, api.axisY() * spd, walls, dt)` (БЕЗ `* dt` в аргументах!), боты `hd-enemy-robot-red` / `hd-enemy-uav-strike` через `api.stepBotAI`, перезарядка `r`, радар `api.drawMinimap`, прицел `api.drawCrosshair`, захват A/B + 3 раунда!\n"
        )
    if any(k in low for k in ("гон", "формул", "f1", "дрифт", "ралли")):
        return (
            "\nАРХИТЕКТУРА ВЕРТИКАЛЬНЫХ ГОНОК F1 (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- В `draw`: `api.drawRoadScene({ bgTex: 'tex-grass', roadTex: 'tex-asphalt', scroll: roadScroll, lanes: 4, roadLeft: 140, roadWidth: 520, finishY: dist > targetDist - 520 ? (370 - (targetDist - dist)) : null })`.\n"
            "- Машины: игрок `car-green` (`p = { x: 380, y: 376, w: 42, h: 68, speed: 260, fuel: 100, nitro: 100 }`), 3 соперника `car-red`, `car-blue`, `car-police` (`w: 42, h: 68`) на полосах `x = 185, 315, 445, 575`, с разными стартовыми `y = 60, 150, 240` и скоростями `180..235`.\n"
            "- В `update(api, dt)`: `p.y` ОСТАЁТСЯ `376`! Меняй только `p.x = api.clamp(p.x + api.axisX() * 290 * dt, 150, 608)`. Скролль дорогу `roadScroll += p.speed * dt; dist += p.speed * dt;`. Для спавна бонусов используй `spawnT += dt; if (spawnT > 0.9) { spawnT = 0; ... }` — НИКОГДА не используй `setInterval`!\n"
            "- Перебор и удаление предметов делай ТОЛЬКО обратным циклом `for (let i = items.length - 1; i >= 0; i--) { ... if (api.hitBox(p, it)) { ... items.splice(i, 1); continue; } }` — НИКОГДА не используй `.forEach` + `.splice` и `api.hitTest`!\n"
            "- Соперники едут по трассе (`r.y += (p.speed - r.speed) * dt;`), монеты `hd-item-coin-gold`, топливо `hd-item-fuel`, пит-стоп-ключ `hd-item-wrench`, нитро `Space` через `targetSpd`!\n"
        )
    if any(k in low for k in ("башн", "tower", "оборон", "защит")):
        return (
            "\nАРХИТЕКТУРА TOWER DEFENSE (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Фон: `api.drawTexture('tex-grass', 0, 0, 800, 480, 96)`, извилистая дорога из 6 точек: `const PATH = [{x:40,y:120},{x:280,y:120},{x:280,y:340},{x:560,y:340},{x:560,y:190},{x:720,y:190}];`, затем `api.drawTowerPath(PATH, 46, '#475569', '#1E293B')` и замок `api.drawModel('hd-decor-castle', 696, 152, 72, 72)`.\n"
            "- 6 площадок ВНЕ дороги: `[{x:160,y:195},{x:160,y:55},{x:410,y:265},{x:410,y:405},{x:635,y:270},{x:440,y:125}]` (`level:0, cost:40, range:180, cd:0, angle:0`). В `draw`: `api.drawBuildPad(...)` + `if (t.level > 0) api.drawTurret(t.x, t.y, 44, t.level, t.angle)`.\n"
            "- В `init(api)` сразу спавни 3 врагов 1-й волны. Перебор врагов ДЕЛАЙ ТОЛЬКО обратным циклом: `for (let i = enemies.length - 1; i >= 0; i--) { const en = enemies[i]; const tgt = PATH[en.pathIdx]; const mv = api.moveToward(en.x, en.y, tgt.x - 16, tgt.y - 16, en.speed, dt); en.x = mv.x; en.y = mv.y; if (mv.arrived) { en.pathIdx++; if (en.pathIdx >= PATH.length) { castleHp--; enemies.splice(i, 1); continue; } } }` — НИКОГДА `.forEach` + `.splice` и НИКОГДА `(tgt.x - en.x) * speed * dt`!\n"
            "- Волны 1..3 с задержкой спавна, клик строит/улучшает башню, пули через `api.stepBullets`, враги ТОЛЬКО `'hd-enemy-robot-red'` и `'hd-enemy-tank-red'` (`api.win(gold, 'Победа!')` и `api.lose(gold, 'База разрушена!')` — ЧИСЛО первым аргументом!).\n"
        )
    if any(k in low for k in ("майнкрафт", "крафт", "шахт", "копа", "кирк")):
        return (
            "\nАРХИТЕКТУРА MINECRAFT 2D (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- В `init(api)` сгенерируй ПОЛНУЮ сетку `20×12` блоков в массив `walls` двойным циклом `for (let r = 4; r < 12; r++) for (let c = 0; c < 20; c++)`! `r === 4` -> `'tex-grass'`, `r === 5 || r === 6` -> `'tex-mud-farm'`, `r >= 7` -> руды и камень (`'tex-gold-treasure'`, `'hd-item-gem-blue'`, `'tex-dungeon-stone'`).\n"
            "- Игрок `player = { x: 80, y: 112, w: 28, h: 36, vx: 0, vy: 0, grounded: false, hp: 5, maxHp: 5, invuln: 0 }` над травой. В `draw`: `api.drawSkyBackdrop('#0EA5E9', '#BAE6FD')`, затем `api.drawTileMap(walls, 40, {}, false)`!\n"
            "- Физика игрока: `api.moveAndSlide(player, api.axisX() * 175, player.vy, walls, dt)`. Слаймов и зомби тоже двигай с гравитацией через `api.moveAndSlide(m, m.vx, m.vy, walls, dt)` и делай обратный цикл `for (let i = mobs.length - 1; i >= 0; i--)`!\n"
            "- Клик мышкой / `E` в радиусе 130px добывает блок (`walls.splice(i, 1)`), увеличивает `score`, `ore`/`diamonds` (с защитой `player.invuln > 0` при касании врага).\n"
        )
    if any(k in low for k in ("футбол", "гол", "вратар", "стадион")):
        return (
            "\nАРХИТЕКТУРА ФУТБОЛА 2×2 (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Фон `api.drawFootballPitch()` (белые ворота уже нарисованы на `x=14..36` и `x=764..786`, `y=175..305`).\n"
            "- Синие: `'hd-hero-blue'` (`240, 240`) и напарник `'hd-hero-penguin'` (`200, 140`). Красные: `'hd-enemy-robot-red'` (`520, 240`) и вратарь `'hd-hero-pink'` (`730, 240`). Мяч `'hd-sport-soccer'` (`386, 226`, `vx: 0, vy: 0`).\n"
            "- Движение игрока: `api.moveAndSlide(pl, api.axisX() * 210, api.axisY() * 210, [], dt)`. Движение ботов ДЕЛАЙ ТОЛЬКО ЧЕРЕЗ `const mv = api.moveToward(bot.x, bot.y, tx, ty, 145, dt); bot.x = mv.x; bot.y = mv.y;` — НИКОГДА не пиши `(ball.x - pl.x) * 100` (это телепортирует ботов)!\n"
            "- Трение мяча каждый кадр: `ball.vx *= 0.985; ball.vy *= 0.985;`, отскок от бортов (`y < 28 || y > 424`), удар/дриблинг при касании + удар по Space/клику: `ball.vx = Math.cos(ang) * 440; ball.vy = Math.sin(ang) * 440;`, гол при `ball.x < 36` или `ball.x + ball.w > 764` (`y` в `175..305`)!\n"
        )
    if any(k in low for k in ("бравл", "brawl", "кристалл", "арен")):
        return (
            "\nАРХИТЕКТУРА BRAWL АРЕНЫ ЗАХВАТА КРИСТАЛЛОВ (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Карта 20×12 по 40px (`api.drawTileMap`: `#` = `'tex-brick-castle'`, `C` = `'hd-decor-crate-metal'`, `B` = `'hd-decor-bush'`, пол = `'tex-grass'`), `walls = api.parseWallGrid(MAP, 40, '#C')`.\n"
            "- Игрок `'hd-hero-blue'`, 3 соперника: `'hd-enemy-robot-red'`, `'hd-fantasy-ninja'`, `'hd-enemy-villain'`.\n"
            "- КРИТИЧНО: попадание ТВОИХ пуль (`bullets`) по врагам ДОЛЖНО убирать врага при `hp <= 0` (`enemies.splice(idx, 1)`) и давать ТЕБЕ очко (`score++`), А НЕ `enemyScore++`! Вражеские пули клади в отдельный массив `enemyBullets` против `[player]`!\n"
            "- При сборе кристалла в обратном цикле после `gems.splice(g, 1);` СРАЗУ пиши `continue;` перед циклом по врагам, чтобы не обращаться к удалённому `gems[g]`! Супер-атака по `Space` с кулдауном `superCd`!\n"
        )
    if any(k in low for k in ("зомб", "апокалип", "орд", "выжив")):
        return (
            "\nАРХИТЕКТУРА НОЧНОГО ЗОМБИ-ВЫЖИВАНИЯ (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Карта ТОЧНО 20×12 по 40px (`api.drawTileMap`: `'B'` = `'hd-obj-barricade'`, `'X'` = `'hd-obj-barrel-red'`, пол = `'tex-asphalt'`). Оставь просторные улицы без тупиков и проходы для орд зомби!\n"
            "- Обязательно уменьшай `player.cd -= dt` каждый кадр (и проверяй `(player.cd || 0) <= 0`), добавь авто-перезарядку (`R`), дроп `'item-medkit'` и `'hd-item-battery'`, а для волн `'hd-enemy-zombie'` используй обратный цикл `for (let i = zombies.length - 1; i >= 0; i--)` (НИКОГДА `.forEach` + `.splice`) и передавай `progress: Math.min(100, Math.round(wave * 20))` и `label: 'Волна ' + wave`!\n"
        )
    return (
        "\nАРХИТЕКТУРА КОСМО-ШУТЕРА С БОССОМ (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
        "- Фон `api.drawTexture('tex-space-stars', 0, 0, 800, 480, 240)` + циклическое движение звёзд (`if (s.y > 480) { s.y = 0; s.x = Math.random() * 800; }`).\n"
        "- Корабль `'hd-hero-ship-green'` (`x: 382, y: 392, w: 36, h: 36, hp: 6, maxHp: 6`), управление `api.moveAndSlide(hero, api.axisX() * spd, api.axisY() * spd, [], dt)`.\n"
        "- Волны 1..3 дронов (`hd-enemy-uav-scout`, `hd-enemy-uav-strike`) и астероидов (`hd-enemy-meteor-big`, `hp` инициализируй сразу!) -> затем Босс `'boss-mech'` (`hp: 25`, спускается ТОЛЬКО до `y = 56` и патрулирует по горизонтали с фазами залпов!).\n"
        "- НИКОГДА не передавай `drones.concat(asteroids)` в `api.stepBullets` — вызывай `api.stepBullets` ОТДЕЛЬНО для `drones`, `asteroids` и `[boss]`! Стрельбу проверяй через `(hero.cd || 0) <= 0`, засчитывай `score += 50` за сбитых, столкновения дронов/бонусов пиши готовым обратным циклом `for (let i = arr.length - 1; i >= 0; i--)` (без `.forEach` + `.splice`!), дроп `'hd-item-bolt'` и `'hd-item-shield'`!\n"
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


def _verify_custom_js_in_node(code: str, idea: str = "") -> tuple[bool, str]:
    """Строгая smoke- и quality-проверка SberScript JS v5.2 в Node.js перед отправкой пользователю."""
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
    if re.search(r"\b(?:player|hero|p)\.cd\s*=\s*0\.\d+", code) and not re.search(r"\b(?:player|hero|p)\.cd\s*(?:-=|=\s*Math\.max)", code):
        return False, "Переменная `cd` выставляется после выстрела, но ни разу не уменьшается по `dt` (`if (p.cd > 0) p.cd -= dt;`)!"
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

    non_empty_lines = [line for line in code.splitlines() if line.strip() and not line.strip().startswith("//")]
    if len(non_empty_lines) < 55:
        return False, f"Код слишком примитивный ({len(non_empty_lines)} строк, нужно минимум 55 строк с полноценной картой, врагами/целями, коллизиями и прогрессом)"
    if "api.win(" not in code or "api.lose(" not in code:
        return False, "В игре отсутствуют оба исхода завершения: api.win(...) и api.lose(...)"
    if not any(tok in code for tok in ("hitBox", "hitCircle", "api.dist", "moveAndSlide", "stepBullets", "hitsAny", "Math.hypot", "Math.abs")):
        return False, "Отсутствует логика коллизий / взаимодействия (используй api.moveAndSlide, api.stepBullets, api.hitBox)"

    node_bin = shutil.which("node")
    if not node_bin:
        return True, "node not installed"
    low_idea = idea.lower()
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
const needsEnemies = process.env.SBERSCRIPT_NEEDS_ENEMIES === '1';
const isRacing = process.env.SBERSCRIPT_IS_RACING === '1';
const isTd = process.env.SBERSCRIPT_IS_TD === '1';
const isMinecraft = process.env.SBERSCRIPT_IS_MINECRAFT === '1';
const isParkour = process.env.SBERSCRIPT_IS_PARKOUR === '1';
let drawCalls = 0, bgCalls = 0, hudCalls = 0, nanCount = 0, hudNan = 0;
let smallMapErr = 0, tileMapObjBug = 0, enemyModels = 0, padDraws = 0, roadSceneCalls = 0;
let badHStrip = 0, skyCalls = 0, pitchCalls = 0, mcFrameBlocks = 0, maxJump = 0, tdEnemyIdx = 0;
let prevTdPos = [], curTdPos = [];
const roadScrolls = [];
const playerCarYs = [];
const coordsSeen = [];
const keysObj = {};
const mouseObj = { x: 400, y: 240, down: false, clicked: false, leftClicked: false };
function checkNum(v) { if (typeof v === 'number' && !Number.isFinite(v)) nanCount++; }
const api = {
  width: 800, height: 480, time: 0, keys: keysObj, mouse: mouseObj,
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
    const bnd = bounds || { x: 0, y: 0, w: 800, h: 480 };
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
      if (b.x < -20 || b.x > 820 || b.y < -20 || b.y > 500) bullets.splice(i, 1);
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
    if (sid.includes('enemy') || sid.includes('boss') || sid.includes('car-') || sid.includes('ninja') || sid.includes('villain') || sid.includes('tank')) {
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
      '\n  api.mouse.x = 220 + f * 9; api.mouse.y = 140 + (f % 15) * 12;' +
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
        genre_blueprint = _pick_genre_blueprint(sanitized.cleaned_text) if use_custom_prompt else ""
        user_prompt = (
            f"Создай полноценный, красивый и увлекательный игровой плейс на базе шаблона '{target_tpl}'. "
            f"Идея пользователя: «{sanitized.cleaned_text}». "
            + genre_blueprint
            + tactical_note
            + (
                f"\nПодходящие текстуры для фона/стен (api.drawTexture / api.drawTileMap): {tex_hint}.\nПодходящие ассеты персонажей/врагов/объектов (api.drawModel — ИСПОЛЬЗУЙ ИМЕННО ИХ!): {spr_hint}."
                if (tex_hint or spr_hint)
                else ""
            )
            + (
                "\nТребования к коду (SberScript Engine v5.2): реализуй 100-190 строк цельного кода без заглушек (strict mode: объявляй все переменные): "
                "обязательно закрась фон (`api.drawTileMap` / `api.drawRoadScene` / `api.drawSkyBackdrop` / `api.drawFootballPitch` / `api.drawTexture`), спавни врагов/цели СРАЗУ в `init(api)`, "
                "используй правильный OR (`||`) для стрельбы, добавь тени (`api.drawShadow`), прогресс, звуки, `api.setHud()`, `api.win()` и `api.lose()`. "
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
                temperature=0.32 if use_custom_prompt else 0.4,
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
                    temperature=0.32,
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
        repaired = _repair_manifest_payload(parsed, target_tpl, sanitized.cleaned_text)
        try:
            manifest = GameManifest.model_validate(repaired)
            from app.services.safety import verify_game_reachability

            ok_reach, _ = verify_game_reachability(manifest)
            if ok_reach:
                if manifest.template == "custom" and manifest.custom:
                    curr_raw = raw
                    curr_manifest = manifest
                    for _attempt in range(3):
                        ok_js, js_err = _verify_custom_js_in_node(
                            curr_manifest.custom.code, sanitized.cleaned_text
                        )
                        if ok_js:
                            return curr_manifest
                        fix_prompt = (
                            f"Предыдущий JS-код для игры «{sanitized.cleaned_text}» не прошёл проверку движка/качества:\n"
                            f"{js_err}\n\n"
                            "Исправь ошибку и верни ПОЛНЫЙ исправленный ```json и ```js блок (100-190 строк SberScript Engine v5.2: "
                            "фон через drawTileMap/drawRoadScene/drawSkyBackdrop/drawFootballPitch/drawTexture, стены+движение api.moveAndSlide БЕЗ * dt в vx/vy, "
                            "стрельба api.stepBullets без forEach+splice, правильные ID ассетов из списка, api.drawShadow, api.setHud, api.win, api.lose)."
                        )
                        curr_raw = self._chat_completion(
                            messages=[
                                {"role": "system", "content": sys_prompt},
                                {"role": "user", "content": user_prompt},
                                {"role": "assistant", "content": curr_raw},
                                {"role": "user", "content": fix_prompt},
                            ],
                            temperature=0.22,
                            max_tokens=4200,
                            model=gen_model,
                        )
                        fixed_parsed = _extract_custom_response(curr_raw, sanitized.cleaned_text)
                        fixed_repaired = _repair_manifest_payload(
                            fixed_parsed, "custom", sanitized.cleaned_text
                        )
                        candidate = GameManifest.model_validate(fixed_repaired)
                        if verify_game_reachability(candidate)[0] and candidate.custom:
                            curr_manifest = candidate
                    ok_final, _ = _verify_custom_js_in_node(
                        curr_manifest.custom.code, sanitized.cleaned_text
                    )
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
