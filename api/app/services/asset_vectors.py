from __future__ import annotations

import json
import math
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
ASSETS_2D_PATH = DATA_DIR / "assets_catalog.json"
ASSETS_3D_PATH = DATA_DIR / "models3d_catalog.json"
VECTOR_INDEX_PATH = DATA_DIR / "assets_vector_index.json"

# Семантические правила расширения запросов и разметки ассетов
DOMAIN_EXPANSIONS: list[tuple[str, tuple[str, ...], list[str]]] = [
    (
        "witcher_fantasy",
        (
            "ведьмак", "witcher", "геральт", "каэр", "цири", "аард", "игни", "квен", "гули", "упыр",
            "монстр", "чудовищ", "ближн", "melee", "фехт", "клинок", "клинк", "клеймор", "claymore",
            "меч", "sword", "рыцар", "knight", "фэнтез", "fantasy", "средневек", "medieval",
            "подземел", "dungeon", "замок", "castle", "орк", "orc", "скелет", "skeleton",
            "ведьм", "witch", "дракон", "dragon", "маг", "магия", "magic", "паладин",
            "гладиатор", "самура", "катана", "katana", "викинг", "viking", "топор", "копь", "щит",
        ),
        [
            "ведьмак", "witcher", "меч", "клеймор", "claymore", "longsword", "sword", "ближний", "melee",
            "рыцарь", "knight", "щит", "shield", "топор", "axe", "копьё", "spear", "кинжал", "dagger",
            "орк", "orc", "скелет", "skeleton", "зомби", "zombie", "призрак", "ghost", "ведьма", "witch",
            "зелье", "potion", "подземелье", "dungeon", "замок", "castle", "конь", "horse",
            "магия", "magic", "удар", "slash", "искры", "spark", "волна", "aura", "огонь", "flame",
            "манекен", "dummy", "ворота", "gate", "сундук", "chest", "знамя", "banner", "костёр", "bonfire",
        ],
    ),
    (
        "modern_shooter",
        (
            "кс", "cs", "cs2", "даст", "dust", "контер", "контр", "страйк", "спецназ", "swat", "арми",
            "военн", "автомат", "пулемет", "пулемёт", "винтовк", "снайпер", "пистолет", "дробовик",
            "гранат", "патрон", "огнестрел", "тактич", "бункер", "лазертаг", "хотлайн", "miami",
            "танк", "ракет", "снаряд", "взрыв", "боев",
        ),
        [
            "солдат", "soldier", "спецназ", "swat", "автомат", "rifle", "пистолет", "pistol",
            "снайпер", "sniper", "дробовик", "shotgun", "патроны", "ammo", "граната", "grenade",
            "танк", "tank", "ракета", "missile", "снаряд", "shell", "взрыв", "explosion",
            "ящик", "crate", "металл", "укрытие", "баррикада", "barricade", "бункер", "desert", "sand",
        ],
    ),
    (
        "scifi_space",
        (
            "косм", "галакт", "звезд", "звёзд", "планет", "нло", "астероид", "инопланет",
            "робот", "киборг", "дрон", "сканер", "мех", "бластер", "лазер", "scifi", "киберпанк", "неон",
        ),
        [
            "космос", "space", "звездолёт", "spaceship", "астронавт", "astronaut", "робот", "robot",
            "мех", "mech", "дрон", "drone", "бластер", "blaster", "лазер", "laser", "пришелец", "alien",
            "кибер", "cyber", "планета", "planet", "астероид", "meteor",
        ],
    ),
    (
        "racing_drift",
        (
            "дрифт", "drift", "гонк", "гонки", "ралли", "формул", "f1", "болид", "тачк",
            "машин", "авто", "трасс", "трек", "карт", "нитро", "асфальт", "шоссе", "байк", "мото",
        ),
        [
            "машина", "car", "болид", "race", "спорткар", "sports", "гонки", "racing", "карт", "kart",
            "мотоцикл", "moto", "асфальт", "asphalt", "трасса", "track", "дорога", "road",
            "конус", "cone", "нитро", "nitro", "поребрик", "curb",
        ],
    ),
    (
        "pirate_naval",
        (
            "пират", "корабл", "парус", "море", "океан", "рыб", "акул", "подвод", "флот", "капитан",
        ),
        [
            "пират", "pirate", "корабль", "ship", "парусник", "galleon", "лодка", "boat", "dinghy",
            "рыба", "fish", "акула", "shark", "дельфин", "dolphin", "океан", "sea", "пушка", "cannon",
        ],
    ),
    (
        "nature_farm_cozy",
        (
            "ферм", "урожа", "грядк", "огород", "еда", "кухн", "кафе", "пекар", "торт", "пицц",
            "питом", "кот", "собак", "животн", "динозавр", "дом", "интерьер", "мебел", "фея", "винкс",
            "одева", "больниц", "клиник", "врач", "дантист",
        ),
        [
            "ферма", "farm", "урожай", "wheat", "морковь", "carrot", "яблоко", "apple", "трактор", "tractor",
            "амбар", "barn", "еда", "food", "питомец", "pet", "кот", "cat", "собака", "dog",
            "динозавр", "dino", "trex", "дом", "house", "мебель", "sofa", "клиника", "clinic",
        ],
    ),
]

FIREARM_TOKENS = (
    "gun", "rifle", "pistol", "shotgun", "sniper", "smg", "uzi", "ammo", "grenade",
    "machinegun", "flamethrower", "rocketlauncher", "grenadelauncher", "blaster",
    "modular-sci-fi-guns", "turret", "bullet-shell", "bullet-gold-cartridge", "bullet-laser",
    "bullet-missile", "muzzle", "пулемет", "пулемёт", "автомат", "винтовка", "пистолет",
    "дробовик", "снайпер", "гранатомёт", "патрон", "бластер", "гильз",
)

MELEE_TOKENS = (
    "sword", "claymore", "longsword", "shortsword", "katana", "dagger", "axe", "hammer",
    "spear", "club", "scythe", "knife", "machete", "shield", "staff", "wand", "bow",
    "crossbow", "slash", "aura", "magic", "armor", "helmet", "knight", "orc", "skeleton",
    "witch", "dummy", "меч", "клеймор", "катана", "кинжал", "топор", "молот", "копь",
    "булава", "палица", "коса", "щит", "посох", "броня", "шлем", "рыцар", "орк",
    "ведьма", "ведьмак", "ближн", "взмах", "клинок",
)


def _has_token_match(hay: str, words_set: set[str], phrases: tuple[str, ...]) -> bool:
    for p in phrases:
        if "-" in p or " " in p:
            if p in hay:
                return True
        elif p in words_set or any(w.startswith(p) and len(p) >= 4 for w in words_set):
            return True
    return False


def _tokenize_words(text: str) -> list[str]:
    return [w for w in re.split(r"[^a-zа-яё0-9]+", (text or "").lower()) if len(w) >= 2]


def _char_ngrams(words: list[str]) -> list[str]:
    grams: list[str] = []
    for w in words:
        if len(w) < 3:
            continue
        padded = f"<{w}>"
        for i in range(len(padded) - 2):
            grams.append(f"c3:{padded[i:i+3]}")
        if len(w) >= 4:
            grams.append(f"p4:{w[:4]}")
    return grams


def _classify_asset_semantics(item: dict[str, Any], scope: str) -> tuple[list[str], str, list[str]]:
    aid = str(item.get("id") or "").lower()
    pack = str(item.get("pack") or "").lower()
    cat = str(item.get("category") or "").lower()
    role = str(item.get("role") or "").lower()
    tags_str = " ".join(str(t) for t in (item.get("tags") or [])).lower()
    hay = f"{aid} {item.get('name', '')} {pack} {cat} {role} {tags_str}".lower()

    words_set = set(_tokenize_words(hay))
    weapon_class = "none"
    if _has_token_match(hay, words_set, FIREARM_TOKENS) or re.search(r"\bm3d-q-modular-sci-fi-guns-ar-\d+\b", aid) or aid.startswith(("m3d-gun-", "m3d-k-weapon-", "m3d-q-modular-sci-fi-guns-", "m3d-blaster", "m3d-grenade")):
        if "knife" in aid:
            weapon_class = "melee"
        else:
            weapon_class = "firearm"
    elif "fish" not in aid and cat != "effects" and not aid.startswith(("hd-exp-", "anim-exp-", "anim-smoke-")) and (
        _has_token_match(hay, words_set, MELEE_TOKENS) or aid.startswith(("m3d-q-medieval-weapons-", "hd-wpn-sd-", "hd-wpn-sc-"))
    ):
        weapon_class = "melee"

    domains: list[str] = []
    extra_syn: list[str] = []

    if weapon_class == "melee" or (cat != "effects" and any(
        k in hay
        for k in (
            "medieval", "fantasy", "dungeon", "knight", "orc", "skeleton", "witch", "rpg",
            "scribble dungeons", "tiny dungeon", "rts medieval", "retro textures fantasy",
            "мини-арена", "mini-arena", "mini-dungeon", "claymore", "sword", "shield", "potion",
            "bonfire", "skull", "bones", "grave", "castle", "tower", "dummy", "banner",
        )
    )):
        domains.append("witcher_fantasy")
        extra_syn.extend([
            "ведьмак", "witcher", "фэнтези", "fantasy", "средневековье", "medieval",
            "ближний бой", "melee", "рыцарь", "knight",
        ])
        if aid in ("m3d-hero-knight", "m3d-q-single-knight-knightcharacter", "m3d-q-medieval-weapons-claymore", "m3d-q-medieval-weapons-sword-big", "m3d-q-medieval-weapons-shield-celtic-golden"):
            extra_syn.extend(["ведьмак", "witcher", "геральт", "серебряный меч", "чудовища"])
        if any(k in aid for k in ("orc", "skeleton", "zombie", "ghost", "witch", "spider", "wolf", "rat")):
            extra_syn.extend(["монстр", "тварь", "чудовище", "нежить", "враг", "босс", "гуль"])
        if aid in ("m3d-anim-horse", "m3d-q-animals-horse", "hd-animal-horse"):
            domains.append("witcher_fantasy")
            extra_syn.extend(["плотва", "лошадь", "конь", "ведьмак"])

    if weapon_class == "firearm" or any(
        k in hay for k in ("soldier", "swat", "tank", "military", "shooter", "desert", "barricade", "bunker", "rifle", "sniper", "crate-metal", "crate_metal", "взрыв", "explosion")
    ):
        if "fantasy" not in cat and "mini-arena" not in pack:
            domains.append("modern_shooter")
            extra_syn.extend(["шутер", "тактика", "кс2", "cs2", "спецназ", "dust2", "огонь", "взрыв"])

    if any(k in hay for k in ("space", "cyber", "robot", "mech", "alien", "astronaut", "uav", "drone", "laser", "blaster", "planet", "meteor", "spaceship")):
        domains.append("scifi_space")
        extra_syn.extend(["космос", "фантастика", "киберпанк", "робот", "дрон", "лазер"])

    if any(k in hay for k in ("car", "race", "racing", "drift", "kart", "moto", "asphalt", "curb", "nitro", "cone", "taxi", "police", "suv", "truck")):
        domains.append("racing_drift")
        extra_syn.extend(["гонки", "дрифт", "трасса", "болид", "дорога"])

    if any(k in hay for k in ("pirate", "ship", "boat", "watercraft", "fish", "shark", "dolphin", "whale", "sea", "naval")):
        domains.append("pirate_naval")
        extra_syn.extend(["море", "пираты", "корабль", "океан"])

    if any(k in hay for k in ("farm", "crop", "food", "bakery", "clinic", "dino", "pet", "cube-pets", "interior", "house", "holiday", "winter", "tree", "nature")):
        domains.append("nature_farm_cozy")

    if aid.startswith("anim-fx-") or aid.startswith("anim-exp-") or aid.startswith("anim-smoke-") or any(
        k in hay for k in ("slash", "magic", "spark", "aura", "flame", "explosion")
    ):
        domains.append("effects_vfx")
        if any(k in aid for k in ("slash", "magic", "spark", "aura", "flame")):
            domains.append("witcher_fantasy")
            extra_syn.extend(["ближний бой", "знак", "аард", "игни", "квен", "удар мечом"])

    if not domains:
        domains.append("universal")

    return list(dict.fromkeys(domains)), weapon_class, extra_syn


def _item_doc_tokens(item: dict[str, Any], scope: str, extra_syn: list[str], domains: list[str], weapon_class: str) -> Counter[str]:
    base_parts = [
        str(item.get("id", "")).replace("-", " "),
        str(item.get("name", "")),
        str(item.get("category", "")),
        str(item.get("role", "")),
        str(item.get("pack", "")),
        " ".join(str(t) for t in (item.get("tags") or [])),
        " ".join(str(a) for a in (item.get("animations") or [])),
        " ".join(extra_syn),
        " ".join(domains),
    ]
    if weapon_class == "melee":
        base_parts.append("оружие ближнего боя клинок melee")
    elif weapon_class == "firearm":
        base_parts.append("огнестрельное оружие firearm пушка пулемет")
    if item.get("animations") or item.get("kind") == "animation":
        base_parts.append("анимация animated скелет")

    words = _tokenize_words(" ".join(base_parts))
    ngrams = _char_ngrams(words)
    # Weight exact words slightly higher than character n-grams
    counts: Counter[str] = Counter()
    for w in words:
        counts[w] += 1.6
    for ng in ngrams:
        counts[ng] += 0.45
    return counts


def build_vector_index(save: bool = True) -> dict[str, Any]:
    raw2 = json.loads(ASSETS_2D_PATH.read_text(encoding="utf-8"))
    raw3 = json.loads(ASSETS_3D_PATH.read_text(encoding="utf-8"))
    items_2d = raw2["assets"] if isinstance(raw2, dict) else raw2
    items_3d = raw3["models"] if isinstance(raw3, dict) else raw3

    docs: list[tuple[str, str, dict[str, Any], Counter[str], list[str], str]] = []
    df: Counter[str] = Counter()

    for scope, pool in (("2d", items_2d), ("3d", items_3d)):
        for it in pool:
            aid = str(it.get("id") or "")
            if not aid:
                continue
            domains, w_cls, extra_syn = _classify_asset_semantics(it, scope)
            tf = _item_doc_tokens(it, scope, extra_syn, domains, w_cls)
            for term in tf:
                df[term] += 1
            docs.append((scope, aid, it, tf, domains, w_cls))

    n_docs = max(1, len(docs))
    idf: dict[str, float] = {
        term: round(math.log((n_docs + 1.0) / (freq + 1.0)) + 1.0, 4)
        for term, freq in df.items()
        if freq <= int(n_docs * 0.85)
    }

    records: list[dict[str, Any]] = []
    for scope, aid, it, tf, domains, w_cls in docs:
        weights: dict[str, float] = {}
        norm_sq = 0.0
        for term, cnt in tf.items():
            w = cnt * idf.get(term, 1.0)
            if w <= 0:
                continue
            weights[term] = w
            norm_sq += w * w
        norm = math.sqrt(norm_sq) or 1.0
        # Keep top 48 weighted vector components per asset to keep index compact & blazing fast
        top_vec = {
            k: round(v / norm, 4)
            for k, v in sorted(weights.items(), key=lambda kv: kv[1], reverse=True)[:48]
        }
        records.append({
            "id": aid,
            "scope": scope,
            "kind": it.get("kind", "glb" if scope == "3d" else "sprite"),
            "role": it.get("role", ""),
            "category": it.get("category", ""),
            "name": it.get("name", aid),
            "animated": bool(it.get("animations") or it.get("kind") == "animation"),
            "domains": domains,
            "weapon_class": w_cls,
            "search_text": f"{aid} {it.get('name', '')} {it.get('category', '')} {' '.join(str(t) for t in (it.get('tags') or []))}".lower(),
            "vec": top_vec,
        })

    payload = {
        "version": 1,
        "count": len(records),
        "idf": idf,
        "records": records,
    }
    if save:
        VECTOR_INDEX_PATH.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    return payload


@lru_cache(maxsize=1)
def load_vector_index() -> dict[str, Any]:
    if VECTOR_INDEX_PATH.exists():
        try:
            data = json.loads(VECTOR_INDEX_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("records") and data.get("idf"):
                return data
        except Exception:
            pass
    return build_vector_index(save=True)


def invalidate_vector_index_cache() -> None:
    load_vector_index.cache_clear()


def detect_query_intent(query: str) -> tuple[list[str], set[str], str]:
    low = (query or "").lower()
    words = _tokenize_words(low)
    matched_domains: set[str] = set()
    expanded = list(words)

    for dom, triggers, extras in DOMAIN_EXPANSIONS:
        if any(t in low for t in triggers):
            matched_domains.add(dom)
            for ex in extras:
                expanded.extend(_tokenize_words(ex))

    weapon_intent = "neutral"
    melee_hits = any(
        k in low
        for k in (
            "ведьмак", "witcher", "ближн", "melee", "меч", "клинок", "клинк", "клеймор",
            "катана", "топор", "копь", "кинжал", "булав", "рыцар", "фехт", "гладиатор",
            "средневек", "самура", "викинг", "фэнтез", "дуэл",
        )
    )
    firearm_hits = any(
        k in low
        for k in (
            "кс", "cs", "даст", "dust", "шутер", "пулемет", "пулемёт", "автомат",
            "снайпер", "винтовк", "пистолет", "дробовик", "бластер", "лазертаг", "спецназ",
        )
    )
    if melee_hits and not firearm_hits:
        weapon_intent = "melee"
    elif firearm_hits and not melee_hits:
        weapon_intent = "firearm"

    return expanded, matched_domains, weapon_intent


def vector_search(
    query: str,
    scope: str = "all",
    limit: int = 40,
    role_filter: str | None = None,
) -> list[dict[str, Any]]:
    idx = load_vector_index()
    idf: dict[str, float] = idx["idf"]
    records: list[dict[str, Any]] = idx["records"]

    q_raw_words = _tokenize_words(query)
    q_words, q_domains, weapon_intent = detect_query_intent(query)
    if not q_words:
        return []
    q_ngrams = _char_ngrams(q_words)
    q_tf: Counter[str] = Counter()
    for w in q_words:
        q_tf[w] += 1.8
    for ng in q_ngrams:
        q_tf[ng] += 0.45

    q_vec: dict[str, float] = {}
    q_norm_sq = 0.0
    for term, cnt in q_tf.items():
        val = cnt * idf.get(term, 1.2)
        q_vec[term] = val
        q_norm_sq += val * val
    q_norm = math.sqrt(q_norm_sq) or 1.0
    for k in list(q_vec.keys()):
        q_vec[k] /= q_norm

    low_q = (query or "").lower()
    wants_sea = "pirate_naval" in q_domains or any(k in low_q for k in ("рыб", "море", "океан", "аквариум"))
    wants_space = "scifi_space" in q_domains or any(k in low_q for k in ("косм", "нло", "робот", "дрон", "планет", "истребител"))
    wants_racing = "racing_drift" in q_domains
    wants_tank = any(k in low_q for k in ("танк", "бтр", "военн"))
    wants_fantasy = "witcher_fantasy" in q_domains or weapon_intent == "melee"

    scored: list[tuple[float, dict[str, Any]]] = []
    for rec in records:
        if scope != "all" and rec["scope"] != scope:
            continue
        if role_filter and rec.get("role") != role_filter:
            continue

        vec = rec["vec"]
        dot = 0.0
        for term, qw in q_vec.items():
            rv = vec.get(term)
            if rv:
                dot += qw * rv

        # Прямое совпадение слов запроса пользователя (защищает точные совпадения вроде танк/рыцарь/туманность)
        hay_txt = rec.get("search_text") or f"{rec['id']} {rec.get('name', '')}".lower()
        direct_bonus = 0.0
        for qw in q_raw_words:
            if len(qw) < 3:
                continue
            if qw in hay_txt:
                direct_bonus += 0.42
            elif len(qw) >= 5 and qw[:5] in hay_txt:
                direct_bonus += 0.24

        item_domains = set(rec.get("domains") or [])
        w_cls = rec.get("weapon_class", "none")

        domain_bonus = 0.0
        if q_domains:
            overlap = len(q_domains & item_domains)
            if overlap > 0:
                domain_bonus += 0.34 * overlap
            elif "universal" not in item_domains:
                domain_bonus -= 0.16

        # Жёсткий анти-коллизионный фильтр сеттинга и класса оружия!
        penalty = 0.0
        if weapon_intent == "melee" or wants_fantasy:
            if w_cls == "firearm":
                penalty += 2.5
            if "modern_shooter" in item_domains and "witcher_fantasy" not in item_domains:
                penalty += 1.3
            if "scifi_space" in item_domains and "witcher_fantasy" not in item_domains:
                penalty += 0.9
            if rec["id"].startswith(("hd-clinic-", "hd-veh-", "anim-bot-", "m3d-q-tank-", "m3d-k-train-", "m3d-q-cute-fish-", "m3d-q-fish-")) or "medical" in rec.get("category", ""):
                penalty += 1.4
        elif weapon_intent == "firearm":
            if w_cls == "melee" and "witcher_fantasy" in item_domains:
                penalty += 0.95

        if not wants_sea and (rec["id"].startswith("hd-sea-") or ("pirate_naval" in item_domains and not q_domains & item_domains)):
            penalty += 0.8
        if not wants_space and ("scifi_space" in item_domains and not q_domains & item_domains):
            penalty += 0.65
        if not wants_racing and not wants_tank and not wants_space and rec["id"].startswith(("hd-veh-", "m3d-car-", "m3d-k-toy-car-")):
            penalty += 0.7

        anim_bonus = 0.05 if (rec.get("animated") and rec.get("role") in ("hero", "enemy", "")) else 0.0
        total = dot + direct_bonus + domain_bonus + anim_bonus - penalty
        scored.append((total, rec))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    out: list[dict[str, Any]] = []
    for sc, rec in scored[:limit]:
        out.append({**rec, "score": round(sc, 4)})
    return out
