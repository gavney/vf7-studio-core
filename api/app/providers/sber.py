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
from app.schemas.manifest import GameManifest, GenerationRefusal, TemplateType, World3DConfig
from app.services.safety import check_strict_kids_safety, sanitize_user_input
from app.providers.world3d_builder import (
    apply_3d_voice_edit,
    build_world3d_for_idea,
    infer_3d_genre,
    is_3d_idea,
    search_3d_assets_for_idea,
    validate_and_normalize_world3d,
)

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
    (("контр", "контер", "страйк", "cs", "лазертаг", "такти", "спецназ"), ["бункер", "робот", "спецагент", "мишень", "crate", "barricade", "topsoldier", "кибер", "лазер", "автомат", "пистолет", "броня", "патрон"]),
    (("оружи", "пушк", "стрельб", "шутер", "арсенал", "винтов", "пистолет", "автомат", "дробовик", "снайпер"), ["оружие", "пистолет", "автомат", "дробовик", "снайпер", "винтовка", "пуля", "патрон", "прицел", "взрыв", "солдат", "робот"]),
    (("пул", "патрон", "снаряд", "ракет", "лазер", "бластер", "торпед"), ["пуля", "патрон", "ракета", "снаряд", "лазер", "взрыв", "вспышка"]),
    (("взрыв", "огон", "дым", "бомб", "мин"), ["взрыв", "огонь", "дым", "вспышка", "мина", "бочка"]),
    (("рыцар", "меч", "топор", "лук", "фэнтез", "подземел", "средневек", "маг", "рпг", "rpg", "квест", "дракон", "замок"), ["knight", "adventurer", "wizard", "рыцарь", "маг", "меч", "топор", "лук", "стрела", "щит", "посох", "замок", "подземел", "сундук", "ключ", "зелье", "скелет", "слайм", "дракон"]),
    (("даст", "dust", "плент", "бомб"), ["песок", "пустын", "ящик", "бункер", "crate", "barricade", "topsoldier", "флаг", "бомб", "робот", "солдат", "мешок"]),
    (("хотлайн", "маями", "майами", "miami", "комнат", "неон", "киберпанк"), ["кибер", "паркет", "подземел", "спецагент", "хитман", "ниндз", "дверь", "робот", "молния", "лазер", "пистолет", "аптечка"]),
    (("майнкрафт", "крафт", "шахт", "копа", "кирк", "руд", "воксел"), ["кирпич", "дерево", "трава", "камень", "алмаз", "руда", "золото", "воксель", "печь", "рельсы", "меч", "факел"]),
    (("бравл", "brawl", "арен", "дуэл", "кристалл"), ["герой", "кристалл", "щит", "молния", "робот", "кубок", "монет"]),
    (("башн", "tower", "оборон", "защит", "td"), ["трава", "кирпич", "замок", "башн", "турель", "ракетница", "пушк", "робот", "слайм", "танк", "монет"]),
    (("зомб", "апокалип", "орд", "выжив"), ["зомб", "солдат", "выживший", "баррикад", "бочк", "асфальт", "пластыр", "аптечка", "лазер", "дробовик"]),
    (("танк", "батал", "бтр", "артиллер"), ["танк", "бтр", "снаряд", "ракета", "турель", "баррикада", "бункер", "взрыв", "мина"]),
    (("гонк", "болид", "дрифт", "f1", "ралли", "формул", "авто"), ["асфальт", "дорога", "финиш", "трасса", "болид", "спорткар", "мотоцикл", "конус", "шины", "ключ", "топливо", "f1"]),
    (("город", "полиц", "такси", "пожар", "автобус", "доставк"), ["полиция", "такси", "скорая", "пожарная", "автобус", "грузовик", "дорога", "перекресток", "седан"]),
    (("самолет", "самолёт", "авиа", "истребител", "пилот", "небо", "биплан"), ["самолет", "биплан", "истребитель", "бомбардировщик", "ракета", "облако"]),
    (("пират", "море", "океан", "корабл", "флот", "парус"), ["корабль", "лодка", "пират", "галеон", "пушка", "попугай", "вода", "сундук"]),
    (("рыб", "подвод", "аквариум", "ныря", "кит"), ["рыба", "кит", "вода", "океан", "море", "акула"]),
    (("животн", "звер", "зоопарк", "саванн", "джунгл"), ["животное", "зверь", "слон", "жираф", "зебра", "горилла", "медведь", "крокодил", "попугай"]),
    (("футбол", "стадион", "вратар", "спорт", "баскетбол", "хоккей", "боулинг"), ["футбол", "мяч", "ворота", "кубок", "баскетбол", "хоккей", "шайба", "медаль", "спорт", "герой"]),
    (("косм", "галакт", "туманност", "планет", "нло", "астронавт"), ["космос", "туманность", "планета", "корабль", "астронавт", "космонавт", "станция", "ракета", "лазер", "комета"]),
    (("больниц", "врач", "клиник", "доктор", "скорая"), ["больница", "врач", "скорая", "пластырь", "градусник"]),
    (("ферм", "урожа", "сад", "трактор"), ["ферма", "трактор", "корова", "курица", "лошадь", "солнце", "клубника", "сыр", "мёд"]),
    (("паркур", "платформ", "geometry", "даш", "прыж"), ["трава", "кибер", "кирпич", "герой", "монет", "пила", "флаг", "шип"]),
)


_FX_OR_BULLET_PREFIXES = ("hd-bullet-", "hd-wpn-", "hd-fx-", "hd-exp-", "bullet-")
_PROP_PREFIXES = ("hd-obj-", "hd-decor-", "hd-tile-", "tile-", "obj-")
_ITEM_PREFIXES = ("hd-item-", "item-", "hd-food-", "hd-clinic-")
_HERO_PREFIXES = ("hd-hero-", "hero-", "car-", "hd-vehicle-")
_ENEMY_PREFIXES = ("hd-enemy-", "enemy-", "boss-")


def classify_asset_role(item: dict[str, Any]) -> str:
    """Классифицирует ассет из 832+ каталога по его игровой роли."""
    kind = str(item.get("kind") or "")
    if kind == "texture":
        return "texture"
    aid = str(item.get("id") or "")
    cat = str(item.get("category") or "")
    if aid.startswith(_FX_OR_BULLET_PREFIXES) or cat in ("projectiles", "weapons", "effects") or aid in (
        "hd-fantasy-fire", "hd-fantasy-ice", "hd-fantasy-lightning", "hd-fantasy-magicwand", "hd-fantasy-bow",
    ):
        return "weapon_fx"
    if aid.startswith(_PROP_PREFIXES) or aid.startswith("hd-weather-") or cat in ("decor", "hazard", "winter") or aid in (
        "cone-road", "flag-finish", "hazard-spike", "hd-fantasy-tower", "hd-sport-goal", "hd-sport-target",
        "hd-fantasy-compass", "hd-fantasy-hourglass",
    ):
        return "prop"
    if (aid.startswith(_ITEM_PREFIXES) and aid != "hd-vehicle-ambulance") or aid in ("nitro-boost", "hd-fantasy-potion", "hd-music-note") or cat in ("item", "food"):
        return "item"
    if aid.startswith(_ENEMY_PREFIXES) or aid.startswith(("hd-char-tdzombie", "hd-char-tdrobot", "hd-char-toon-zombie", "hd-veh-tdtank", "hd-veh-apc", "hd-space-ufo", "hd-space-meteor")) or aid in (
        "hd-fantasy-robot", "hd-veh-bomber-grey", "hd-animal-dragon", "hd-animal-snake", "hd-animal-gorilla", "hd-sea-shark",
    ):
        return "enemy"
    if aid.startswith(_HERO_PREFIXES) or aid.startswith(("hd-char-soldier", "hd-char-hitman", "hd-char-survivor", "hd-char-toon-robot", "hd-char-toon-female", "hd-veh-space-playership", "hd-veh-px-sports", "hd-veh-px-formula", "hd-veh-race-")) or aid in (
        "hd-fantasy-wizard", "hd-fantasy-ninja", "doc-hero",
    ):
        return "hero"
    if cat in ("enemy",):
        return "enemy"
    if cat in ("hero", "character"):
        return "hero"
    return "actor"


def search_assets_for_idea(idea: str, limit: int = 24) -> dict[str, Any]:
    """Ищет релевантные 2D текстуры, анимации и спрайты через векторный индекс и группирует их по игровым ролям."""
    from app.services.asset_vectors import vector_search

    catalog = load_assets_catalog()
    low_idea = idea.lower()
    wants_combat = any(k in low_idea for k in ("шутер", "стрел", "бои", "бой", "оружи", "лазер", "кс", "cs", "даст", "dust", "хотлайн", "маями", "зомб", "танк", "враг", "босс", "арен", "бравл", "косм", "нло", "ведьмак", "меч", "клинок", "ближн", "рыцар"))

    vec_hits = vector_search(idea or "игра", scope="2d", limit=len(catalog) or 1400)
    vec_scores: dict[str, float] = {str(v["id"]): float(v.get("score") or 0.0) for v in vec_hits}

    textures = [a for a in catalog if a.get("kind") == "texture"]
    sprites = [a for a in catalog if a.get("kind") in ("sprite", "meme", "animation")]
    scored_tex = [(vec_scores.get(str(a.get("id", "")), 0.0), a) for a in textures]
    scored_spr = [(vec_scores.get(str(a.get("id", "")), 0.0), a) for a in sprites]
    scored_tex.sort(key=lambda pair: pair[0], reverse=True)
    scored_spr.sort(key=lambda pair: pair[0], reverse=True)
    pos_tex = [a for sc, a in scored_tex if sc > 0.08]
    pos_spr = [a for sc, a in scored_spr if sc > 0.08]

    def diversify(
        items: list[dict[str, Any]],
        cap: int,
        max_per_family: int = 2,
        max_per_group: int = 4,
    ) -> list[dict[str, Any]]:
        if len(items) <= cap:
            return items[:cap]
        picked: list[dict[str, Any]] = []
        picked_ids: set[str] = set()
        fam_counts: dict[str, int] = {}
        grp_counts: dict[str, int] = {}
        for item in items:
            parts = str(item.get("id", "")).split("-")
            fam = "-".join(parts[:3]) if len(parts) >= 3 else str(item.get("id", ""))
            grp = "-".join(parts[:2]) if len(parts) >= 2 else fam
            if fam_counts.get(fam, 0) < max_per_family and grp_counts.get(grp, 0) < max_per_group:
                picked.append(item)
                picked_ids.add(str(item["id"]))
                fam_counts[fam] = fam_counts.get(fam, 0) + 1
                grp_counts[grp] = grp_counts.get(grp, 0) + 1
                if len(picked) >= cap:
                    return picked
        for item in items:
            aid = str(item.get("id", ""))
            if aid not in picked_ids:
                picked.append(item)
                picked_ids.add(aid)
                if len(picked) >= cap:
                    break
        return picked

    all_ranked_spr = [a for _, a in scored_spr]
    role_pools: dict[str, list[dict[str, Any]]] = {
        "hero": [], "enemy": [], "item": [], "prop": [], "weapon_fx": [],
    }
    for sc, item in scored_spr:
        r = classify_asset_role(item)
        bucket = role_pools.get("hero" if r == "actor" else r)
        if bucket is not None and (sc > 0 or len(bucket) < 3):
            bucket.append(item)

    roles = {
        "heroes": diversify(role_pools["hero"] or [a for a in all_ranked_spr if classify_asset_role(a) == "hero"], 5, 2, 2),
        "enemies": diversify(role_pools["enemy"] or [a for a in all_ranked_spr if classify_asset_role(a) == "enemy"], 6, 2, 3),
        "items": diversify(role_pools["item"] or [a for a in all_ranked_spr if classify_asset_role(a) == "item"], 5, 2, 2),
        "props": diversify(role_pools["prop"] or [a for a in all_ranked_spr if classify_asset_role(a) == "prop"], 5, 2, 2),
        "weapons_fx": diversify(role_pools["weapon_fx"], 6 if wants_combat else 2, 1, 2),
    }

    # Собираем сбалансированный список sprites до limit: сначала гарантируем роли (герои/враги/предметы/объекты),
    # затем добираем лучшие релевантные спрайты (включая оружие/эффекты, если запрос про бой).
    balanced: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for bucket_name, take_n in (("heroes", 3), ("enemies", 4), ("items", 3), ("props", 3), ("weapons_fx", 4 if wants_combat else 1)):
        for it in roles[bucket_name][:take_n]:
            aid = str(it.get("id", ""))
            if aid and aid not in seen_ids:
                seen_ids.add(aid)
                balanced.append(it)
    diverse_top = diversify(pos_spr if len(pos_spr) >= 2 else all_ranked_spr, limit, max_per_family=1, max_per_group=2)
    for it in diverse_top:
        if len(balanced) >= limit:
            break
        aid = str(it.get("id", ""))
        if aid and aid not in seen_ids:
            seen_ids.add(aid)
            balanced.append(it)

    tex_list = diversify(pos_tex if pos_tex else [a for _, a in scored_tex], 10, max_per_family=2, max_per_group=4)
    return {
        "textures": tex_list,
        "sprites": balanced[:limit],
        "roles": roles,
    }


GIGACHAT_OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth"
GIGACHAT_CHAT_URL = "https://gigachat.devices.sberbank.ru/api/v1/chat/completions"

# Цепочки моделей по убыванию качества (подтверждены через /api/v1/models)
MODEL_MAX_CHAIN: tuple[str, ...] = ("GigaChat-2-Max", "GigaChat-2-Pro", "GigaChat-2")
MODEL_PRO_CHAIN: tuple[str, ...] = ("GigaChat-2-Pro", "GigaChat-2-Max", "GigaChat-2")


def _is_drift_circuit_idea(low: str) -> bool:
    return any(
        k in low
        for k in (
            "дрифт",
            "бочк",
            "боком",
            "занос",
            "кольцев",
            "трек",
            "поворот",
            "тоге",
            "touge",
            "джимхан",
            "gymkhana",
        )
    )


def _is_straight_racing_idea(low: str) -> bool:
    return any(k in low for k in ("формул", "f1", "драг", "шоссе", "автобан", "гонк", "гонки", "ралли")) and not _is_drift_circuit_idea(low)


def _is_creative_sandbox_idea(low: str) -> bool:
    combat_or_arcade = (
        "стрел", "шутер", "босс", "враг", "зомб", "войн", "танк",
        "кс", "cs", "dust", "даст", "майнкрафт", "дрифт", "гонк",
        "футбол", "паркур", "башн", "tower", "бравл", "хотлайн",
    )
    if any(k in low for k in combat_or_arcade):
        return False
    return any(
        k in low
        for k in (
            "одева", "одет", "переод", "гардероб", "сумоч", "фееч", "фея", "винкс", "winx",
            "причес", "причёс", "макияж", "салон", "наряд", "плать", "стилист", "модн", "барби", "кукл",
            "готов", "кухн", "кафе", "пекар", "ресторан", "пицц", "суши", "коктейл", "торт",
            "питомц", "котён", "щенк", "ветеринар", "клиник", "больниц", "дантист",
            "рисова", "раскрас", "музык", "пианин", "тамагочи", "спокойн", "без спешк", "без враг",
        )
    )


def assess_prompt_complexity(idea: str) -> dict[str, Any]:
    """Всегда планирует многошаговую генерацию: от 4 промптов (standard) до 5 промптов (complex)."""
    text = (idea or "").strip()
    low = text.lower()
    words = [w for w in re.split(r"[\s,.;:!?()\"«»]+", low) if w]
    score = 0
    reasons: list[str] = []

    if len(text) >= 95 or len(words) >= 14:
        score += 2
        reasons.append("detailed_prompt")
    if any(k in low for k in ("больш", "огромн", "открыт", "уровн", "этаж", "глав", "сектор", "даст", "dust", "подземел", "город", "особняк", "карт", "дрифт", "трасс")):
        score += 2
        reasons.append("large_world_or_levels")
    if any(k in low for k in ("сюжет", "диалог", "нпс", "npc", "квест", "рпг", "rpg", "истор", "концов", "выбор", "персонаж")):
        score += 2
        reasons.append("narrative_rpg")
    if any(k in low for k in ("босс", "оружи", "прокач", "инвентар", "крафт", "волн", "башн", "стелс", "магазин", "способност", "несколько", "фаз", "физик", "бочком", "занос")):
        score += 1
        reasons.append("deep_mechanics")
    if "темп:" in low or "детали:" in low:
        score += 1
        reasons.append("assistant_specs")

    is_complex = score >= 2
    return {
        "tier": "complex" if is_complex else "standard",
        "target_prompts": 5 if is_complex else 4,
        "score": score,
        "reasons": reasons,
    }


_GDD_PLANNER_PROMPT = """Ты — ведущий геймдизайнер платформы Сбер Игры.
Твоя задача (Шаг 1 из 5) — быстро спроектировать чёткий дизайн-документ (GDD JSON) для сложной 2D-игры под движок SberScript Engine v6.
Верни ТОЛЬКО один ```json блок:
{
  "title": "Яркое 2-5 словное название",
  "viewMode": "topdown|side_platformer|vertical_road|arena|fixed_scene",
  "mapStyle": "dust2|rooms|dungeon|city|arena|platformer|creative",
  "theme": "cyber|space|jungle|castle|desert|neon|city",
  "worldWidth": 1440,
  "worldHeight": 880,
  "levelCount": 2,
  "levelsPlan": [
    {"name": "Уровень 1", "goal": "Что делать на уровне 1", "enemyFocus": "тип врагов или мирная механика"},
    {"name": "Уровень 2", "goal": "Финальный этап", "enemyFocus": "элита + босс или финальный показ"}
  ],
  "coreMechanics": ["Список 3-5 ключевых механик и взаимодействий"],
  "bossConcept": "Описание босса или финального испытания (или null для мирных игр/одевалок/салонов)",
  "storyHook": "Короткая завязка сюжета / квеста для NPC и диалогов",
  "assetPlan": {"hero": "id", "enemies": ["id"], "items": ["id"], "props": ["id"]}
}
Правила:
- Выбирай ID ассетов ТОЛЬКО из предложенного списка ролей.
- Для больших карт/RPG/шутеров ставь worldWidth >= 1440, worldHeight >= 880 и levelCount 2-3.
- Для side_platformer ставь worldWidth >= 1760, worldHeight = 560.
- Для одевалок, салонов, готовки, ухода за питомцами, спокойных творческих игр ставь viewMode = "fixed_scene", mapStyle = "creative", worldWidth = 800, worldHeight = 480 и НЕ добавляй врагов/боссов!"""


_LEVEL_STORY_EXPANDER_PROMPT = """Ты — старший левел-дизайнер и нарративный сценарист SberScript Engine v6 (Шаг 3 из 5).
У тебя уже есть GDD-план и базовый уровень 1 worldData. Обогати мир до полноценного многоуровневого приключения!
Верни ТОЛЬКО один ```json блок с полями:
{
  "extraLevels": [
    {
      "name": "Сектор 2: ...",
      "mapStyle": "dust2|rooms|dungeon|city|arena|platformer",
      "grid": ["36 строк шириной по числу столбцов... или минимум 20-36"],
      "playerStart": {"x": 80, "y": 400},
      "exit": {"x": 1320, "y": 400, "sprite": "hd-obj-flag-green"},
      "zones": [{"id": "Z2", "name": "Точка B", "x": 760, "y": 240, "r": 72, "sprite": "hd-obj-flag-red", "type": "capture"}],
      "enemies": [{"id": "e2_1", "sprite": "id_из_ролей", "x": 620, "y": 320, "hp": 5, "speed": 135}],
      "pickups": [{"id": "p2_1", "sprite": "item-medkit", "x": 420, "y": 200, "type": "medkit", "value": 3}],
      "npcs": [],
      "boss": {"sprite": "id_из_ролей", "name": "Имя босса", "x": 1220, "y": 420, "hp": 22, "speed": 105}
    }
  ],
  "level1Boss": null,
  "dialogues": {
    "intro": {"speaker": "...", "portrait": "id_героя", "text": "...", "choices": [{"text": "...", "next": "step2", "effects": {"rewardScore": 25}}]},
    "step2": {"speaker": "...", "portrait": "id_героя", "text": "...", "choices": [], "next": ""}
  },
  "quests": [{"id": "q1", "title": "...", "goalFlag": "level_clear"}],
  "achievements": [{"id": "ach1", "title": "...", "desc": "..."}]
}
Правила:
- Добавляй 1-2 новых уровня в extraLevels (итого 2-3 уровня), делай на последнем уровне босса с высоким HP.
- Все спрайты и текстуры бери ТОЛЬКО из списка ролей; не используй пули/эффекты как персонажей!
- Проверяй, чтобы в ASCII-сетке extraLevels все проходы были широкими (от 2 тайлов) и связными."""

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
    ("enemy-drone", "Летающий сканер-помощник"),
    ("enemy-brawler", "Кибер-противник (ближний бой)"),
    ("enemy-turret", "Стационарная защитная турель"),
    ("enemy-slime", "Слайм / монстр"),
    ("enemy-flyer", "Парящий робот-жук"),
    ("enemy-asteroid", "Космический астероид"),
    ("boss-mech", "Главный босс Мега-Робот"),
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
Твоя задача: написать ПОЛНОЦЕННУЮ, красивую, детализированную, глубокую и увлекательную 2D-игру на SberScript Engine v6 (ES6+ JS + Canvas 800×480 + камера на большие карты + многоуровневость), которая ТОЧНО соответствует идее игрока! НЕ делай примитивную поделку или шаблонную "заглушку" — проработай механику, карту, управление, UI и ощущение игры.

Верни ответ СТРОГО в двух блоках (без пояснений вокруг):

Блок 1 — метаданные в ```json (БЕЗ поля code):
```json
{{
  "schema": 1,
  "template": "custom",
  "title": "Выразительное название 2-5 слов ПО ДЕТАЛЯМ МИРА И ЖАНРА",
  "theme": "robots",
  "custom": {{
    "description": "Понятное описание целей игры и уникальной фишки на русском",
    "controlsHint": "WASD / Стрелки — движение/газ, Space — ручник/прыжок/действие, мышь — прицел/обзор, E — диалог",
    "mapDescription": "Подробное описание карты/трассы: ключевые зоны, повороты/сектора, укрытия, ловушки и путь к победе",
    "uiDescription": "Что отображают индикаторы: счёт/очки дрифта, HP/топливо, прогресс/круги, комбо-множитель и миникарта",
    "touchPreset": "arcade",
    "assetsUsed": ["hd-hero-topsoldier", "hd-enemy-robot-red", "hd-decor-crate-metal", "tex-sand"]
  }},
  "achievements": [
    {{ "id": "ach_mid", "title": "Уверенный старт", "description": "Первое ключевое достижение в этом плейсе", "trigger": "Событие", "rewardCoins": 15 }},
    {{ "id": "ach_win", "title": "Победа на карте", "description": "Финальная победа в плейсе", "trigger": "Финал", "rewardCoins": 25 }}
  ]
}}
```
(touchPreset: "racing" | "dpad" | "arcade" | "pointer" | "click"; theme: "space" | "forest" | "castle" | "winter" | "robots")

Блок 2 — рабочий игровой JS-код (180–420 строк, сложный, насыщенный деталями) в ```js:
```js
let W = {{}}, lvlIdx = 0, lvl = null, walls = [], player = null, enemies = [], bullets = [], enemyBullets = [], pickups = [], zones = [], npcs = [], score = 0;
function init(api) {{ ... }}
function update(api, dt) {{ ... }}
function draw(api, ctx) {{ ... }}
```

ДВИЖОК SBERSCRIPT ENGINE v6 (`api`) — ОБЯЗАТЕЛЬНО ИСПОЛЬЗУЙ ГОТОВЫЕ МОДУЛИ:
- Экран и мир: `api.width` (800), `api.height` (480), `api.worldWidth`, `api.worldHeight`, `api.time` (сек), `dt` (~0.016).
- `api.world` — готовый JSON мира/уровней/сюжета от Stage 1 (`levels[]`, `legend`, `floorTex`, `playerSprite`, `dialogues`, `quests`, `worldWidth`, `worldHeight`, `viewMode`).
- Камера для больших карт:
  * В `update`: `api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480);`
  * В `draw`: оберни ВСЮ отрисовку мира (пол, стены, зоны, NPC, предметы, врагов, игрока, пули) в `api.beginWorld(); ... api.endWorld();` — а HUD, мини-карту `api.drawMinimap(640, 12, 148, 86, walls, enemies, player, W.worldWidth, W.worldHeight)` и прицел `api.drawCrosshair(api.mouse.x, api.mouse.y)` рисуй ПОСЛЕ `api.endWorld()`!
  * Для прицела с камерой используй `api.mouse.worldX`, `api.mouse.worldY`!
- Ввод:
  * `api.axisX()` (`-1..1`), `api.axisY()` (`-1..1`), `api.keys.Space`, `api.keys.Shift`, `api.keys.r`, `api.keys.e` (boolean! НИКОГДА не `keys.ArrowRight[i]`)
  * `api.mouse.x`, `api.mouse.y`, `api.mouse.worldX`, `api.mouse.worldY`, `api.mouse.down`, `api.mouse.clicked`
- Карты, стены и AI-помощники:
  * `api.parseWallGrid(lvl.grid, tileSize=40, '#CBWX')` -> массив стен `{{x, y, w, h, ch}}` из сетки `lvl.grid` ЛЮБОГО размера (`20×12` .. `50×30`).
  * `api.drawTileMap(lvl.grid, tileSize=40, W.legend, W.floorTex)` — рисует бесшовный пол и все стены/ящики/флаги/двери с отсечением по камере! Передавай сюда МАССИВ СТРОК `lvl.grid` (или массив блоков в Minecraft 2D), НИКОГДА не передавай массив стен `walls` в top-down!
  * `api.drawRoadScene({{ bgTex: 'tex-grass', roadTex: 'tex-asphalt', scroll: roadScroll, lanes: 4, roadLeft: 140, roadWidth: 520, finishY: yOrNull }})` — вертикальная гоночная трасса 800×480!
  * `api.drawTowerPath(waypoints, 44, '#475569', '#1E293B')` и `api.drawBuildPad(x, y, 46, isBuilt, canAfford, level, cost)` + `api.drawTurret(...)` — для Tower Defense.
  * `api.drawSkyBackdrop('#0284C7', '#BAE6FD')` — градиент неба с облаками (для платформеров и Minecraft 2D).
  * `api.drawFootballPitch()` — футбольное поле с воротами.
  * `api.moveAndSlide(entity, vx, vy, walls, dt)` — ПЛАВНОЕ скольжение вдоль стен (vx, vy в `px/sec` БЕЗ `* dt`!).
  * `api.stepBullets(bullets, walls, targets, dt, (target, bullet, targetIdx) => ...)` — строго порядок `(bullets, walls, targets, dt, callback)`! Урон уже снят (`target.hp -= damage`); внутри коллбэка при `target.hp <= 0` удаляй `targets.splice(targetIdx, 1)`. НИКОГДА не вызывай `.splice()` внутри `.forEach()`!
  * `api.stepBotAI(bot, player, walls, dt, {{ speed: 105, vision: 380, stopDist: 120, fireRate: 1.25 }})` -> двигает бота и возвращает `true`, если пора выпустить вражескую пулю в `enemyBullets`!
  * `api.moveToward(x, y, tx, ty, speed, dt)` -> `{{x, y, vx, vy, arrived}}` (для TD/футбола/погони без стен).
  * `api.hasLineOfSight(x1, y1, x2, y2, walls)`, `api.hitsAny(x, y, r, walls)`, `api.hitBox(a, b)`, `api.hitCircle(...)`, `api.dist(...)`, `api.angleTo(...)`.
- Диалоги и квесты (`api.world.dialogues`):
  * `api.startDialogue(nodeId)` и `api.isDialogueOpen()`: в начале `update` делай `score += api.consumeDialogueScore(); const nextLvl = api.consumePendingLevel(); if (nextLvl !== null) loadLevel(nextLvl, api); if (api.isDialogueOpen()) return;`.
- Визуал и HUD:
  * `api.drawShadow`, `api.drawCrosshair`, `api.drawMinimap`, `api.drawNeonGlowLine`, `api.drawBadge`, `api.drawTexture`, `api.drawModel(id, x, y, w, h, angleRad, flipX)`, `api.drawAnim(animIdOrFrames, x, y, w, h, fps, angleRad, flipX)`, `api.drawParallax(layerIds, scrollX, yOffset)`, `api.drawSpriteCentered`, `api.drawRect`, `api.drawCircle`, `api.drawLine`, `api.drawRing`, `api.drawBar`, `api.drawText`
  * СТАНДАРТ ОРИЕНТАЦИИ 2D: все спрайты (машины, корабли, самолёты, танки, оружие, пули, роботы, рыбы) по умолчанию смотрят ВПРАВО (+X при angle = 0), поэтому передавай `car.angle` или `api.angleTo(...)` напрямую без сдвига на π/2; для 2D-анимаций взрывов/дыма/ходьбы передавай `'anim-exp-regular'`, `'anim-smoke-white'`, `'anim-toon-male-walk'`, `'anim-bot-blue-drive'`!
  * `api.emitParticles`, `api.spawnFloatingText`, `api.shake`, `api.playSound('pickup'|'shoot'|'hit'|'jump'|'boost'|'win'|'lose')`
  * `api.setHud({{ score: number, hp: number, progress: 0..100, label: 'строка статуса' }})` — каждый кадр!
  * `api.unlockAchievement(id, title, description, rewardCoins)`, `api.win(score, msg)`, `api.lose(score, msg)`.

ОБРАЗЕЦ STAGE 2 НА БАЗЕ `api.world` (БОЛЬШАЯ КАРТА + УРОВНИ + КАМЕРА + ДИАЛОГИ + БОЙ):
```js
let W = {{}}, lvlIdx = 0, lvl = null, walls = [], p = null, enemies = [], bullets = [], enemyBullets = [], pickups = [], zones = [], npcs = [], exitEnt = null, boss = null, score = 0;
function loadLevel(idx, api) {{
  const lvls = W.levels || [];
  lvlIdx = Math.max(0, Math.min(idx, Math.max(0, lvls.length - 1)));
  lvl = lvls[lvlIdx] || {{ grid: [], playerStart: {{ x: 80, y: 80 }}, enemies: [], pickups: [], zones: [], npcs: [] }};
  const ts = W.tileSize || 40;
  walls = api.parseWallGrid(lvl.grid || [], ts, '#CBWX');
  const st = lvl.playerStart || {{ x: 80, y: 80 }};
  if (!p) p = {{ x: st.x, y: st.y, w: 32, h: 32, hp: 6, maxHp: 6, ammo: 18, maxAmmo: 18, reloadT: 0, cd: 0, invuln: 0, angle: 0 }};
  else {{ p.x = st.x; p.y = st.y; p.hp = Math.min(p.maxHp, p.hp + 2); }}
  enemies = (lvl.enemies || []).map((e, i) => ({{ ...e, id: e.id || i + 1, w: 32, h: 32, hp: e.hp || 3, maxHp: e.hp || 3, speed: e.speed || 105, cd: 0.7 + i * 0.15 }}));
  pickups = (lvl.pickups || []).map(pk => ({{ ...pk, w: 26, h: 26 }}));
  zones = (lvl.zones || []).map(z => ({{ ...z, done: false, prog: 0 }}));
  npcs = (lvl.npcs || []).map(n => ({{ ...n, w: 34, h: 34, talked: false }}));
  const ex = lvl.exit || {{ x: (W.worldWidth || 800) - 120, y: 200, sprite: 'hd-obj-flag-green' }};
  exitEnt = {{ x: ex.x, y: ex.y, w: 38, h: 38, sprite: ex.sprite || 'hd-obj-flag-green' }};
  boss = lvl.boss ? {{ ...lvl.boss, w: 52, h: 52, hp: lvl.boss.hp || 20, maxHp: lvl.boss.hp || 20, cd: 1.0 }} : null;
  bullets = []; enemyBullets = [];
}}
function init(api) {{
  W = api.world || {{}};
  score = 0; p = null;
  loadLevel(0, api);
  if (W.dialogues && W.dialogues.intro) api.startDialogue('intro');
}}
function update(api, dt) {{
  score += api.consumeDialogueScore();
  const nextL = api.consumePendingLevel();
  if (nextL !== null) loadLevel(nextL, api);
  if (api.isDialogueOpen()) return;
  if (p.cd > 0) p.cd -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.reloadT > 0) {{ p.reloadT -= dt; if (p.reloadT <= 0) p.ammo = p.maxAmmo; }}
  else if (api.keys.r && p.ammo < p.maxAmmo) p.reloadT = 0.85;
  const spd = api.keys.Shift ? 290 : 205;
  api.moveAndSlide(p, api.axisX() * spd, api.axisY() * spd, walls, dt);
  api.followCamera(p, W.worldWidth || 800, W.worldHeight || 480);
  p.angle = api.angleTo(p.x + 16, p.y + 16, api.mouse.worldX, api.mouse.worldY);
  if ((api.mouse.down || api.mouse.clicked || api.keys.Space) && p.cd <= 0 && p.reloadT <= 0) {{
    p.ammo--; p.cd = 0.16;
    bullets.push({{ x: p.x + 16, y: p.y + 16, angle: p.angle, speed: 560, damage: 1, r: 5 }});
    api.playSound('shoot');
    if (p.ammo <= 0) p.reloadT = 0.85;
  }}
  api.stepBullets(bullets, walls, enemies, dt, (en, b, idx) => {{
    api.emitParticles(en.x + 16, en.y + 16, '#FACC15', 7);
    api.spawnFloatingText('-1', en.x + 16, en.y, '#FACC15');
    if (en.hp <= 0) {{ score += 50; enemies.splice(idx, 1); api.playSound('pickup'); }} else api.playSound('hit');
  }});
  if (boss) api.stepBullets(bullets, walls, [boss], dt, () => {{
    api.emitParticles(boss.x + 26, boss.y + 26, '#F97316', 8);
    if (boss.hp <= 0) {{ score += 250; boss = null; api.playSound('win'); }}
  }});
  for (let i = 0; i < enemies.length; i++) {{
    const en = enemies[i];
    if (api.stepBotAI(en, p, walls, dt, {{ speed: en.speed, vision: 400, stopDist: 120, fireRate: 1.25 }})) {{
      enemyBullets.push({{ x: en.x + 16, y: en.y + 16, angle: en.angle, speed: 290, damage: 1, r: 5 }});
    }}
  }}
  if (boss && api.stepBotAI(boss, p, walls, dt, {{ speed: boss.speed || 90, vision: 460, stopDist: 150, fireRate: 0.9 }})) {{
    enemyBullets.push({{ x: boss.x + 26, y: boss.y + 26, angle: boss.angle, speed: 320, damage: 1, r: 6 }});
  }}
  api.stepBullets(enemyBullets, walls, [p], dt, () => {{
    if (p.invuln <= 0) {{ p.invuln = 0.65; p.hp--; api.shake(7); api.playSound('hit'); }}
  }});
  for (let i = pickups.length - 1; i >= 0; i--) {{
    if (api.hitBox(p, pickups[i])) {{
      const pk = pickups[i];
      if (pk.type === 'medkit' || pk.type === 'heal') p.hp = Math.min(p.maxHp, p.hp + 2);
      else score += pk.value || 20;
      pickups.splice(i, 1); api.playSound('pickup'); continue;
    }}
  }}
  for (const z of zones) {{
    if (!z.done && api.dist(p.x + 16, p.y + 16, z.x, z.y) < (z.r || 68)) {{
      z.prog += dt * 55;
      if (z.prog >= 100) {{ z.done = true; score += 100; api.spawnFloatingText(z.name + ' OK!', z.x, z.y - 16, '#4ADE80'); }}
    }}
  }}
  for (const n of npcs) {{
    if (api.dist(p.x + 16, p.y + 16, n.x + 17, n.y + 17) < 64 && (api.keys.e || (!n.talked && api.time < 2))) {{
      n.talked = true;
      if (n.dialogueId) api.startDialogue(n.dialogueId);
    }}
  }}
  const clear = enemies.length === 0 && !boss && zones.every(z => z.done);
  if (clear && api.hitBox(p, exitEnt)) {{
    if (lvlIdx + 1 < (W.levels || []).length) {{
      loadLevel(lvlIdx + 1, api);
      api.spawnFloatingText('УРОВЕНЬ ' + (lvlIdx + 1), p.x, p.y - 20, '#4ADE80');
    }} else api.win(score + p.hp * 40, 'Все уровни пройдены!');
  }}
  if (p.hp <= 0) api.lose(score, 'Попробуй ещё раз — используй укрытия!');
  api.setHud({{ score, hp: p.hp, progress: Math.min(100, Math.round(((lvlIdx + (clear ? 0.9 : 0.3)) / Math.max(1, (W.levels || []).length)) * 100)), label: (lvl.name || 'Уровень') + ' (' + (lvlIdx + 1) + '/' + Math.max(1, (W.levels || []).length) + ')' }});
}}
function draw(api, ctx) {{
  api.beginWorld();
  api.drawTileMap(lvl.grid || [], W.tileSize || 40, W.legend || {{}}, W.floorTex || 'tex-grass');
  for (const z of zones) {{ api.drawModel(z.sprite || 'hd-obj-flag-red', z.x - 18, z.y - 18, 36, 36); api.drawBadge(z.done ? 'OK' : z.name, z.x, z.y - 24, z.done ? '#15803D' : '#991B1B', '#FFF'); }}
  api.drawModel(exitEnt.sprite, exitEnt.x, exitEnt.y, exitEnt.w, exitEnt.h);
  for (const pk of pickups) api.drawModel(pk.sprite || 'hd-item-coin-gold', pk.x, pk.y, pk.w, pk.h);
  for (const n of npcs) {{ api.drawModel(n.sprite || 'hd-hero-blue', n.x, n.y, n.w, n.h); api.drawBadge('E: ' + n.name, n.x + 17, n.y - 12, '#1E293B', '#86EFAC'); }}
  for (const en of enemies) {{ api.drawShadow(en.x + 16, en.y + 30, 14, 6); api.drawModel(en.sprite || 'hd-enemy-robot-red', en.x, en.y, en.w, en.h, en.angle); api.drawBar(en.x, en.y - 8, 32, 4, en.hp / en.maxHp, '#EF4444'); }}
  if (boss) {{ api.drawModel(boss.sprite || 'boss-mech', boss.x, boss.y, boss.w, boss.h, boss.angle); api.drawBar(boss.x, boss.y - 10, 52, 6, boss.hp / boss.maxHp, '#F59E0B'); }}
  api.drawShadow(p.x + 16, p.y + 30, 14, 6);
  if (p.invuln <= 0 || Math.floor(api.time * 16) % 2 === 0) api.drawModel(W.playerSprite || 'hd-hero-topsoldier', p.x, p.y, p.w, p.h, p.angle);
  for (const b of bullets) api.drawNeonGlowLine(b.x - Math.cos(b.angle) * 9, b.y - Math.sin(b.angle) * 9, b.x + Math.cos(b.angle) * 7, b.y + Math.sin(b.angle) * 7, '#38BDF8', 2.5);
  for (const b of enemyBullets) api.drawCircle(b.x, b.y, 4.5, '#FB7185', '#FFFFFF', 1);
  api.endWorld();
  api.drawMinimap(640, 12, 148, 86, walls, enemies, p, W.worldWidth || 800, W.worldHeight || 480);
  api.drawCrosshair(api.mouse.x, api.mouse.y, '#4ADE80', 7);
}}
```

КРИТИЧЕСКИЕ ЗАПРЕТЫ (ЕСЛИ НАРУШИШЬ — КОД ОТКЛОНИТСЯ):
1. НИКОГДА не рисуй игрока в фиксированных `(400, 240)` — всегда `player.x, player.y`!
2. НИКОГДА не вызывай `.splice()` внутри `.forEach()`! Используй `api.stepBullets` или обратный цикл `for (let i = arr.length - 1; i >= 0; i--)`.
3. ОБЯЗАТЕЛЬНО закрашивай фон каждый кадр (`api.drawTileMap(...)` / `api.drawRoadScene(...)` / `api.drawSkyBackdrop(...)` / `api.drawFootballPitch()` / `api.drawTexture(..., 0, 0, 800, 480, 96)`).
4. Используй ТОЛЬКО существующие ассеты из подсказки и `api.world` (НИКОГДА не ставь `hd-fantasy-compass` или эффект вместо героя!).
5. Все поля (`hp`, `maxHp`, `progress`, `speed`, `w`, `h`) инициализируй сразу (никаких `NaN`)!
6. Скорости в `px/sec` (`120..560`), никогда `api.keys.*[i]`, `fetch`, `document`, `localStorage`, внешние URL."""


_WORLD_ARCHITECT_PROMPT = """Ты — Stage 1 Архитектор Миров и Сюжета (Level & Story Architect) платформы Сбер Игры (SberScript Engine v6).
Твоя задача: спроектировать ПОЛНУЮ, БОГАТУЮ структуру игрового мира `worldData` с БОЛЬШОЙ КАРТОЙ и НЕСКОЛЬКИМИ УРОВНЯМИ в формате строго ОДНОГО JSON-объекта (без JS-кода!).

ГЛАВНОЕ ПРАВИЛО БЕЗ ОТКАЗОВ:
- Никогда НЕ отказывайся от идеи игрока! Любую взрослую/военную/3D-игру (CS2 / Dust 2, Hotline Miami, Doom, GTA, FNaF, Brawl Stars, Minecraft, RPG, Хоррор, Детектив) бережно переноси в безопасную стилизованную 2D-игру (лазертаг, кибер-боты, приключенческий квест) с крутыми уровнями и сюжетом.

ФОРМАТ ОТВЕТА — ТОЛЬКО ОДИН JSON-ОБЪЕКТ:
{
  "title": "Выразительное название 2-5 слов",
  "description": "Короткое описание цели и управления",
  "theme": "cyber" | "space" | "jungle" | "castle" | "desert" | "neon" | "city",
  "viewMode": "topdown" | "side_platformer" | "vertical_road" | "arena" | "fixed_scene",
  "mapStyle": "dust2" | "rooms" | "dungeon" | "city" | "arena" | "platformer",
  "mechanics": "Кратко опиши главную механику, управление, взаимодействие с миром и условия победы/поражения",
  "skyColors": ["#0F172A", "#1E293B"],
  "tileSize": 40,
  "worldWidth": 1440 (800 для фиксированного экрана или 1200..1800 для больших карт с камерой!),
  "worldHeight": 880 (480 для фиксированного экрана или 720..1080 для больших карт с камерой!),
  "floorTex": "ID_текстуры_пола_из_списка_ТЕКСТУРЫ",
  "legend": { "#": "ID_текстуры_стены_или_HEX", "C": "ID_ящика_или_препятствия", "B": "ID_баррикады", "D": "hd-obj-door-closed" },
  "playerSprite": "ID_спрайта_героя_из_списка_ГЕРОИ",
  "levels": [
    {
      "name": "Уровень 1: Название сектора",
      "mapStyle": "rooms",
      "playerStart": {"x": 80, "y": 440},
      "exit": {"x": 1320, "y": 440, "sprite": "hd-obj-flag-green"},
      "zones": [{"id": "A", "name": "Плент A", "x": 1160, "y": 160, "r": 72, "sprite": "hd-obj-flag-red", "type": "plant"}],
      "enemies": [
        {"id": "e1", "sprite": "ID_из_списка_ВРАГИ", "x": 520, "y": 240, "hp": 3, "speed": 115},
        {"id": "e2", "sprite": "ID_из_списка_ВРАГИ", "x": 880, "y": 600, "hp": 4, "speed": 120}
      ],
      "pickups": [
        {"id": "k1", "sprite": "ID_из_списка_ПРЕДМЕТЫ", "x": 360, "y": 240, "type": "coin", "value": 20},
        {"id": "m1", "sprite": "ID_из_списка_ПРЕДМЕТЫ", "x": 760, "y": 440, "type": "medkit", "value": 2}
      ],
      "npcs": [{"id": "n1", "name": "Информатор", "sprite": "ID_из_списка_ГЕРОИ", "x": 180, "y": 320, "dialogueId": "intro"}]
    },
    {
      "name": "Уровень 2: Финальный сектор",
      "mapStyle": "dungeon",
      "playerStart": {"x": 80, "y": 440},
      "exit": {"x": 1320, "y": 440, "sprite": "hd-obj-flag-green"},
      "enemies": [ ... ],
      "pickups": [ ... ],
      "boss": {"sprite": "ID_из_списка_ВРАГИ", "name": "Главный Босс", "x": 1160, "y": 440, "hp": 18, "speed": 95}
    }
  ],
  "dialogues": {
    "intro": {
      "speaker": "Командир",
      "portrait": "ID_из_списка_ГЕРОИ",
      "text": "Вводная реплика персонажа (1-2 предложения).",
      "choices": [
        {"text": "Вариант ответа 1", "next": "plan_a", "effects": {"setFlag": "chose_a", "rewardScore": 25}},
        {"text": "Вариант ответа 2", "next": "", "effects": {"setFlag": "chose_b", "giveItem": "key_card"}}
      ]
    }
  },
  "quests": [{"id": "q1", "title": "Главная задача уровня", "goalFlag": "mission_done"}],
  "achievements": [{"id": "ach_1", "title": "Тактик", "desc": "Выполнить основную задачу"}]
}

КРИТИЧЕСКИ ВАЖНЫЕ ПРАВИЛА:
1. ДЛЯ КАРТ, ШУТЕРОВ, RPG, КВЕСТОВ, DUST 2, HOTLINE MIAMI, ЗОМБИ, ГОРОДОВ, ПОДЗЕМЕЛИЙ:
   - ВСЕГДА делай БОЛЬШУЮ карту (`worldWidth: 1280..1600`, `worldHeight: 760..960`) и **2–3 последовательных уровня** в `levels[]` с нарастающей сложностью (на каждом 3..6 врагов, 2..4 предмета и босс на последнем уровне)!
   - Для создания архитектуры комнат/коридоров ДОСТАТОЧНО указать `"mapStyle"` (`"dust2"` | `"rooms"` | `"dungeon"` | `"city"` | `"arena"` | `"platformer"`) — движок сам построит чистые многокомнатные проходы шириной 2+ клетки без замуровываний! (Или передай корректный `grid` ровно `worldHeight/40` строк по `worldWidth/40` символов.)
2. ПРАВИЛЬНЫЕ РОЛИ СПРАЙТОВ (НЕ ПУТАЙ!):
   - В `playerSprite` и `npcs[].sprite` ставь ТОЛЬКО спрайты из списка **ГЕРОИ** (НИКОГДА не ставь молнии, компасы, мячи или эффекты!).
   - В `enemies[].sprite` и `boss.sprite` ставь ТОЛЬКО спрайты из списка **ВРАГИ**.
   - В `legend` (`#`, `C`, `B`, `D`) ставь ТОЛЬКО **ТЕКСТУРЫ** (`tex-*`), HEX-цвета (`#...`) или **ОБЪЕКТЫ/УКРЫТИЯ** (`hd-decor-*`, `hd-obj-*`, `hd-tile-*`) — НИКОГДА не ставь врагов, героев или батарейки в `legend`!
   - `floorTex` и `legend["#"]` должны быть РАЗНЫМИ!
3. ЖАНР (НЕ ПОДГОНЯЙ ВСЁ ПОД ОДИН ШАБЛОН!):
   - Для **ДРИФТА боком / кольцевых гонок / треков с поворотами** -> `viewMode: "topdown"`, `mapStyle: "drift"`, `worldWidth: 1600, worldHeight: 960`, `floorTex: "tex-asphalt"`, `playerSprite: "car-green"`, опиши в `mechanics` физику заноса боком и трассу!
   - Для **прямых шоссейных гонок F1 по полосам** (без дрифта боком) -> `viewMode: "vertical_road"`, `worldWidth: 800, worldHeight: 480`, добавь `opponents[]` и `targetDist`.
   - Для платформера/паркура -> `viewMode: "side_platformer"`, `mapStyle: "platformer"`, `worldWidth: 2000, worldHeight: 560` (или `1600x560`).
   - Для футбола -> `viewMode: "arena"`, `floorTex: "tex-football-pitch"`, `playerSprite: "hd-hero-blue"`.
   - Для шутеров/RPG/квестов/Dust2/Hotline/Зомби/уникальных механик -> `viewMode: "topdown"`."""


def _theme_floor_and_wall(idea: str) -> tuple[str, str, str, str]:
    low = idea.lower()
    if _is_drift_circuit_idea(low):
        return "neon", "tex-asphalt", "hd-obj-barricade", "car-green"
    if any(k in low for k in ("даст", "dust", "пустын", "песк")):
        return "desert", "tex-desert-dunes", "tex-sand", "hd-hero-topsoldier"
    if any(k in low for k in ("кс", "cs", "контр", "контер", "страйк", "лазертаг")):
        return "desert", "tex-desert-dunes", "tex-sand", "hd-hero-topsoldier"
    if any(k in low for k in ("хотлайн", "маями", "майами", "miami", "неон", "кибер")):
        return "neon", "tex-parquet-floor", "#F43F5E", "hd-hero-hitman"
    if any(k in low for k in ("зомб", "апокалип", "улиц", "город")):
        return "city", "tex-asphalt", "hd-obj-barricade", "hd-hero-topsoldier"
    if any(k in low for k in ("замок", "рыцар", "подземел", "квест", "сюжет", "истор", "rpg", "рпг", "диалог")):
        return "castle", "tex-dungeon-stone", "tex-brick-castle", "hd-hero-knight"
    if any(k in low for k in ("косм", "галакт", "звезд", "звёзд", "планет", "нло")):
        return "space", "tex-space-stars", "tex-cyber-grid", "hero-ship"
    if any(k in low for k in ("футбол", "стадион", "вратар")):
        return "cyber", "tex-football-pitch", "tex-metal-bunker", "hd-hero-blue"
    return "cyber", "tex-grass", "tex-brick-castle", "hd-hero-blue"


def _infer_map_style(idea: str, view_mode: str = "topdown", explicit_style: str = "") -> str:
    st = (explicit_style or "").strip().lower()
    if st in ("dust2", "rooms", "dungeon", "city", "arena", "platformer", "drift"):
        return st
    if view_mode == "side_platformer":
        return "platformer"
    low = idea.lower()
    if _is_drift_circuit_idea(low):
        return "drift"
    if any(k in low for k in ("даст", "dust", "кс", "cs", "плент", "контр", "контер", "страйк")):
        return "dust2"
    if any(k in low for k in ("хотлайн", "маями", "майами", "miami", "особняк", "бункер", "лаборатор", "комнат", "офис", "школ")):
        return "rooms"
    if any(k in low for k in ("подземел", "замок", "рыцар", "рпг", "rpg", "квест", "лабиринт", "дракон")):
        return "dungeon"
    if any(k in low for k in ("зомб", "апокалип", "город", "улиц", "гта", "gta")):
        return "city"
    if any(k in low for k in ("арен", "бравл", "brawl", "футбол", "дуэл", "выжив")):
        return "arena"
    return "rooms"


def _build_procedural_level_grid(
    cols: int, rows: int, style: str = "rooms", level_idx: int = 0
) -> list[str]:
    """Строит осмысленную архитектурную карту заданного размера с широкими (>=2 тайла) проходами."""
    grid = [["." for _ in range(cols)] for _ in range(rows)]
    for c in range(cols):
        grid[0][c] = "#"
        grid[rows - 1][c] = "#"
    for r in range(rows):
        grid[r][0] = "#"
        grid[r][cols - 1] = "#"

    mid_r = rows // 2
    mid_c = cols // 2

    if style == "platformer":
        for c in range(1, cols - 1):
            grid[rows - 2][c] = "#"
            if level_idx >= 1 and c % 9 in (4, 5):
                grid[rows - 2][c] = "."
        tiers = [rows - 5, rows - 8, max(3, rows - 11)]
        for t_i, tr in enumerate(tiers):
            if tr < 3:
                continue
            step = 7 + (level_idx % 2)
            offset = (t_i * 3 + level_idx * 2) % step
            for c in range(3 + offset, cols - 4, step):
                plat_len = 3 if (c + t_i) % 2 == 0 else 4
                for dc in range(plat_len):
                    if c + dc < cols - 2:
                        grid[tr][c + dc] = "#" if dc % 3 != 1 else "C"
        return ["".join(row) for row in grid]

    if style == "dust2":
        c_left = max(5, cols // 3)
        c_right = min(cols - 6, (cols * 2) // 3)
        for r in range(2, rows - 2):
            if r not in (2, 3, mid_r - 1, mid_r, rows - 4, rows - 3):
                grid[r][c_left] = "#"
                grid[r][c_right] = "#"
        for c in range(3, cols - 3):
            if c not in (2, 3, c_left - 2, c_left - 1, mid_c, mid_c + 1, c_right + 1, c_right + 2, cols - 4, cols - 3):
                if level_idx % 2 == 0:
                    grid[mid_r - 2][c] = "#" if c % 4 != 0 else "C"
                else:
                    grid[mid_r + 2][c] = "#" if c % 4 != 0 else "B"
        cover_pts = [
            (3, cols - 7), (4, cols - 6), (rows - 4, cols - 7), (rows - 5, cols - 6),
            (mid_r, mid_c - 2), (mid_r - 1, mid_c + 2), (4, 6), (rows - 5, 6),
        ]
        for rr, cc in cover_pts:
            if 1 < rr < rows - 2 and 1 < cc < cols - 2 and grid[rr][cc] == ".":
                grid[rr][cc] = "C" if (rr + cc) % 2 == 0 else "B"
        return ["".join(row) for row in grid]

    if style == "city":
        blk_w = 5 if cols >= 28 else 4
        blk_h = 4 if rows >= 16 else 3
        for r in range(3, rows - 3, blk_h + 3):
            for c in range(4, cols - 4, blk_w + 3):
                if r + blk_h >= rows - 2 or c + blk_w >= cols - 2:
                    continue
                for rr in range(r, r + blk_h):
                    for cc in range(c, c + blk_w):
                        if rr in (r, r + blk_h - 1) or cc in (c, c + blk_w - 1):
                            grid[rr][cc] = "#"
                door_c = c + blk_w // 2
                grid[r + blk_h - 1][door_c] = "."
                if door_c + 1 < c + blk_w - 1:
                    grid[r + blk_h - 1][door_c + 1] = "."
                if r - 1 > 1 and c - 2 > 1:
                    grid[r - 1][c - 2] = "B"
        return ["".join(row) for row in grid]

    if style == "dungeon":
        n_cols_split = [cols // 3, (cols * 2) // 3] if cols >= 26 else [cols // 2]
        for sc in n_cols_split:
            gate1 = max(2, rows // 4)
            gate2 = min(rows - 4, (rows * 3) // 4)
            for r in range(1, rows - 1):
                if r not in (gate1, gate1 + 1, gate2, gate2 + 1):
                    grid[r][sc] = "#"
        if rows >= 16:
            gate_c1 = max(3, cols // 5)
            gate_c2 = min(cols - 5, (cols * 4) // 5)
            for c in range(2, cols - 2):
                if c not in (gate_c1, gate_c1 + 1, mid_c, mid_c + 1, gate_c2, gate_c2 + 1):
                    if c not in n_cols_split:
                        grid[mid_r][c] = "#"
        for rr in (4, rows - 5):
            for cc in (5, mid_c - 3, mid_c + 3, cols - 6):
                if 2 <= rr < rows - 2 and 2 <= cc < cols - 2 and grid[rr][cc] == ".":
                    grid[rr][cc] = "C" if (rr + cc + level_idx) % 2 == 0 else "#"
        return ["".join(row) for row in grid]

    if style == "arena":
        for rr, cc in (
            (3, 5), (3, cols - 6), (rows - 4, 5), (rows - 4, cols - 6),
            (mid_r - 2, mid_c - 4), (mid_r + 1, mid_c - 4),
            (mid_r - 2, mid_c + 3), (mid_r + 1, mid_c + 3),
        ):
            if 2 <= rr < rows - 2 and 2 <= cc < cols - 2:
                grid[rr][cc] = "C"
                if cc + 1 < cols - 2:
                    grid[rr][cc + 1] = "B" if rr == mid_r - 2 else "#"
        return ["".join(row) for row in grid]

    div_cols = [cols // 3, (cols * 2) // 3] if cols >= 28 else [cols // 2]
    div_rows = [rows // 2] if rows >= 14 else []
    for dc in div_cols:
        for r in range(1, rows - 1):
            grid[r][dc] = "#"
        for gap_r in (max(2, rows // 4), min(rows - 4, (rows * 3) // 4)):
            grid[gap_r][dc] = "."
            if gap_r + 1 < rows - 1:
                grid[gap_r + 1][dc] = "."
    for dr in div_rows:
        for c in range(1, cols - 1):
            grid[dr][c] = "#"
        for gap_c in (max(3, cols // 6), mid_c, min(cols - 5, (cols * 5) // 6)):
            if gap_c not in div_cols:
                grid[dr][gap_c] = "."
                if gap_c + 1 < cols - 1 and (gap_c + 1) not in div_cols:
                    grid[dr][gap_c + 1] = "."
    for rr in (3, rows - 4):
        for cc in range(4, cols - 4, 6):
            if grid[rr][cc] == ".":
                grid[rr][cc] = "C"
    return ["".join(row) for row in grid]


def _make_grid_template(cols: int, rows: int, big_dust: bool = False) -> list[str]:
    return _build_procedural_level_grid(cols, rows, style="dust2" if big_dust else "rooms", level_idx=0)


def _is_grid_broken(
    grid_matrix: list[list[str]], solid_chars: set[str], start_rc: tuple[int, int] | None = None
) -> bool:
    """Определяет сломанную/замурованную LLM-сетку (например, половина экрана закрашена '#' или всё изолировано)."""
    rows = len(grid_matrix)
    cols = len(grid_matrix[0]) if rows else 0
    if rows < 10 or cols < 16:
        return True
    inner_total = max(1, (rows - 2) * (cols - 2))
    solid_cnt = 0
    for r in range(1, rows - 1):
        for c in range(1, cols - 1):
            if grid_matrix[r][c] in solid_chars:
                solid_cnt += 1
    if solid_cnt / inner_total > 0.45:
        return True
    heavy_rows = sum(
        1
        for r in range(1, rows - 1)
        if sum(1 for c in range(1, cols - 1) if grid_matrix[r][c] in solid_chars) > (cols - 2) * 0.55
    )
    if heavy_rows >= max(4, (rows - 2) // 2):
        return True
    if start_rc:
        sr = max(1, min(rows - 2, start_rc[0]))
        sc = max(1, min(cols - 2, start_rc[1]))
        if grid_matrix[sr][sc] in solid_chars:
            found = None
            for rr in range(1, rows - 1):
                for cc in range(1, cols - 1):
                    if grid_matrix[rr][cc] not in solid_chars:
                        found = (rr, cc)
                        break
                if found:
                    break
            if not found:
                return True
            sr, sc = found
        seen = {(sr, sc)}
        q = deque([(sr, sc)])
        while q:
            r, c = q.popleft()
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc = r + dr, c + dc
                if 1 <= nr < rows - 1 and 1 <= nc < cols - 1 and (nr, nc) not in seen and grid_matrix[nr][nc] not in solid_chars:
                    seen.add((nr, nc))
                    q.append((nr, nc))
        open_total = max(1, inner_total - solid_cnt)
        if len(seen) < open_total * 0.35:
            return True
    return False


def _carve_walkable_path(
    grid_rows: list[list[str]],
    start_rc: tuple[int, int],
    goal_rc: tuple[int, int],
    solid_chars: set[str],
    widen: bool = True,
) -> None:
    """Гарантирует проходимость между start_rc и goal_rc (0-1 BFS; при проломе расширяет проход до 2 клеток)."""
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
            if widen:
                if rr + 1 < rows - 1 and grid_rows[rr + 1][cc] in solid_chars:
                    grid_rows[rr + 1][cc] = "."
                elif cc + 1 < cols - 1 and grid_rows[rr][cc + 1] in solid_chars:
                    grid_rows[rr][cc + 1] = "."
        cur = parent.get(cur)


def _find_open_tile_px(
    grid_matrix: list[list[str]],
    pref_x: int,
    pref_y: int,
    tile_size: int,
    solid_chars: set[str],
    avoid_px: tuple[int, int] | None = None,
    min_dist_px: int = 0,
) -> tuple[int, int]:
    """Возвращает координаты свободной клетки (в пикселях), ближайшей к (pref_x, pref_y)."""
    rows = len(grid_matrix)
    cols = len(grid_matrix[0]) if rows else 0
    if rows < 3 or cols < 3:
        return pref_x, pref_y
    target_r = max(1, min(rows - 2, pref_y // tile_size))
    target_c = max(1, min(cols - 2, pref_x // tile_size))

    def ok_cell(rr: int, cc: int) -> bool:
        if grid_matrix[rr][cc] in solid_chars:
            return False
        if avoid_px and min_dist_px > 0:
            px = cc * tile_size + 4
            py = rr * tile_size + 4
            if ((px - avoid_px[0]) ** 2 + (py - avoid_px[1]) ** 2) < (min_dist_px ** 2):
                return False
        return True

    if ok_cell(target_r, target_c):
        return pref_x, pref_y

    best: tuple[int, int] | None = None
    best_d = 10**9
    for rr in range(1, rows - 1):
        for cc in range(1, cols - 1):
            if not ok_cell(rr, cc):
                continue
            d = abs(rr - target_r) + abs(cc - target_c)
            if d < best_d:
                best_d = d
                best = (rr, cc)
    if best is not None:
        return best[1] * tile_size + 4, best[0] * tile_size + 4
    grid_matrix[target_r][target_c] = "."
    return target_c * tile_size + 4, target_r * tile_size + 4


def _fallback_world_data(idea: str) -> dict[str, Any]:
    low = idea.lower()
    theme, floor_tex, wall_val, hero_spr = _theme_floor_and_wall(idea)
    is_big = any(
        k in low
        for k in (
            "даст", "dust", "больш", "огромн", "открыт", "карт", "рпг", "rpg",
            "сюжет", "особняк", "город", "подземел", "хотлайн", "маями", "зомб", "квест", "уровн",
            "дрифт", "бочк", "боком", "трек", "кольцев",
        )
    )
    is_parkour = any(k in low for k in ("паркур", "платформ", "geometry", "даш", "прыж"))
    is_drift = _is_drift_circuit_idea(low)
    is_racing = _is_straight_racing_idea(low)
    is_creative = _is_creative_sandbox_idea(low)
    is_td = any(k in low for k in ("башн", "tower", "оборон", "защит"))
    view_mode = (
        "fixed_scene"
        if is_creative
        else "topdown"
        if is_drift
        else "vertical_road"
        if is_racing
        else "side_platformer"
        if is_parkour
        else "arena"
        if any(k in low for k in ("футбол", "бравл", "brawl", "арен"))
        else "topdown"
    )
    if view_mode == "fixed_scene":
        cols, rows = (20, 12)
    elif view_mode == "side_platformer":
        cols, rows = (44, 14) if is_big else (28, 13)
    else:
        cols, rows = (36, 22) if is_big else (20, 12)
    tile = 40
    world_w, world_h = cols * tile, rows * tile
    is_dust = any(k in low for k in ("даст", "dust", "кс", "cs", "плент", "контр", "контер"))
    style = _infer_map_style(idea, view_mode)
    matched = search_assets_for_idea(idea, limit=20)
    roles = matched.get("roles") or {}
    enemy_pool = [e["id"] for e in (roles.get("enemies") or []) if e.get("id")] or ["hd-enemy-robot-red", "hd-enemy-uav-strike"]
    item_pool = [i["id"] for i in (roles.get("items") or []) if i.get("id")] or ["hd-item-coin-gold", "item-medkit"]

    def make_level(l_idx: int, name: str, with_boss: bool = False) -> dict[str, Any]:
        grid = _build_procedural_level_grid(cols, rows, style=style, level_idx=l_idx)
        zones = []
        if is_dust:
            zones = [
                {"id": "A", "name": "Плент A", "x": world_w - 160, "y": 140, "r": 72, "sprite": "hd-obj-flag-red", "type": "plant"},
                {"id": "B", "name": "Плент B", "x": world_w - 160, "y": world_h - 140, "r": 72, "sprite": "hd-obj-flag-green", "type": "plant"},
            ]
        enemies = []
        if not is_creative:
            pts = [
                (int(world_w * 0.45), 140),
                (int(world_w * 0.62), world_h - 160),
                (int(world_w * 0.78), int(world_h * 0.5)),
                (int(world_w * 0.52), int(world_h * 0.35)),
                (int(world_w * 0.84), 160),
            ]
            for ei, (ex_p, ey_p) in enumerate(pts[: 3 + l_idx]):
                enemies.append({
                    "id": f"e{l_idx + 1}_{ei + 1}",
                    "sprite": enemy_pool[ei % len(enemy_pool)],
                    "x": ex_p,
                    "y": ey_p,
                    "hp": 3 + l_idx,
                    "speed": 105 + l_idx * 15,
                })
        pickups = [
            {"id": f"c{l_idx + 1}_1", "sprite": item_pool[0], "x": int(world_w * 0.35), "y": 120, "type": "coin", "value": 20},
            {"id": f"m{l_idx + 1}_1", "sprite": "item-medkit", "x": int(world_w * 0.6), "y": world_h - 120, "type": "medkit", "value": 2},
            {"id": f"c{l_idx + 1}_2", "sprite": item_pool[min(1, len(item_pool) - 1)], "x": int(world_w * 0.75), "y": 120, "type": "coin", "value": 25},
        ]
        start_y = (rows - 3) * tile if view_mode == "side_platformer" else (world_h // 2 - 20)
        exit_y = (rows - 3) * tile if view_mode == "side_platformer" else (world_h // 2 - 20)
        lvl_d: dict[str, Any] = {
            "name": name,
            "mapStyle": style,
            "grid": grid,
            "playerStart": {"x": 80, "y": start_y},
            "exit": {"x": world_w - 120, "y": exit_y, "sprite": "hd-obj-flag-green"},
            "zones": zones,
            "enemies": enemies,
            "pickups": pickups,
            "npcs": [],
        }
        if with_boss:
            lvl_d["boss"] = {
                "sprite": "boss-mech" if theme != "castle" else enemy_pool[0],
                "name": "Главный Страж",
                "x": world_w - 200,
                "y": int(world_h * 0.5),
                "hp": 16 + l_idx * 4,
                "speed": 95,
            }
        return lvl_d

    is_story = any(k in low for k in ("сюжет", "диалог", "квест", "истор", "выбор", "персонаж", "замок", "тайн", "npc", "нпс", "рпг", "rpg"))
    dialogues: dict[str, Any] = {}
    npcs: list[dict[str, Any]] = []
    if is_story or is_dust:
        dialogues = {
            "intro": {
                "speaker": "Координатор",
                "portrait": hero_spr,
                "text": "Впереди сектор задания. Выбери тактику перед началом операции.",
                "choices": [
                    {"text": "Идти в разведку (+25 очков)", "next": "scout", "effects": {"setFlag": "scout_mode", "rewardScore": 25}},
                    {"text": "Взять ключ доступа (+ключ)", "next": "", "effects": {"giveItem": "key_card", "setFlag": "has_key"}},
                ],
            },
            "scout": {
                "speaker": "Координатор",
                "portrait": hero_spr,
                "text": "Отлично, сектор открыт. Зачисти точки и двигайся к выходу!",
                "choices": [],
                "next": "",
            },
        }
        npcs = [{"id": "guide", "name": "Координатор", "sprite": "hd-hero-blue", "x": 150, "y": 120, "dialogueId": "intro"}]

    want_multi = is_big or any(k in low for k in ("уровн", "этаж", "волн", "раунд", "сектор", "глав", "хотлайн", "маями", "подземел"))
    levels_list = (
        [
            make_level(0, "Сектор 1: Разведка", with_boss=False),
            make_level(1, "Сектор 2: Прорыв", with_boss=True),
        ]
        if (want_multi and not is_racing and not is_td)
        else [make_level(0, "Сектор 1", with_boss=is_big)]
    )
    if npcs:
        levels_list[0]["npcs"] = npcs

    if is_racing:
        levels_list[0]["opponents"] = [
            {"sprite": "car-red", "x": 185, "y": 80, "speed": 215},
            {"sprite": "car-blue", "x": 315, "y": 150, "speed": 200},
            {"sprite": "car-police", "x": 445, "y": 230, "speed": 190},
        ]
        levels_list[0]["targetDist"] = 3600
    elif is_td:
        levels_list[0]["path"] = [{"x": 40, "y": 120}, {"x": 280, "y": 120}, {"x": 280, "y": 340}, {"x": 560, "y": 340}, {"x": 560, "y": 190}, {"x": 720, "y": 190}]
        levels_list[0]["pads"] = [{"x": 160, "y": 195, "cost": 40}, {"x": 160, "y": 55, "cost": 40}, {"x": 410, "y": 265, "cost": 40}, {"x": 410, "y": 405, "cost": 40}, {"x": 635, "y": 270, "cost": 40}, {"x": 440, "y": 125, "cost": 40}]

    return {
        "title": "",
        "description": "Игровой мир SberScript v6 с картой, уровнями и сюжетными событиями.",
        "theme": theme,
        "viewMode": view_mode,
        "mapStyle": style,
        "mechanics": "Двигайся по уровням, побеждай врагов, собирай бонусы и дойди до финишного флага.",
        "skyColors": ["#0F172A", "#1E293B"],
        "tileSize": tile,
        "worldWidth": world_w,
        "worldHeight": world_h,
        "floorTex": floor_tex,
        "legend": {"#": wall_val, "C": "hd-decor-crate-metal", "B": "hd-obj-barricade", "D": "hd-obj-door-closed"},
        "playerSprite": hero_spr,
        "levels": levels_list,
        "dialogues": dialogues,
        "quests": [{"id": "q1", "title": "Пройти сектора и победить противников", "goalFlag": "level_clear"}],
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


def _is_valid_legend_asset(val: str, tex_ids: set[str], spr_ids: set[str]) -> bool:
    if re.fullmatch(r"#[0-9a-fA-F]{3,8}", val):
        return True
    if val in tex_ids:
        return True
    if val not in spr_ids:
        return False
    return val.startswith(("hd-decor-", "hd-obj-", "hd-tile-", "tile-", "obj-")) or val in (
        "cone-road", "flag-finish", "hazard-spike", "hd-fantasy-tower",
    )


def _is_valid_actor_sprite(sid: str, spr_ids: set[str], allow_ball: bool = False) -> bool:
    if sid not in spr_ids:
        return False
    if sid.startswith(("hd-fx-", "hd-exp-", "hd-bullet-", "bullet-", "hd-tile-", "tile-", "hd-wpn-", "hd-decor-")):
        return False
    if sid in ("hd-fantasy-compass", "hd-fantasy-hourglass", "hd-fantasy-fire", "hd-fantasy-ice", "hd-fantasy-lightning", "hd-fantasy-potion", "hd-weather-rainbow", "hd-weather-storm"):
        return False
    if not allow_ball and sid in ("hd-sport-soccer", "hd-sport-basket", "hd-sport-tennis"):
        return False
    return True


def _synthesize_extra_level(
    base_level: dict[str, Any],
    idx_l: int = 1,
    tile_size: int = 40,
    solid_chars: str = "#CBWX",
    global_style: str = "rooms",
    enemy_fallback: str = "hd-enemy-robot-red",
    max_w: int = 1280,
    max_h: int = 760,
    with_boss: bool = True,
    skip_bfs: bool = False,
) -> dict[str, Any]:
    cols = max(20, max_w // tile_size)
    rows = max(12, max_h // tile_size)
    lvl_style = str(base_level.get("mapStyle") or global_style or "rooms")
    grid_rows = _build_procedural_level_grid(cols, rows, style=lvl_style, level_idx=idx_l)
    grid_matrix = [list(r) for r in grid_rows]
    sx = 80
    sy = (rows - 3) * tile_size if lvl_style == "platformer" else (max_h // 2 - 20)
    ex = max_w - 120
    ey = sy
    if not skip_bfs:
        sx, sy = _find_open_tile_px(grid_matrix, sx, sy, tile_size, solid_chars)
        ex, ey = _find_open_tile_px(grid_matrix, ex, ey, tile_size, solid_chars, avoid_px=(sx, sy), min_dist_px=240)
        s_rc = (max(1, min(rows - 2, sy // tile_size)), max(1, min(cols - 2, sx // tile_size)))
        e_rc = (max(1, min(rows - 2, ey // tile_size)), max(1, min(cols - 2, ex // tile_size)))
        _carve_walkable_path(grid_matrix, s_rc, e_rc, solid_chars, widen=True)
    else:
        s_rc = (max(1, min(rows - 2, sy // tile_size)), max(1, min(cols - 2, sx // tile_size)))

    base_enemies = base_level.get("enemies") or []
    enemies: list[dict[str, Any]] = []
    pts = [
        (int(max_w * 0.45), int(max_h * 0.3)),
        (int(max_w * 0.65), int(max_h * 0.7)),
        (int(max_w * 0.78), int(max_h * 0.35)),
        (int(max_w * 0.52), int(max_h * 0.55)),
    ]
    for ei, (epx, epy) in enumerate(pts):
        spr = (
            str(base_enemies[ei % len(base_enemies)].get("sprite") or enemy_fallback)
            if base_enemies
            else enemy_fallback
        )
        if not skip_bfs:
            epx, epy = _find_open_tile_px(grid_matrix, epx, epy, tile_size, solid_chars, avoid_px=(sx, sy), min_dist_px=150)
            _carve_walkable_path(
                grid_matrix,
                s_rc,
                (max(1, min(rows - 2, epy // tile_size)), max(1, min(cols - 2, epx // tile_size))),
                solid_chars,
                widen=True,
            )
        enemies.append({
            "id": f"e{idx_l + 1}_{ei + 1}",
            "sprite": spr,
            "x": epx,
            "y": epy,
            "hp": 4 + idx_l,
            "speed": 115 + idx_l * 10,
        })

    pickups = [
        {"id": f"p{idx_l + 1}_1", "sprite": "item-medkit", "x": int(max_w * 0.38), "y": int(max_h * 0.45), "type": "medkit", "value": 2},
        {"id": f"p{idx_l + 1}_2", "sprite": "hd-item-coin-gold", "x": int(max_w * 0.7), "y": int(max_h * 0.25), "type": "coin", "value": 30},
    ]
    out: dict[str, Any] = {
        "name": f"Сектор {idx_l + 1}: Финальный прорыв",
        "mapStyle": lvl_style,
        "grid": ["".join(r) for r in grid_matrix],
        "playerStart": {"x": sx, "y": sy},
        "exit": {"x": ex, "y": ey, "sprite": "hd-obj-flag-green"},
        "zones": [],
        "enemies": enemies,
        "pickups": pickups,
        "npcs": [],
    }
    if with_boss:
        bx, by = max_w - 200, max_h // 2 - 20
        if not skip_bfs:
            bx, by = _find_open_tile_px(grid_matrix, bx, by, tile_size, solid_chars, avoid_px=(sx, sy), min_dist_px=200)
            _carve_walkable_path(
                grid_matrix,
                s_rc,
                (max(1, min(rows - 2, by // tile_size)), max(1, min(cols - 2, bx // tile_size))),
                solid_chars,
                widen=True,
            )
        out["boss"] = {
            "sprite": "boss-mech",
            "name": "Командир сектора",
            "x": bx,
            "y": by,
            "hp": 18 + idx_l * 4,
            "speed": 100,
        }
    return out


def _validate_and_normalize_world_data(
    raw_world: dict[str, Any] | None, idea: str
) -> dict[str, Any]:
    """Проверяет, очищает и ремонтирует worldData Stage 1: семантика ассетов, большие карты, качество сетки, 2-тайловая проходимость и диалоги."""
    base = _fallback_world_data(idea)
    src = dict(raw_world) if isinstance(raw_world, dict) else {}

    catalog = load_assets_catalog()
    tex_ids = {str(a["id"]) for a in catalog if a.get("kind") == "texture"}
    spr_ids = {sid for sid, _ in KNOWN_SPRITES} | {str(a["id"]) for a in catalog if a.get("kind") in ("sprite", "meme")}
    matched_assets = search_assets_for_idea(idea, limit=24)
    matched_roles = matched_assets.get("roles") or {}

    low = idea.lower()
    skip_bfs = _is_creative_sandbox_idea(low) or any(k in low for k in ("гон", "формул", "f1", "дрифт", "ралли", "майнкрафт", "шахт", "копа", "башн", "tower", "паркур", "geometry", "даш", "футбол", "косм"))

    theme = str(src.get("theme") or base["theme"]).strip().lower()
    if theme not in ("cyber", "space", "jungle", "castle", "desert", "neon", "city"):
        theme = base["theme"]

    view_mode = str(src.get("viewMode") or base.get("viewMode") or "topdown").strip().lower()
    if view_mode not in ("topdown", "side_platformer", "vertical_road", "arena", "fixed_scene"):
        view_mode = str(base.get("viewMode") or "topdown")

    tile_size = 40
    is_space_idea = theme == "space" or any(
        k in low for k in ("косм", "галакт", "звезд", "звёзд", "планет", "нло", "перехватчик")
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

    hero_fallback = next(
        (h["id"] for h in (matched_roles.get("heroes") or []) if _is_valid_actor_sprite(str(h.get("id", "")), spr_ids) and (is_space_idea or not _is_space_sprite(str(h.get("id", ""))))),
        base["playerSprite"],
    )
    player_spr = str(src.get("playerSprite") or hero_fallback).strip()
    if not _is_valid_actor_sprite(player_spr, spr_ids) or (not is_space_idea and _is_space_sprite(player_spr)):
        player_spr = hero_fallback

    enemy_fallback = "hd-fantasy-ninja" if theme == "neon" else "hd-enemy-robot-red"

    raw_legend = src.get("legend") if isinstance(src.get("legend"), dict) else {}
    legend: dict[str, str] = dict(base["legend"])
    for k, v in raw_legend.items():
        ch = str(k)[:1]
        if not ch or ch in (".", " "):
            continue
        val = str(v).strip()
        if _is_valid_legend_asset(val, tex_ids, spr_ids):
            legend[ch] = val
    if legend.get("#") == floor_tex:
        legend["#"] = base["legend"]["#"] if base["legend"]["#"] != floor_tex else "#334155"
    solid_chars = (set(legend.keys()) - {".", " ", "D"}) | {"#", "C", "B", "W", "X"}

    raw_levels = src.get("levels") if isinstance(src.get("levels"), list) and src["levels"] else base["levels"]
    first_raw_grid = (
        raw_levels[0].get("grid")
        if raw_levels and isinstance(raw_levels[0], dict) and isinstance(raw_levels[0].get("grid"), list)
        else []
    )
    first_rows = [str(r) for r in first_raw_grid if isinstance(r, str) and r.strip()]
    first_grid_w = max((len(r) for r in first_rows), default=0) * tile_size
    first_grid_h = len(first_rows) * tile_size
    has_explicit_big_grid = first_grid_w >= 1200 and first_grid_h >= 720

    wants_big_map = any(
        k in low
        for k in ("больш", "огромн", "открыт", "даст", "dust", "рпг", "rpg", "подземел", "город", "особняк", "карт")
    )
    default_req_w = first_grid_w if (src.get("worldWidth") is None and has_explicit_big_grid) else _safe_int(base.get("worldWidth"), 800)
    default_req_h = first_grid_h if (src.get("worldHeight") is None and has_explicit_big_grid) else _safe_int(base.get("worldHeight"), 480)
    req_w = _safe_int(src.get("worldWidth"), default_req_w, 800, 2000)
    req_h = _safe_int(src.get("worldHeight"), default_req_h, 480, 1200)
    if wants_big_map and view_mode in ("topdown", "arena"):
        req_w = max(req_w, 1200)
        req_h = max(req_h, 720)

    norm_levels: list[dict[str, Any]] = []
    max_w = req_w
    max_h = req_h
    global_style = _infer_map_style(idea, view_mode, str(src.get("mapStyle") or ""))

    for idx_l, raw_lvl in enumerate(raw_levels[:8]):
        if not isinstance(raw_lvl, dict):
            continue
        lvl_fallback = base["levels"][min(idx_l, len(base["levels"]) - 1)]
        lvl_style = _infer_map_style(idea, view_mode, str(raw_lvl.get("mapStyle") or global_style))

        raw_grid = raw_lvl.get("grid") if isinstance(raw_lvl.get("grid"), list) else []
        str_rows = [str(r) for r in raw_grid if isinstance(r, str) and r.strip()]

        grid_cols = max((len(r) for r in str_rows), default=0)
        grid_rows = len(str_rows)
        target_cols = max(20, min(50, max(req_w // tile_size, grid_cols)))
        target_rows = max(12, min(30, max(req_h // tile_size, grid_rows)))

        use_raw_grid = bool(str_rows) and grid_cols >= max(20, target_cols - 4) and grid_rows >= max(12, target_rows - 2)
        grid_matrix: list[list[str]] = []
        if use_raw_grid:
            for r_i in range(target_rows):
                line = str_rows[r_i] if r_i < len(str_rows) else ("#" + "." * (target_cols - 2) + "#")
                line = line[:target_cols].ljust(target_cols, ".")
                row_chars = [ch if (ch == "." or ch == "D" or ch in legend) else "#" for ch in line]
                row_chars[0] = "#"
                row_chars[-1] = "#"
                if r_i in (0, target_rows - 1):
                    row_chars = ["#"] * target_cols
                grid_matrix.append(row_chars)

        w_lvl = target_cols * tile_size
        h_lvl = target_rows * tile_size
        if idx_l == 0:
            max_w = max(req_w, w_lvl)
            max_h = max(req_h, h_lvl)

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
        if not use_raw_grid or (not skip_bfs and _is_grid_broken(grid_matrix, solid_chars, s_rc)):
            proc_rows = _build_procedural_level_grid(target_cols, target_rows, style=lvl_style, level_idx=idx_l)
            grid_matrix = [list(r) for r in proc_rows]

        if not skip_bfs:
            sx, sy = _find_open_tile_px(grid_matrix, sx, sy, tile_size, solid_chars)
            ex, ey = _find_open_tile_px(grid_matrix, ex, ey, tile_size, solid_chars, avoid_px=(sx, sy), min_dist_px=160)
            s_rc = (max(1, min(target_rows - 2, sy // tile_size)), max(1, min(target_cols - 2, sx // tile_size)))
            e_rc = (max(1, min(target_rows - 2, ey // tile_size)), max(1, min(target_cols - 2, ex // tile_size)))
            _carve_walkable_path(grid_matrix, s_rc, e_rc, solid_chars, widen=True)

        exit_obj = raw_lvl.get("exit") if isinstance(raw_lvl.get("exit"), dict) else {}
        exit_spr = str(exit_obj.get("sprite") or "hd-obj-flag-green")
        if exit_spr not in spr_ids or not (
            exit_spr.startswith(("hd-obj-", "obj-", "hd-decor-", "hd-sport-goal"))
            or exit_spr in ("flag-finish", "hd-item-crown", "hd-item-chest")
        ):
            exit_spr = "hd-obj-flag-green"

        raw_zones = raw_lvl.get("zones") if isinstance(raw_lvl.get("zones"), list) else (lvl_fallback.get("zones") or [])
        norm_zones: list[dict[str, Any]] = []
        for z_i, z in enumerate(raw_zones[:8]):
            if not isinstance(z, dict):
                continue
            zx, zy = clamp_pt(z, {"x": w_lvl // 2, "y": h_lvl // 2})
            if not skip_bfs:
                zx, zy = _find_open_tile_px(grid_matrix, zx, zy, tile_size, solid_chars)
                _carve_walkable_path(
                    grid_matrix,
                    s_rc,
                    (max(1, min(target_rows - 2, zy // tile_size)), max(1, min(target_cols - 2, zx // tile_size))),
                    solid_chars,
                    widen=True,
                )
            zspr = str(z.get("sprite") or "hd-obj-flag-red")
            if zspr not in spr_ids:
                zspr = "hd-obj-flag-red"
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
        for e_i, en in enumerate(raw_en_list[:20]):
            if not isinstance(en, dict):
                continue
            en_x, en_y = clamp_pt(en, {"x": int(w_lvl * (0.45 + 0.1 * (e_i % 4))), "y": int(h_lvl * 0.5)})
            espr = str(en.get("sprite") or enemy_fallback)
            if not _is_valid_actor_sprite(espr, spr_ids) or (not is_space_idea and _is_space_sprite(espr)):
                espr = enemy_fallback
            if not skip_bfs:
                en_x, en_y = _find_open_tile_px(grid_matrix, en_x, en_y, tile_size, solid_chars, avoid_px=(sx, sy), min_dist_px=140)
                er, ec = max(1, min(target_rows - 2, en_y // tile_size)), max(1, min(target_cols - 2, en_x // tile_size))
                _carve_walkable_path(grid_matrix, s_rc, (er, ec), solid_chars, widen=True)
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
            if not skip_bfs:
                px, py = _find_open_tile_px(grid_matrix, px, py, tile_size, solid_chars)
                pr, pc = max(1, min(target_rows - 2, py // tile_size)), max(1, min(target_cols - 2, px // tile_size))
                _carve_walkable_path(grid_matrix, s_rc, (pr, pc), solid_chars, widen=True)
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
            if not _is_valid_actor_sprite(nspr, spr_ids):
                nspr = "hd-hero-blue"
            if not skip_bfs:
                nx, ny = _find_open_tile_px(grid_matrix, nx, ny, tile_size, solid_chars)
                _carve_walkable_path(
                    grid_matrix,
                    s_rc,
                    (max(1, min(target_rows - 2, ny // tile_size)), max(1, min(target_cols - 2, nx // tile_size))),
                    solid_chars,
                    widen=True,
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
            "mapStyle": lvl_style,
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
            if not _is_valid_actor_sprite(bspr, spr_ids):
                bspr = "boss-mech"
            bx, by = clamp_pt(bs, {"x": w_lvl - 200, "y": h_lvl // 2 - 20})
            if not skip_bfs:
                bx, by = _find_open_tile_px(grid_matrix, bx, by, tile_size, solid_chars, avoid_px=(sx, sy), min_dist_px=200)
                _carve_walkable_path(
                    grid_matrix,
                    s_rc,
                    (max(1, min(target_rows - 2, by // tile_size)), max(1, min(target_cols - 2, bx // tile_size))),
                    solid_chars,
                    widen=True,
                )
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

    wants_levels = any(k in low for k in ("уровн", "этаж", "сектор", "глав", "хотлайн", "маями", "подземел", "рпг", "rpg"))
    if len(norm_levels) == 1 and (raw_world is None or wants_levels) and view_mode not in ("vertical_road", "fixed_scene"):
        norm_levels.append(
            _synthesize_extra_level(
                norm_levels[0],
                idx_l=1,
                tile_size=tile_size,
                solid_chars=solid_chars,
                global_style=global_style,
                enemy_fallback=enemy_fallback,
                max_w=max_w,
                max_h=max_h,
                with_boss=True,
                skip_bfs=skip_bfs,
            )
        )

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
    mechanics_txt = sanitize_user_input(str(src.get("mechanics") or base.get("mechanics") or "")[:360]).cleaned_text
    sky_colors = src.get("skyColors") if isinstance(src.get("skyColors"), list) and len(src["skyColors"]) >= 2 else ["#0F172A", "#1E293B"]

    result_world: dict[str, Any] = {
        "title": clean_title,
        "description": clean_desc,
        "theme": theme,
        "viewMode": view_mode,
        "mapStyle": global_style,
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
    """Возвращает жанровую архитектуру и универсальный контракт Stage 2 на базе `api.world`."""
    low = idea.lower()
    vm = str((world_data or {}).get("viewMode") or "").strip().lower()

    genre_part = ""
    if vm == "fixed_scene" or _is_creative_sandbox_idea(low):
        return (
            "\nАРХИТЕКТУРА ТВОРЧЕСКОЙ / СТИЛИСТСКОЙ / УЮТНОЙ 2D-ИГРЫ БЕЗ ВРАГОВ (FIXED_SCENE CANVAS 800×480):\n"
            "- КРИТИЧЕСКИ ВАЖНО: В этой игре НЕТ врагов, НЕТ пуль, НЕТ стен-лабиринтов и НЕТ проигрыша по таймеру (`api.lose` НЕ НУЖЕН — спокойный творческий процесс)! НИКОГДА не вызывай `api.parseWallGrid`, `api.stepBullets` и `api.stepBotAI`!\n"
            "- Весь интерфейс и персонажи рисуются прямо на 2D Canvas `800×480` с красивым фоном `api.drawSkyBackdrop(...)` + звёздочки/блики, подиумом/сценой и крупным детализированным персонажем (или 3–5 персонажами-феями/клиентками с переключением!).\n"
            "- Используй клики мыши (`if (api.mouse.clicked) { ... }` + координаты `api.mouse.x, api.mouse.y` с helper-функцией `hitRect(mx, my, x, y, w, h)`):\n"
            "  * Вкладки категорий (например: Фея/Модель, Причёска, Платье/Верх, Крылья, Сумочка, Аксессуары, Фон сцены) + кликабельные карточки вариантов справа с цветными превью и подсветкой выбранного.\n"
            "  * Кнопки внизу: «Случайный образ», «Сброс», «Показ на подиуме / Готово!» (показывает конфетти `api.emitParticles` и мягко даёт очки стиля или `api.win(score, ...)` только по нажатию игрока или после фотосессии!).\n"
            "  * Рисуй элементы одежды, крылья, причёски и СУМОЧКИ (корпус сумки, ручка, замочек/бантик, узор, тень!) прямо поверх персонажа через `ctx` так, чтобы каждое нажатие МГНОВЕННО меняло внешний вид на экране, запускало звук `api.playSound('coin')` и искры `api.emitParticles(...)`!\n"
            "- Не торопи игрока! Никакой гонки со временем — игрок спокойно подбирает наряды, крылья и сумочки под настроение.\n"
        )
    elif vm == "side_platformer" or any(k in low for k in ("паркур", "платформ", "geometry", "даш", "прыж", "шип")):
        genre_part = (
            "\nАРХИТЕКТУРА ПЛАТФОРМЕРА / GEOMETRY DASH (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Используй `W = api.world || {}` (`W.worldWidth`, `W.levels`, `W.dialogues`).\n"
            "- Фон: `api.drawSkyBackdrop((W.skyColors||[])[0] || '#0F172A', (W.skyColors||[])[1] || '#312E81')`, платформы по `lvl.grid` через `api.drawTileMap(lvl.grid, W.tileSize || 40, W.legend || {}, false)` (внутри `api.beginWorld()`/`api.endWorld()`).\n"
            "- Гравитация `player.vy += 1200 * dt;`, прыжок `if ((api.keys.Space || api.keys.w || api.keys.ArrowUp || api.mouse.clicked) && player.grounded) { player.vy = -500; player.grounded = false; api.playSound('jump'); }`, движение `api.moveAndSlide(player, api.axisX() * 210, player.vy, walls, dt)`!\n"
            "- Для авто-раннера с шипами: `worldX += scrollSpeed * dt;` (ВСЕГДА `+=`), экранная координата `sx = obs.x - worldX`, коллизия `api.hitBox(player.x, player.y, player.w, player.h, sx, obs.y, obs.w, obs.h)`, игрока рисуй в экранном `player.x` (БЕЗ `- worldX`)!\n"
        )
    elif _is_drift_circuit_idea(low) or (world_data and (world_data.get("levels") or [{}])[0].get("mapStyle") == "drift"):
        genre_part = (
            "\nАРХИТЕКТУРА НАСТОЯЩЕГО 2D ДРИФТА БОКОМ (TOP-DOWN DRIFT TRACK — НЕ ПРЯМАЯ ДОРОГА!):\n"
            "- НИКОГДА не делай прямую вертикальную дорогу `api.drawRoadScene` и не фиксируй `p.y = 376`! Игрок должен свободно поворачивать, входить в повороты и скользить БОКОМ по замкнутой/извилистой трассе на большой карте `1600×960` с `api.followCamera`!\n"
            "- Нарисуй изогнутую трассу из массива точек `TRACK_PTS` (широкий асфальт `#1E293B` + красно-белые поребрики + клиппинг-зоны апексов с бонусом очков дрифта + трибуны/конусы/декорации вокруг!). В `draw(api, ctx)` ОБЯЗАТЕЛЬНО оберни мир в `api.beginWorld(); ... api.endWorld();`, начни с фона `api.drawTexture(W.floorTex || 'tex-grass', 0, 0, W.worldWidth || 1600, W.worldHeight || 960, 128)`, затем нарисуй широкую кривую дороги и поребрики через `ctx.beginPath() / ctx.stroke()`, следы шин `skids[]`, зоны апекса, ботов-дрифтеров и повёрнутый болид `api.drawSpriteCentered('car-green', car.x, car.y, 46, 26, car.angle)`!\n"
            "- НАСТОЯЩАЯ ФИЗИКА БОКОВОГО ЗАНОСА (`car = { x, y, vx: 0, vy: 0, angle: 0, speed: 0, hp: 5, maxHp: 5, nitro: 100, driftScore: 0, combo: 1, slipAngle: 0 }`):\n"
            "  * Газ `W / ArrowUp` ускоряет машину вдоль `fwd = { x: Math.cos(car.angle), y: Math.sin(car.angle) }` (`accel = 420`).\n"
            "  * Руль `A/D / Left/Right` поворачивает `car.angle += steer * turnRate * dt` (быстрее в заносе!).\n"
            "  * Разложи скорость `(vx, vy)` на продольную (`fwdVel`) и боковую (`latVel = vx * (-sin) + vy * cos`). Ручник (`Space`) или резкий руль снижают боковое сцепление (`latGrip = handbrake ? 1.5 : 4.8`), поэтому машина реально ЕДЕТ БОКОМ: `vx -= rightX * latVel * Math.min(1, latGrip * dt)`!\n"
            "  * Когда боковое скольжение `Math.abs(latVel) > 55` и скорость > 100: начисляй очки дрифта (`driftScore += Math.round(Math.abs(latVel) * combo * dt)`), расти `combo`, сохраняй следы от задних колёс `skids.push(...)` (рисуй чёрные полосы на асфальте!) и выпускай дым `api.emitParticles(...)`!\n"
            "- Добавь 2–3 машины соперников (`car-red`, `car-blue`, `car-police`), которые едут по `TRACK_PTS`, ворота/чекпоинты кругов (3 круга или целевые очки дрифта), нитро-канистры, на экране после `api.endWorld()` рисуй спидометр, индикатор угла заноса/комбо и `api.drawMinimap(...)`!\n"
        )
    elif vm == "vertical_road" or _is_straight_racing_idea(low):
        genre_part = (
            "\nАРХИТЕКТУРА ВЕРТИКАЛЬНЫХ ГОНОК F1 (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Прочитай `const W = api.world || {}; const lvl = (W.levels && W.levels[0]) || {}; const targetDist = Number(lvl.targetDist) || 3600;` и соперников из `lvl.opponents` с фоллбэком на 3 болида!\n"
            "- В `draw`: `api.drawRoadScene({ bgTex: 'tex-grass', roadTex: 'tex-asphalt', scroll: roadScroll, lanes: 4, roadLeft: 140, roadWidth: 520, finishY: dist > targetDist - 520 ? (370 - (targetDist - dist)) : null })`.\n"
            "- Машины: игрок `car-green` (`p = { x: 380, y: 376, w: 42, h: 68, speed: 260, fuel: 100, nitro: 100 }`), соперники `car-red`, `car-blue`, `car-police` (`w: 42, h: 68`) на полосах `x = 185, 315, 445, 575`, с разными стартовыми `y = 60, 150, 240` и скоростями `180..235`.\n"
            "- В `update(api, dt)`: `p.y` ОСТАЁТСЯ `376`! Меняй только `p.x = api.clamp(p.x + api.axisX() * 290 * dt, 150, 608)`. Скролль дорогу `roadScroll += p.speed * dt; dist += p.speed * dt;`. Для спавна бонусов используй `spawnT += dt;`, НИКОГДА не используй `setInterval`!\n"
            "- Перебор и удаление предметов делай ТОЛЬКО обратным циклом `for (let i = items.length - 1; i >= 0; i--)` — НИКОГДА `.forEach` + `.splice` и `api.hitTest`!\n"
        )
    elif (world_data and (world_data.get("levels") or [{}])[0].get("path")) or any(k in low for k in ("башн", "tower", "оборон", "защит")):
        genre_part = (
            "\nАРХИТЕКТУРА TOWER DEFENSE (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Возьми `const W = api.world || {}; const lvl = (W.levels && W.levels[0]) || {}; const PATH = (lvl.path && lvl.path.length) ? lvl.path : [{x:40,y:120},{x:280,y:120},{x:280,y:340},{x:560,y:340},{x:560,y:190},{x:720,y:190}];` и `PADS` из `lvl.pads`!\n"
            "- Фон: `api.drawTexture(W.floorTex || 'tex-grass', 0, 0, 800, 480, 96)`, `api.drawTowerPath(PATH, 46, '#475569', '#1E293B')` и замок `api.drawModel('hd-decor-castle', 696, 152, 72, 72)`.\n"
            "- В `draw`: `api.drawBuildPad(...)` + `if (t.level > 0) api.drawTurret(t.x, t.y, 44, t.level, t.angle)`.\n"
            "- В `init(api)` сразу спавни 3 врагов 1-й волны. Перебор врагов ДЕЛАЙ ТОЛЬКО обратным циклом `for (let i = enemies.length - 1; i >= 0; i--)` и `api.moveToward(en.x, en.y, tgt.x - 16, tgt.y - 16, en.speed, dt)` — НИКОГДА `.forEach` + `.splice`!\n"
            "- Клик строит/улучшает башню, пули через `api.stepBullets(bullets, [], enemies, dt, ...)`, враги `'hd-enemy-robot-red'` и `'hd-enemy-tank-red'` (`api.win(gold, 'Победа!')` и `api.lose(gold, 'База разрушена!')`).\n"
        )
    elif any(k in low for k in ("майнкрафт", "крафт", "шахт", "копа", "кирк")):
        genre_part = (
            "\nАРХИТЕКТУРА MINECRAFT 2D (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Используй `const W = api.world || {};` для цели/квеста и диалогов (`if (W.dialogues && W.dialogues.intro) api.startDialogue('intro')`), а блоки создай в `init(api)` сеткой `20×12` в `walls` двойным циклом `for (let r = 4; r < 12; r++) for (let c = 0; c < 20; c++)`! `r === 4` -> `'tex-grass'`, `r === 5 || r === 6` -> `'tex-mud-farm'`, `r >= 7` -> руды и камень (`'tex-gold-treasure'`, `'hd-item-gem-blue'`, `'tex-dungeon-stone'`).\n"
            "- Игрок `player = { x: 80, y: 112, w: 28, h: 36, vx: 0, vy: 0, grounded: false, hp: 5, maxHp: 5, invuln: 0 }`. В `draw`: `api.drawSkyBackdrop('#0EA5E9', '#BAE6FD')`, затем `api.drawTileMap(walls, 40, {}, false)`!\n"
            "- Физика игрока: `api.moveAndSlide(player, api.axisX() * 175, player.vy, walls, dt)`. Слаймов и зомби тоже двигай с гравитацией через `api.moveAndSlide` и обратный цикл `for (let i = mobs.length - 1; i >= 0; i--)`!\n"
        )
    elif any(k in low for k in ("футбол", "гол", "вратар", "стадион")):
        genre_part = (
            "\nАРХИТЕКТУРА ФУТБОЛА 2×2 (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
            "- Прочитай `const W = api.world || {};` (`W.playerSprite`, `W.dialogues`). Фон `api.drawFootballPitch()` (ворота на `x=14..36` и `x=764..786`, `y=175..305`).\n"
            "- Движение игрока: `api.moveAndSlide(pl, api.axisX() * 210, api.axisY() * 210, [], dt)`. Движение ботов ТОЛЬКО ЧЕРЕЗ `api.moveToward(bot.x, bot.y, tx, ty, 145, dt)` — НИКОГДА не пиши `(ball.x - pl.x) * 100`!\n"
            "- Трение мяча каждый кадр: `ball.vx *= 0.985; ball.vy *= 0.985;`, удар при касании / Space / клике, гол при `ball.x < 36` или `ball.x + ball.w > 764` (`y` в `175..305`)!\n"
        )

    if world_data and world_data.get("levels"):
        ww = int(world_data.get("worldWidth") or 800)
        wh = int(world_data.get("worldHeight") or 480)
        mechanics = str(world_data.get("mechanics") or "").strip()
        has_dlgs = bool(world_data.get("dialogues"))
        is_space_only = any(k in low for k in ("косм", "галакт", "перехватчик", "астероид")) and not any(k in low for k in ("даст", "кс", "хотлайн", "квест", "сюжет", "замк"))
        if is_space_only and not genre_part:
            genre_part = (
                "\nАРХИТЕКТУРА КОСМО-ШУТЕРА С БОССОМ И ДАННЫМИ api.world (ОБЯЗАТЕЛЬНО СОБЛЮДАЙ):\n"
                "- Прочитай `const W = api.world || {}; const lvl = (W.levels && W.levels[0]) || {};` (`W.floorTex`, `lvl.enemies`, `lvl.boss`, `W.dialogues`).\n"
                "- Фон `api.drawTexture(W.floorTex || 'tex-space-stars', 0, 0, 800, 480, 240)` + падающие звёзды. Корабль `W.playerSprite || 'hero-ship'` (`hp: 6, maxHp: 6`).\n"
                "- Волны врагов из `lvl.enemies` + босс из `lvl.boss` (`y = 56`). Вызывай `api.stepBullets(bullets, [], targets, dt, ...)` ОТДЕЛЬНО для каждого массива целей, проверяй `(hero.cd || 0) <= 0`!\n"
            )
        dlg_note = (
            "- СЮЖЕТ И ДИАЛОГИ ИЗ `api.world.dialogues`: если `W.dialogues && W.dialogues.intro`, запусти `api.startDialogue('intro')` в `init(api)` или при подходе к NPC (`E` / клик)! В начале `update(api, dt)` ВСЕГДА делай `score += api.consumeDialogueScore(); const nextLvl = api.consumePendingLevel(); if (nextLvl !== null) loadLevel(nextLvl, api); if (api.isDialogueOpen()) return;`.\n"
            if has_dlgs
            else ""
        )
        cam_note = (
            f"- БОЛЬШАЯ КАРТА ({ww}x{wh}) С КАМЕРОЙ:\n"
            "  * В `update`: вызови `api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480);`\n"
            "  * Прицеливание к мышке в мире: `api.angleTo(player.x + player.w/2, player.y + player.h/2, api.mouse.worldX, api.mouse.worldY)`!\n"
            "  * В `draw`: оберни ВСЮ отрисовку карты/объектов/героя/врагов/пуль между `api.beginWorld();` и `api.endWorld();`, а `api.drawMinimap(640, 12, 148, 86, walls, enemies, player, W.worldWidth, W.worldHeight)` и `api.drawCrosshair(api.mouse.x, api.mouse.y)` рисуй ПОСЛЕ `api.endWorld()`!\n"
        )
        mech_note = f"- ЗАДУМКА STAGE 1 (`W.mechanics`): {mechanics}\n" if mechanics else ""
        return (
            genre_part
            + "\nУНИВЕРСАЛЬНЫЙ КОНТРАКТ STAGE 2 (SberScript Engine v6 — ИСПОЛЬЗУЙ `api.world` И МНОГОУРОВНЕВОСТЬ):\n"
            "- ОБЯЗАТЕЛЬНО объяви ВСЕ верхнеуровневые переменные через `let` (`let W = {}, lvl = null, lvlIdx = 0, walls = [], enemies = [], bullets = [], enemyBullets = [], pickups = [], zones = [], npcs = [], score = 0;`) — НИКОГДА не присваивай необъявленным переменным в strict mode!\n"
            "- ОБЯЗАТЕЛЬНО читай ВСЕ уровни (`W.levels`), стены (`lvl.grid`), старт (`lvl.playerStart`), зоны (`lvl.zones`), врагов (`lvl.enemies`), предметы (`lvl.pickups`), NPC (`lvl.npcs`), босса (`lvl.boss`) и выход (`lvl.exit`) через функцию `loadLevel(idx, api)`!\n"
            + mech_note
            + "- Стены и пол (для topdown/arena): `walls = api.parseWallGrid(lvl.grid, W.tileSize || 40, '#CBWX');` и `api.drawTileMap(lvl.grid, W.tileSize || 40, W.legend || {}, W.floorTex || 'tex-grass');`.\n"
            "- Движение и боёвка: в начале `update(api, dt)` уменьшай `cd` и `invuln`; двигай игрока через `api.moveAndSlide(player, api.axisX() * spd, api.axisY() * spd, walls, dt)` (БЕЗ `* dt` в vx/vy!).\n"
            "- ПУЛИ И БОТЫ (СТРОГИЙ ПОРЯДОК АРГУМЕНТОВ!):\n"
            "  * Пули: `api.stepBullets(bullets, walls, enemies, dt, (en, b, idx) => { if (en.hp <= 0) { enemies.splice(idx, 1); score += 50; } });` — второй аргумент `walls`, третий `targets`, коллбэк `(target, bullet, idx)`!\n"
            "  * Боты: `if (api.stepBotAI(en, player, walls, dt, { speed: en.speed || 105, vision: 380, stopDist: 120, fireRate: 1.25 })) { enemyBullets.push({ x: en.x + 16, y: en.y + 16, angle: en.angle, speed: 290, damage: 1, r: 5 }); }`!\n"
            + cam_note
            + dlg_note
        )

    if genre_part:
        return genre_part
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
    if re.search(r"\b(?:setInterval|setTimeout)\s*\(", code):
        return False, "Не используй setInterval/setTimeout — делай таймер `spawnT += dt` в update(api, dt)!"
    if re.search(r"\bapi\.hitTest\s*\(", code):
        return False, "У объекта api нет hitTest — используй api.hitBox(...)!"
    if re.search(r"\bworldX\s*-=", code):
        return False, "В паркур-раннере `worldX` должен расти вперёд (`worldX += scrollSpeed * speedMult * dt`), а экранный x препятствия = `obs.x - worldX`!"
    if re.search(r"hitsAny\s*\([^)]*\[\s*obs\s*\]", code) and "obs.x - worldX" in code:
        return False, "При проверке коллизий в паркуре сдвигай координату `const sx = obs.x - worldX` в `api.hitBox(player.x, player.y, player.w, player.h, sx, obs.y, obs.w, obs.h)`, а не передавай несмещённый `[obs]`!"
    if re.search(r"(?:dx|vx)\s*=\s*[a-zA-Z0-9_$.]+\.x\s*-\s*[a-zA-Z0-9_$.]+\.x", code) and re.search(r"moveAndSlide\s*\([^,]+,\s*(?:dx|vx)\s*\*\s*\d{2,}", code):
        return False, "Не передавай ненормализованную разность `(target.x - bot.x) * 100` в moveAndSlide! Используй `api.moveToward(bot.x, bot.y, tx, ty, 145, dt)`!"
    if re.search(r"drawModel\([^;]*(?:player|p|hero)\.x\s*-\s*worldX", code):
        return False, "В раннере игрок остаётся на месте на экране — рисуй `player.x` (БЕЗ `- worldX`!), а `- worldX` вычитай только у препятствий и монет!"
    unsafe_splice_err = _find_unsafe_post_splice(code)
    if unsafe_splice_err:
        return False, unsafe_splice_err
    for m_ms in re.finditer(r"api\.moveAndSlide\s*\(\s*[^,]+,\s*([^,]+),\s*([^,]+),", code):
        ax_expr, ay_expr = m_ms.group(1), m_ms.group(2)
        if re.search(r"\*\s*dt\b", ax_expr) or re.search(r"\*\s*dt\b", ay_expr):
            return False, "НЕ умножай vx/vy на `* dt` при передаче в api.moveAndSlide(ent, vx, vy, walls, dt) — движок сам умножает на dt!"
        for var_name in (ax_expr.strip(), ay_expr.strip()):
            if re.fullmatch(r"[a-zA-Z_$][a-zA-Z0-9_$]*", var_name):
                if re.search(rf"\b(?:let|const|var)\s+{re.escape(var_name)}\s*=[^\n;]*\*\s*dt\b", code):
                    return False, f"Переменная `{var_name}` уже умножена на `* dt`, а затем передана в `api.moveAndSlide(..., {var_name}, ...)` — из-за двойного dt игрок еле ползёт!"
    if re.search(r"\.vx\s*=[^\n;]*\*\s*dt\b", code) and re.search(r"\.x\s*\+=[^\n]*\.vx\s*\*\s*dt\b", code):
        return False, "НЕ умножай `.vx`/`.vy` на `* dt` при ударе/броске, если в update() делаешь `x += vx * dt`!"
    if re.search(r"\(\s*[a-zA-Z0-9_$.\[\]]+\s*-\s*[a-zA-Z0-9_$.\[\]]+\s*\)\s*\*\s*(?:[a-zA-Z_$][a-zA-Z0-9_.]*speed[a-zA-Z0-9_.]*|\d{2,})\s*\*\s*dt\b", code):
        return False, "Вектор (target - x) * speed * dt НЕ нормализован и даёт рывки >100px! Используй api.moveToward(ex, ey, tx, ty, speed, dt)!"
    if re.search(r"api\.stepBullets\s*\([^;]*\.concat\s*\(", code):
        return False, "Не передавай `a.concat(b)` в api.stepBullets — вызывай api.stepBullets отдельно для каждого массива целей!"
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

    if world_data and not re.search(r"\bapi\s*(?:\?\.)?\.\s*world\b", code) and "api.world" not in code:
        return False, "Код этапа 2 обязан читать карту, врагов, зоны и диалоги из `api.world` (например `api.world.levels[lvlIdx]` и `api.world.dialogues`)!"
    non_empty_lines = [line for line in code.splitlines() if line.strip() and not line.strip().startswith("//")]
    min_lines = 40 if world_data else 55
    if len(non_empty_lines) < min_lines:
        return False, f"Код слишком примитивный ({len(non_empty_lines)} строк, нужно минимум {min_lines} строк с полноценной картой, врагами/целями, коллизиями и прогрессом)"
    if not re.search(r"\bapi\.win\s*\(", code) or not re.search(r"\bapi\.lose\s*\(", code):
        return False, "В игре отсутствуют оба исхода завершения: api.win(...) и api.lose(...)"
    if not any(tok in code for tok in ("hitBox", "hitCircle", "api.dist", "moveAndSlide", "stepBullets", "hitsAny", "Math.hypot", "Math.abs")):
        return False, "Отсутствует логика коллизий / взаимодействия (используй api.moveAndSlide, api.stepBullets, api.hitBox)"

    node_bin = shutil.which("node")
    if not node_bin:
        return True, "node not installed"
    low_idea = idea.lower()
    is_drift_game = _is_drift_circuit_idea(low_idea)
    if world_data is not None:
        vm = str(world_data.get("viewMode") or "").lower()
        lvl0 = (world_data.get("levels") or [{}])[0]
        is_parkour = vm == "side_platformer"
        needs_enemies = bool(lvl0.get("enemies") or lvl0.get("boss")) and not is_drift_game
        is_racing = vm == "vertical_road" and not is_drift_game
        is_td = bool(lvl0.get("path") and lvl0.get("pads"))
        is_minecraft = False
    else:
        is_parkour = any(k in low_idea for k in ("паркур", "платформ", "geometry", "даш", "прыж", "шип"))
        needs_enemies = any(
            k in low_idea
            for k in ("даст", "dust", "кс", "cs", "хотлайн", "маями", "башн", "tower", "бравл", "brawl", "зомб", "косм", "босс", "шутер")
        ) and not is_parkour
        is_racing = _is_straight_racing_idea(low_idea) and not is_parkour and not is_drift_game
        is_td = any(k in low_idea for k in ("башн", "tower", "оборон", "защит")) and not any(k in low_idea for k in ("косм", "шутер"))
        is_minecraft = any(k in low_idea for k in ("майнкрафт", "крафт", "шахт", "копа", "кирк"))

    harness = r"""
const userCode = Buffer.from(process.env.SBERSCRIPT_B64 || '', 'base64').toString('utf8');
let WORLD_DATA = {};
try {
  const wb64 = process.env.SBERSCRIPT_WORLD_B64 || '';
  if (wb64) WORLD_DATA = JSON.parse(Buffer.from(wb64, 'base64').toString('utf8')) || {};
} catch {}
const worldEnemySprites = new Set();
try {
  for (const lv of (WORLD_DATA.levels || [])) {
    for (const en of (lv.enemies || [])) if (en && en.sprite) worldEnemySprites.add(String(en.sprite));
    for (const op of (lv.opponents || [])) if (op && op.sprite) worldEnemySprites.add(String(op.sprite));
    if (lv.boss && lv.boss.sprite) worldEnemySprites.add(String(lv.boss.sprite));
  }
} catch {}
const needsEnemies = process.env.SBERSCRIPT_NEEDS_ENEMIES === '1';
const isRacing = process.env.SBERSCRIPT_IS_RACING === '1';
const isTd = process.env.SBERSCRIPT_IS_TD === '1';
const isMinecraft = process.env.SBERSCRIPT_IS_MINECRAFT === '1';
const isParkour = process.env.SBERSCRIPT_IS_PARKOUR === '1';
let drawCalls = 0, bgCalls = 0, hudCalls = 0, nanCount = 0, hudNan = 0;
let smallMapErr = 0, tileMapObjBug = 0, enemyModels = 0, padDraws = 0, roadSceneCalls = 0, swappedBulletsErr = 0;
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
    if (Array.isArray(targets) && targets.length > 0 && targets[0] && 'ch' in targets[0] && 'row' in targets[0]) {
      swappedBulletsErr++;
      return;
    }
    const stepDt = Math.min(0.05, dt || 0.016);
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; if (!b) { bullets.splice(i, 1); continue; }
      b.x += (b.vx != null ? b.vx : Math.cos(b.angle || 0) * (b.speed || 420)) * stepDt;
      b.y += (b.vy != null ? b.vy : Math.sin(b.angle || 0) * (b.speed || 420)) * stepDt;
      if (b.x < -20 || b.x > worldW + 20 || b.y < -20 || b.y > worldH + 20) { bullets.splice(i, 1); continue; }
      if (Array.isArray(walls) && api.hitsAny(b.x, b.y, b.r || 4, walls)) { bullets.splice(i, 1); continue; }
      if (Array.isArray(targets)) {
        for (let j = targets.length - 1; j >= 0; j--) {
          const t = targets[j]; if (!t) continue;
          if (Math.hypot(b.x - (t.x + 16), b.y - (t.y + 16)) <= 24) {
            t.hp = (t.hp != null ? t.hp : (t.health != null ? t.health : 1)) - (b.damage || 1);
            t.health = t.hp;
            if (typeof onHitTarget === 'function') onHitTarget(t, b, j);
            bullets.splice(i, 1); break;
          }
        }
      }
    }
  },
  stepBotAI(bot, player, walls, dt, opts, maybeBullets) {
    if (!bot || !player) return false;
    const cfg = opts || {};
    if (bot.hp == null) bot.hp = 3;
    if (bot.cd == null) bot.cd = 0.5;
    bot.cd = Math.max(0, bot.cd - dt);
    bot.angle = Math.atan2((player.y || 0) - (bot.y || 0), (player.x || 0) - (bot.x || 0));
    api.moveAndSlide(bot, Math.cos(bot.angle) * (cfg.speed || bot.speed || 85), Math.sin(bot.angle) * (cfg.speed || bot.speed || 85), walls, dt);
    const d = Math.hypot((player.x || 0) - (bot.x || 0), (player.y || 0) - (bot.y || 0));
    if (bot.cd <= 0 && d <= (cfg.vision || cfg.aggroRange || 360)) {
      bot.cd = cfg.fireRate || cfg.fireCd || 1.25;
      if (Array.isArray(maybeBullets)) {
        maybeBullets.push({ x: bot.x + 16, y: bot.y + 16, vx: Math.cos(bot.angle) * 280, vy: Math.sin(bot.angle) * 280, angle: bot.angle, speed: 280, damage: 1, r: 5 });
      }
      return true;
    }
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
    if (
      worldEnemySprites.has(sid) ||
      sid.includes('enemy') || sid.includes('boss') || sid.includes('car-') || sid.includes('ninja') ||
      sid.includes('villain') || sid.includes('tank') || sid.includes('robot') || sid.includes('zombie') ||
      sid.includes('slime') || sid.includes('uav') || sid.includes('goblin') || sid.includes('skeleton') ||
      sid.includes('dragon') || sid.includes('monster') || sid.includes('ghost') || sid.includes('pirate') ||
      sid.includes('alien') || sid.includes('shark') || sid.includes('ufo') || sid.includes('meteor') ||
      sid.includes('saw') || sid.startsWith('hd-veh-') || sid.startsWith('hd-animal-') ||
      sid.startsWith('hd-char-td') || sid.startsWith('hd-char-toon-zombie') || sid.startsWith('hd-space-')
    ) {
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
  drawAnim(idOrFrames, x, y, w, h, _fps, ang) { this.drawModel(Array.isArray(idOrFrames) ? idOrFrames[0] : idOrFrames, x, y, w, h, ang); },
  drawParallax() { drawCalls++; bgCalls++; },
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
      '\n  if (f >= 1 && api.isDialogueOpen()) { const dlgNode = WORLD_DATA && WORLD_DATA.dialogues ? WORLD_DATA.dialogues[activeDlg] : null; const ch = dlgNode && dlgNode.choices && dlgNode.choices[0]; if (f === 1 && ch && ch.next) api.startDialogue(ch.next); else api.closeDialogue(); }' +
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
  if (swappedBulletsErr > 0) { console.error('В api.stepBullets(bullets, walls, targets, dt, onHit) перепутаны walls и targets!'); process.exit(19); }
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


def _repair_truncated_json(text: str) -> str:
    """Закрывает незакрытые строки/массивы/объекты и убирает висящие запятые при обрыве вывода LLM."""
    in_str = False
    escape = False
    stack: list[str] = []
    last_good = 0
    for idx, ch in enumerate(text):
        if escape:
            escape = False
            continue
        if ch == "\\" and in_str:
            escape = True
            continue
        if ch == '"':
            in_str = not in_str
            continue
        if in_str:
            continue
        if ch in "{[":
            stack.append("}" if ch == "{" else "]")
            last_good = idx
        elif ch in "}]":
            if stack and stack[-1] == ch:
                stack.pop()
            last_good = idx
        elif ch in ",:":
            last_good = idx
    out = text
    if in_str:
        out += '"'
    out = re.sub(r",\s*$", "", out.rstrip())
    if out.endswith(":"):
        out += " null"
    out = re.sub(r",\s*$", "", out.rstrip())
    if stack:
        out += "".join(reversed(stack))
    return out


def _extract_json_block(raw: str) -> dict[str, Any]:
    text = raw.strip()
    fence = re.search(r"```json\s*([\s\S]*?)```", text, re.I) or re.search(
        r"```\s*(\{[\s\S]*?\})\s*```", text
    )
    if fence:
        text = fence.group(1).strip()
    elif "```json" in text.lower():
        text = re.split(r"```json\s*", text, maxsplit=1, flags=re.I)[-1].strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        cand = text[start : end + 1]
    elif start != -1:
        cand = text[start:]
    else:
        cand = text
    try:
        parsed = json.loads(cand)
    except Exception:
        repaired = _repair_truncated_json(text[start:] if start != -1 else text)
        parsed = json.loads(repaired)
    if not isinstance(parsed, dict):
        raise ValueError("Ответ GigaChat не является JSON-объектом")
    return parsed


def _format_asset_hints(matched: dict[str, Any]) -> tuple[str, str, str]:
    """Форматирует сгруппированные по ролям подсказки ассетов для Stage 1 и Stage 2."""
    tex_hint = ", ".join(f"{t['id']} ({t['name']})" for t in (matched.get("textures") or [])[:10])
    spr_hint = ", ".join(f"{s['id']} ({s['name']})" for s in (matched.get("sprites") or [])[:24])
    roles = matched.get("roles") or {}
    role_lines: list[str] = []
    for key, label in (
        ("heroes", "ГЕРОИ (playerSprite, npcs)"),
        ("enemies", "ВРАГИ / БОССЫ (enemies, boss)"),
        ("items", "ПРЕДМЕТЫ (pickups)"),
        ("props", "ОБЪЕКТЫ / ДВЕРИ / УКРЫТИЯ (legend, exit, zones)"),
        ("weapons_fx", "ОРУЖИЕ / СНАРЯДЫ / ЭФФЕКТЫ"),
    ):
        items = roles.get(key) or []
        if items:
            role_lines.append(f"- {label}: " + ", ".join(f"{it['id']} ({it['name']})" for it in items))
    grouped_spr = "\n".join(role_lines) if role_lines else spr_hint
    return tex_hint, spr_hint, grouped_spr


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
            "score", "camX", "camY", "exitEnt", "p", "gameOver",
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
            ("hd-hero-drone", "enemy-drone"),
            ("hd-boss-mech", "boss-mech"),
            ("hd-item-coin", "item-coin"),
            ("hd-item-medkit", "item-medkit"),
            ("hd-item-key", "item-key"),
            ("hd-obj-portal", "obj-portal"),
            ("hd-tile-brick", "tile-brick"),
            ("hd-tile-grass", "tile-grass"),
            ("hd-bullet-laser", "bullet-laser"),
            ("hd-bullet-fire", "bullet-fire"),
            ("hd-bullet-enemy", "bullet-enemy"),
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
    if meta["custom"].get("mapDescription"):
        meta["custom"]["mapDescription"] = str(meta["custom"]["mapDescription"])[:580]
    if meta["custom"].get("uiDescription"):
        meta["custom"]["uiDescription"] = str(meta["custom"]["uiDescription"])[:580]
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
        "game3d",
        "custom",
    ):
        data["template"] = fallback_template
    if data.get("theme") not in ("space", "forest", "castle", "winter", "robots"):
        data["theme"] = "space"
    custom_block = dict(data["custom"]) if isinstance(data.get("custom"), dict) else {}
    raw_title = str(data.get("title") or "").strip()
    data["title"] = synthesize_title_from_details(
        idea,
        raw_title=raw_title,
        code=str(custom_block.get("code") or ""),
        assets_used=list(custom_block.get("assetsUsed") or [])[:24],
    )
    if len(data["title"]) < 2:
        data["title"] = "Сбер Аркада"
    data["title"] = data["title"][:64]

    if data["template"] == "custom" or custom_block:
        desc_s = str(custom_block.get("description") or f"Игра: {idea[:120]}").strip()
        custom_block["description"] = (desc_s or "Игра SberScript")[:240]
        ctrl_s = str(custom_block.get("controlsHint") or "WASD / Стрелки, Space, мышь").strip()
        custom_block["controlsHint"] = (ctrl_s or "WASD / Стрелки и мышь")[:160]
        if custom_block.get("touchPreset") not in ("racing", "dpad", "arcade", "pointer", "click"):
            custom_block["touchPreset"] = "arcade"
        raw_used = custom_block.get("assetsUsed")
        custom_block["assetsUsed"] = [str(x)[:64] for x in (raw_used if isinstance(raw_used, list) else []) if str(x).strip()][:24]
        if isinstance(custom_block.get("code"), str) and len(custom_block["code"]) > 40000:
            custom_block["code"] = custom_block["code"][:40000]
        if custom_block:
            data["custom"] = custom_block

    if isinstance(data.get("achievements"), list):
        clean_ach: list[dict[str, Any]] = []
        for idx_a, ach in enumerate(data["achievements"][:16]):
            if not isinstance(ach, dict):
                continue
            aid = str(ach.get("id") or f"ach_{idx_a + 1}").strip()[:48]
            if len(aid) < 2:
                aid = f"ach_{idx_a + 1}"
            atitle = str(ach.get("title") or "Достижение").strip()[:64]
            if len(atitle) < 2:
                atitle = "Достижение"
            adesc = str(ach.get("description") or atitle).strip()[:160]
            if len(adesc) < 2:
                adesc = "Игровое достижение"
            item_a: dict[str, Any] = {
                "id": aid,
                "title": atitle,
                "description": adesc,
                "rewardCoins": _safe_int(ach.get("rewardCoins"), 15, 0, 200),
            }
            if ach.get("trigger"):
                item_a["trigger"] = str(ach["trigger"])[:96]
            clean_ach.append(item_a)
        data["achievements"] = clean_ach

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
    """Резервный универсальный движковый скрипт SberScript v6 с поддержкой topdown, drift, platformer, road и TD."""
    vm = str(world_data.get("viewMode") or "topdown").strip().lower()
    lvl0 = (world_data.get("levels") or [{}])[0]

    if str(lvl0.get("mapStyle") or "").lower() == "drift":
        return """
let W = {}, car = null, rivals = [], gates = [], skids = [], drops = [], targetScore = 3200, score = 0, driftPts = 0, combo = 1, comboT = 0, lap = 1, gateIdx = 0;
const TRACK_PTS = [
  {x: 300, y: 210}, {x: 860, y: 180}, {x: 1320, y: 250},
  {x: 1390, y: 540}, {x: 1180, y: 770}, {x: 740, y: 740},
  {x: 520, y: 510}, {x: 220, y: 690}, {x: 180, y: 420}
];
function init(api) {
  W = api.world || {};
  car = { x: 300, y: 210, vx: 0, vy: 0, angle: 0, hp: 5, maxHp: 5, nitro: 100, invuln: 0 };
  rivals = [
    { sprite: 'car-red', x: 380, y: 190, angle: 0, wp: 1, speed: 235 },
    { sprite: 'car-blue', x: 250, y: 240, angle: 0, wp: 1, speed: 215 },
    { sprite: 'car-police', x: 520, y: 195, angle: 0, wp: 2, speed: 225 }
  ];
  gates = TRACK_PTS.map((pt, i) => ({ x: pt.x, y: pt.y, idx: i, r: 78 }));
  skids = [];
  drops = [
    { x: 860, y: 180, w: 28, h: 28, kind: 'nitro', sprite: 'nitro-boost', alive: true },
    { x: 1180, y: 770, w: 28, h: 28, kind: 'coin', sprite: 'hd-item-coin-gold', alive: true },
    { x: 520, y: 510, w: 28, h: 28, kind: 'nitro', sprite: 'nitro-boost', alive: true },
    { x: 220, y: 690, w: 28, h: 28, kind: 'coin', sprite: 'hd-item-coin-gold', alive: true }
  ];
  score = 0; driftPts = 0; combo = 1; comboT = 0; lap = 1; gateIdx = 1;
}
function update(api, dt) {
  if (car.invuln > 0) car.invuln -= dt;
  const throttle = (api.keys.w || api.keys.ArrowUp) ? 1 : (api.keys.s || api.keys.ArrowDown) ? -0.55 : 0;
  const steer = api.axisX();
  const handbrake = Boolean(api.keys.Space);
  const boost = Boolean(api.keys.Shift) && car.nitro > 4;
  if (boost) car.nitro = Math.max(0, car.nitro - 26 * dt);
  else car.nitro = Math.min(100, car.nitro + 8 * dt);

  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const rx = -fy, ry = fx;
  const spdNow = Math.hypot(car.vx, car.vy);
  const turnMult = (spdNow > 25 ? 1 : 0.35) * (handbrake ? 1.45 : 1.0);
  car.angle += steer * 3.1 * turnMult * dt;

  const accel = (boost ? 640 : 440) * throttle;
  car.vx += fx * accel * dt;
  car.vy += fy * accel * dt;

  const fwdVel = car.vx * fx + car.vy * fy;
  const latVel = car.vx * rx + car.vy * ry;
  const latGrip = handbrake ? 1.45 : 4.7;
  car.vx -= rx * latVel * Math.min(1, latGrip * dt);
  car.vy -= ry * latVel * Math.min(1, latGrip * dt);
  car.vx *= Math.pow(0.45, dt);
  car.vy *= Math.pow(0.45, dt);

  const maxV = boost ? 430 : 320;
  const vLen = Math.hypot(car.vx, car.vy);
  if (vLen > maxV) { car.vx = (car.vx / vLen) * maxV; car.vy = (car.vy / vLen) * maxV; }

  car.x = api.clamp(car.x + car.vx * dt, 70, 1530);
  car.y = api.clamp(car.y + car.vy * dt, 70, 890);

  const isDrifting = Math.abs(latVel) > 52 && vLen > 85;
  if (isDrifting) {
    comboT = 2.0;
    const add = Math.round(Math.abs(latVel) * combo * dt * 0.85);
    driftPts += add;
    score += add;
    if (driftPts > combo * 240 && combo < 6) combo++;
    skids.push({ x: car.x - fx * 16 + rx * 9, y: car.y - fy * 16 + ry * 9, a: car.angle });
    skids.push({ x: car.x - fx * 16 - rx * 9, y: car.y - fy * 16 - ry * 9, a: car.angle });
    if (skids.length > 260) skids.splice(0, skids.length - 260);
    if (Math.random() < 0.6) api.emitParticles(car.x - fx * 18, car.y - fy * 18, '#E2E8F0', 2);
  } else {
    comboT = Math.max(0, comboT - dt);
    if (comboT <= 0) combo = 1;
  }

  const g = gates[gateIdx % gates.length];
  if (api.dist(car.x, car.y, g.x, g.y) < g.r + 18) {
    gateIdx++;
    score += 65;
    api.playSound('pickup');
    if (gateIdx % gates.length === 0) lap++;
  }

  for (const r of rivals) {
    const t = TRACK_PTS[r.wp % TRACK_PTS.length];
    const ang = api.angleTo(r.x, r.y, t.x, t.y);
    r.angle = ang;
    r.x += Math.cos(ang) * r.speed * dt;
    r.y += Math.sin(ang) * r.speed * dt;
    if (api.dist(r.x, r.y, t.x, t.y) < 38) r.wp = (r.wp + 1) % TRACK_PTS.length;
    if (api.dist(car.x, car.y, r.x, r.y) < 34 && car.invuln <= 0) {
      car.hp--; car.invuln = 0.9; combo = 1; api.shake(6); api.playSound('hit');
    }
  }
  for (const d of drops) {
    if (!d.alive) continue;
    if (api.dist(car.x, car.y, d.x, d.y) < 34) {
      d.alive = false;
      if (d.kind === 'nitro') car.nitro = Math.min(100, car.nitro + 45);
      else score += 120;
      api.playSound('pickup');
    }
  }
  api.followCamera({ x: car.x - 22, y: car.y - 14, w: 44, h: 28 }, 1600, 960);
  const prog = Math.min(100, Math.round((score / targetScore) * 100));
  api.setHud({ score, hp: car.hp, progress: prog, label: 'Круг ' + lap + ' · Занос x' + combo + ' · Нитро ' + Math.round(car.nitro) + '%' });
  if (car.hp <= 0) return api.lose(score, 'Машина разбита на трассе!');
  if (score >= targetScore) return api.win(score + car.hp * 80, 'Король дрифта! Занос покорил трек!');
}
function draw(api, ctx) {
  api.beginWorld();
  api.drawTexture(W.floorTex || 'tex-grass', 0, 0, 1600, 960, 128);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK_PTS.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.closePath();
  ctx.strokeStyle = '#DC2626'; ctx.lineWidth = 128; ctx.stroke();
  ctx.strokeStyle = '#1E293B'; ctx.lineWidth = 114; ctx.stroke();
  ctx.setLineDash([22, 18]); ctx.strokeStyle = '#94A3B8'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
  for (const s of skids) {
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
    ctx.fillStyle = 'rgba(15,23,42,0.55)'; ctx.fillRect(-5, -2, 10, 4); ctx.restore();
  }
  const g = gates[gateIdx % gates.length];
  api.drawCircle(g.x, g.y, g.r, 'rgba(33,160,56,0.18)', '#4ADE80', 3);
  for (const d of drops) if (d.alive) api.drawModel(d.sprite, d.x - 14, d.y - 14, 28, 28);
  for (const r of rivals) api.drawSpriteCentered(r.sprite, r.x, r.y, 44, 26, r.angle);
  if (car.invuln <= 0 || Math.floor(api.time * 16) % 2 === 0) {
    api.drawSpriteCentered('car-green', car.x, car.y, 46, 26, car.angle);
  }
  api.endWorld();
  api.drawMinimap(640, 12, 148, 86, [], rivals, { x: car.x, y: car.y }, 1600, 960);
}
""".strip()

    if vm == "vertical_road":
        return """
let W = {}, lvl = null, p = null, rivals = [], items = [], roadScroll = 0, dist = 0, targetDist = 3600, spawnT = 0, score = 0;
function init(api) {
  W = api.world || {};
  lvl = (W.levels && W.levels[0]) || {};
  targetDist = Number(lvl.targetDist) || 3600;
  p = { x: 380, y: 376, w: 42, h: 68, speed: 260, hp: 5, maxHp: 5, nitro: 100, invuln: 0 };
  const ops = (lvl.opponents && lvl.opponents.length) ? lvl.opponents : [
    { sprite: 'car-red', x: 185, y: 80, speed: 215 },
    { sprite: 'car-blue', x: 315, y: 150, speed: 200 },
    { sprite: 'car-police', x: 445, y: 230, speed: 190 }
  ];
  rivals = ops.map(o => ({ sprite: o.sprite || 'car-red', x: Number(o.x) || 200, y: Number(o.y) || 100, w: 42, h: 68, speed: Number(o.speed) || 200 }));
  items = []; roadScroll = 0; dist = 0; spawnT = 0; score = 0;
}
function update(api, dt) {
  if (p.invuln > 0) p.invuln -= dt;
  const boost = (api.keys.Space || api.keys.Shift) && p.nitro > 5;
  const targetSpd = boost ? 380 : (api.keys.ArrowUp || api.keys.w) ? 305 : (api.keys.ArrowDown || api.keys.s) ? 180 : 255;
  p.speed += (targetSpd - p.speed) * 4 * dt;
  if (boost) p.nitro = Math.max(0, p.nitro - 28 * dt);
  else p.nitro = Math.min(100, p.nitro + 10 * dt);
  p.x = api.clamp(p.x + api.axisX() * 290 * dt, 150, 608);
  roadScroll += p.speed * dt;
  dist += p.speed * dt;
  spawnT += dt;
  if (spawnT >= 1.1) {
    spawnT = 0;
    const lanes = [185, 315, 445, 575];
    items.push({ x: lanes[api.randInt(0, 3)], y: -40, w: 28, h: 28, kind: Math.random() < 0.35 ? 'nitro' : 'coin', sprite: Math.random() < 0.35 ? 'nitro-boost' : 'hd-item-coin-gold' });
  }
  for (const r of rivals) {
    r.y += (p.speed - r.speed) * dt;
    if (r.y > 540) { r.y = -90; r.x = [185, 315, 445, 575][api.randInt(0, 3)]; score += 20; }
    if (r.y < -200) r.y = 510;
    if (api.hitBox(p, r, 4) && p.invuln <= 0) { p.hp--; p.invuln = 0.8; api.shake(7); api.playSound('hit'); }
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    it.y += p.speed * 0.85 * dt;
    if (api.hitBox(p, it)) {
      if (it.kind === 'nitro') p.nitro = Math.min(100, p.nitro + 35);
      else score += 35;
      api.playSound('pickup'); items.splice(i, 1); continue;
    }
    if (it.y > 520) items.splice(i, 1);
  }
  api.setHud({ score, hp: p.hp, progress: Math.min(100, Math.round((dist / targetDist) * 100)), label: 'Нитро ' + Math.round(p.nitro) + '%' });
  if (p.hp <= 0) return api.lose(score, 'Болид повреждён!');
  if (dist >= targetDist) return api.win(score + p.hp * 50, 'Финишная черта пройдена!');
}
function draw(api, ctx) {
  api.drawRoadScene({ bgTex: 'tex-grass', roadTex: 'tex-asphalt', scroll: roadScroll, lanes: 4, roadLeft: 140, roadWidth: 520, finishY: dist > targetDist - 520 ? (370 - (targetDist - dist)) : null });
  for (const it of items) api.drawModel(it.sprite, it.x, it.y, it.w, it.h);
  for (const r of rivals) { api.drawShadow(r.x + 21, r.y + 62, 18, 7); api.drawModel(r.sprite, r.x, r.y, r.w, r.h); }
  api.drawShadow(p.x + 21, p.y + 62, 18, 7);
  if (p.invuln <= 0 || Math.floor(api.time * 16) % 2 === 0) api.drawModel('car-green', p.x, p.y, p.w, p.h);
}
""".strip()

    if lvl0.get("path") and lvl0.get("pads"):
        return """
let W = {}, lvl = null, PATH = [], pads = [], enemies = [], bullets = [], gold = 120, baseHp = 10, wave = 1, spawnLeft = 0, spawnT = 0, score = 0;
function spawnWave(n) { wave = n; spawnLeft = 4 + n * 2; spawnT = 0.2; }
function init(api) {
  W = api.world || {};
  lvl = (W.levels && W.levels[0]) || {};
  PATH = (lvl.path && lvl.path.length) ? lvl.path : [{x:40,y:120},{x:280,y:120},{x:280,y:340},{x:560,y:340},{x:560,y:190},{x:720,y:190}];
  pads = (lvl.pads || []).map(pd => ({ x: pd.x, y: pd.y, cost: pd.cost || 40, level: 0, angle: 0, cd: 0 }));
  enemies = [{ x: PATH[0].x - 16, y: PATH[0].y - 16, w: 32, h: 32, pathIdx: 1, hp: 3, maxHp: 3, speed: 75, sprite: 'hd-enemy-robot-red' }];
  bullets = []; gold = 120; baseHp = 10; score = 0; spawnWave(1);
}
function update(api, dt) {
  if (api.mouse.clicked) {
    for (const pd of pads) {
      if (api.dist(api.mouse.x, api.mouse.y, pd.x, pd.y) < 30 && gold >= pd.cost && pd.level < 3) {
        gold -= pd.cost; pd.level++; pd.cost += 30; api.playSound('pickup'); break;
      }
    }
  }
  if (spawnLeft > 0) {
    spawnT -= dt;
    if (spawnT <= 0) {
      spawnLeft--; spawnT = 1.1;
      enemies.push({ x: PATH[0].x - 16, y: PATH[0].y - 16, w: 32, h: 32, pathIdx: 1, hp: 2 + wave, maxHp: 2 + wave, speed: 72 + wave * 12, sprite: wave > 1 ? 'hd-enemy-tank-red' : 'hd-enemy-robot-red' });
    }
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const en = enemies[i];
    const tgt = PATH[en.pathIdx] || PATH[PATH.length - 1];
    const mv = api.moveToward(en.x, en.y, tgt.x - 16, tgt.y - 16, en.speed, dt);
    en.x = mv.x; en.y = mv.y;
    if (mv.arrived) {
      en.pathIdx++;
      if (en.pathIdx >= PATH.length) { baseHp--; enemies.splice(i, 1); api.shake(6); api.playSound('hit'); continue; }
    }
  }
  for (const pd of pads) {
    if (pd.level <= 0) continue;
    if (pd.cd > 0) pd.cd -= dt;
    if (pd.cd <= 0 && enemies.length > 0) {
      let best = null, bestD = 220;
      for (const en of enemies) { const d = api.dist(pd.x, pd.y, en.x + 16, en.y + 16); if (d < bestD) { bestD = d; best = en; } }
      if (best) {
        pd.angle = api.angleTo(pd.x, pd.y, best.x + 16, best.y + 16);
        pd.cd = Math.max(0.25, 0.85 - pd.level * 0.18);
        bullets.push({ x: pd.x, y: pd.y, angle: pd.angle, speed: 460, damage: pd.level, r: 5 });
        api.playSound('shoot');
      }
    }
  }
  api.stepBullets(bullets, [], enemies, dt, (en, b, idx) => {
    api.emitParticles(en.x + 16, en.y + 16, '#FACC15', 6);
    if (en.hp <= 0) { enemies.splice(idx, 1); gold += 20; score += 40; api.playSound('pickup'); }
  });
  if (spawnLeft <= 0 && enemies.length === 0) {
    if (wave < 3) spawnWave(wave + 1);
    else return api.win(score + gold, 'Все волны отбиты!');
  }
  api.setHud({ score: gold, hp: baseHp, progress: Math.round((wave / 3) * 100), label: 'Волна ' + wave + '/3 · Золото ' + gold });
  if (baseHp <= 0) return api.lose(score, 'База разрушена!');
}
function draw(api, ctx) {
  api.drawTexture(W.floorTex || 'tex-grass', 0, 0, 800, 480, 96);
  api.drawTowerPath(PATH, 44, '#475569', '#1E293B');
  const last = PATH[PATH.length - 1];
  api.drawModel('hd-decor-castle', last.x - 32, last.y - 38, 68, 68);
  for (const pd of pads) {
    api.drawBuildPad(pd.x, pd.y, 46, pd.level > 0, gold >= pd.cost, pd.level, pd.cost);
    if (pd.level > 0) api.drawTurret(pd.x, pd.y, 44, pd.level, pd.angle);
  }
  for (const en of enemies) { api.drawModel(en.sprite, en.x, en.y, en.w, en.h); api.drawBar(en.x, en.y - 7, 32, 4, en.hp / en.maxHp, '#EF4444'); }
  for (const b of bullets) api.drawCircle(b.x, b.y, 4, '#38BDF8', '#FFFFFF', 1);
}
""".strip()

    if vm == "side_platformer":
        return """
let W = {}, lvlIdx = 0, lvl = null, walls = [], enemies = [], pickups = [], npcs = [], bullets = [];
let player = { x: 80, y: 120, w: 32, h: 36, vx: 0, vy: 0, grounded: false, hp: 6, maxHp: 6, cd: 0, invuln: 0, dir: 1 };
let exitEnt = { x: 700, y: 360, w: 38, h: 38, sprite: 'hd-obj-flag-green' }, score = 0;

function loadLevel(idx, api) {
  const levels = W.levels || [];
  lvlIdx = Math.max(0, Math.min(idx, Math.max(0, levels.length - 1)));
  lvl = levels[lvlIdx] || { grid: [], playerStart: { x: 80, y: 120 }, enemies: [], pickups: [], npcs: [] };
  const ts = W.tileSize || 40;
  walls = api.parseWallGrid(lvl.grid || [], ts, '#CBWX');
  const st = lvl.playerStart || { x: 80, y: 120 };
  player.x = Number(st.x) || 80; player.y = Number(st.y) || 120; player.vy = 0;
  enemies = (lvl.enemies || []).map(e => ({ ...e, w: 34, h: 34, hp: Number(e.hp) || 3, maxHp: Number(e.hp) || 3, speed: Number(e.speed) || 95, dir: -1, cd: 0.7 }));
  pickups = (lvl.pickups || []).map(p => ({ ...p, w: 26, h: 26 }));
  npcs = (lvl.npcs || []).map(n => ({ ...n, w: 34, h: 34, talked: false }));
  const ex = lvl.exit || { x: (W.worldWidth || 800) - 120, y: 200, sprite: 'hd-obj-flag-green' };
  exitEnt = { x: Number(ex.x) || 680, y: Number(ex.y) || 200, w: 38, h: 38, sprite: ex.sprite || 'hd-obj-flag-green' };
  bullets = [];
}
function init(api) {
  W = api.world || {}; score = 0;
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
  const ax = api.axisX();
  if (ax !== 0) player.dir = ax > 0 ? 1 : -1;
  player.vy = Math.min(720, player.vy + 1200 * dt);
  if ((api.keys.Space || api.keys.w || api.keys.ArrowUp) && player.grounded) {
    player.vy = -500; player.grounded = false; api.playSound('jump');
  }
  api.moveAndSlide(player, ax * (api.keys.Shift ? 280 : 210), player.vy, walls, dt);
  api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480);
  if ((api.mouse.clicked || api.mouse.down) && player.cd <= 0) {
    player.cd = 0.22;
    const ang = api.angleTo(player.x + 16, player.y + 18, api.mouse.worldX, api.mouse.worldY);
    bullets.push({ x: player.x + 16, y: player.y + 18, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520, damage: 1, r: 5 });
    api.playSound('shoot');
  }
  api.stepBullets(bullets, walls, enemies, dt, (en, b, idx) => {
    api.emitParticles(en.x + 17, en.y + 17, '#FACC15', 7);
    if (en.hp <= 0) { enemies.splice(idx, 1); score += 50; api.playSound('pickup'); }
  });
  for (const en of enemies) {
    en.vy = Math.min(600, (en.vy || 0) + 1100 * dt);
    const prevX = en.x;
    api.moveAndSlide(en, (en.dir || 1) * en.speed, en.vy, walls, dt);
    if (Math.abs(en.x - prevX) < 0.2) en.dir = -(en.dir || 1);
    if (api.hitBox(player, en, 4) && player.invuln <= 0) {
      player.hp--; player.invuln = 0.8; api.shake(6); api.playSound('hit');
    }
  }
  for (let i = pickups.length - 1; i >= 0; i--) {
    if (api.hitBox(player, pickups[i])) {
      const pk = pickups[i];
      if (pk.type === 'medkit') player.hp = Math.min(player.maxHp, player.hp + 2);
      else score += Number(pk.value) || 20;
      pickups.splice(i, 1); api.playSound('pickup'); continue;
    }
  }
  api.setHud({ score, hp: player.hp, progress: Math.min(100, Math.round(((lvlIdx + (enemies.length === 0 ? 0.8 : 0.3)) / Math.max(1, (W.levels || []).length)) * 100)), label: (lvl.name || 'Платформер') + ' · Враги: ' + enemies.length });
  if (player.hp <= 0) return api.lose(score, 'Попробуй ещё раз!');
  if (api.hitBox(player, exitEnt)) {
    if (lvlIdx + 1 < (W.levels || []).length) loadLevel(lvlIdx + 1, api);
    else return api.win(score + 100, 'Уровни пройдены!');
  }
}
function draw(api, ctx) {
  const sky = W.skyColors || ['#0EA5E9', '#BAE6FD'];
  api.drawSkyBackdrop(sky[0], sky[1]);
  api.beginWorld();
  api.drawTileMap(lvl.grid || [], W.tileSize || 40, W.legend || {}, false);
  api.drawModel(exitEnt.sprite, exitEnt.x, exitEnt.y, exitEnt.w, exitEnt.h);
  for (const pk of pickups) api.drawModel(pk.sprite || 'hd-item-coin-gold', pk.x, pk.y, pk.w, pk.h);
  for (const en of enemies) { api.drawModel(en.sprite || 'hd-enemy-robot-red', en.x, en.y, en.w, en.h); api.drawBar(en.x, en.y - 7, 34, 4, en.hp / en.maxHp, '#EF4444'); }
  if (player.invuln <= 0 || Math.floor(api.time * 16) % 2 === 0) api.drawModel(W.playerSprite || 'hd-hero-blue', player.x, player.y, player.w, player.h);
  for (const b of bullets) api.drawCircle(b.x, b.y, 4.5, '#38BDF8', '#FFFFFF', 1);
  api.endWorld();
  api.drawMinimap(630, 12, 156, 86, walls, enemies, player, W.worldWidth || 800, W.worldHeight || 480);
  api.drawCrosshair(api.mouse.x, api.mouse.y, '#4ADE80', 7);
}
""".strip()

    return """
let W = {}, lvlIdx = 0, lvl = null, walls = [], enemies = [], pickups = [], npcs = [], zones = [];
let bullets = [], enemyBullets = [], score = 0, exitEnt = { x: 700, y: 360, w: 38, h: 38, sprite: 'hd-obj-flag-green' };
let player = { x: 80, y: 120, w: 32, h: 32, hp: 6, maxHp: 6, cd: 0, invuln: 0, ammo: 18, maxAmmo: 18, reloadT: 0 };
let captured = 0, activeBoss = null;

function loadLevel(idx, api) {
  const levels = W.levels || [];
  lvlIdx = Math.max(0, Math.min(idx, Math.max(0, levels.length - 1)));
  lvl = levels[lvlIdx] || { grid: [], playerStart: { x: 80, y: 120 }, enemies: [], pickups: [], npcs: [], zones: [] };
  const ts = W.tileSize || 40;
  walls = api.parseWallGrid(lvl.grid || [], ts, '#CBWX');
  const st = lvl.playerStart || { x: 80, y: 120 };
  player.x = Number(st.x) || 80; player.y = Number(st.y) || 120;
  player.ammo = player.maxAmmo; player.reloadT = 0;
  if (idx > 0) player.hp = Math.min(player.maxHp, player.hp + 2);
  enemies = (lvl.enemies || []).map((e, i) => ({ ...e, id: e.id || i + 1, w: 34, h: 34, hp: Number(e.hp) || 3, maxHp: Number(e.hp) || 3, speed: Number(e.speed) || 110, cd: 0.7 + i * 0.2 }));
  pickups = (lvl.pickups || []).map(p => ({ ...p, w: 26, h: 26 }));
  npcs = (lvl.npcs || []).map(n => ({ ...n, w: 34, h: 34, talked: false }));
  zones = (lvl.zones || []).map(z => ({ ...z, done: false, prog: 0 }));
  captured = 0;
  const ex = lvl.exit || { x: (W.worldWidth || 800) - 120, y: 200, sprite: 'hd-obj-flag-green' };
  exitEnt = { x: Number(ex.x) || 680, y: Number(ex.y) || 200, w: 38, h: 38, sprite: ex.sprite || 'hd-obj-flag-green' };
  activeBoss = lvl.boss ? { ...lvl.boss, w: 54, h: 54, hp: Number(lvl.boss.hp) || 18, maxHp: Number(lvl.boss.hp) || 18, cd: 1.0 } : null;
  bullets = []; enemyBullets = [];
}

function init(api) {
  W = api.world || {};
  score = 0;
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
  if (player.reloadT > 0) { player.reloadT -= dt; if (player.reloadT <= 0) player.ammo = player.maxAmmo; }
  else if (api.keys.r && player.ammo < player.maxAmmo) player.reloadT = 0.85;

  const spd = api.keys.Shift ? 300 : 205;
  api.moveAndSlide(player, api.axisX() * spd, api.axisY() * spd, walls, dt);
  api.followCamera(player, W.worldWidth || 800, W.worldHeight || 480);

  if ((api.mouse.clicked || api.mouse.down || api.keys.Space) && (player.cd || 0) <= 0 && player.reloadT <= 0) {
    player.cd = 0.17;
    player.ammo--;
    const ang = api.angleTo(player.x + 16, player.y + 16, api.mouse.worldX, api.mouse.worldY);
    bullets.push({ x: player.x + 16, y: player.y + 16, vx: Math.cos(ang) * 540, vy: Math.sin(ang) * 540, damage: 1, r: 5 });
    api.playSound('shoot');
    if (player.ammo <= 0) player.reloadT = 0.85;
  }
  api.stepBullets(bullets, walls, enemies, dt, (en, b, idx) => {
    api.emitParticles(en.x + 17, en.y + 17, '#FACC15', 7);
    api.spawnFloatingText('-1', en.x + 17, en.y, '#FACC15');
    if (en.hp <= 0) { enemies.splice(idx, 1); score += 50; api.playSound('pickup'); api.emitParticles(en.x + 17, en.y + 17, '#F97316', 12); }
    else api.playSound('hit');
  });
  if (activeBoss) {
    api.stepBullets(bullets, walls, [activeBoss], dt, () => {
      api.emitParticles(activeBoss.x + 27, activeBoss.y + 27, '#F97316', 9);
      if (activeBoss.hp <= 0) { score += 250; activeBoss = null; api.playSound('win'); }
    });
  }
  api.stepBullets(enemyBullets, walls, [player], dt, () => {
    if (player.invuln <= 0) { player.hp -= 1; player.invuln = 0.7; api.shake(6); api.playSound('hit'); }
  });

  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (api.stepBotAI(en, player, walls, dt, { speed: en.speed, vision: 390, stopDist: 120, fireRate: 1.25 })) {
      enemyBullets.push({ x: en.x + 17, y: en.y + 17, vx: Math.cos(en.angle) * 285, vy: Math.sin(en.angle) * 285, damage: 1, r: 5 });
    }
  }
  if (activeBoss && api.stepBotAI(activeBoss, player, walls, dt, { speed: activeBoss.speed || 95, vision: 460, stopDist: 150, fireRate: 0.95 })) {
    enemyBullets.push({ x: activeBoss.x + 27, y: activeBoss.y + 27, vx: Math.cos(activeBoss.angle) * 320, vy: Math.sin(activeBoss.angle) * 320, damage: 1, r: 6 });
  }

  for (let i = pickups.length - 1; i >= 0; i--) {
    if (api.hitBox(player, pickups[i])) {
      const pk = pickups[i];
      if (pk.type === 'medkit' || pk.type === 'heal') player.hp = Math.min(player.maxHp, player.hp + 2);
      else score += Number(pk.value) || 20;
      pickups.splice(i, 1); api.playSound('pickup'); continue;
    }
  }
  for (const z of zones) {
    if (!z.done && api.dist(player.x + 16, player.y + 16, z.x, z.y) < (z.r || 68)) {
      z.prog += dt * 60;
      if (z.prog >= 100) { z.done = true; captured++; score += 80; api.playSound('pickup'); api.spawnFloatingText(z.name + ' OK!', z.x, z.y - 16, '#4ADE80'); }
    }
  }
  for (const n of npcs) {
    if (api.dist(player.x + 16, player.y + 16, n.x + 17, n.y + 17) < 62 && (api.keys.e || api.keys.E || !n.talked)) {
      n.talked = true;
      if (n.dialogueId && W.dialogues && W.dialogues[n.dialogueId]) api.startDialogue(n.dialogueId);
    }
  }
  const doneTargets = enemies.length === 0 && !activeBoss && (!zones.length || captured >= zones.length);
  const totalLvls = Math.max(1, (W.levels || []).length);
  api.setHud({
    score,
    hp: player.hp,
    progress: Math.min(100, Math.round(((lvlIdx + (doneTargets ? 0.9 : 0.35)) / totalLvls) * 100)),
    label: (lvl.name || W.title || 'Миссия') + ' (' + (lvlIdx + 1) + '/' + totalLvls + ') · Патроны ' + player.ammo + '/' + player.maxAmmo
  });
  if (player.hp <= 0) return api.lose(score, 'Попробуй ещё раз!');
  if (doneTargets && (api.hitBox(player, exitEnt) || !lvl.exit)) {
    if (lvlIdx + 1 < totalLvls) {
      loadLevel(lvlIdx + 1, api);
      api.spawnFloatingText('УРОВЕНЬ ' + (lvlIdx + 1), player.x, player.y - 20, '#4ADE80');
    } else return api.win(score + 100 + player.hp * 25, 'Отличное прохождение!');
  }
}

function draw(api, ctx) {
  api.beginWorld();
  api.drawTileMap(lvl.grid || [], W.tileSize || 40, W.legend || {}, W.floorTex || 'tex-grass');
  const doneTargets = enemies.length === 0 && !activeBoss && (!zones.length || captured >= zones.length);
  for (const z of zones) {
    api.drawModel(z.sprite || 'hd-obj-flag-red', z.x - 18, z.y - 18, 36, 36);
    if (!z.done && z.prog > 0) api.drawRing(z.x, z.y, 26, z.prog / 100, '#4ADE80', 3);
    api.drawBadge(z.done ? 'OK' : z.name, z.x, z.y - 24, z.done ? '#15803D' : '#991B1B', '#FFFFFF');
  }
  api.drawModel(exitEnt.sprite, exitEnt.x, exitEnt.y, exitEnt.w, exitEnt.h);
  api.drawBadge(doneTargets ? 'ВЫХОД!' : 'ЦЕЛИ', exitEnt.x + 19, exitEnt.y - 12, doneTargets ? '#15803D' : '#334155', '#FFFFFF');
  for (const pk of pickups) api.drawModel(pk.sprite || 'hd-item-coin-gold', pk.x, pk.y, pk.w, pk.h);
  for (const n of npcs) { api.drawModel(n.sprite || 'hd-hero-blue', n.x, n.y, n.w, n.h); api.drawBadge('E: ' + n.name, n.x + 17, n.y - 12, '#1E293B', '#86EFAC'); }
  for (const en of enemies) {
    api.drawShadow(en.x + 17, en.y + 30, 14);
    api.drawModel(en.sprite || 'hd-enemy-robot-red', en.x, en.y, en.w, en.h, en.angle);
    api.drawBar(en.x, en.y - 8, 34, 4, en.hp / en.maxHp, '#EF4444');
  }
  if (activeBoss) {
    api.drawShadow(activeBoss.x + 27, activeBoss.y + 48, 22);
    api.drawModel(activeBoss.sprite || 'boss-mech', activeBoss.x, activeBoss.y, activeBoss.w, activeBoss.h, activeBoss.angle);
    api.drawBar(activeBoss.x, activeBoss.y - 10, 54, 6, activeBoss.hp / activeBoss.maxHp, '#F59E0B');
  }
  api.drawShadow(player.x + 16, player.y + 30, 14);
  if (player.invuln <= 0 || Math.floor(api.time * 16) % 2 === 0) api.drawModel(W.playerSprite || 'hd-hero-topsoldier', player.x, player.y, player.w, player.h, api.angleTo(player.x + 16, player.y + 16, api.mouse.worldX, api.mouse.worldY));
  if (player.reloadT > 0) api.drawRing(player.x + 16, player.y + 16, 22, 1 - player.reloadT / 0.85, '#FACC15', 3);
  for (const b of bullets) api.drawNeonGlowLine(b.x, b.y, b.x - b.vx * 0.028, b.y - b.vy * 0.028, '#4ADE80', 3);
  for (const b of enemyBullets) api.drawCircle(b.x, b.y, 4.5, '#FB7185', '#FFFFFF', 1);
  api.endWorld();
  api.drawMinimap(630, 12, 156, 94, walls, enemies, player, W.worldWidth || 800, W.worldHeight || 480);
  api.drawCrosshair(api.mouse.x, api.mouse.y, '#4ADE80', 7);
}
""".strip()


_ARCHITECT_3D_PROMPT = """Ты — ведущий 3D геймдизайнер платформы Сбер Игры (движок Three.js Sber3D Engine).
Твоя задача — спроектировать насыщенную, сбалансированную и проходимую 3D-игру в формате ОДНОГО JSON-объекта (без JS-кода и пояснений).

ЖАНРЫ `world3d.genre`:
- "obby3d": 3D-паркур/обби с 7-12 платформами (`kind`: "solid"|"moving"|"bounce"|"checkpoint"|"goal"), пилами/шипами, монетами и финишем!
- "racing3d": 3D-гонки по трассе (`targetDistance` ~ 260-400, машины соперников `enemies`, конусы/барьеры `obstacles`, монеты и нитро `collectibles`).
- "shooter3d": 3D-шутер/лазертаг на арене (от 3-го или 1-го лица `cameraMode`: "third_person"|"first_person", стены/ящики/деревья `obstacles`, враги `enemies` + финальный `boss: true`, аптечки/монеты).
- "runner3d": 3D-раннер по 3 полосам (`x` в {-3, 0, 3}, препятствия вдоль `-z`, монеты/звёзды).
- "craft3d": 3D-воксельная песочница (блоки `tex-vx-*` в `obstacles`, деревья, кристаллы, зомби/скелеты).
- "space3d": 3D-космолёт (космолёт `m3d-space-racer`, метеориты и кольца ускорения `obstacles`, пришельцы + крейсер-босс `enemies`).

ФОРМАТ ОТВЕТА — ТОЛЬКО ОДИН ```json БЛОК:
{
  "schema": 1,
  "template": "game3d",
  "title": "Выразительное название 2-5 слов",
  "theme": "space" | "forest" | "castle" | "winter" | "robots",
  "world3d": {
    "genre": "obby3d",
    "subtitle": "Короткое описание цели и механики на русском",
    "controlsHint": "WASD — движение, Пробел — прыжок/действие, мышь — обзор/огонь, V — 1P/3P",
    "cameraMode": "third_person",
    "skyPreset": "day" | "sunset" | "night" | "space" | "cyber" | "winter" | "lava",
    "groundTexture": "tex-...",
    "wallTexture": "tex-...",
    "heroModel": "m3d-...",
    "enemyModel": "m3d-...",
    "bossModel": "m3d-...",
    "collectibleModel": "m3d-...",
    "goalModel": "m3d-...",
    "propModels": ["m3d-..."],
    "physics": {"gravity": 24, "jumpForce": 10.8, "moveSpeed": 9.0, "playerHp": 5},
    "goalType": "reach_goal" | "collect_all" | "defeat_all" | "finish_race" | "mine_target",
    "targetScore": 250,
    "targetDistance": 260,
    "platforms": [...],
    "collectibles": [...],
    "enemies": [...],
    "obstacles": [...],
    "dialogues": [{"trigger": "start", "speaker": "Гид 3D", "text": "..."}]
  },
  "achievements": [
    {"id": "ach_3d_start", "title": "Вход в 3D-мир", "description": "Успешный старт в 3D-игре", "rewardCoins": 15},
    {"id": "ach_3d_win", "title": "Чемпион 3D", "description": "Победа в 3D-испытании", "rewardCoins": 25}
  ]
}

ПРАВИЛА:
- Выбирай ID 3D-моделей (`m3d-*`) и текстур (`tex-*`) ТОЛЬКО из предложенного списка!
- Для `obby3d` платформы выстраивай по `-z` с шагом 5..7 и подъёмом `y` 0..2.5, обязательно добавь `checkpoint` и `goal`.
- Никогда не отказывайся от идеи: адаптируй любую тему в безопасную яркую 3D-игру."""


_3D_GDD_PLANNER_PROMPT = """Ты — ведущий 3D-геймдизайнер платформы Сбер Игры (Three.js Sber3D Engine).
Твоя задача (Шаг 1 из 4) — спроектировать глубокий дизайн-документ 3D-игры, который ТОЧНО передаёт идею пользователя, а не скатывается в унылый прямой коридор!
Верни ТОЛЬКО один ```json блок:
{
  "title": "Выразительное 3D-название 2-5 слов",
  "genre": "obby3d|racing3d|shooter3d|runner3d|craft3d|space3d",
  "skyPreset": "day|sunset|night|space|cyber|winter|lava",
  "coreLoop": "Главная уникальная механика (напр. 3D-дрифт боком с ручником, трасса из поворотов, клиппинг-зоны, комбо, босс и т.д.)",
  "mapDescription": "Подробное описание 3D-карты/трассы: сектора, повороты, препятствия, бонусы и финал",
  "uiDescription": "Что отображается на HUD и радаре: очки/дрифт, скорость/HP, комбо, прогресс, миникарта",
  "controlsHint": "WASD / Стрелки — движение/газ, Space — ручник/прыжок/огонь, Shift — нитро/ускорение, мышь — обзор",
  "assetsSelected": ["m3d-...", "tex-..."]
}"""


_CUSTOM_3D_JS_SDK_PROMPT = """Ты — senior 3D Three.js разработчик платформы Сбер Игры (Sber3D JS Runtime).
Твоя задача — написать ПОЛНУЮ, уникальную, детализированную 3D-игру на Three.js (`code3d`), которая 100% воплощает идею игрока (НИКАКИХ однотипных прямых тоннелей, если игрок просил дрифт с поворотами, арену, квест, паркур или особую механику!).

Верни ответ СТРОГО в двух блоках:
Блок 1 — ```json (метаданные игры):
```json
{
  "title": "Яркое 3D-название",
  "subtitle": "Короткий слоган 3D-игры",
  "controlsHint": "Чёткое описание всех клавиш управления",
  "mapDescription": "Подробное описание 3D-карты: зоны, повороты, преграды, точки интереса и путь к победе",
  "uiDescription": "Описание интерфейса HUD: очки, HP/топливо, прогресс, комбо и миникарта",
  "theme": "robots"
}
```

Блок 2 — ```js (полный рабочий Three.js код 180–420 строк, строго без заглушек):
```js
let playerGrp, trackObj, state;
function init(api) {
  ...
}
function update(api, dt) {
  ...
}
```

API SBER3D RUNTIME (`api` передаётся в `init(api)` и `update(api, dt)`):
- `api.THREE`, `api.scene`, `api.camera` (Three.js уже создан с освещением и небом!)
- Ввод: `api.axisX()` (-1..1), `api.axisY()` (-1..1), `api.pressed('Space')`, `api.pressed('Shift')`, `api.keys`, `api.mouse` (`down, leftDown, rightDown, clicked, rightClicked, x, y, dx, dy`).
- Готовый контроллер 3D-персонажа от 3-го лица (экшен, ведьмак, RPG, приключение, паркур):
  * `api.movePlayer3D(player, { speed: 10, sprintMult: 1.45, jumpForce: 11, gravity: 26, groundY: 0, bounds: 130, camYaw }, dt)` — надёжно двигает `player` по плоскости `XZ` относительно `camYaw` (или `0`), обрабатывает спринт `Shift`, прыжок `Space`, гравитацию, разворот в сторону бега и анимации `run/idle/jump`! Всегда возвращай `player` на землю, НИКОГДА не используй `translateOnAxis` или `new THREE.Vector3(sin, cos, 0)`!
- Ассеты и постройка мира:
  * `api.loadModel(modelId, size=2.2, fallbackColor=0x21a038, defaultAnim='idle')` -> возвращает `THREE.Group` с 3D `.glb` моделью (сразу добавлен в `scene`, ориентирована строго вперёд по +Z)!
  * `api.attachMelee(charObj, weaponModelId='m3d-q-medieval-weapons-claymore', { hand: 'right'|'left', scale: 1.5 })` -> прикрепляет меч, топор, копьё или щит прямо в руку 3D-персонажа!
  * `api.swingMelee(charObj, { duration: 0.26, arcColor: 0x38bdf8, radius: 3.4 })` -> запускает анимацию удара мечом (`attack-melee-right`), проворачивает клинок в руке и рисует светящуюся 3D-дугу рассечения с искрами!
  * `api.blockMelee(charObj, active, shieldColor=0xfacc15)` -> включает защитный блок щитом/Квеном с 3D-куполом!
  * `api.playAnim(modelObj, 'idle'|'walk'|'run'|'jump'|'attack'|'block'|'hit'|'die'|'dance')` и `api.listAnims(modelObj)` -> запускают встроенные скелетные анимации у 3D-персонажей, рыцарей, орков, скелетов, динозавров и мехов!
  * `api.loadTexture(texId, repeatX=1, repeatY=1)` -> возвращает `THREE.Texture`.
  * `api.setSky('day'|'sunset'|'night'|'space'|'cyber'|'winter'|'lava')`
  * `api.createGround(size=280, texId='tex-grass', color=0xffffff)` -> добавляет пол/землю.
  * `api.createBox(w, h, d, x, y, z, colorOrTex)` / `api.createCylinder(rt, rb, h, x, y, z, color)` / `api.createSphere(r, x, y, z, color)` -> сразу добавляют меш в `scene`!
  * `api.createTrackMesh(points, width=12, texId='tex-asphalt', closed=true)` -> строит настоящий изогнутый 3D-трек с красно-белыми поребриками по `[{x, z}, ...]`! Возвращает `{ curve, samples, length, samplePoint(t), sampleTangent(t), closestPoint(x, z) }` (где `closestPoint` даёт `{ t, dist, onTrack, point }`).
- Камера, частицы и эффекты:
  * `api.followCamera(targetObj, { dist: 11, height: 4.8, lookAhead: 5, stiffness: 0.14, yawOffset: 0, yaw })` — плавная 3D-камера от 3-го лица (вызывай КАЖДЫЙ КАДР в `update(api, dt)`! Возвращает `api.camera`. Если задан `yaw`, вращает камеру вокруг цели по `yaw`, который можно крутить от `api.mouse.dx` и `Q/E`!).
  * `api.spawnSkidMark(x, z, rotY, width=0.35, length=1.1)` — чёрные следы шин на асфальте при заносе!
  * `api.spawnParticles(x, y, z, colorHex, count)` или `(vec3, colorHex, count)` — 3D-дым / искры / магия!
  * `api.drawMinimap(px, pz, [{x, z, color, r}], range=140)` — живая 3D миникарта-радар в углу!
- HUD, диалоги, звук, финал:
  * `api.setHud({ score, hp, progress, label })` (вызывай каждый кадр, progress 0..100).
  * `api.showDialogue('Имя', 'Текст')`, `api.playSound('coin'|'jump'|'hit'|'shoot'|'win'|'lose'|'boost')`, `api.unlockAchievement('ach_id')`.
  * ОБЯЗАТЕЛЬНО вызывай И `api.win('Сообщение', finalScore)`, И `api.lose('Сообщение', finalScore)`.

КРИТИЧЕСКИ ВАЖНЫЕ ПРАВИЛА ДЛЯ 3D-УПРАВЛЕНИЯ (ЧТОБЫ НЕ ЗАВИСАЛО):
- Земля в Three.js — горизонтальная плоскость **XZ**, вверх — **+Y**! Не ставь `cos(angle)` в `Y` и не вызывай `translateOnAxis` или `camera.getWorldDirection()` без `new THREE.Vector3()`!
- Для 3D-экшена от 3-го лица (Ведьмак, рыцарь, RPG, битва):
  * В `update(api, dt)` крути `camYaw -= api.mouse.dx * 0.005` (или `Q/E`), вызывай `api.movePlayer3D(player, { speed: 10, sprintMult: 1.5, jumpForce: 11, bounds: 130, camYaw }, dt)` и `api.followCamera(player, { dist: 10.5, height: 5.2, yaw: camYaw })`!
  * Боёвку/знаки вешай И на мышь (`api.mouse.leftDown || api.mouse.clicked` — удар мечом, `api.mouse.rightDown || api.mouse.rightClicked` — знак/магия), И на клавиши (`J`/`F` — удар, `E` — знак Аард/Квен) для удобства на тачпаде!
- ВАЖНО ДЛЯ 3D ДРИФТА / ГОНОК (ЕСЛИ ПРОСЯТ ДРИФТ ИЛИ ТРАССУ):
- Строй замкнутую изогнутую трассу `api.createTrackMesh([{x:0,z:0},{x:48,z:-18},{x:72,z:-68},{x:44,z:-118},{x:-12,z:-130},{x:-60,z:-92},{x:-52,z:-36}], 13, 'tex-asphalt', true)` + здания/деревья вокруг + арки чекпоинтов + соперников на треке!
- Физика дрифта: храни `angle, vx, vz, nitro, driftScore, combo`:
  * Вектор вперёд `fx = Math.sin(angle), fz = Math.cos(angle)`, вправо `rx = fz, rz = -fx`.
  * Продольный газ (`axisY()`), поворот (`angle -= api.axisX() * turnRate * dt`), ручник (`api.pressed('Space')`) уменьшает боковое сцепление (`latGrip = handbrake ? 1.6 : 5.2`) -> реальный занос боком!
  * Вычисляй боковое скольжение `latVel = vx * rx + vz * rz`: при `Math.abs(latVel) > 4.5` копи очки дрифта, повышай `combo`, ставь `api.spawnSkidMark(...)` и дым `api.spawnParticles(...)`!

- КРИТИЧЕСКИ ВАЖНО — ВЫБОР ОРУЖИЯ ПО ЭПОХЕ:
  * Для Ведьмака, рыцарей, фэнтези, средневековья, самураев, ближнего боя ЗАПРЕЩЕНО использовать автоматы, пулемёты, пистолеты (`m3d-gun-*`) и `api.attachWeapon`! Всегда бери мечи/клейморы/топоры/щиты из списка `weapon` и крепи через `api.attachMelee` + `api.swingMelee` + `api.blockMelee`!
  * `api.attachWeapon('m3d-gun-rifle', 0.75)` применяй ТОЛЬКО для современных или sci-fi шутеров (CS2, Dust 2, лазертаг)!
- ВАЖНО ДЛЯ FPS / ШУТЕРОВ ОТ 1-ГО ЛИЦА (CS2 / Dust 2 / Лазертаг):
  * Используй `api.attachWeapon('m3d-gun-rifle', 0.75)` (прикрепит 3D-оружие к камере и включит прицел!) + `camera.rotation.order = 'YXZ';`.
  * Управление: WASD относительно `yaw` (`fwd = (-Math.sin(yaw), -Math.cos(yaw))`, `right = (Math.cos(yaw), -Math.sin(yaw))`), поворот прицела от `api.mouse.dx` (когда `mouse.down` или движется мышь) И от `ArrowLeft/ArrowRight`/`Q/E`, стрельба по клику `mouse.down` или `Space`!
  * Карту строй с укрытиями из `m3d-crate-heavy`, `m3d-ind-warehouse`, `m3d-ind-tank`, врагами `m3d-hero-soldier` с патрулём/стрельбой, ящиками патронов `m3d-ammo-box` и `api.drawMinimap(...)`!

ЗАПРЕЩЕНО: `fetch`, `window.`, `document.`, `localStorage`, `eval`, `Function`, `forEach` + `splice`, внешние URL, вызов `init(api);` на верхнем уровне! Объявляй все переменные через `let`/`const` и инициализируй числовые свойства (`vy = 0`, `hp = 100`) явно без `undefined`!"""


def _extract_3d_code_response(raw: str, idea: str) -> tuple[dict[str, Any], str]:
    normalized = re.sub(
        r"```(?:json|js|javascript)\s*\n+\s*(```(?:json|js|javascript))",
        r"\1",
        raw,
        flags=re.I,
    )
    js_blocks = re.findall(r"```(?:js|javascript)\s*\n([\s\S]*?)(?:```|$)", normalized, re.I)
    code = max(js_blocks, key=len).strip() if js_blocks else ""
    try:
        meta = _extract_json_block(normalized)
    except Exception:
        meta = {"title": idea[:40]}
    if code:
        cleaned_lines: list[str] = []
        for idx_line, line in enumerate(code.splitlines()):
            m_const = re.match(r"^const\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=", line)
            if m_const:
                ident = m_const.group(1)
                rest = "\n".join(code.splitlines()[idx_line + 1 :])
                if re.search(rf"\b{re.escape(ident)}\s*(?:=(?!=)|\+=|-=|\*=|/=|\+\+|--)", rest):
                    line = re.sub(r"^const\b", "let", line, count=1)
            cleaned_lines.append(line)
        code = "\n".join(cleaned_lines)
        code = re.sub(r"https?://\S+", "", code)
        code = re.sub(r"\n\s*init\s*\(\s*api\s*\)\s*;?\s*$", "", code).strip()
    return (meta if isinstance(meta, dict) else {}), code


def _verify_3d_js_in_node(code3d: str, idea: str = "") -> tuple[bool, str]:
    """Проверяет синтаксис, безопасность и симулирует 35 кадров 3D-скрипта Sber3D в Node.js."""
    _ = idea
    stripped = (code3d or "").strip()
    if len(stripped) < 80:
        return False, "3D-скрипт слишком короткий"
    low = stripped.lower()
    for tok in (
        "fetch(",
        "xmlhttprequest",
        "websocket",
        "window.",
        "document.",
        "localstorage",
        "sessionstorage",
        "eval(",
        "new function",
        "<script",
        "http://",
        "https://",
        "import(",
    ):
        if tok in low:
            return False, f"В 3D-скрипте запрещена конструкция: {tok}"
    if _has_splice_in_foreach(stripped):
        return False, "Нельзя вызывать .splice() внутри .forEach() — используй обратный цикл for"
    if not re.search(r"\bfunction\s+(?:init|setup)\b", stripped) or not re.search(r"\bfunction\s+update\b", stripped):
        return False, "В 3D-скрипте должны быть функции function init(api) и function update(api, dt)"
    non_empty = [ln for ln in stripped.splitlines() if ln.strip() and not ln.strip().startswith("//")]
    if len(non_empty) < 55:
        return False, f"3D-код слишком короткий ({len(non_empty)} строк, нужно минимум 55 строк)"
    if not re.search(r"\bapi\.win\s*\(", stripped) or not re.search(r"\bapi\.lose\s*\(", stripped):
        return False, "В 3D-скрипте должны быть оба исхода: api.win(...) и api.lose(...)"
    if "api.setHud" not in stripped:
        return False, "3D-скрипт должен обновлять интерфейс через api.setHud(...)"

    node_bin = shutil.which("node")
    if not node_bin:
        return True, "node not installed"

    harness3d = r"""
const code = Buffer.from(process.env.SBER3D_B64 || '', 'base64').toString('utf8');
let hudCalls = 0, hudNan = 0, sceneAdds = 0, nanSeen = 0;
class Vec3 {
  constructor(x=0, y=0, z=0) { this.x = Number(x)||0; this.y = Number(y)||0; this.z = Number(z)||0; }
  set(x,y,z) { this.x=Number(x)||0; this.y=Number(y)||0; this.z=Number(z)||0; return this; }
  copy(v) { if (v) { this.x=v.x; this.y=v.y; this.z=v.z; } return this; }
  clone() { return new Vec3(this.x, this.y, this.z); }
  add(v) { this.x+=v.x; this.y+=v.y; this.z+=v.z; return this; }
  sub(v) { this.x-=v.x; this.y-=v.y; this.z-=v.z; return this; }
  addScaledVector(v, s) { this.x+=v.x*s; this.y+=v.y*s; this.z+=v.z*s; return this; }
  multiplyScalar(s) { this.x*=s; this.y*=s; this.z*=s; return this; }
  normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x/=l; this.y/=l; this.z/=l; return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  lerp(v, a) { this.x += (v.x - this.x)*a; this.y += (v.y - this.y)*a; this.z += (v.z - this.z)*a; return this; }
}
const trackedObjs = [];
class Obj3D {
  constructor() { this.position = new Vec3(); this.rotation = { x:0, y:0, z:0 }; this.scale = { x:1, y:1, z:1, setScalar(s){ this.x=s; this.y=s; this.z=s; } }; this.children = []; this.visible = true; this.userData = {}; }
  add(...xs) { this.children.push(...xs); sceneAdds += xs.length; trackedObjs.push(...xs); return this; }
  remove(x) { const i = this.children.indexOf(x); if (i>=0) this.children.splice(i,1); }
  lookAt() {}
  translateOnAxis(axis, d) { if (axis) { this.position.x += axis.x * d; this.position.y += axis.y * d; this.position.z += axis.z * d; } }
  traverse(fn) { fn(this); this.children.forEach(c => c.traverse && c.traverse(fn)); }
}
class MeshStub extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }
const mkGeo = () => ({ setAttribute() {}, setIndex() {}, computeVertexNormals() {}, dispose() {} });
const mkMat = () => ({ color: { setHex() {} }, dispose() {} });
const THREE = {
  Vector3: Vec3, Group: Obj3D, Object3D: Obj3D, Scene: Obj3D,
  PerspectiveCamera: class extends Obj3D {
    constructor() { super(); this.fov=62; }
    updateProjectionMatrix() {}
    getWorldDirection(target) {
      if (!target || typeof target.set !== 'function') throw new TypeError('getWorldDirection requires a Vector3 target');
      return target.set(-Math.sin(this.rotation.y || 0), 0, -Math.cos(this.rotation.y || 0)).normalize();
    }
  },
  Mesh: MeshStub, Points: MeshStub,
  BoxGeometry: class { constructor() { return mkGeo(); } },
  PlaneGeometry: class { constructor() { return mkGeo(); } },
  CylinderGeometry: class { constructor() { return mkGeo(); } },
  SphereGeometry: class { constructor() { return mkGeo(); } },
  TorusGeometry: class { constructor() { return mkGeo(); } },
  ConeGeometry: class { constructor() { return mkGeo(); } },
  BufferGeometry: class { constructor() { return mkGeo(); } },
  MeshStandardMaterial: class { constructor() { return mkMat(); } },
  MeshBasicMaterial: class { constructor() { return mkMat(); } },
  PointsMaterial: class { constructor() { return mkMat(); } },
  Color: class { constructor() {} },
  MathUtils: { lerp: (a,b,t) => a + (b-a)*t, clamp: (v,a,b) => Math.max(a, Math.min(b, v)) },
  CatmullRomCurve3: class {
    constructor(pts) { this.pts = pts && pts.length ? pts : [new Vec3(0,0,0), new Vec3(20,0,-20)]; }
    getLength() { return 240; }
    getSpacedPoints(n=60) {
      const out = [];
      for (let i=0;i<n;i++) { const p = this.pts[Math.floor((i/n)*this.pts.length)]; out.push(new Vec3(p.x, p.y, p.z)); }
      return out;
    }
    getPointAt(t) { const p = this.pts[Math.floor(((t%1)+1)%1 * this.pts.length) % this.pts.length]; return new Vec3(p.x, p.y, p.z); }
    getTangentAt() { return new Vec3(0, 0, -1); }
  },
  Box3: class { setFromObject() { return this; } getSize(v) { v.set(1,1,1); return v; } getCenter(v) { v.set(0,0,0); return v; } },
  DoubleSide: 2,
};
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
const keysObj = {};
const checkPos = (o) => { if (o && o.position && (!Number.isFinite(o.position.x) || !Number.isFinite(o.position.y) || !Number.isFinite(o.position.z))) nanSeen++; };
const api = {
  THREE, scene, camera, renderer: { domElement: {} }, elapsed: 0,
  keys: keysObj, mouse: { down: false, leftDown: false, rightDown: false, clicked: false, rightClicked: false, x: 400, y: 240, dx: 0, dy: 0 },
  pressed: (k) => {
    const low = String(k || '').toLowerCase();
    if (low === 'shift') return Boolean(keysObj.shift || keysObj.Shift || keysObj.ShiftLeft);
    if (low === 'space' || low === ' ') return Boolean(keysObj[' '] || keysObj.space || keysObj.Space);
    return Boolean(keysObj[k] || keysObj[low]);
  },
  axisX: () => (keysObj.d || keysObj.KeyD || keysObj.arrowright ? 1 : 0) - (keysObj.a || keysObj.KeyA || keysObj.arrowleft ? 1 : 0),
  axisY: () => (keysObj.w || keysObj.KeyW || keysObj.arrowup ? 1 : 0) - (keysObj.s || keysObj.KeyS || keysObj.arrowdown ? 1 : 0),
  movePlayer3D: (obj, opts={}, dt=0.016) => {
    if (!obj) return { moving: false, grounded: true, speed: 0 };
    const ix = api.axisX(), iy = api.axisY();
    const spd = (opts.speed || 9.5) * (api.pressed('Shift') ? (opts.sprintMult || 1.45) : 1);
    const yaw = typeof opts.camYaw === 'number' ? opts.camYaw : 0;
    let mx = -Math.sin(yaw) * iy + Math.cos(yaw) * ix;
    let mz = -Math.cos(yaw) * iy - Math.sin(yaw) * ix;
    const len = Math.hypot(mx, mz);
    if (len > 0.01) {
      obj.position.x += (mx / len) * spd * dt;
      obj.position.z += (mz / len) * spd * dt;
      obj.rotation.y = Math.atan2(mx, mz);
    }
    if (typeof obj.userData.vy !== 'number') obj.userData.vy = 0;
    if (api.pressed('Space') && obj.position.y <= (opts.groundY || 0) + 0.05) obj.userData.vy = opts.jumpForce || 11;
    obj.userData.vy -= (opts.gravity || 26) * dt;
    obj.position.y = Math.max(opts.groundY || 0, obj.position.y + obj.userData.vy * dt);
    return { moving: len > 0.01, grounded: obj.position.y <= (opts.groundY || 0) + 0.05, speed: len > 0.01 ? spd : 0 };
  },
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  dist2d: (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1),
  dist3d: (a, b) => Math.hypot((b.x||0)-(a.x||0), (b.y||0)-(a.y||0), (b.z||0)-(a.z||0)),
  loadModel: () => { const g = new THREE.Group(); scene.add(g); return g; },
  playAnim() {},
  listAnims: () => [],
  attachWeapon: () => { const g = new THREE.Group(); camera.add(g); return g; },
  attachMelee: (obj) => { const g = new THREE.Group(); if (obj && obj.add) obj.add(g); return g; },
  swingMelee: () => {},
  blockMelee: () => {},
  setCrosshair() {},
  loadTexture: () => ({ wrapS: 1, wrapT: 1, repeat: { set() {} } }),
  setSky() {},
  createGround: () => { const m = new THREE.Mesh(); scene.add(m); return m; },
  createBox: (_w,_h,_d,x,y,z) => { const m = new THREE.Mesh(); m.position.set(x,y,z); checkPos(m); scene.add(m); return m; },
  createCylinder: (_r1,_r2,_h,x,y,z) => { const m = new THREE.Mesh(); m.position.set(x,y,z); checkPos(m); scene.add(m); return m; },
  createSphere: (_r,x,y,z) => { const m = new THREE.Mesh(); m.position.set(x,y,z); checkPos(m); scene.add(m); return m; },
  createTrackMesh: (pts, w=12, _tex, closed=true) => {
    const vecs = (pts || []).map(p => Array.isArray(p) ? new Vec3(p[0],0,p[1]) : new Vec3(p.x,0,p.z));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const samples = curve.getSpacedPoints(80);
    sceneAdds += 2;
    return {
      curve, samples, width: w, closed, length: 240,
      samplePoint: (t) => curve.getPointAt(t),
      sampleTangent: (t) => curve.getTangentAt(t),
      closestPoint: (x, z) => ({ index: 0, t: 0.1, dist: 1.0, onTrack: true, point: samples[0] }),
    };
  },
  spawnSkidMark() {},
  spawnParticles() {},
  followCamera(target, opts={}) {
    checkPos(target);
    if (target && target.position) {
      const p = target.position;
      camera.position.set(p.x, (p.y || 0) + (opts.height || 5), p.z + (opts.dist || 10));
    }
    return camera;
  },
  drawMinimap() {},
  setHud(p) {
    hudCalls++;
    if (p && typeof p === 'object') {
      if (typeof p.score === 'number' && !Number.isFinite(p.score)) hudNan++;
      if (typeof p.hp === 'number' && !Number.isFinite(p.hp)) hudNan++;
      if (typeof p.progress === 'number' && !Number.isFinite(p.progress)) hudNan++;
    }
  },
  showDialogue() {}, playSound() {}, unlockAchievement() {}, win() {}, lose() {},
};
try {
  const strippedCode = code.replace(/\n\s*init\s*\(\s*api\s*\)\s*;?\s*$/i, '');
  const hooksFactory = new Function(
    'api',
    'THREE',
    '"use strict";\n' + strippedCode + '\nreturn { initFn: typeof init === "function" ? init : (typeof setup === "function" ? setup : null), updateFn: typeof update === "function" ? update : null };'
  );
  const hooks = hooksFactory(api, THREE);
  if (!hooks || typeof hooks.initFn !== 'function') throw new Error('init not found');
  if (typeof hooks.updateFn !== 'function') throw new Error('update not found');
  hooks.initFn(api);

  const snap = new Map();
  const recordSnap = () => {
    trackedObjs.forEach(o => { if (o && o.position) snap.set(o, { x: o.position.x, y: o.position.y, z: o.position.z }); });
    snap.set(camera, { x: camera.position.x, y: camera.position.y, z: camera.position.z });
  };
  recordSnap();

  for (let f = 0; f < 35; f++) {
    api.elapsed += 0.016;
    if (f === 2) {
      keysObj.w = true; keysObj.KeyW = true;
      keysObj.d = true; keysObj.KeyD = true;
      keysObj.Shift = true; keysObj.shift = true;
      keysObj.Space = true; keysObj[' '] = true;
      keysObj.ArrowUp = true;
      api.mouse.down = true; api.mouse.leftDown = true; api.mouse.clicked = true;
    }
    if (f === 18) {
      keysObj.d = false; keysObj.KeyD = false;
      keysObj.a = true; keysObj.KeyA = true;
      keysObj.Space = false; keysObj[' '] = false;
      api.mouse.rightDown = true; api.mouse.rightClicked = true;
    }
    hooks.updateFn(api, 0.016);
    api.mouse.clicked = false;
    api.mouse.rightClicked = false;
  }

  let maxDelta = 0;
  for (const [o, p0] of snap.entries()) {
    checkPos(o);
    if (o && o.position) {
      const d = Math.hypot((o.position.x || 0) - p0.x, (o.position.y || 0) - p0.y, (o.position.z || 0) - p0.z);
      if (d > maxDelta) maxDelta = d;
    }
  }
  checkPos(camera);
  if (sceneAdds === 0) { console.error('3D scene empty (no objects added)'); process.exit(2); }
  if (hudCalls === 0) { console.error('api.setHud never called'); process.exit(3); }
  if (hudNan > 0 || nanSeen > 0) { console.error('NaN values detected in 3D simulation'); process.exit(4); }
  if (maxDelta <= 0.05) { console.error('Controls inactive: no 3D object or camera moved on WASD/Space input'); process.exit(5); }
} catch (err) {
  console.error(err && err.message ? err.message : String(err));
  process.exit(1);
}
"""
    env = {**os.environ, "SBER3D_B64": base64.b64encode(stripped.encode("utf-8")).decode("ascii")}
    try:
        proc = subprocess.run(
            [node_bin, "-e", harness3d],
            env=env,
            capture_output=True,
            text=True,
            timeout=4,
            check=False,
        )
    except Exception as exc:
        return False, str(exc)
    if proc.returncode != 0:
        return False, (proc.stderr or proc.stdout or f"exit {proc.returncode}").strip()[:240]
    return True, "ok"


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
        self.client = httpx.Client(timeout=75.0, verify=False)
        self.last_pipeline_meta: dict[str, Any] = {}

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

    def _chat_with_fallback(
        self,
        messages: list[dict[str, str]],
        model_chain: tuple[str, ...] = MODEL_MAX_CHAIN,
        temperature: float = 0.25,
        max_tokens: int = 4000,
    ) -> tuple[str, str]:
        """Вызывает GigaChat по цепочке моделей от сильнейшей (GigaChat-2-Max) к резервным."""
        last_err: Exception | None = None
        for m in model_chain:
            try:
                content = self._chat_completion(
                    messages=messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    model=m,
                )
                return content, m
            except Exception as exc:
                last_err = exc
                continue
        if last_err is not None:
            raise last_err
        raise RuntimeError("Список моделей GigaChat пуст")

    def _plan_gdd_stage1(
        self, idea_text: str, tex_hint: str, grouped_spr_hint: str
    ) -> tuple[dict[str, Any], str]:
        """Промпт 1/5 (для сложных идей): Геймдизайнер планирует структуру уровней, босса и механик."""
        user_msg = (
            f"Идея сложной игры: «{idea_text}».\n"
            + (f"ДОСТУПНЫЕ ТЕКСТУРЫ: {tex_hint}.\n" if tex_hint else "")
            + (f"ДОСТУПНЫЕ АССЕТЫ ПО РОЛЯМ:\n{grouped_spr_hint}\n" if grouped_spr_hint else "")
            + "Составь краткий, но насыщенный GDD JSON (верни ТОЛЬКО ```json)."
        )
        try:
            raw_gdd, used_m = self._chat_with_fallback(
                messages=[
                    {"role": "system", "content": _GDD_PLANNER_PROMPT},
                    {"role": "user", "content": user_msg},
                ],
                model_chain=MODEL_MAX_CHAIN,
                temperature=0.3,
                max_tokens=1600,
            )
            parsed = _extract_json_block(raw_gdd)
            return (parsed if isinstance(parsed, dict) else {}), used_m
        except Exception:
            return {}, "fallback"

    def _generate_raw_world_stage1(
        self,
        idea_text: str,
        tex_hint: str,
        grouped_spr_hint: str,
        gdd_plan: dict[str, Any] | None = None,
    ) -> tuple[dict[str, Any] | None, str]:
        """Архитектор базового мира (GigaChat-2-Max) -> сырой worldData JSON."""
        gdd_note = (
            f"GDD-ПЛАН ГЕЙМДИЗАЙНЕРА (ОПИРАЙСЯ НА НЕГО):\n{json.dumps(gdd_plan, ensure_ascii=False)[:1400]}\n"
            if gdd_plan
            else ""
        )
        arch_user = (
            f"Спроектируй богатый 2D игровой мир worldData (JSON) для идеи пользователя: «{idea_text}».\n"
            + gdd_note
            + (f"ТЕКСТУРЫ (для floorTex и legend['#']): {tex_hint}.\n" if tex_hint else "")
            + (f"АССЕТЫ ПО РОЛЯМ:\n{grouped_spr_hint}\n" if grouped_spr_hint else "")
            + "Обязательно используй разные ID в floorTex и legend['#'], выбирай для больших карт worldWidth >= 1440, worldHeight >= 880 (или 1760x560 для platformer) и прорисованный уровень с проходами >= 2 тайлов. Верни ТОЛЬКО один ```json блок."
        )
        used_m = MODEL_MAX_CHAIN[0]
        raw_arch = ""
        try:
            raw_arch, used_m = self._chat_with_fallback(
                messages=[
                    {"role": "system", "content": _WORLD_ARCHITECT_PROMPT},
                    {"role": "user", "content": arch_user},
                ],
                model_chain=MODEL_MAX_CHAIN,
                temperature=0.32,
                max_tokens=3600,
            )
        except Exception:
            raw_arch = ""
        raw_world: dict[str, Any] | None = None
        if raw_arch:
            try:
                raw_world = _extract_json_block(raw_arch)
            except Exception:
                raw_world = None
        return raw_world, used_m

    def _expand_world_stage1_complex(
        self,
        idea_text: str,
        raw_world: dict[str, Any] | None,
        tex_hint: str,
        grouped_spr_hint: str,
        gdd_plan: dict[str, Any] | None = None,
    ) -> tuple[dict[str, Any] | None, str]:
        """Промпт 3/5 (для сложных идей): расширяет уровни (2-3), добавляет босса, диалоги NPC и квесты."""
        base_summary = json.dumps(raw_world or {}, ensure_ascii=False)[:2200]
        gdd_summary = json.dumps(gdd_plan or {}, ensure_ascii=False)[:1200]
        exp_user = (
            f"Идея игры: «{idea_text}».\n"
            + (f"GDD-ПЛАН:\n{gdd_summary}\n" if gdd_plan else "")
            + f"ТЕКУЩИЙ БАЗОВЫЙ worldData (Уровень 1):\n{base_summary}\n"
            + (f"ТЕКСТУРЫ: {tex_hint}.\n" if tex_hint else "")
            + (f"АССЕТЫ ПО РОЛЯМ:\n{grouped_spr_hint}\n" if grouped_spr_hint else "")
            + "Добавь 1-2 дополнительных уровня в extraLevels, финального босса, квесты, достижения и ветвящиеся диалоги NPC. Верни ТОЛЬКО ```json."
        )
        merged: dict[str, Any] = dict(raw_world) if isinstance(raw_world, dict) else {}
        used_m = MODEL_MAX_CHAIN[0]
        try:
            raw_exp, used_m = self._chat_with_fallback(
                messages=[
                    {"role": "system", "content": _LEVEL_STORY_EXPANDER_PROMPT},
                    {"role": "user", "content": exp_user},
                ],
                model_chain=MODEL_MAX_CHAIN,
                temperature=0.3,
                max_tokens=3200,
            )
            patch = _extract_json_block(raw_exp)
            if isinstance(patch, dict):
                base_levels = list(merged.get("levels")) if isinstance(merged.get("levels"), list) else []
                extra_levels = patch.get("extraLevels") if isinstance(patch.get("extraLevels"), list) else []
                if isinstance(patch.get("level1Boss"), dict) and base_levels and isinstance(base_levels[0], dict):
                    base_levels[0]["boss"] = patch["level1Boss"]
                for el in extra_levels[:3]:
                    if isinstance(el, dict) and len(base_levels) < 4:
                        base_levels.append(el)
                if base_levels:
                    merged["levels"] = base_levels
                for key in ("dialogues", "quests", "achievements"):
                    if patch.get(key):
                        merged[key] = patch[key]
        except Exception:
            pass
        return (merged if merged else raw_world), used_m

    def _generate_world_stage1(
        self,
        idea_text: str,
        tex_hint: str,
        grouped_spr_hint: str,
        gdd_plan: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Stage 1 (совместимая обёртка): строит и нормализует worldData."""
        raw_world, _ = self._generate_raw_world_stage1(
            idea_text, tex_hint, grouped_spr_hint, gdd_plan=gdd_plan
        )
        return _validate_and_normalize_world_data(raw_world, idea_text)

    def _build_manifest_from_raw(
        self,
        raw_text: str,
        target_tpl: TemplateType,
        cleaned_idea: str,
        world_data: dict[str, Any] | None,
    ) -> GameManifest | None:
        parsed = (
            _extract_custom_response(raw_text, cleaned_idea)
            if target_tpl == "custom"
            else _extract_json_block(raw_text)
        )
        if world_data and not parsed.get("title") and world_data.get("title"):
            parsed["title"] = world_data["title"]
        repaired = _repair_manifest_payload(parsed, target_tpl, cleaned_idea)
        if world_data and isinstance(repaired.get("custom"), dict):
            repaired["custom"]["worldData"] = world_data
        try:
            manifest = GameManifest.model_validate(repaired)
            from app.services.safety import verify_game_reachability

            if verify_game_reachability(manifest)[0]:
                if world_data and manifest.custom:
                    manifest.custom.world_data = world_data
                return manifest
        except Exception:
            return None
        return None

    def _generate_3d_game(
        self,
        idea_text: str,
        pipeline_meta: dict[str, Any],
        record_step: Any,
    ) -> GameManifest:
        matched3d = search_3d_assets_for_idea(idea_text)
        roles = matched3d["roles"]
        role_lines: list[str] = []
        for rk, lbl in (
            ("hero", "3D ГЕРОИ (heroModel)"),
            ("enemy", "3D ВРАГИ И БОССЫ (enemyModel, bossModel)"),
            ("vehicle", "3D ТРАНСПОРТ И КОСМОЛЁТЫ (heroModel для гонок/дрифта/космоса)"),
            ("item", "3D ПРЕДМЕТЫ И БОНУСЫ (collectibleModel)"),
            ("weapon", "3D ОРУЖИЕ"),
            ("prop", "3D ОКРУЖЕНИЕ И ПРЕПЯТСТВИЯ (goalModel, obstacles, propModels)"),
        ):
            items = roles.get(rk) or []
            if items:
                role_lines.append(
                    f"- {lbl}: "
                    + ", ".join(
                        f"{it['id']} ({it['name']}"
                        + (f", аним: {','.join(it['animations'][:4])}" if it.get("animations") else "")
                        + ")"
                        for it in items
                    )
                )
        tex_line = ", ".join(f"{t['id']} ({t['name']})" for t in (matched3d.get("textures") or [])[:12])
        assets_ctx = f"ТЕКСТУРЫ (tex-*): {tex_line}\n3D-МОДЕЛИ (m3d-*):\n" + "\n".join(role_lines)
        inferred_genre = infer_3d_genre(idea_text)

        # Промпт 1/4: 3D GDD-дизайнер (GigaChat-2-Max)
        gdd_3d: dict[str, Any] = {}
        try:
            raw_gdd3d, m_gdd3d = self._chat_with_fallback(
                messages=[
                    {"role": "system", "content": _3D_GDD_PLANNER_PROMPT},
                    {
                        "role": "user",
                        "content": (
                            f"Запрос игрока на 3D-игру: «{idea_text}» (подсказка жанра: `{inferred_genre}`).\n"
                            f"{assets_ctx}\nСпроектируй богатый 3D GDD JSON."
                        ),
                    },
                ],
                model_chain=MODEL_MAX_CHAIN,
                temperature=0.3,
                max_tokens=1600,
            )
            record_step("p1_3d_gdd_planner", m_gdd3d)
            gdd_parsed = _extract_json_block(raw_gdd3d)
            if isinstance(gdd_parsed, dict):
                gdd_3d = gdd_parsed
        except Exception:
            record_step("p1_3d_gdd_planner", "fallback")

        # Промпт 2/4: 3D Архитектор мира `world3d` JSON (GigaChat-2-Max)
        prompt_3d = (
            f"Создай 3D-мир `world3d` (база/метаданные для `{inferred_genre}`) для запроса: «{idea_text}».\n"
            + (f"GDD-ПЛАН:\n{json.dumps(gdd_3d, ensure_ascii=False)[:1400]}\n" if gdd_3d else "")
            + f"{assets_ctx}\nВерни строго один ```json блок."
        )
        parsed: dict[str, Any] = {}
        try:
            raw_3d, m_3d = self._chat_with_fallback(
                messages=[
                    {"role": "system", "content": _ARCHITECT_3D_PROMPT},
                    {"role": "user", "content": prompt_3d},
                ],
                model_chain=MODEL_MAX_CHAIN,
                temperature=0.25,
                max_tokens=3400,
            )
            record_step("p2_3d_world_architect", m_3d)
            p_tmp = _extract_json_block(raw_3d)
            if isinstance(p_tmp, dict):
                parsed = p_tmp
        except Exception:
            record_step("p2_3d_world_architect", "fallback")

        raw_w3 = parsed.get("world3d") if isinstance(parsed.get("world3d"), dict) else parsed
        norm_w3 = validate_and_normalize_world3d(raw_w3, idea_text)

        # Промпт 3/4: Lead 3D Three.js Coder (GigaChat-2-Max) -> кастомный скрипт code3d под запрос игрока
        coder_3d_prompt = (
            f"Напиши уникальную кастомную 3D-игру на Sber3D Three.js (`code3d`) для идеи игрока: «{idea_text}».\n"
            + (f"GDD-ПЛАН:\n{json.dumps(gdd_3d, ensure_ascii=False)[:1400]}\n" if gdd_3d else "")
            + f"РЕКОМЕНДУЕМЫЕ ДАННЫЕ ОКРУЖЕНИЯ: skyPreset={norm_w3.get('skyPreset')}, groundTexture={norm_w3.get('groundTexture')}, heroModel={norm_w3.get('heroModel')}.\n"
            + f"{assets_ctx}\n"
            + "Обязательно включи в JSON подробные `mapDescription`, `uiDescription`, `controlsHint`, и напиши в ```js длинный насыщенный 3D-код (180–420 строк) с поворотами/ареной/физикой, звуками, частицами, миникартой, `api.setHud`, `api.win` и `api.lose`!"
        )
        code_meta: dict[str, Any] = {}
        code3d = ""
        curr_raw_code = ""
        try:
            curr_raw_code, m_coder3d = self._chat_with_fallback(
                messages=[
                    {"role": "system", "content": _CUSTOM_3D_JS_SDK_PROMPT},
                    {"role": "user", "content": coder_3d_prompt},
                ],
                model_chain=MODEL_MAX_CHAIN,
                temperature=0.24,
                max_tokens=6000,
            )
            record_step("p3_3d_lead_coder", m_coder3d)
            code_meta, code3d = _extract_3d_code_response(curr_raw_code, idea_text)
        except Exception:
            record_step("p3_3d_lead_coder", "fallback")

        # Промпт 4/4: 3D QA Polisher & Verification в Node.js (GigaChat-2-Max)
        ok_3d_code, err_3d = _verify_3d_js_in_node(code3d, idea_text) if code3d else (False, "empty code3d")
        qa_3d_prompt = (
            (
                f"Ты — 3D QA-ревьюер (Шаг 4/4). Код для «{idea_text}» компилируется, проведи финальную полировку:\n"
                "1) Убедись, что физика, управление и камера ощущаются отзывчиво и соответствуют идее игрока на 100%.\n"
                "2) Добавь `api.drawMinimap(...)`, богатые декорации по краям карты/трека, частицы (`api.spawnParticles`), звуки, понятные `mapDescription`, `uiDescription`, `controlsHint`.\n"
                "3) НЕ сломай `init(api)`, `update(api, dt)`, `api.setHud`, `api.win`, `api.lose`.\nВерни ПОЛНЫЙ ```json и ПОЛНЫЙ ```js блок."
            )
            if ok_3d_code
            else (
                f"Предыдущий 3D-код для «{idea_text}» не прошёл проверку Three.js Node.js:\n{err_3d}\n"
                "Исправь ошибку и напиши ПОЛНЫЙ исправленный ```json (с mapDescription, uiDescription, controlsHint) и ПОЛНЫЙ ```js (180–420 строк Sber3D Three.js, обязательно api.setHud, api.win и api.lose)."
            )
        )
        try:
            qa_raw_3d, m_qa3d = self._chat_with_fallback(
                messages=[
                    {"role": "system", "content": _CUSTOM_3D_JS_SDK_PROMPT},
                    {"role": "user", "content": coder_3d_prompt},
                    *(
                        [{"role": "assistant", "content": curr_raw_code}]
                        if curr_raw_code
                        else []
                    ),
                    {"role": "user", "content": qa_3d_prompt},
                ],
                model_chain=MODEL_MAX_CHAIN,
                temperature=0.18,
                max_tokens=6000,
            )
            record_step("p4_3d_qa_polisher", m_qa3d)
            qa_meta, qa_code = _extract_3d_code_response(qa_raw_3d, idea_text)
            if qa_code:
                ok_qa, _ = _verify_3d_js_in_node(qa_code, idea_text)
                if ok_qa:
                    code3d = qa_code
                    ok_3d_code = True
                    if qa_meta:
                        code_meta = {**code_meta, **qa_meta}
        except Exception:
            pass

        if ok_3d_code and code3d:
            norm_w3["code3d"] = code3d
        if code_meta.get("subtitle"):
            norm_w3["subtitle"] = str(code_meta["subtitle"])[:260]
        if code_meta.get("controlsHint"):
            norm_w3["controlsHint"] = str(code_meta["controlsHint"])[:260]
        norm_w3["mapDescription"] = str(
            code_meta.get("mapDescription")
            or gdd_3d.get("mapDescription")
            or f"3D-локация с препятствиями и маршрутом под запрос «{idea_text[:80]}»."
        )[:580]
        norm_w3["uiDescription"] = str(
            code_meta.get("uiDescription")
            or gdd_3d.get("uiDescription")
            or "Верхний HUD показывает очки, HP, прогресс цели; слева миникарта, внизу подсказки управления."
        )[:580]

        raw_title = str(code_meta.get("title") or gdd_3d.get("title") or parsed.get("title") or "").strip()
        title = synthesize_title_from_details(idea_text, raw_title=raw_title)
        if not title or len(title) < 2:
            title = "3D Приключение Сбер"
        theme = str(code_meta.get("theme") or parsed.get("theme") or "space").strip().lower()
        if theme not in ("space", "forest", "castle", "winter", "robots"):
            sky = norm_w3.get("skyPreset", "day")
            theme = "space" if sky == "space" else "winter" if sky == "winter" else "robots" if sky == "cyber" else "forest"

        payload = _repair_manifest_payload(
            {
                "schema": 1,
                "template": "game3d",
                "title": title,
                "theme": theme,
                "world3d": norm_w3,
                "achievements": parsed.get("achievements") or [
                    {"id": "ach_3d_start", "title": "Старт в 3D", "description": f"Запуск 3D-мира «{title}»", "rewardCoins": 15},
                    {"id": "ach_3d_win", "title": "Мастер 3D", "description": f"Победа в «{title}»", "rewardCoins": 25},
                ],
                "rules": [{"when": "reach:goal", "then": "win"}],
            },
            "game3d",
            idea_text,
        )
        payload["world3d"] = norm_w3
        self.last_pipeline_meta = pipeline_meta
        try:
            manifest = GameManifest.model_validate(payload)
            from app.services.safety import verify_game_reachability
            if verify_game_reachability(manifest)[0]:
                return manifest
        except Exception:
            pass
        fallback_w3 = build_world3d_for_idea(idea_text)
        return GameManifest.model_validate({
            "schema": 1,
            "template": "game3d",
            "title": title,
            "theme": theme,
            "world3d": fallback_w3,
            "rules": [{"when": "reach:goal", "then": "win"}],
        })

    def generate_game(
        self, template: TemplateType, idea: str, language: str = "ru"
    ) -> GameManifest | GenerationRefusal:
        _ = language
        sanitized = sanitize_user_input(idea)
        ok_safety, _ = check_strict_kids_safety(sanitized.cleaned_text)
        if not ok_safety:
            return GenerationRefusal(
                status="refused",
                message="Эту тему нельзя использовать в детских играх. Придумай добрую игру — про космос, гонки, животных или приключения!",
                safe_themes=[
                    "Космический паркур с чекпоинтами",
                    "Весёлые гонки на суперкарах",
                    "Сортировка кристаллов в волшебном саду",
                ],
            )
        if not self.credentials:
            raise RuntimeError("GIGACHAT_AUTH_KEY не настроен на сервере.")

        started_at = time.monotonic()
        use_custom_prompt = template != "game3d"
        sys_prompt = CUSTOM_JS_SDK_PROMPT if use_custom_prompt else PLACE_SYSTEM_PROMPT
        target_tpl: TemplateType = "custom" if use_custom_prompt else template

        complexity = assess_prompt_complexity(sanitized.cleaned_text)
        is_complex = use_custom_prompt and complexity["tier"] == "complex"
        pipeline_meta: dict[str, Any] = {
            "tier": complexity["tier"] if use_custom_prompt else "simple",
            "target_prompts": complexity["target_prompts"] if use_custom_prompt else 1,
            "prompts_sent": 0,
            "models_used": [],
            "steps": [],
            "reasons": complexity["reasons"],
        }

        def record_step(step_name: str, model_used: str) -> None:
            pipeline_meta["prompts_sent"] += 1
            pipeline_meta["steps"].append(step_name)
            if model_used and model_used not in pipeline_meta["models_used"]:
                pipeline_meta["models_used"].append(model_used)

        if template == "game3d" or (
            template not in ("clinic", "dressup", "match")
            and is_3d_idea(sanitized.cleaned_text)
        ):
            pipeline_meta["tier"] = "3d"
            pipeline_meta["target_prompts"] = 4
            return self._generate_3d_game(
                sanitized.cleaned_text, pipeline_meta, record_step
            )

        matched = search_assets_for_idea(sanitized.cleaned_text, limit=24)
        tex_hint, _, grouped_spr_hint = _format_asset_hints(matched)

        gdd_plan: dict[str, Any] = {}
        world_data: dict[str, Any] | None = None
        if use_custom_prompt:
            # Всегда многошаговое проектирование на GigaChat-2-Max (минимум 4 промпта: GDD -> Архитектор -> Кодер -> QA)
            gdd_plan, m_gdd = self._plan_gdd_stage1(
                sanitized.cleaned_text, tex_hint, grouped_spr_hint
            )
            record_step("p1_gdd_planner", m_gdd)

            raw_world, m_arch = self._generate_raw_world_stage1(
                sanitized.cleaned_text, tex_hint, grouped_spr_hint, gdd_plan=gdd_plan
            )
            record_step("p2_world_architect", m_arch)

            if is_complex:
                expanded_raw, m_exp = self._expand_world_stage1_complex(
                    sanitized.cleaned_text, raw_world, tex_hint, grouped_spr_hint, gdd_plan=gdd_plan
                )
                record_step("p3_level_story_expander", m_exp)
                world_data = _validate_and_normalize_world_data(expanded_raw, sanitized.cleaned_text)
            else:
                world_data = _validate_and_normalize_world_data(raw_world, sanitized.cleaned_text)

        tactical_note = (
            "\nПримечание по жанру (безотказная 2D-адаптация): адаптируй идею в уникальную, сочную 2D-игру, ТОЧНО соответствующую запросу игрока. "
            "Не своди всё к шаблонному коридору или прямой трассе — реализуй настоящую механику, которую просил игрок!"
        )
        genre_blueprint = _pick_genre_blueprint(sanitized.cleaned_text, world_data) if use_custom_prompt else ""
        gdd_summary_note = (
            f"\nGDD-ПЛАН ГЕЙМДИЗАЙНЕРА (реализуй ключевые механики):\n{json.dumps(gdd_plan, ensure_ascii=False)[:1100]}\n"
            if gdd_plan
            else ""
        )
        world_summary_note = (
            f"\nДАННЫЕ STAGE 1 (ДОСТУПНЫ В РАНТАЙМЕ КАК `api.world` — ОБЯЗАТЕЛЬНО ИСПОЛЬЗУЙ!):\n{_summarize_world_data(world_data)}\n"
            if (use_custom_prompt and world_data)
            else ""
        )
        user_prompt = (
            f"Создай полноценный, сложный и увлекательный игровой плейс на базе шаблона '{target_tpl}'. "
            f"Идея пользователя: «{sanitized.cleaned_text}». "
            + gdd_summary_note
            + world_summary_note
            + genre_blueprint
            + tactical_note
            + (
                f"\nПодходящие текстуры (api.drawTexture / api.drawTileMap): {tex_hint}.\nПодходящие ассеты по ролям (api.drawModel — ИСПОЛЬЗУЙ ИМЕННО ИХ!):\n{grouped_spr_hint}"
                if (tex_hint or grouped_spr_hint)
                else ""
            )
            + (
                "\nТребования к коду (SberScript Engine v6): реализуй 180–420 строк цельного завершённого кода без заглушек (strict mode: объявляй все переменные через let): "
                "в JSON обязательно укажи понятные `controlsHint`, `mapDescription` (описание карты, секторов, препятствий) и `uiDescription` (описание HUD и индикаторов); "
                "читай карту, уровни `api.world.levels`, врагов, зоны, предметы, NPC, босса и диалоги из `api.world`, закрась фон (`api.drawTileMap` / `api.drawRoadScene` / `api.drawSkyBackdrop` / `api.drawFootballPitch` / `api.drawTexture`), спавни врагов/цели СРАЗУ в `init(api)`, "
                "соблюдай порядок `api.stepBullets(bullets, walls, targets, dt, (target, b, idx) => ...)` и `if (api.stepBotAI(...)) { enemyBullets.push(...); }`, для больших карт используй `api.followCamera` + `api.beginWorld()`/`api.endWorld()`, для диалогов `api.startDialogue`/`api.isDialogueOpen`, добавь тени (`api.drawShadow`), частицы, звуки, миникарту, `api.setHud()`, `api.win()` и `api.lose()`. "
                "Название игры (2-5 слов) придумай по деталям мира и механики — НЕ копируй фразу пользователя."
                if use_custom_prompt
                else "\nПридумай выразительное 2-5 словное название игры по её деталям, не копируя запрос."
            )
            + "\nВерни ответ строго по заданному формату."
        )

        raw, m_coder = self._chat_with_fallback(
            messages=[
                {"role": "system", "content": sys_prompt},
                {"role": "user", "content": user_prompt},
            ],
            model_chain=MODEL_MAX_CHAIN,
            temperature=0.22 if use_custom_prompt else 0.35,
            max_tokens=6000 if use_custom_prompt else 2000,
        )
        record_step("p4_lead_coder" if is_complex else "p3_lead_coder", m_coder)

        manifest = self._build_manifest_from_raw(raw, target_tpl, sanitized.cleaned_text, world_data)
        if manifest is not None and not use_custom_prompt:
            self.last_pipeline_meta = pipeline_meta
            return manifest

        if manifest is not None and manifest.template == "custom" and manifest.custom:
            curr_raw = raw
            curr_manifest = manifest
            max_qa_loops = 2
            for qa_i in range(max_qa_loops):
                ok_js, js_err = _verify_custom_js_in_node(
                    curr_manifest.custom.code,
                    sanitized.cleaned_text,
                    world_data=world_data,
                )
                if ok_js:
                    # Всегда выполняем финальную полировку на GigaChat-2-Max (4-й или 5-й промпт), чтобы довести геймплей и UI
                    target_p = pipeline_meta["target_prompts"]
                    should_polish = (
                        qa_i == 0
                        and pipeline_meta["prompts_sent"] < target_p
                        and (time.monotonic() - started_at) < 175.0
                    )
                    if not should_polish:
                        self.last_pipeline_meta = pipeline_meta
                        return curr_manifest
                    step_num = pipeline_meta["prompts_sent"] + 1
                    qa_prompt = (
                        f"Ты — ведущий QA-ревьюер SberScript v6 (Шаг {step_num} из {target_p}). Код для «{sanitized.cleaned_text}» компилируется, проведи финальную полировку:\n"
                        "1) Проверь точное совпадение с идеей игрока и, что задействованы уровни/зоны/босс/диалоги `api.world`.\n"
                        "2) Улучши визуальную отполированность и сложность (тени `api.drawShadow`, частицы `api.emitParticles`, миникарта на больших картах, спидометр/комбо/индикаторы в HUD, звуки) и обязательно заполни `mapDescription`, `uiDescription`, `controlsHint`.\n"
                        "3) НЕ ломай `let`-объявления, `api.stepBullets(bullets, walls, targets, dt, ...)`, `api.moveAndSlide`, `api.win(...)` и `api.lose(...)`.\n"
                        "Верни ПОЛНЫЙ финальный ```json и ```js блок."
                    )
                else:
                    qa_prompt = (
                        f"Предыдущий JS-код для игры «{sanitized.cleaned_text}» не прошёл проверку движка/качества:\n"
                        f"{js_err}\n\n"
                        "Исправь ошибку и верни ПОЛНЫЙ исправленный ```json (с `controlsHint`, `mapDescription`, `uiDescription`) и ```js блок (180–420 строк SberScript Engine v6)."
                    )
                try:
                    qa_raw, m_qa = self._chat_with_fallback(
                        messages=[
                            {"role": "system", "content": sys_prompt},
                            {"role": "user", "content": user_prompt},
                            {"role": "assistant", "content": curr_raw},
                            {"role": "user", "content": qa_prompt},
                        ],
                        model_chain=MODEL_MAX_CHAIN,
                        temperature=0.18,
                        max_tokens=6000,
                    )
                    polish_step = "p5_qa_polisher" if is_complex else "p4_qa_polisher"
                    record_step(polish_step if ok_js else f"qa_fix_{qa_i + 1}", m_qa)
                    candidate = self._build_manifest_from_raw(
                        qa_raw, "custom", sanitized.cleaned_text, world_data
                    )
                    if candidate and candidate.custom:
                        ok_cand, _ = _verify_custom_js_in_node(
                            candidate.custom.code,
                            sanitized.cleaned_text,
                            world_data=world_data,
                        )
                        if ok_cand or not ok_js:
                            curr_raw = qa_raw
                            curr_manifest = candidate
                            if ok_cand and ok_js:
                                self.last_pipeline_meta = pipeline_meta
                                return curr_manifest
                        elif ok_js:
                            self.last_pipeline_meta = pipeline_meta
                            return curr_manifest
                except Exception:
                    if ok_js:
                        self.last_pipeline_meta = pipeline_meta
                        return curr_manifest
                    continue

            ok_final, _ = _verify_custom_js_in_node(
                curr_manifest.custom.code,
                sanitized.cleaned_text,
                world_data=world_data,
            )
            if ok_final:
                self.last_pipeline_meta = pipeline_meta
                return curr_manifest
            if world_data and curr_manifest.custom:
                world_js = _build_world_fallback_js(world_data)
                ok_wf, _ = _verify_custom_js_in_node(world_js, sanitized.cleaned_text, world_data=world_data)
                if ok_wf:
                    curr_manifest.custom.code = world_js
                    curr_manifest.custom.world_data = world_data
                    self.last_pipeline_meta = pipeline_meta
                    return curr_manifest

        parsed_fb = (
            _extract_custom_response(raw, sanitized.cleaned_text)
            if use_custom_prompt
            else _extract_json_block(raw)
        )
        repaired_fb = _repair_manifest_payload(parsed_fb, target_tpl, sanitized.cleaned_text)
        is_creative_idea = _is_creative_sandbox_idea(sanitized.cleaned_text.lower())
        if world_data and use_custom_prompt and not is_creative_idea:
            world_js = _build_world_fallback_js(world_data)
            try:
                fallback_manifest = GameManifest.model_validate(
                    _repair_manifest_payload(
                        {
                            "schema": 1,
                            "template": "custom",
                            "title": synthesize_title_from_details(
                                sanitized.cleaned_text,
                                raw_title=str(repaired_fb.get("title") or world_data.get("title") or ""),
                            ),
                            "theme": repaired_fb.get("theme") or "robots",
                            "custom": {
                                "description": world_data.get("description") or f"Игра SberScript v6: {sanitized.cleaned_text[:110]}",
                                "controlsHint": "WASD / Стрелки — движение, E — диалог, мышь / Space — действие, Shift — рывок",
                                "mapDescription": f"Многоуровневая игровая карта «{sanitized.cleaned_text[:80]}» с преградами, врагами, точками сбора и выходом.",
                                "uiDescription": "Верхний HUD показывает счёт, HP и прогресс миссии; на больших картах отображается миникарта.",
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
                self.last_pipeline_meta = pipeline_meta
                return fallback_manifest
            except Exception:
                pass

        raise RuntimeError("GigaChat не смог собрать рабочий игровой код без ошибок. Попробуй чуть подробнее описать механику.")

    def edit_custom_game(self, manifest: GameManifest, instruction: str) -> GameManifest:
        """Дорабатывает существующую JS-игру (custom) или 3D-игру (game3d) по голосовой или текстовой инструкции."""
        clean_inst = sanitize_user_input(instruction).cleaned_text
        if manifest.template == "game3d" and manifest.world3d:
            if not self.credentials:
                return MockLlmProvider().edit_custom_game(manifest, clean_inst)
            matched3d = search_3d_assets_for_idea(clean_inst)
            tex_line = ", ".join(t["id"] for t in (matched3d.get("textures") or [])[:10])
            m_ids = []
            for pool in (matched3d.get("roles") or {}).values():
                for it in pool[:4]:
                    m_ids.append(f"{it['id']} ({it['name']})")
            if manifest.world3d.code3d and len(manifest.world3d.code3d.strip()) >= 40:
                edit_code3d_prompt = (
                    f"Ты дорабатываешь 3D-игру «{manifest.title}» на Sber3D Three.js.\n"
                    f"ПРАВКА ПОЛЬЗОВАТЕЛЯ: «{clean_inst}».\n"
                    f"Доступные текстуры: {tex_line}\nПодходящие 3D-модели: {', '.join(m_ids)}\n"
                    f"ТЕКУЩИЙ КОД 3D-ИГРЫ:\n```js\n{manifest.world3d.code3d}\n```\n\n"
                    "Верни обновлённый ```json (description/controlsHint/mapDescription/uiDescription) и ПОЛНЫЙ обновлённый ```js блок (180–420 строк Sber3D Three.js)."
                )
                try:
                    raw_ed, _ = self._chat_with_fallback(
                        messages=[
                            {"role": "system", "content": _CUSTOM_3D_JS_SDK_PROMPT},
                            {"role": "user", "content": edit_code3d_prompt},
                        ],
                        model_chain=MODEL_MAX_CHAIN,
                        temperature=0.22,
                        max_tokens=6000,
                    )
                    ed_meta, ed_code = _extract_3d_code_response(raw_ed, clean_inst)
                    if ed_code and _verify_3d_js_in_node(ed_code, clean_inst)[0]:
                        next_w3 = manifest.world3d.model_copy(
                            update={
                                "code3d": ed_code,
                                "controls_hint": str(ed_meta.get("controlsHint") or manifest.world3d.controls_hint)[:260],
                                "map_description": str(ed_meta.get("mapDescription") or manifest.world3d.map_description or "")[:580] or manifest.world3d.map_description,
                                "ui_description": str(ed_meta.get("uiDescription") or manifest.world3d.ui_description or "")[:580] or manifest.world3d.ui_description,
                            }
                        )
                        return manifest.model_copy(update={"world3d": next_w3})
                except Exception:
                    pass
            edit_3d_prompt = (
                f"Ты дорабатываешь 3D-игру «{manifest.title}» (Three.js Sber3D Engine).\n"
                f"ПРАВКА ПОЛЬЗОВАТЕЛЯ: «{clean_inst}».\n"
                f"Доступные текстуры: {tex_line}\n"
                f"Подходящие 3D-модели: {', '.join(m_ids)}\n"
                f"ТЕКУЩИЙ JSON `world3d`:\n{manifest.world3d.model_dump_json(by_alias=True)}\n\n"
                "Верни ТОЛЬКО обновлённый JSON для `world3d`, сохранив жанр и добавив запрошенные правки."
            )
            try:
                raw_3d, _ = self._chat_with_fallback(
                    messages=[
                        {"role": "system", "content": _ARCHITECT_3D_PROMPT},
                        {"role": "user", "content": edit_3d_prompt},
                    ],
                    model_chain=MODEL_MAX_CHAIN,
                    temperature=0.22,
                    max_tokens=3600,
                )
                parsed = _extract_json_block(raw_3d)
                w3_raw = parsed.get("world3d") if isinstance(parsed.get("world3d"), dict) else parsed
                norm_w3 = validate_and_normalize_world3d(w3_raw, clean_inst)
                return manifest.model_copy(update={"world3d": World3DConfig.model_validate(norm_w3)})
            except Exception:
                return MockLlmProvider().edit_custom_game(manifest, clean_inst)
        if not self.credentials or not manifest.custom:
            return MockLlmProvider().edit_custom_game(manifest, clean_inst)

        wd = manifest.custom.world_data
        matched = search_assets_for_idea(clean_inst, limit=20)
        tex_hint, _, grouped_spr_hint = _format_asset_hints(matched)
        world_note = f"\nТЕКУЩИЙ `api.world`:\n{_summarize_world_data(wd)}\n" if wd else ""
        edit_prompt = (
            f"Ты дорабатываешь существующую игру «{manifest.title}» на SberScript Engine v6.\n"
            f"ЗАПРОС ПОЛЬЗОВАТЕЛЯ (что добавить или изменить): «{clean_inst}».\n"
            + world_note
            + (f"\nНовые подходящие текстуры: {tex_hint}.\nНовые подходящие ассеты по ролям:\n{grouped_spr_hint}\n" if (tex_hint or grouped_spr_hint) else "")
            + "\nТЕКУЩИЙ КОД ИГРЫ (СОХРАНИ ВСЕ РАБОЧИЕ МЕХАНИКИ И ДОБАВЬ ЗАПРОШЕННЫЕ ДЕТАЛИ):\n"
            + f"```js\n{manifest.custom.code}\n```\n\n"
            + "Верни ОБНОВЛЁННЫЙ ответ строго в формате ```json (метаданные с `description`) и ПОЛНЫЙ ```js блок без заглушек и TODO! "
            + "Обязательно объяви все верхнеуровневые переменные через `let`, сохрани `api.world` (если есть), `api.setHud`, `api.win`, `api.lose`, правильный порядок `api.stepBullets(bullets, walls, targets, dt, ...)` и корректные ID ассетов."
        )
        curr_raw, _ = self._chat_with_fallback(
            messages=[
                {"role": "system", "content": CUSTOM_JS_SDK_PROMPT},
                {"role": "user", "content": edit_prompt},
            ],
            model_chain=MODEL_MAX_CHAIN,
            temperature=0.22,
            max_tokens=4500,
        )
        for _att in range(2):
            candidate = self._build_manifest_from_raw(curr_raw, "custom", manifest.title, wd)
            if candidate and candidate.custom:
                candidate = candidate.model_copy(update={"title": manifest.title})
                ok_js, js_err = _verify_custom_js_in_node(
                    candidate.custom.code, clean_inst, world_data=wd
                )
                if ok_js:
                    if wd:
                        candidate.custom.world_data = wd
                    return candidate
                curr_raw, _ = self._chat_with_fallback(
                    messages=[
                        {"role": "system", "content": CUSTOM_JS_SDK_PROMPT},
                        {"role": "user", "content": edit_prompt},
                        {"role": "assistant", "content": curr_raw},
                        {"role": "user", "content": f"Исправь ошибку проверки и верни ПОЛНЫЙ ```json и ```js:\n{js_err}"},
                    ],
                    model_chain=MODEL_MAX_CHAIN,
                    temperature=0.18,
                    max_tokens=4500,
                )
            else:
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
  "template_hint": "game3d" | "custom",
  "recommended_ids": ["id1", "id2"]
}}

ПРАВИЛА БЕЗОПАСНОСТИ (СТРОГО ДЛЯ ДЕТЕЙ 6–13 ЛЕТ):
Платформа Сбер Игры создаёт добрые 2D-ИГРЫ (`"template_hint": "custom"`) и 3D-ИГРЫ (`"template_hint": "game3d"`).
СТРОГО ЗАПРЕЩЕНО помогать придумывать или генерировать игры про: жестокость, насилие, кровь, кишки, мясо, смерть, убийства, трупы, пытки, суицид, военную тематику, БПЛА/ударные дроны, реальное оружие, порнографию, наркотики/алкоголь, азартные игры! Если ребёнок просит такое — вежливо откажи и предложи добрую тему (космос, гонки, клиника, животные, пазлы, 3D-паркур).
Если пользователь просит 3D-игру (упоминает 3D, 3Д, от первого лица, от третьего лица, воксели, как Roblox 3D) — ставь `"template_hint": "game3d"` и уточняй детали 3D-мира (тема, вид камеры 1P/3P, бонусы).
Для безопасных 2D-игр (одевалки, больницы, квесты, гонки, дрифт, платформеры, симуляторы, аркады) ставь `"template_hint": "custom"`.

Правила режима "{mode}":
- Если mode="pick": порекомендуй 1-3 подходящих id из каталога в "recommended_ids" и коротко расскажи о них в "reply".
- Если mode="edit": ты помогаешь автору добавить новые детали в его готовую JS-игру. Как только пользователь описал, что добавить или поменять, поддержи идею, кратко подтверди что добавишь, и поставь "ready_to_build": true (или задай 1 короткое уточнение, если запрос совсем пустой).
- Если mode="create": на 1-м сообщении пользователя ОБЯЗАТЕЛЬНО задай 1 конкретный уточняющий вопрос (про размер карты, сюжет/диалоги, врагов или визуальный стиль), поставь "ready_to_build": false! Когда в истории уже есть >=2 ответа пользователя и детали понятны, поставь "ready_to_build": true и скажи "Всё понял! Стартую разработку игры!"."""

        raw, _ = self._chat_with_fallback(
            messages=[{"role": "system", "content": call_system}, *messages[-6:]],
            model_chain=MODEL_MAX_CHAIN,
            temperature=0.4,
            max_tokens=600,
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
        all_user_text = " ".join(m.get("content", "") for m in messages if m.get("role") == "user")
        if is_3d_idea(all_user_text) or tpl_hint == "game3d":
            tpl_hint = "game3d"
        else:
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
        ok, reasons = check_strict_kids_safety(text)
        if not ok:
            return ModerationVerdict(verdict="block", reasons=reasons)
        return ModerationVerdict(verdict="ok", reasons=[])

    def check_image(self, file_bytes: bytes) -> ModerationVerdict:
        if not file_bytes or len(file_bytes) < 8:
            return ModerationVerdict(verdict="block", reasons=["пустой или повреждённый файл"])
        return ModerationVerdict(verdict="ok", reasons=[])
