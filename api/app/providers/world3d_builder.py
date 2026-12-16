from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

from app.services.asset_vectors import vector_search

_CATALOG_PATH = Path(__file__).resolve().parents[1] / "data" / "assets_catalog.json"
_3D_CATALOG_PATH = Path(__file__).resolve().parents[1] / "data" / "models3d_catalog.json"
_3D_CACHE: list[dict[str, Any]] | None = None
_TEX_CACHE: list[dict[str, Any]] | None = None


def _load_catalog() -> list[dict[str, Any]]:
    try:
        payload = json.loads(_CATALOG_PATH.read_text(encoding="utf-8"))
        return list(payload.get("assets") or [])
    except Exception:
        return []


def load_3d_assets_catalog() -> list[dict[str, Any]]:
    global _3D_CACHE
    if _3D_CACHE is None:
        try:
            payload = json.loads(_3D_CATALOG_PATH.read_text(encoding="utf-8"))
            _3D_CACHE = list(payload.get("models") or [])
        except Exception:
            _3D_CACHE = []
    return _3D_CACHE


def load_textures_catalog() -> list[dict[str, Any]]:
    global _TEX_CACHE
    if _TEX_CACHE is None:
        _TEX_CACHE = [a for a in _load_catalog() if a.get("kind") == "texture"]
    return _TEX_CACHE


def is_3d_idea(idea: str) -> bool:
    low = (idea or "").lower()
    return bool(
        re.search(r"(?:^|[^a-zа-яё0-9])(3d|3д|three\.?js|webgl)(?:$|[^a-zа-яё0-9])", low)
        or any(
            k in low
            for k in (
                "трёхмерн",
                "трехмерн",
                "от первого лица",
                "от третьего лица",
                "воксел",
                "voxel",
            )
        )
    )


def infer_3d_genre(idea: str) -> str:
    low = (idea or "").lower()
    if any(
        k in low
        for k in (
            "шутер",
            "стрел",
            "лазертаг",
            "кс",
            "cs",
            "даст",
            "dust",
            "хотлайн",
            "fps",
            "от первого лица",
            "автомат",
            "снайпер",
            "пистолет",
            "прицел",
            "бластер",
        )
    ):
        return "shooter3d"
    if any(k in low for k in ("дрифт", "бочк", "боком", "болид", "ралли", "машин", "автомобил", "мотоцикл", "f1", "racing", "тачк", "гонк", "гонки")) or re.search(r"\bавто\b", low):
        return "racing3d"
    if any(k in low for k in ("майнкрафт", "крафт", "шахт", "воксел", "копа", "кирк", "алмаз", "voxel")):
        return "craft3d"
    if any(k in low for k in ("раннер", "монорельс", "сабвей", "бег по полос", "беги")):
        return "runner3d"
    if any(k in low for k in ("космолет", "космолёт", "истребител", "звездолет", "звёздолёт", "астероид", "орбит", "галакт", "космос")) and not any(
        k in low for k in ("паркур", "обби", "платформ", "шутер", "стрел", "арен")
    ):
        return "space3d"
    if any(k in low for k in ("зомб", "арен", "босс", "танк")) and not any(
        k in low for k in ("ведьмак", "witcher", "меч", "клинок", "ближн", "рыцар", "катана")
    ):
        return "shooter3d"
    return "obby3d"


def _infer_sky_and_textures(idea: str, genre: str) -> tuple[str, str, str, str]:
    """Возвращает (skyPreset, groundTexture, wallTexture, theme)."""
    low = (idea or "").lower()
    if any(k in low for k in ("косм", "галакт", "орбит", "лун", "марс", "звезд", "звёзд", "нло")):
        return "space", "tex-space-deep-blue", "tex-metal-bunker", "space"
    if any(k in low for k in ("зим", "снег", "лед", "лёд", "аркти", "мороз")):
        return "winter", "tex-snow", "tex-ice", "winter"
    if any(k in low for k in ("кибер", "неон", "будущ", "робот", "дрон", "сканер", "аркад")):
        return "cyber", "tex-cyber-grid", "tex-metal-bunker", "robots"
    if any(k in low for k in ("лав", "вулкан", "ад", "огон", "огн", "дракон")):
        return "lava", "tex-volcano-rock", "tex-brick-castle", "castle"
    if any(k in low for k in ("даст", "dust", "пустын", "песок", "кактус", "егип")):
        return "sunset", "tex-sand", "tex-retro-wall-sand", "castle"
    if any(k in low for k in ("ноч", "призрак", "зомб", "особняк", "хоррор", "кладбищ")):
        return "night", "tex-dungeon-stone", "tex-brick-castle", "castle"
    if genre == "racing3d":
        return "sunset", "tex-asphalt", "tex-race-curb", "robots"
    if genre == "space3d":
        return "space", "tex-space-stars", "tex-metal-bunker", "space"
    if genre == "craft3d":
        return "day", "tex-vx-dirt-grass", "tex-vx-oak-log", "forest"
    return "day", "tex-grass", "tex-brick-castle", "forest"


def search_3d_assets_for_idea(idea: str) -> dict[str, Any]:
    models = load_3d_assets_catalog()
    textures = load_textures_catalog()
    by_id_3d = {str(m["id"]): m for m in models}
    by_id_tex = {str(t["id"]): t for t in textures}

    vec_3d = vector_search(idea or "игра", scope="3d", limit=len(models) or 520)
    vec_2d = vector_search(idea or "текстура", scope="2d", limit=360)

    by_role: dict[str, list[dict[str, Any]]] = {
        "hero": [],
        "enemy": [],
        "vehicle": [],
        "item": [],
        "weapon": [],
        "prop": [],
    }
    score_by_id: dict[str, float] = {}
    for rec in vec_3d:
        mid = str(rec.get("id") or "")
        m = by_id_3d.get(mid)
        if not m:
            continue
        sc = float(rec.get("score") or 0.0)
        score_by_id[mid] = sc
        r = str(m.get("role") or "prop")
        bucket = by_role.setdefault(r, [])
        # Отсекаем штрафные ассеты из чужих эпох (например, огнестрел для Ведьмака), если уже набрали релевантные
        if sc < -0.25 and len(bucket) >= 3:
            continue
        bucket.append(m)

    for m in models:
        mid = str(m.get("id") or "")
        if mid not in score_by_id:
            r = str(m.get("role") or "prop")
            by_role.setdefault(r, []).append(m)

    picked_tex: list[dict[str, Any]] = []
    seen_tex: set[str] = set()
    for rec in vec_2d:
        tid = str(rec.get("id") or "")
        t = by_id_tex.get(tid)
        if t and tid not in seen_tex:
            seen_tex.add(tid)
            picked_tex.append(t)
    for t in textures:
        tid = str(t.get("id") or "")
        if tid not in seen_tex:
            seen_tex.add(tid)
            picked_tex.append(t)

    return {
        "roles": {k: v[:10] for k, v in by_role.items()},
        "textures": picked_tex[:12],
        "all_model_ids": {str(m["id"]) for m in models},
        "all_tex_ids": {str(t["id"]) for t in textures},
    }


def build_world3d_for_idea(idea: str, genre_override: str | None = None) -> dict[str, Any]:
    genre = genre_override if genre_override in (
        "obby3d", "racing3d", "shooter3d", "runner3d", "craft3d", "space3d"
    ) else infer_3d_genre(idea)
    sky, ground_tex, wall_tex, _ = _infer_sky_and_textures(idea, genre)
    matched = search_3d_assets_for_idea(idea)
    roles = matched["roles"]
    low = (idea or "").lower()
    seed = int(hashlib.sha256(f"{genre}:{idea}".encode()).hexdigest()[:8], 16)

    def pick_from_role(role: str, fallback: str) -> str:
        pool = roles.get(role) or []
        return str(pool[0]["id"]) if pool else fallback

    # Выбор тематических моделей под запрос
    hero_model = "m3d-hero-platformer"
    if any(k in low for k in ("косм", "астронавт", "скафандр")):
        hero_model = "m3d-hero-astronaut"
    elif any(k in low for k in ("рыцар", "замок", "меч", "фэнтез", "ведьмак", "ближн", "клинок", "дуэл", "гладиатор", "самура")):
        hero_model = "m3d-hero-knight"
    elif any(k in low for k in ("кот", "кошк")):
        hero_model = "m3d-pet-cat"
    elif any(k in low for k in ("собак", "пёс", "пес")):
        hero_model = "m3d-pet-dog"
    elif any(k in low for k in ("панд",)):
        hero_model = "m3d-pet-panda"
    elif any(k in low for k in ("лис",)):
        hero_model = "m3d-pet-fox"
    elif any(k in low for k in ("робот", "кибер", "майнкрафт")):
        hero_model = "m3d-hero-robot"

    enemy_model = "m3d-enemy-flying"
    boss_model = "m3d-enemy-orc"
    if sky == "space" or genre == "space3d":
        enemy_model = "m3d-enemy-alien"
        boss_model = "m3d-space-cargo"
    elif any(k in low for k in ("зомб", "выжив", "майнкрафт")):
        enemy_model = "m3d-enemy-zombie"
        boss_model = "m3d-enemy-skeleton"
    elif any(k in low for k in ("призрак", "особняк", "скелет")):
        enemy_model = "m3d-enemy-ghost"
        boss_model = "m3d-enemy-skeleton"
    elif any(k in low for k in ("рыцар", "замок", "орк", "дракон", "ведьмак", "ближн", "клинок", "меч")):
        enemy_model = "m3d-k-mini-dungeon-character-orc"
        boss_model = "m3d-enemy-skeleton"
    elif any(k in low for k in ("турел", "бункер", "лазер", "кс", "cs", "даст")):
        enemy_model = "m3d-enemy-turret" if seed % 2 == 0 else "m3d-enemy-flying"
        boss_model = "m3d-enemy-orc"

    if genre == "racing3d":
        car_model = (
            "m3d-car-moto" if "мото" in low
            else "m3d-car-future" if sky in ("cyber", "space")
            else "m3d-car-police" if "полиц" in low
            else "m3d-car-sports" if "спорт" in low
            else "m3d-car-race"
        )
        prop_pool = ["m3d-tree-palm", "m3d-cactus"] if sky == "sunset" else (
            ["m3d-tree-snow", "m3d-building-city"] if sky == "winter" else ["m3d-tree-pine", "m3d-building-skyscraper", "m3d-building-city"]
        )
        obstacles = []
        collectibles = []
        for idx in range(18):
            z_pos = -22 - idx * 14
            lane_x = (-3.6, 0.0, 3.6)[(seed + idx) % 3]
            if idx % 3 == 0:
                obstacles.append({
                    "x": lane_x, "y": 0.0, "z": z_pos, "w": 1.6, "h": 1.4, "d": 2.8,
                    "kind": "crate" if idx % 6 == 0 else "wall",
                    "model": "m3d-cone" if idx % 2 == 0 else "m3d-barrier",
                })
            else:
                collectibles.append({
                    "x": lane_x, "y": 1.0, "z": z_pos,
                    "kind": "nitro" if idx % 5 == 0 else "coin",
                    "value": 35 if idx % 5 == 0 else 25,
                    "model": "m3d-star" if idx % 5 == 0 else "m3d-coin",
                })
        if any(k in low for k in ("дрифт", "бочк", "боком", "занос", "кольцев", "поворот")):
            drift_code3d = """
let car, chassis, wheels = [], trackObj, rivals = [], pickups = [], score = 0, driftPts = 0, combo = 1, comboT = 0, nitro = 100, hp = 5, lap = 1, gateIdx = 1, invuln = 0;
const TRACK_PTS = [
  {x: 0, z: 0}, {x: 52, z: -20}, {x: 78, z: -72}, {x: 48, z: -124},
  {x: -14, z: -136}, {x: -64, z: -96}, {x: -54, z: -36}
];
function init(api) {
  api.setSky('sunset');
  api.createGround(380, 'tex-grass', 0xffffff);
  trackObj = api.createTrackMesh(TRACK_PTS, 14, 'tex-asphalt', true);
  car = { x: 0, y: 0, z: 0, vx: 0, vz: 0, angle: Math.atan2(52, -20), skidT: 0 };
  chassis = api.loadModel('""" + car_model + """', 3.0, 0x22c55e);
  chassis.position.set(car.x, 0, car.z);
  chassis.rotation.y = car.angle;

  const props = ['m3d-light-post', 'm3d-building-city', 'm3d-tree-pine', 'm3d-building-skyscraper'];
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    const pt = trackObj.samplePoint(t);
    const tang = trackObj.sampleTangent(t);
    const side = i % 2 === 0 ? 1 : -1;
    const px = pt.x + (-tang.z) * side * 17.5;
    const pz = pt.z + tang.x * side * 17.5;
    const pGrp = api.loadModel(props[i % props.length], props[i % props.length].includes('building') ? 6.0 : 4.5, 0x64748b);
    pGrp.position.set(px, 0, pz);
  }

  rivals = [
    { mesh: api.loadModel('m3d-car-taxi', 2.9, 0xfacc15), t: 0.08, speed: 0.042 },
    { mesh: api.loadModel('m3d-car-police', 2.9, 0x38bdf8), t: 0.19, speed: 0.046 },
    { mesh: api.loadModel('m3d-car-sports', 2.9, 0xef4444), t: 0.34, speed: 0.048 }
  ];
  pickups = [];
  for (let i = 0; i < 10; i++) {
    const t = (i + 0.5) / 10;
    const pt = trackObj.samplePoint(t);
    const m = api.loadModel(i % 3 === 0 ? 'm3d-star' : 'm3d-coin', 1.4, 0xfacc15);
    m.position.set(pt.x, 1.0, pt.z);
    pickups.push({ mesh: m, x: pt.x, z: pt.z, kind: i % 3 === 0 ? 'nitro' : 'coin', taken: false });
  }
  api.showDialogue('Дрифт-инженер', 'W — газ, A/D — руль, Пробел — ручник для заноса боком, Shift — нитро!');
}
function update(api, dt) {
  if (invuln > 0) invuln -= dt;
  const throttle = api.axisY();
  const steer = -api.axisX();
  const handbrake = api.pressed('Space');
  const boost = api.pressed('Shift') && nitro > 4;
  if (boost) nitro = Math.max(0, nitro - 26 * dt);
  else nitro = Math.min(100, nitro + 8 * dt);

  const fx = Math.sin(car.angle), fz = Math.cos(car.angle);
  const rx = fz, rz = -fx;
  const spd = Math.hypot(car.vx, car.vz);
  const turnMult = (spd > 2 ? 1 : 0.35) * (handbrake ? 1.48 : 1.0);
  car.angle += steer * 2.75 * turnMult * dt;

  const accel = (boost ? 48 : 31) * throttle;
  car.vx += fx * accel * dt;
  car.vz += fz * accel * dt;

  const latVel = car.vx * rx + car.vz * rz;
  const latGrip = handbrake ? 1.5 : 4.8;
  car.vx -= rx * latVel * Math.min(1, latGrip * dt);
  car.vz -= rz * latVel * Math.min(1, latGrip * dt);
  car.vx *= Math.pow(0.42, dt);
  car.vz *= Math.pow(0.42, dt);

  const maxSpd = boost ? 38 : 29;
  const vLen = Math.hypot(car.vx, car.vz);
  if (vLen > maxSpd) { car.vx = (car.vx / vLen) * maxSpd; car.vz = (car.vz / vLen) * maxSpd; }

  car.x += car.vx * dt;
  car.z += car.vz * dt;
  const cp = trackObj.closestPoint(car.x, car.z);
  if (!cp.onTrack && cp.point) {
    // Мягкий отбойник по краям 3D-трека возвращает машину к асфальту
    car.x = api.lerp(car.x, cp.point.x, Math.min(1, dt * 2.5));
    car.z = api.lerp(car.z, cp.point.z, Math.min(1, dt * 2.5));
    car.vx *= Math.pow(0.45, dt);
    car.vz *= Math.pow(0.45, dt);
  }
  if (Math.abs(cp.t - ((gateIdx % TRACK_PTS.length) / TRACK_PTS.length)) < 0.08) {
    gateIdx++;
    score += 75;
    api.playSound('coin');
    if (gateIdx % TRACK_PTS.length === 0) lap++;
  }

  const isDrifting = Math.abs(latVel) > 4.2 && vLen > 6.5;
  const lean = isDrifting ? -steer * 0.12 : 0;
  chassis.position.set(car.x, 0, car.z);
  chassis.rotation.y = car.angle;
  chassis.rotation.z = api.lerp(chassis.rotation.z, lean, dt * 8);

  if (isDrifting) {
    comboT = 2.1;
    const add = Math.round(Math.abs(latVel) * combo * dt * 2.2);
    driftPts += add;
    score += add;
    if (driftPts > combo * 260 && combo < 6) combo++;
    car.skidT += dt;
    if (car.skidT > 0.05) {
      car.skidT = 0;
      api.spawnSkidMark(car.x - fx * 1.1 + rx * 0.65, car.z - fz * 1.1 + rz * 0.65, -car.angle, 0.34, 1.0);
      api.spawnSkidMark(car.x - fx * 1.1 - rx * 0.65, car.z - fz * 1.1 - rz * 0.65, -car.angle, 0.34, 1.0);
      api.spawnParticles(car.x - fx * 1.3, 0.3, car.z - fz * 1.3, 0xe2e8f0, 3);
    }
  } else {
    comboT = Math.max(0, comboT - dt);
    if (comboT <= 0) combo = 1;
  }

  for (const rv of rivals) {
    rv.t = (rv.t + rv.speed * dt) % 1;
    const pt = trackObj.samplePoint(rv.t);
    const tg = trackObj.sampleTangent(rv.t);
    rv.mesh.position.set(pt.x, 0, pt.z);
    rv.mesh.rotation.y = Math.atan2(tg.x, tg.z);
    if (api.dist2d(car.x, car.z, pt.x, pt.z) < 2.6 && invuln <= 0) {
      hp--; invuln = 1.0; combo = 1; api.playSound('hit');
      api.spawnParticles(car.x, 0.8, car.z, 0xef4444, 10);
    }
  }
  for (const pk of pickups) {
    if (pk.taken) continue;
    pk.mesh.rotation.y += dt * 2.4;
    if (api.dist2d(car.x, car.z, pk.x, pk.z) < 2.8) {
      pk.taken = true; pk.mesh.visible = false;
      if (pk.kind === 'nitro') nitro = Math.min(100, nitro + 45);
      else score += 120;
      api.playSound('coin');
    }
  }

  api.followCamera(chassis, { dist: 11.5, height: 4.9, lookAhead: 5.5, stiffness: 0.14 });
  const markers = rivals.map(r => ({ x: r.mesh.position.x, z: r.mesh.position.z, color: '#EF4444', r: 2.8 }));
  api.drawMinimap(car.x, car.z, markers, 110);
  const prog = Math.min(100, Math.round((score / 2800) * 100));
  api.setHud({ score, hp, progress: prog, label: 'Дрифт x' + combo + ' · Нитро ' + Math.round(nitro) + '% · Круг ' + lap });
  if (hp <= 0) return api.lose('Болид выбыл с 3D-трассы!', score);
  if (score >= 2800) return api.win('Легенда 3D-дрифта! Все заносы пройдены!', score + hp * 80);
}
""".strip()
            return {
                "genre": "racing3d",
                "subtitle": "3D-дрифт боком по ночной кольцевой трассе с ручником, дымом и нитро.",
                "controlsHint": "W/S — газ/тормоз, A/D — руль, Пробел — ручник (занос боком), Shift — нитро",
                "mapDescription": "Замкнутый кольцевой 3D-трек с 7 поворотами, красно-белыми поребриками, соперниками, звёздами нитро и чекпоинтами.",
                "uiDescription": "HUD показывает очки дрифта, HP, прогресс до победы (2800), множитель заноса x1..x6 и радар трассы.",
                "code3d": drift_code3d,
                "cameraMode": "chase",
                "skyPreset": "sunset",
                "groundTexture": "tex-asphalt",
                "wallTexture": "tex-race-curb",
                "heroModel": car_model,
                "enemyModel": "m3d-car-police",
                "bossModel": "m3d-car-sports",
                "collectibleModel": "m3d-coin",
                "goalModel": "m3d-flag-checkers",
                "propModels": prop_pool,
                "physics": {"gravity": 24.0, "jumpForce": 10.0, "moveSpeed": 22.0, "playerHp": 5},
                "goalType": "finish_race",
                "targetScore": 2800,
                "targetDistance": 280,
                "platforms": [],
                "collectibles": collectibles,
                "enemies": [
                    {"x": -3.5, "y": 0.0, "z": -35, "hp": 3, "speed": 11.0, "behavior": "patrol", "model": "m3d-car-taxi", "name": "Соперник 1"},
                    {"x": 3.5, "y": 0.0, "z": -65, "hp": 3, "speed": 12.5, "behavior": "patrol", "model": "m3d-car-police", "name": "Перехватчик"},
                ],
                "obstacles": obstacles,
                "dialogues": [
                    {"trigger": "start", "speaker": "Штурман", "text": "Входи в повороты с Пробелом — копи очки бокового заноса!"},
                ],
            }
        return {
            "genre": "racing3d",
            "subtitle": "3D гоночный заезд на трассе с нитро, трафиком и финишной аркой.",
            "controlsHint": "A/D или ◀/▶ — руль, W/S — газ и тормоз, Пробел — нитро-ускорение",
            "cameraMode": "chase",
            "skyPreset": sky,
            "groundTexture": "tex-asphalt",
            "wallTexture": "tex-race-curb",
            "heroModel": car_model,
            "enemyModel": "m3d-car-police",
            "bossModel": "m3d-car-firetruck",
            "collectibleModel": "m3d-coin",
            "goalModel": "m3d-flag-checkers",
            "propModels": prop_pool,
            "physics": {"gravity": 24.0, "jumpForce": 10.0, "moveSpeed": 22.0, "playerHp": 5},
            "goalType": "finish_race",
            "targetScore": 300,
            "targetDistance": 280,
            "platforms": [],
            "collectibles": collectibles,
            "enemies": [
                {"x": -3.5, "y": 0.0, "z": -35, "hp": 3, "speed": 11.0, "behavior": "patrol", "model": "m3d-car-taxi", "name": "Соперник 1"},
                {"x": 3.5, "y": 0.0, "z": -65, "hp": 3, "speed": 12.5, "behavior": "patrol", "model": "m3d-car-sports", "name": "Соперник 2"},
                {"x": 0.0, "y": 0.0, "z": -95, "hp": 3, "speed": 13.5, "behavior": "patrol", "model": "m3d-car-police", "name": "Перехватчик"},
            ],
            "obstacles": obstacles,
            "dialogues": [
                {"trigger": "start", "speaker": "Штурман", "text": "Трасса свободна! Объезжай конусы и жми Пробел для нитро."},
                {"trigger": "win", "speaker": "Комментатор", "text": "Финишная черта пройдена! Ты чемпион 3D-заезда!"},
            ],
        }

    if genre == "space3d":
        ship_model = "m3d-space-speeder" if "спидер" in low else "m3d-space-racer"
        obstacles = []
        collectibles = []
        for i in range(16):
            ang = (i * 1.15) + (seed % 5)
            rx = round(((i % 5) - 2) * 5.2 + (seed % 3) - 1, 1)
            ry = round(2.5 + (i % 4) * 2.2, 1)
            rz = -24 - i * 13
            if i % 4 == 0:
                obstacles.append({"x": rx, "y": ry, "z": rz, "w": 3.2, "h": 3.2, "d": 3.2, "kind": "ring", "model": "m3d-star"})
                collectibles.append({"x": rx, "y": ry, "z": rz, "kind": "nitro", "value": 40, "model": "m3d-star"})
            else:
                obstacles.append({"x": rx, "y": ry, "z": rz, "w": 2.4, "h": 2.4, "d": 2.4, "kind": "rock", "model": "m3d-rock-space"})
                if i % 2 == 1:
                    collectibles.append({"x": -rx * 0.7, "y": ry + 1.0, "z": rz - 4, "kind": "jewel", "value": 30, "model": "m3d-jewel"})
        return {
            "genre": "space3d",
            "subtitle": "3D космический перехватчик: лавируй среди метеоритов, сбивай НЛО и крейсер!",
            "controlsHint": "WASD / Стрелки — манёвры, Пробел / клик — лазер, Shift — форсаж",
            "cameraMode": "chase",
            "skyPreset": "space",
            "groundTexture": "tex-space-stars",
            "wallTexture": "tex-cyber-grid",
            "heroModel": ship_model,
            "enemyModel": "m3d-enemy-alien",
            "bossModel": "m3d-space-cargo",
            "collectibleModel": "m3d-jewel",
            "goalModel": "m3d-flag",
            "propModels": ["m3d-rock-space", "m3d-rock-crystal"],
            "physics": {"gravity": 0.0, "jumpForce": 10.0, "moveSpeed": 14.0, "playerHp": 6},
            "goalType": "defeat_all",
            "targetScore": 350,
            "targetDistance": 260,
            "platforms": [],
            "collectibles": collectibles,
            "enemies": [
                {"x": -6, "y": 4, "z": -38, "hp": 3, "speed": 5.5, "behavior": "shooter", "model": "m3d-enemy-alien", "name": "Разведчик"},
                {"x": 6, "y": 6, "z": -56, "hp": 3, "speed": 6.0, "behavior": "shooter", "model": "m3d-enemy-flying", "name": "Дрон"},
                {"x": 0, "y": 5, "z": -78, "hp": 4, "speed": 6.5, "behavior": "chase", "model": "m3d-enemy-alien", "name": "Перехватчик"},
                {"x": 0, "y": 6, "z": -110, "hp": 12, "speed": 4.5, "behavior": "shooter", "model": "m3d-space-cargo", "boss": True, "name": "Крейсер НЛО"},
            ],
            "obstacles": obstacles,
            "dialogues": [
                {"trigger": "start", "speaker": "Бортовой ИИ", "text": "Внимание! Впереди пояс метеоритов и флот НЛО. Прорвись к крейсеру!"},
                {"trigger": "boss", "speaker": "Капитан", "text": "Обнаружен флагманский крейсер! Уничтожь его лазерными залпами!"},
            ],
        }

    if genre == "runner3d":
        return {
            "genre": "runner3d",
            "subtitle": "3D забег по трём полосам: прыгай через барьеры и собирай кристаллы!",
            "controlsHint": "A/D или ◀/▶ — смена полосы, Пробел / W — прыжок",
            "cameraMode": "chase",
            "skyPreset": sky,
            "groundTexture": ground_tex if ground_tex != "tex-grass" else "tex-cyber-grid",
            "wallTexture": wall_tex,
            "heroModel": hero_model,
            "enemyModel": enemy_model,
            "bossModel": boss_model,
            "collectibleModel": "m3d-coin",
            "goalModel": "m3d-flag",
            "propModels": ["m3d-tree-pine", "m3d-arcade-machine"],
            "physics": {"gravity": 28.0, "jumpForce": 11.5, "moveSpeed": 16.0, "playerHp": 4},
            "goalType": "finish_race",
            "targetScore": 250,
            "targetDistance": 220,
            "platforms": [],
            "collectibles": [
                {"x": (i % 3 - 1) * 3.0, "y": 1.1 if i % 4 != 0 else 2.4, "z": -18 - i * 11, "kind": "star" if i % 5 == 0 else "coin", "value": 25, "model": "m3d-star" if i % 5 == 0 else "m3d-coin"}
                for i in range(18)
            ],
            "enemies": [],
            "obstacles": [
                {"x": ((i + seed) % 3 - 1) * 3.0, "y": 0.0, "z": -24 - i * 14, "w": 2.0, "h": 1.3, "d": 1.4, "kind": "hazard", "model": "m3d-barrier" if i % 2 == 0 else "m3d-spikes"}
                for i in range(14)
            ],
            "dialogues": [
                {"trigger": "start", "speaker": "Гид", "text": "Разгоняйся на максимум! Перепрыгивай барьеры на Пробел."},
            ],
        }

    if genre == "craft3d":
        obstacles = []
        # Строим слой 3D воксельных блоков и руд
        for gx in range(-6, 7, 2):
            for gz in range(-6, 7, 2):
                dist_c = abs(gx) + abs(gz)
                if dist_c <= 4:
                    continue
                if (gx + gz + seed) % 5 == 0:
                    obstacles.append({"x": float(gx), "y": 0.5, "z": float(gz), "w": 1.9, "h": 1.9, "d": 1.9, "kind": "crate", "tex": "tex-vx-ore-diamond"})
                elif (gx * 3 + gz) % 4 == 0:
                    obstacles.append({"x": float(gx), "y": 0.5, "z": float(gz), "w": 1.9, "h": 1.9, "d": 1.9, "kind": "crate", "tex": "tex-vx-brick-red"})
        for tx, tz in ((-10, -10), (10, -10), (-10, 10), (10, 10), (0, -13), (13, 0)):
            obstacles.append({"x": float(tx), "y": 0.0, "z": float(tz), "w": 2.2, "h": 4.2, "d": 2.2, "kind": "tree", "model": "m3d-tree-oak"})
        collectibles = [
            {"x": -5.0, "y": 1.2, "z": -5.0, "kind": "jewel", "value": 40, "model": "m3d-jewel"},
            {"x": 5.0, "y": 1.2, "z": -5.0, "kind": "jewel", "value": 40, "model": "m3d-jewel"},
            {"x": -5.0, "y": 1.2, "z": 5.0, "kind": "jewel", "value": 40, "model": "m3d-jewel"},
            {"x": 5.0, "y": 1.2, "z": 5.0, "kind": "jewel", "value": 40, "model": "m3d-jewel"},
            {"x": 0.0, "y": 1.2, "z": -10.0, "kind": "star", "value": 50, "model": "m3d-star"},
        ]
        return {
            "genre": "craft3d",
            "subtitle": "3D воксельная песочница: добывай алмазные блоки, строй укрытия и побеждай мобов!",
            "controlsHint": "WASD — движение, Пробел — прыжок, ЛКМ — сломать/удар, ПКМ или B — поставить блок, V — 1P/3P",
            "cameraMode": "third_person",
            "skyPreset": sky,
            "groundTexture": "tex-vx-dirt-grass",
            "wallTexture": "tex-vx-oak-log",
            "heroModel": "m3d-hero-robot" if hero_model == "m3d-hero-platformer" else hero_model,
            "enemyModel": "m3d-enemy-zombie",
            "bossModel": "m3d-enemy-skeleton",
            "collectibleModel": "m3d-jewel",
            "goalModel": "m3d-chest",
            "propModels": ["m3d-tree-oak", "m3d-crate"],
            "physics": {"gravity": 24.0, "jumpForce": 10.5, "moveSpeed": 8.5, "playerHp": 6},
            "goalType": "mine_target",
            "targetScore": 220,
            "targetDistance": 100,
            "platforms": [],
            "collectibles": collectibles,
            "enemies": [
                {"x": -9, "y": 0, "z": -8, "hp": 3, "speed": 3.5, "behavior": "chase", "model": "m3d-enemy-zombie", "name": "Ночной Зомби"},
                {"x": 9, "y": 0, "z": -9, "hp": 3, "speed": 3.8, "behavior": "chase", "model": "m3d-enemy-skeleton", "name": "Скелет-Лучник"},
                {"x": 0, "y": 0, "z": 11, "hp": 4, "speed": 3.6, "behavior": "patrol", "model": "m3d-enemy-zombie", "name": "Страж Шахты"},
            ],
            "obstacles": obstacles,
            "dialogues": [
                {"trigger": "start", "speaker": "Крафтер", "text": "Кликай по блокам, чтобы добывать руду, и нажимай B или ПКМ для постройки!"},
            ],
        }

    if genre == "shooter3d":
        is_dust = any(k in low for k in ("даст", "dust", "кс", "cs", "плент", "контр"))
        is_fps = is_dust or any(k in low for k in ("первого лица", "fps", "1p", "автомат", "снайпер", "прицел"))
        cs_code3d = ""
        if is_fps:
            cs_code3d = """
let yaw = 0, pitch = 0, pos = { x: 0, y: 0, z: 22 }, hp = 6, ammo = 24, maxAmmo = 24, reloadT = 0, shootCd = 0, invuln = 0, score = 0;
let wepIdx = 0, weaponGrp = null, coverBoxes = [], bots = [], bullets = [], enemyBullets = [], ammoBoxes = [];
const WEAPONS = [
  { id: 'm3d-gun-rifle', name: 'Штурмовая', dmg: 1, rate: 0.16, spd: 68, maxAmmo: 24 },
  { id: 'm3d-gun-sniper', name: 'Снайперская AWP', dmg: 3, rate: 0.65, spd: 95, maxAmmo: 8 },
  { id: 'm3d-gun-pistol', name: 'Пистолет USP', dmg: 1, rate: 0.24, spd: 60, maxAmmo: 14 }
];
function equipWeapon(api, idx) {
  wepIdx = idx % WEAPONS.length;
  if (weaponGrp && api.camera) api.camera.remove(weaponGrp);
  const w = WEAPONS[wepIdx];
  weaponGrp = api.attachWeapon(w.id, 0.78);
  maxAmmo = w.maxAmmo;
  ammo = maxAmmo;
}
function init(api) {
  api.setSky('sunset');
  api.camera.rotation.order = 'YXZ';
  api.createGround(140, 'tex-sand', 0xffffff);
  equipWeapon(api, 0);

  // Периметр арены Dust 2 и здания
  coverBoxes = [];
  const addCover = (x, z, w, h, d, modelId, texId) => {
    coverBoxes.push({ x, z, w, d });
    if (modelId) {
      const m = api.loadModel(modelId, Math.max(w, h, d), 0xc29b61);
      m.position.set(x, 0, z);
    } else {
      api.createBox(w, h, d, x, h / 2, z, texId || 'tex-retro-wall-sand');
    }
  };
  addCover(-18, -14, 7, 6, 7, 'm3d-ind-warehouse');
  addCover(18, -16, 7, 6, 7, 'm3d-ind-building');
  addCover(0, -24, 5, 5, 5, 'm3d-ind-tank');
  addCover(-8, 8, 2.8, 2.4, 2.8, 'm3d-crate-heavy');
  addCover(8, 8, 2.8, 2.4, 2.8, 'm3d-crate-heavy');
  addCover(-12, 14, 4.0, 2.2, 1.5, null, 'tex-retro-wall-sand');
  addCover(12, 14, 4.0, 2.2, 1.5, null, 'tex-retro-wall-sand');
  addCover(-9, -4, 3.0, 2.5, 3.0, 'm3d-crate-heavy');
  addCover(9, -4, 3.0, 2.5, 3.0, 'm3d-crate-heavy');
  addCover(-15, 2, 2.8, 2.4, 2.8, 'm3d-barrel');
  addCover(15, 2, 2.8, 2.4, 2.8, 'm3d-fence-metal');
  // Стены границ карты
  api.createBox(64, 5, 2, 0, 2.5, -31, 'tex-retro-wall-sand');
  api.createBox(64, 5, 2, 0, 2.5, 31, 'tex-retro-wall-sand');
  api.createBox(2, 5, 64, -31, 2.5, 0, 'tex-retro-wall-sand');
  api.createBox(2, 5, 64, 31, 2.5, 0, 'tex-retro-wall-sand');

  const botSpecs = [
    { x: -4.5, z: 11, hp: 3, speed: 4.2, boss: false, model: 'm3d-hero-soldier' },
    { x: 4.5, z: 9, hp: 3, speed: 4.4, boss: false, model: 'm3d-hero-soldier' },
    { x: -7, z: -8, hp: 4, speed: 4.8, boss: false, model: 'm3d-enemy-turret' },
    { x: 7, z: -10, hp: 4, speed: 4.8, boss: false, model: 'm3d-hero-soldier' },
    { x: 0, z: -14, hp: 10, speed: 3.8, boss: true, model: 'm3d-enemy-orc' }
  ];
  bots = botSpecs.map((b, i) => {
    const grp = api.loadModel(b.model, b.boss ? 2.8 : 2.1, b.boss ? 0x991b1b : 0xef4444);
    grp.position.set(b.x, 0, b.z);
    return { mesh: grp, x: b.x, z: b.z, baseX: b.x, hp: b.hp, speed: b.speed, boss: b.boss, cd: 1.0 + i * 0.3, alive: true };
  });

  ammoBoxes = [
    { x: -12, z: 2, mesh: api.loadModel('m3d-ammo-box', 1.4, 0xfacc15), taken: false },
    { x: 12, z: 2, mesh: api.loadModel('m3d-ammo-box', 1.4, 0xfacc15), taken: false },
    { x: 0, z: 16, mesh: api.loadModel('m3d-heart', 1.2, 0xef4444), heal: true, taken: false }
  ];
  ammoBoxes.forEach(a => a.mesh.position.set(a.x, 0.8, a.z));
  api.showDialogue('Командир отряда', 'Сектор Dust 2: ЛКМ/Пробел — лазер, 1/2/3 — смена бластера, R — перезарядка!');
}
function fireShot(api) {
  if (reloadT > 0) return;
  if (ammo <= 0) { reloadT = 1.1; api.playSound('click'); return; }
  const w = WEAPONS[wepIdx];
  ammo--;
  shootCd = w.rate;
  const dir = new api.THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).normalize();
  const bm = api.createSphere(0.14, pos.x + dir.x * 0.8, 1.5 + dir.y * 0.4, pos.z + dir.z * 0.8, 0xfacc15);
  bullets.push({ mesh: bm, vx: dir.x * w.spd, vy: dir.y * w.spd, vz: dir.z * w.spd, dmg: w.dmg, life: 1.4 });
  if (weaponGrp) weaponGrp.position.z = -0.46;
  api.playSound('shoot');
}
function update(api, dt) {
  if (shootCd > 0) shootCd -= dt;
  if (invuln > 0) invuln -= dt;
  if (reloadT > 0) {
    reloadT -= dt;
    if (reloadT <= 0) ammo = maxAmmo;
  }
  if (api.pressed('1')) equipWeapon(api, 0);
  if (api.pressed('2')) equipWeapon(api, 1);
  if (api.pressed('3')) equipWeapon(api, 2);
  if (api.pressed('r') && ammo < maxAmmo && reloadT <= 0) reloadT = 1.1;

  if (api.mouse.down) {
    yaw -= api.mouse.dx * 0.0045;
    pitch = api.clamp(pitch - api.mouse.dy * 0.0035, -0.45, 0.55);
  }
  if (api.pressed('q') || api.pressed('ArrowLeft')) yaw += 1.9 * dt;
  if (api.pressed('e') || api.pressed('ArrowRight')) yaw -= 1.9 * dt;

  const moveFwd = (api.pressed('w') || api.pressed('ArrowUp') ? 1 : 0) - (api.pressed('s') || api.pressed('ArrowDown') ? 1 : 0);
  const moveRight = (api.pressed('d') ? 1 : 0) - (api.pressed('a') ? 1 : 0);
  const spd = api.pressed('Shift') ? 12.5 : 9.2;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const vx = fx * moveFwd + rx * moveRight;
  const vz = fz * moveFwd + rz * moveRight;
  const vLen = Math.hypot(vx, vz) || 1;
  const prevX = pos.x, prevZ = pos.z;
  if (Math.hypot(vx, vz) > 0.01) {
    pos.x = api.clamp(pos.x + (vx / vLen) * spd * dt, -28.5, 28.5);
    pos.z = api.clamp(pos.z + (vz / vLen) * spd * dt, -28.5, 28.5);
    for (const c of coverBoxes) {
      if (Math.abs(pos.x - c.x) < c.w / 2 + 0.75 && Math.abs(pos.z - c.z) < c.d / 2 + 0.75) {
        pos.x = prevX; pos.z = prevZ; break;
      }
    }
  }

  api.camera.position.set(pos.x, 1.65, pos.z);
  api.camera.rotation.y = yaw;
  api.camera.rotation.x = pitch;
  if (weaponGrp) weaponGrp.position.z = api.lerp(weaponGrp.position.z, -0.58, dt * 12);

  if ((api.mouse.down || api.pressed('Space')) && shootCd <= 0) fireShot(api);

  let alive = 0;
  for (const b of bots) {
    if (!b.alive) continue;
    alive++;
    const dx = pos.x - b.x, dz = pos.z - b.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > 5 && d < 32) {
      b.x += (dx / d) * b.speed * dt;
      b.z += (dz / d) * b.speed * dt;
    }
    b.mesh.position.set(b.x, 0, b.z);
    b.mesh.rotation.y = Math.atan2(dx, dz);
    b.cd -= dt;
    if (b.cd <= 0 && d < 28) {
      b.cd = b.boss ? 1.1 : 1.9;
      const em = api.createSphere(0.18, b.x, 1.25, b.z, 0xfb7185);
      enemyBullets.push({ mesh: em, vx: (dx / d) * 20, vy: 0, vz: (dz / d) * 20, life: 2.0 });
    }
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const bl = bullets[i];
    bl.life -= dt;
    bl.mesh.position.x += bl.vx * dt;
    bl.mesh.position.y += bl.vy * dt;
    bl.mesh.position.z += bl.vz * dt;
    let dead = bl.life <= 0;
    if (!dead) {
      for (const b of bots) {
        if (!b.alive) continue;
        if (Math.hypot(bl.mesh.position.x - b.x, bl.mesh.position.z - b.z) < (b.boss ? 1.7 : 1.25)) {
          b.hp -= bl.dmg;
          dead = true;
          api.spawnParticles(b.x, 1.2, b.z, 0xf97316, 10);
          if (b.hp <= 0) {
            b.alive = false; b.mesh.visible = false;
            score += b.boss ? 150 : 60;
            api.playSound('explode');
          } else { api.playSound('hit'); }
          break;
        }
      }
    }
    if (dead) { api.scene.remove(bl.mesh); bullets.splice(i, 1); }
  }

  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    const eb = enemyBullets[i];
    eb.life -= dt;
    eb.mesh.position.x += eb.vx * dt;
    eb.mesh.position.z += eb.vz * dt;
    let dead = eb.life <= 0;
    if (!dead && Math.hypot(eb.mesh.position.x - pos.x, eb.mesh.position.z - pos.z) < 1.1 && invuln <= 0) {
      hp--; invuln = 0.85; dead = true;
      api.playSound('hit');
    }
    if (dead) { api.scene.remove(eb.mesh); enemyBullets.splice(i, 1); }
  }

  for (const a of ammoBoxes) {
    if (a.taken) continue;
    a.mesh.rotation.y += dt * 2.2;
    if (api.dist2d(pos.x, pos.z, a.x, a.z) < 2.1) {
      a.taken = true; a.mesh.visible = false;
      if (a.heal) hp = Math.min(6, hp + 2);
      else ammo = maxAmmo;
      api.playSound('coin');
    }
  }

  const markers = bots.filter(b => b.alive).map(b => ({ x: b.x, z: b.z, color: b.boss ? '#FACC15' : '#EF4444', r: b.boss ? 3.4 : 2.5 }));
  api.drawMinimap(pos.x, pos.z, markers, 38);
  const prog = Math.round(((bots.length - alive) / bots.length) * 100);
  const wName = WEAPONS[wepIdx].name;
  api.setHud({ score, hp, progress: prog, label: wName + ' · Патроны ' + (reloadT > 0 ? 'перезарядка' : ammo) + ' · Враги ' + alive });
  if (hp <= 0) return api.lose('Боец пал на карте Dust 2!', score);
  if (alive === 0) return api.win('Сектор Dust 2 зачищен! Победа 3D FPS!', score + hp * 50);
}
""".strip()
        obstacles = [
            # Укрытия на 3D арене
            {"x": -7, "y": 0, "z": -6, "w": 2.4, "h": 2.4, "d": 2.4, "kind": "crate", "model": "m3d-crate", "tex": wall_tex},
            {"x": 7, "y": 0, "z": -6, "w": 2.4, "h": 2.4, "d": 2.4, "kind": "crate", "model": "m3d-crate", "tex": wall_tex},
            {"x": 0, "y": 0, "z": -2, "w": 5.5, "h": 2.6, "d": 1.6, "kind": "wall", "tex": wall_tex},
            {"x": -11, "y": 0, "z": -13, "w": 2.2, "h": 2.4, "d": 2.2, "kind": "crate", "model": "m3d-barrel"},
            {"x": 11, "y": 0, "z": -13, "w": 2.2, "h": 2.4, "d": 2.2, "kind": "crate", "model": "m3d-barrel"},
            {"x": -6, "y": 0, "z": -17, "w": 4.0, "h": 2.8, "d": 1.6, "kind": "wall", "tex": wall_tex},
            {"x": 6, "y": 0, "z": -17, "w": 4.0, "h": 2.8, "d": 1.6, "kind": "wall", "tex": wall_tex},
            {"x": -16, "y": 0, "z": -18, "w": 3.0, "h": 6.0, "d": 3.0, "kind": "building", "model": "m3d-cactus" if is_dust else "m3d-tower-castle"},
            {"x": 16, "y": 0, "z": -18, "w": 3.0, "h": 6.0, "d": 3.0, "kind": "building", "model": "m3d-cactus" if is_dust else "m3d-tower-castle"},
        ]
        out_shoots = {
            "genre": "shooter3d",
            "subtitle": "3D тактический лазертаг от 1-го лица на арене с укрытиями и боссом!" if is_fps else "3D тактический лазертаг на арене с укрытиями, врагами и финальным боссом!",
            "controlsHint": "WASD — шаг, Мышь / Q / E / ◀▶ — обзор, ЛКМ / Пробел — лазер, 1/2/3 — бластер, R — перезарядка" if is_fps else "WASD — движение, мышь — поворот/прицел, ЛКМ / Пробел — лазер, V — вид 1P/3P",
            "cameraMode": "first_person" if is_fps else "third_person",
            "skyPreset": "sunset" if is_dust else sky,
            "groundTexture": "tex-sand" if is_dust else ground_tex,
            "wallTexture": "tex-retro-wall-sand" if is_dust else wall_tex,
            "heroModel": "m3d-hero-soldier" if is_dust else hero_model,
            "enemyModel": "m3d-hero-soldier" if is_dust else enemy_model,
            "bossModel": boss_model,
            "collectibleModel": "m3d-ammo-box" if is_fps else "m3d-star",
            "goalModel": "m3d-flag",
            "propModels": ["m3d-ind-warehouse", "m3d-crate-heavy", "m3d-ind-tank"] if is_dust else ["m3d-crate", "m3d-barrel", "m3d-target"],
            "physics": {"gravity": 24.0, "jumpForce": 10.0, "moveSpeed": 9.5, "playerHp": 6},
            "goalType": "defeat_all",
            "targetScore": 350,
            "targetDistance": 100,
            "platforms": [],
            "collectibles": [
                {"x": -7, "y": 1.2, "z": -9, "kind": "medkit", "value": 2, "model": "m3d-heart"},
                {"x": 7, "y": 1.2, "z": -9, "kind": "coin", "value": 30, "model": "m3d-coin"},
                {"x": 0, "y": 1.2, "z": -14, "kind": "star", "value": 40, "model": "m3d-star"},
                {"x": 0, "y": 1.2, "z": 6, "kind": "medkit", "value": 2, "model": "m3d-heart"},
            ],
            "enemies": [
                {"x": -9, "y": 0, "z": -11, "hp": 3, "speed": 4.2, "behavior": "shooter", "model": "m3d-hero-soldier" if is_dust else enemy_model, "name": "Стрелок Альфа"},
                {"x": 9, "y": 0, "z": -11, "hp": 3, "speed": 4.4, "behavior": "shooter", "model": "m3d-hero-soldier" if is_dust else enemy_model, "name": "Стрелок Бета"},
                {"x": -4, "y": 0, "z": -20, "hp": 4, "speed": 4.8, "behavior": "chase", "model": "m3d-hero-soldier" if is_dust else enemy_model, "name": "Штурмовик"},
                {"x": 4, "y": 0, "z": -20, "hp": 4, "speed": 4.8, "behavior": "chase", "model": "m3d-hero-soldier" if is_dust else enemy_model, "name": "Фланговый"},
                {"x": 0, "y": 0, "z": -24, "hp": 12, "speed": 3.8, "behavior": "shooter", "model": boss_model, "boss": True, "name": "Командир Арены"},
            ],
            "obstacles": obstacles,
            "dialogues": [
                {"trigger": "start", "speaker": "Командир", "text": "Используй ящики как укрытия! 1/2/3 — смена бластера, Пробел/ЛКМ — лазер!" if is_fps else "Используй ящики как укрытия! Жми V, чтобы переключать вид от 1-го и 3-го лица."},
                {"trigger": "boss", "speaker": "Босс", "text": "Ты дошёл до центра сектора! Попробуй одолеть меня!"},
            ],
        }
        if cs_code3d:
            out_shoots["code3d"] = cs_code3d
            out_shoots["mapDescription"] = "Пустынный 3D-сектор Dust 2: склады, цистерна, тяжёлые ящики-укрытия, 5 тактических ботов (включая Босса) и ящики патронов/аптечки."
            out_shoots["uiDescription"] = "Сверху счёт побед, HP, прогресс зачистки и выбранный бластер с зарядами; слева радар; в центре прицел и 3D-бластер от 1-го лица."
        return out_shoots

    # Default: obby3d (3D Паркур / Обби)
    plat_tex = "tex-ice" if sky == "winter" else "tex-cyber-grid" if sky in ("cyber", "space") else "tex-vx-dirt-grass"
    platforms = [
        {"x": 0.0, "y": 0.0, "z": 0.0, "w": 7.0, "h": 1.2, "d": 7.0, "kind": "solid", "tex": plat_tex},
        {"x": 0.0, "y": 0.8, "z": -8.0, "w": 4.5, "h": 1.0, "d": 4.5, "kind": "solid", "tex": plat_tex},
        {"x": 4.5, "y": 1.6, "z": -14.5, "w": 4.2, "h": 1.0, "d": 4.2, "kind": "moving", "tex": "tex-sber-neon", "moveAxis": "x", "moveRange": 3.0, "moveSpeed": 1.5},
        {"x": 0.0, "y": 2.4, "z": -21.5, "w": 5.5, "h": 1.0, "d": 5.5, "kind": "checkpoint", "tex": "tex-checker-finish"},
        {"x": -4.2, "y": 3.0, "z": -28.5, "w": 4.0, "h": 1.0, "d": 4.0, "kind": "bounce", "tex": "tex-candy-stripes"},
        {"x": -4.2, "y": 5.8, "z": -35.5, "w": 4.8, "h": 1.0, "d": 4.8, "kind": "solid", "tex": plat_tex},
        {"x": 1.0, "y": 6.6, "z": -42.5, "w": 4.4, "h": 1.0, "d": 4.4, "kind": "moving", "tex": "tex-sber-neon", "moveAxis": "z", "moveRange": 2.5, "moveSpeed": 1.4},
        {"x": 1.0, "y": 7.4, "z": -50.5, "w": 7.5, "h": 1.2, "d": 7.5, "kind": "goal", "tex": "tex-checker-finish"},
    ]
    collectibles = [
        {"x": 0.0, "y": 2.2, "z": -8.0, "kind": "coin", "value": 25, "model": "m3d-coin"},
        {"x": 4.5, "y": 3.0, "z": -14.5, "kind": "star", "value": 35, "model": "m3d-star"},
        {"x": 0.0, "y": 3.8, "z": -21.5, "kind": "jewel", "value": 40, "model": "m3d-jewel"},
        {"x": -4.2, "y": 7.2, "z": -35.5, "kind": "star", "value": 45, "model": "m3d-star"},
        {"x": 1.0, "y": 8.8, "z": -50.5, "kind": "key", "value": 50, "model": "m3d-key"},
    ]
    obstacles = [
        {"x": 0.0, "y": 3.0, "z": -21.5, "w": 1.5, "h": 1.5, "d": 1.5, "kind": "hazard", "model": "m3d-saw"},
        {"x": -4.2, "y": 6.4, "z": -35.5, "w": 1.4, "h": 1.4, "d": 1.4, "kind": "hazard", "model": "m3d-spikes"},
        {"x": -9.0, "y": 0.0, "z": -12.0, "w": 3.0, "h": 5.0, "d": 3.0, "kind": "tree", "model": "m3d-rock-crystal" if sky == "space" else "m3d-tree-pine"},
        {"x": 10.0, "y": 2.0, "z": -30.0, "w": 3.0, "h": 5.0, "d": 3.0, "kind": "tree", "model": "m3d-tower-castle" if sky != "space" else "m3d-rock-space"},
    ]
    return {
        "genre": "obby3d",
        "subtitle": "3D полоса препятствий: движущиеся платформы, батуты, пилы и финишный портал!",
        "controlsHint": "WASD / Стрелки — бег, Пробел — двойной прыжок, Q/E или мышь — поворот камеры, V — 1P/3P",
        "cameraMode": "third_person",
        "skyPreset": sky,
        "groundTexture": "tex-lava" if sky == "lava" else ground_tex,
        "wallTexture": wall_tex,
        "heroModel": hero_model,
        "enemyModel": enemy_model,
        "bossModel": boss_model,
        "collectibleModel": "m3d-coin",
        "goalModel": "m3d-flag",
        "propModels": ["m3d-spring", "m3d-saw", "m3d-flag"],
        "physics": {"gravity": 24.0, "jumpForce": 10.8, "moveSpeed": 8.8, "playerHp": 5},
        "goalType": "reach_goal",
        "targetScore": 200,
        "targetDistance": 60,
        "platforms": platforms,
        "collectibles": collectibles,
        "enemies": [
            {"x": 1.0, "y": 8.0, "z": -49.0, "hp": 3, "speed": 2.6, "behavior": "patrol", "model": enemy_model, "name": "Страж Финиша"},
        ],
        "obstacles": obstacles,
        "dialogues": [
            {"trigger": "start", "speaker": "Гид 3D", "text": "Прыгай по платформам к финишному флагу! Двойной пробел — двойной прыжок."},
            {"trigger": "win", "speaker": "Гид 3D", "text": "Уровень пройден! Отличный 3D-паркур!"},
        ],
    }


def validate_and_normalize_world3d(raw_world: dict[str, Any] | None, idea: str) -> dict[str, Any]:
    """Гарантирует валидность World3DConfig JSON от нейросети и существование всех 3D моделей и текстур."""
    src = dict(raw_world) if isinstance(raw_world, dict) else {}
    genre = str(src.get("genre") or "").strip().lower()
    if genre not in ("obby3d", "racing3d", "shooter3d", "runner3d", "craft3d", "space3d"):
        genre = infer_3d_genre(idea)

    base = build_world3d_for_idea(idea, genre_override=genre)
    models_cat = load_3d_assets_catalog()
    tex_cat = load_textures_catalog()
    valid_models = {str(m["id"]) for m in models_cat}
    valid_tex = {str(t["id"]) for t in tex_cat}

    def pick_model(val: Any, fallback: str) -> str:
        s = str(val or "").strip()
        return s if s in valid_models else fallback

    def pick_tex(val: Any, fallback: str) -> str:
        s = str(val or "").strip()
        return s if s in valid_tex else fallback

    sky = str(src.get("skyPreset") or base["skyPreset"]).strip().lower()
    if sky not in ("day", "sunset", "night", "space", "cyber", "winter", "lava"):
        sky = base["skyPreset"]

    cam = str(src.get("cameraMode") or base["cameraMode"]).strip().lower()
    if cam not in ("third_person", "first_person", "chase", "orbit"):
        cam = base["cameraMode"]

    goal_type = str(src.get("goalType") or base["goalType"]).strip().lower()
    if goal_type not in ("reach_goal", "collect_all", "defeat_all", "finish_race", "survive_waves", "mine_target"):
        goal_type = base["goalType"]

    def clamp_f(v: Any, default: float, lo: float, hi: float) -> float:
        try:
            n = float(v)
        except Exception:
            n = default
        return max(lo, min(hi, n))

    def clamp_i(v: Any, default: int, lo: int, hi: int) -> int:
        try:
            n = int(float(v))
        except Exception:
            n = default
        return max(lo, min(hi, n))

    raw_phys = src.get("physics") if isinstance(src.get("physics"), dict) else {}
    base_phys = base["physics"]
    physics = {
        "gravity": clamp_f(raw_phys.get("gravity"), base_phys["gravity"], 2.0, 60.0) if genre != "space3d" else clamp_f(raw_phys.get("gravity"), 2.0, 2.0, 30.0),
        "jumpForce": clamp_f(raw_phys.get("jumpForce"), base_phys["jumpForce"], 4.0, 30.0),
        "moveSpeed": clamp_f(raw_phys.get("moveSpeed"), base_phys["moveSpeed"], 2.0, 30.0),
        "playerHp": clamp_i(raw_phys.get("playerHp"), base_phys["playerHp"], 1, 25),
    }
    if genre == "space3d":
        physics["gravity"] = clamp_f(raw_phys.get("gravity"), 2.0, 2.0, 12.0)

    platforms: list[dict[str, Any]] = []
    if isinstance(src.get("platforms"), list):
        for p in src["platforms"][:96]:
            if not isinstance(p, dict):
                continue
            kind = str(p.get("kind") or "solid").lower()
            if kind not in ("solid", "moving", "bounce", "hazard", "checkpoint", "goal"):
                kind = "solid"
            item: dict[str, Any] = {
                "x": clamp_f(p.get("x"), 0.0, -3000.0, 3000.0),
                "y": clamp_f(p.get("y"), 0.0, -40.0, 120.0),
                "z": clamp_f(p.get("z"), 0.0, -3000.0, 3000.0),
                "w": clamp_f(p.get("w"), 4.0, 0.5, 120.0),
                "h": clamp_f(p.get("h"), 1.0, 0.2, 40.0),
                "d": clamp_f(p.get("d"), 4.0, 0.5, 120.0),
                "kind": kind,
            }
            if p.get("tex"):
                item["tex"] = pick_tex(p.get("tex"), base["groundTexture"])
            if kind == "moving":
                axis = str(p.get("moveAxis") or "x").lower()
                item["moveAxis"] = axis if axis in ("x", "y", "z") else "x"
                item["moveRange"] = clamp_f(p.get("moveRange"), 3.0, 0.0, 40.0)
                item["moveSpeed"] = clamp_f(p.get("moveSpeed"), 1.4, 0.1, 12.0)
            platforms.append(item)

    if genre == "obby3d":
        if len(platforms) < 2:
            platforms = base["platforms"]
        elif not any(p["kind"] == "goal" for p in platforms):
            last = platforms[-1]
            platforms.append({
                "x": last["x"], "y": last["y"] + 1.0, "z": last["z"] - 7.0,
                "w": 6.5, "h": 1.2, "d": 6.5, "kind": "goal", "tex": "tex-checker-finish",
            })

    collectibles: list[dict[str, Any]] = []
    if isinstance(src.get("collectibles"), list):
        for c in src["collectibles"][:96]:
            if not isinstance(c, dict):
                continue
            ckind = str(c.get("kind") or "coin").lower()
            if ckind not in ("coin", "star", "jewel", "medkit", "nitro", "key"):
                ckind = "coin"
            collectibles.append({
                "x": clamp_f(c.get("x"), 0.0, -3000.0, 3000.0),
                "y": clamp_f(c.get("y"), 1.2, -40.0, 120.0),
                "z": clamp_f(c.get("z"), -8.0, -3000.0, 3000.0),
                "kind": ckind,
                "value": clamp_i(c.get("value"), 25, 1, 500),
                "model": pick_model(c.get("model"), base["collectibleModel"]),
            })
    if not collectibles:
        collectibles = base["collectibles"]

    hero_m = pick_model(src.get("heroModel"), base["heroModel"])
    enemy_m = pick_model(src.get("enemyModel"), base["enemyModel"])
    boss_m = pick_model(src.get("bossModel"), base["bossModel"])

    enemies: list[dict[str, Any]] = []
    if isinstance(src.get("enemies"), list):
        for idx, e in enumerate(src["enemies"][:48]):
            if not isinstance(e, dict):
                continue
            beh = str(e.get("behavior") or "chase").lower()
            if beh not in ("patrol", "chase", "shooter", "turret"):
                beh = "chase"
            is_boss = bool(e.get("boss", False))
            enemies.append({
                "x": clamp_f(e.get("x"), 0.0, -3000.0, 3000.0),
                "y": clamp_f(e.get("y"), 0.0, -40.0, 120.0),
                "z": clamp_f(e.get("z"), -15.0, -3000.0, 3000.0),
                "hp": clamp_i(e.get("hp"), 12 if is_boss else 3, 1, 200),
                "speed": clamp_f(e.get("speed"), 4.2, 0.5, 24.0),
                "behavior": beh,
                "model": pick_model(e.get("model"), boss_m if is_boss else enemy_m),
                "boss": is_boss,
                "name": str(e.get("name") or ("Босс" if is_boss else f"Противник {idx + 1}"))[:48],
            })
    if genre in ("shooter3d", "space3d") and not enemies:
        enemies = base["enemies"]

    obstacles: list[dict[str, Any]] = []
    if isinstance(src.get("obstacles"), list):
        for o in src["obstacles"][:160]:
            if not isinstance(o, dict):
                continue
            okind = str(o.get("kind") or "crate").lower()
            if okind not in ("wall", "crate", "tree", "rock", "building", "hazard", "ramp", "ring"):
                okind = "crate"
            item_o: dict[str, Any] = {
                "x": clamp_f(o.get("x"), 0.0, -3000.0, 3000.0),
                "y": clamp_f(o.get("y"), 0.0, -40.0, 120.0),
                "z": clamp_f(o.get("z"), -10.0, -3000.0, 3000.0),
                "w": clamp_f(o.get("w"), 2.0, 0.3, 60.0),
                "h": clamp_f(o.get("h"), 2.0, 0.3, 60.0),
                "d": clamp_f(o.get("d"), 2.0, 0.3, 60.0),
                "kind": okind,
            }
            if o.get("model"):
                item_o["model"] = pick_model(o.get("model"), "m3d-crate")
            if o.get("tex"):
                item_o["tex"] = pick_tex(o.get("tex"), base["wallTexture"])
            obstacles.append(item_o)
    if not obstacles:
        obstacles = base["obstacles"]

    dialogues: list[dict[str, Any]] = []
    if isinstance(src.get("dialogues"), list):
        for d in src["dialogues"][:8]:
            if not isinstance(d, dict) or not str(d.get("text") or "").strip():
                continue
            trig = str(d.get("trigger") or "start").lower()
            if trig not in ("start", "mid", "boss", "win"):
                trig = "start"
            dialogues.append({
                "trigger": trig,
                "speaker": str(d.get("speaker") or "Гид 3D")[:48],
                "text": str(d.get("text"))[:220],
            })
    if not dialogues:
        dialogues = base["dialogues"]

    prop_models = [
        pick_model(pm, "m3d-crate")
        for pm in (src.get("propModels") if isinstance(src.get("propModels"), list) else base["propModels"])[:16]
    ]

    out_3d: dict[str, Any] = {
        "genre": genre,
        "subtitle": str(src.get("subtitle") or base["subtitle"])[:260],
        "controlsHint": str(src.get("controlsHint") or base["controlsHint"])[:260],
        "cameraMode": cam,
        "skyPreset": sky,
        "fogColor": str(src.get("fogColor") or "")[:24] or None,
        "groundTexture": pick_tex(src.get("groundTexture"), base["groundTexture"]),
        "wallTexture": pick_tex(src.get("wallTexture"), base["wallTexture"]),
        "heroModel": hero_m,
        "enemyModel": enemy_m,
        "bossModel": boss_m,
        "collectibleModel": pick_model(src.get("collectibleModel"), base["collectibleModel"]),
        "goalModel": pick_model(src.get("goalModel"), base["goalModel"]),
        "propModels": prop_models,
        "physics": physics,
        "goalType": goal_type,
        "targetScore": clamp_i(src.get("targetScore"), base["targetScore"], 10, 10000),
        "targetDistance": clamp_i(src.get("targetDistance"), base["targetDistance"], 40, 3000),
        "platforms": platforms,
        "collectibles": collectibles,
        "enemies": enemies,
        "obstacles": obstacles,
        "dialogues": dialogues,
    }
    if src.get("mapDescription") or base.get("mapDescription"):
        out_3d["mapDescription"] = str(src.get("mapDescription") or base.get("mapDescription"))[:580]
    if src.get("uiDescription") or base.get("uiDescription"):
        out_3d["uiDescription"] = str(src.get("uiDescription") or base.get("uiDescription"))[:580]
    if src.get("code3d") and isinstance(src.get("code3d"), str) and len(src["code3d"].strip()) >= 40:
        out_3d["code3d"] = src["code3d"][:40000]
    elif base.get("code3d"):
        out_3d["code3d"] = base["code3d"]
    return out_3d


def apply_3d_voice_edit(world3d: dict[str, Any], instruction: str) -> dict[str, Any]:
    """Локальный/детерминированный редактор 3D-мира по текстовой или голосовой правке."""
    w = dict(world3d)
    low = (instruction or "").lower()

    if any(k in low for k in ("зим", "снег", "лед", "лёд")):
        w["skyPreset"] = "winter"
        w["groundTexture"] = "tex-snow"
        w["wallTexture"] = "tex-ice"
    elif any(k in low for k in ("косм", "звезд", "звёзд", "ноч")):
        w["skyPreset"] = "space" if "косм" in low else "night"
        w["groundTexture"] = "tex-space-deep-blue" if "косм" in low else "tex-dungeon-stone"
    elif any(k in low for k in ("лав", "огон", "вулкан")):
        w["skyPreset"] = "lava"
        w["groundTexture"] = "tex-volcano-rock"
    elif any(k in low for k in ("кибер", "неон")):
        w["skyPreset"] = "cyber"
        w["groundTexture"] = "tex-cyber-grid"

    if any(k in low for k in ("первого лица", "1p", "fps")):
        w["cameraMode"] = "first_person"
    elif any(k in low for k in ("третьего лица", "3p")):
        w["cameraMode"] = "third_person"

    phys = dict(w.get("physics") or {})
    if any(k in low for k in ("быстр", "ускор", "скорост", "турбо")):
        phys["moveSpeed"] = min(28.0, float(phys.get("moveSpeed", 9.0)) + 4.0)
    if any(k in low for k in ("прыж", "гравит", "лунн")):
        phys["jumpForce"] = min(24.0, float(phys.get("jumpForce", 10.5)) + 3.0)
    w["physics"] = phys

    enemies = list(w.get("enemies") or [])
    if any(k in low for k in ("босс", "злее", "дракон", "орк")):
        enemies.append({
            "x": 0.0,
            "y": 0.0,
            "z": -22.0,
            "hp": 14,
            "speed": 4.8,
            "behavior": "shooter",
            "model": "m3d-enemy-orc",
            "boss": True,
            "name": "Усиленный Босс",
        })
    elif any(k in low for k in ("враг", "робот", "дрон", "зомб", "монстр")):
        m = "m3d-enemy-zombie" if "зомб" in low else "m3d-enemy-alien" if "пришел" in low else "m3d-enemy-flying"
        enemies.append({
            "x": 4.5,
            "y": 0.0,
            "z": -16.0,
            "hp": 4,
            "speed": 4.6,
            "behavior": "chase",
            "model": m,
            "boss": False,
            "name": "Новый страж",
        })
    w["enemies"] = enemies

    if any(k in low for k in ("монет", "кристалл", "звезд", "алмаз", "бонус")):
        cols = list(w.get("collectibles") or [])
        cols.extend([
            {"x": -3.0, "y": 1.4, "z": -10.0, "kind": "star", "value": 40, "model": "m3d-star"},
            {"x": 3.0, "y": 1.4, "z": -12.0, "kind": "jewel", "value": 50, "model": "m3d-jewel"},
        ])
        w["collectibles"] = cols

    if any(k in low for k in ("кот", "питом")):
        w["heroModel"] = "m3d-pet-cat"
    elif any(k in low for k in ("астронавт",)):
        w["heroModel"] = "m3d-hero-astronaut"
    elif any(k in low for k in ("рыцар",)):
        w["heroModel"] = "m3d-hero-knight"

    w["subtitle"] = f"{w.get('subtitle', '3D мир')} · + {instruction.strip()[:48]}"[:200]
    return validate_and_normalize_world3d(w, instruction)
