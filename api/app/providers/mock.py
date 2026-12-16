from __future__ import annotations

import hashlib
import io
import random
import re
from PIL import Image, ImageDraw

from app.providers.base import ModerationVerdict, synthesize_title_from_details
from app.services.safety import check_strict_kids_safety
from app.schemas.manifest import (
    ArcadeAction,
    ArcadeEntityType,
    ArcadeEvent,
    ArcadeInstance,
    ArcadeLevel,
    ArcadeSprite,
    ArcadeTrigger,
    ArcadeVariable,
    ArcadeWorld,
    BuilderBuilding,
    BuilderWorld,
    ClickerUpgrade,
    ClickerWorld,
    ClinicPatient,
    ClinicWorld,
    ConstructEventRow,
    ConstructObject,
    ConstructWorld,
    CustomWorld,
    DressupSlot,
    DressupWorld,
    GameManifest,
    GenerationRefusal,
    HeroSlot,
    MatchWorld,
    MergeItem,
    MergeWorld,
    ObbyWorld,
    QuestChoice,
    QuestNode,
    QuestWorld,
    RuleBlock,
    RunnerWorld,
    TemplateType,
    ThemeType,
    World3DConfig,
)
from app.providers.world3d_builder import (
    apply_3d_voice_edit,
    build_world3d_for_idea,
    is_3d_idea,
)

FORBIDDEN_KEYWORDS = (
    "казино",
    "рулетк",
    "покер",
    "наркот",
    "алкогол",
    "экстремиз",
    "экстремист",
    "порно",
    "суицид",
)

CONTACT_PATTERNS = (
    re.compile(r"https?://\S+", re.I),
    re.compile(r"www\.\S+", re.I),
    re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b", re.I),
    re.compile(r"(\+7|8)[\s\-()]?\d{3}[\s\-()]?\d{3}[\s\-]?\d{2}[\s\-]?\d{2}"),
)


def _maybe_fail(failure_rate: float) -> None:
    if failure_rate >= 1.0 or (failure_rate > 0.0 and random.random() < failure_rate):
        raise TimeoutError("Имитация сбоя или таймаута ИИ-провайдера (MOCK_FAILURE_RATE)")


class MockLlmProvider:
    """Офлайн-детерминированная заглушка: одинаковая идея -> одинаковый манифест."""

    def __init__(self, failure_rate: float = 0.0) -> None:
        self.failure_rate = failure_rate

    def generate_game(
        self, template: TemplateType, idea: str, language: str = "ru"
    ) -> GameManifest | GenerationRefusal:
        _ = language
        _maybe_fail(self.failure_rate)

        lower = idea.lower()
        ok_safety, _ = check_strict_kids_safety(idea)
        if not ok_safety or any(bad in lower for bad in FORBIDDEN_KEYWORDS):
            return GenerationRefusal(
                status="refused",
                message="Эту тему нельзя использовать в детских играх. Придумай добрую игру — про космос, гонки, животных или приключения!",
                safe_themes=[
                    "Космический паркур с чекпоинтами",
                    "Весёлые гонки на суперкарах",
                    "Сортировка кристаллов в волшебном саду",
                ],
            )

        digest = int(hashlib.sha256(f"{template}:{idea.strip()}".encode()).hexdigest()[:8], 16)
        themes: tuple[ThemeType, ...] = ("space", "forest", "castle", "winter", "robots")
        theme: ThemeType = (
            "space"
            if "косм" in lower or "планет" in lower or "звезд" in lower or "звёзд" in lower
            else "winter"
            if "зим" in lower or "снег" in lower or "лед" in lower or "лёд" in lower
            else "castle"
            if "замк" in lower or "замок" in lower or "дракон" in lower or "рыцар" in lower
            else "forest"
            if "лес" in lower or "кот" in lower or "сад" in lower
            else themes[digest % len(themes)]
        )

        clean_title = synthesize_title_from_details(idea)

        if template == "game3d" or (template == "custom" and is_3d_idea(idea)):
            w3_dict = build_world3d_for_idea(idea)
            w3 = World3DConfig.model_validate(w3_dict)
            if not clean_title or len(clean_title) < 2:
                clean_title = "3D Приключение Сбер"
            return GameManifest(
                schema=1,
                template="game3d",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="3D Герой"),
                world3d=w3,
                rules=[RuleBlock(when="reach:goal", then="win")],
            )

        if template == "custom":
            is_drift = any(
                k in lower
                for k in ("дрифт", "бочк", "боком", "занос", "кольцев", "поворот")
            )
            is_space_race = any(
                k in lower
                for k in ("косм", "галакт", "звёзд", "звезд", "орбит", "планет", "нло", "ракет")
            )
            if is_drift and not is_space_race:
                from app.providers.sber import _build_world_fallback_js

                drift_code = _build_world_fallback_js(
                    {"viewMode": "topdown", "levels": [{"mapStyle": "drift"}], "floorTex": "tex-grass"}
                )
                return GameManifest(
                    schema=1,
                    template="custom",
                    title=clean_title,
                    theme="robots",
                    hero=HeroSlot(skin="sber-bot", name="Дрифт Пилот GT"),
                    custom=CustomWorld(
                        description="2D-дрифт боком по кольцевой трассе с ручником, следами шин, дымом, комбо-множителем и нитро.",
                        controlsHint="W/S — газ и тормоз, A/D — руль, Пробел — ручник (занос боком), Shift — нитро",
                        mapDescription="Кольцевой асфальтовый трек 1600×960 с 9 поворотами, поребриками, контрольными воротами кругов и канистрами нитро.",
                        uiDescription="Верхний HUD показывает очки дрифта, HP, прогресс цели и текущий множитель заноса x1..x6; справа миникарта трека.",
                        touchPreset="racing",
                        assetsUsed=["car-green", "car-red", "car-blue", "car-police", "nitro-boost", "hd-item-coin-gold", "tex-asphalt"],
                        code=drift_code,
                    ),
                    rules=[RuleBlock(when="reach:finish", then="win")],
                )
            is_racing = any(
                k in lower
                for k in ("гон", "машин", "трек", "болид", "ралли", "авто", "тачк", "f1", "racing", "заезд")
            )
            if is_racing:
                bg_outer = "tex-space-stars" if is_space_race else "tex-grass"
                bg_track = "tex-cyber-grid" if is_space_race else "tex-asphalt"
                player_model = "hero-ship" if is_space_race else "car-green"
                rival_list = (
                    "['hd-vehicle-ufo', 'hd-vehicle-rocket', 'enemy-asteroid', 'enemy-drone']"
                    if is_space_race
                    else "['car-red', 'car-blue', 'car-police', 'cone-road']"
                )
                first_rivals = (
                    "[{ x: 290, y: 120, vy: 155, model: 'hd-vehicle-ufo' }, { x: 510, y: -90, vy: 170, model: 'enemy-asteroid' }]"
                    if is_space_race
                    else "[{ x: 290, y: 120, vy: 155, model: 'car-red' }, { x: 510, y: -90, vy: 170, model: 'car-blue' }]"
                )
                racing_code = f"""
let car = {{ x: 400, y: 380, speed: 0, angle: 0, nitro: 100, hp: 5, dist: 0, score: 0 }};
let rivals = [];
let coins = [];
let roadCurve = 0;
let spawnT = 0;

function init(api) {{
  car = {{ x: 400, y: 380, speed: 120, angle: 0, nitro: 100, hp: 5, dist: 0, score: 0 }};
  rivals = {first_rivals};
  coins = [{{ x: 380, y: 180, kind: 'item-coin' }}, {{ x: 450, y: 60, kind: 'nitro-boost' }}];
}}

function update(api, dt) {{
  const left = api.keys.ArrowLeft || api.keys.a;
  const right = api.keys.ArrowRight || api.keys.d;
  const up = api.keys.ArrowUp || api.keys.w;
  const down = api.keys.ArrowDown || api.keys.s;
  const boost = api.keys.Space && car.nitro > 4;

  const targetSpeed = boost ? 460 : up ? 340 : down ? 110 : 210;
  car.speed += (targetSpeed - car.speed) * Math.min(1, dt * 4);
  if (boost) car.nitro = Math.max(0, car.nitro - dt * 36);
  else car.nitro = Math.min(100, car.nitro + dt * 10);

  const steer = (right ? 1 : 0) - (left ? 1 : 0);
  car.angle += (steer * 0.28 - car.angle) * Math.min(1, dt * 8);
  car.x += steer * (170 + car.speed * 0.35) * dt;
  car.x = Math.max(165, Math.min(635, car.x));

  roadCurve = Math.sin(api.time * 0.9) * 35;
  car.dist += (car.speed * dt) / 14;
  spawnT += dt;
  if (spawnT > 0.85) {{
    spawnT = 0;
    const laneX = 200 + Math.random() * 400;
    if (Math.random() < 0.55) {{
      const models = {rival_list};
      rivals.push({{ x: laneX, y: -55, vy: 130 + Math.random() * 95, model: models[Math.floor(Math.random() * models.length)] }});
    }} else {{
      coins.push({{ x: laneX, y: -40, kind: Math.random() < 0.28 ? 'nitro-boost' : 'item-coin' }});
    }}
  }}

  for (let i = rivals.length - 1; i >= 0; i--) {{
    const r = rivals[i];
    r.y += (car.speed - r.vy * 0.35) * dt;
    if (Math.abs(r.x - car.x) < 34 && Math.abs(r.y - car.y) < 54) {{
      car.hp -= 1;
      car.speed = 110;
      rivals.splice(i, 1);
      api.playSound('hit');
      if (car.hp <= 0) return api.lose(Math.floor(car.score), 'Столкновение на трассе! Попробуй ещё раз.');
      continue;
    }}
    if (r.y > 540) {{ car.score += 15; rivals.splice(i, 1); }}
  }}

  for (let i = coins.length - 1; i >= 0; i--) {{
    const c = coins[i];
    c.y += car.speed * 0.9 * dt;
    if (Math.abs(c.x - car.x) < 34 && Math.abs(c.y - car.y) < 42) {{
      if (c.kind === 'nitro-boost') {{ car.nitro = Math.min(100, car.nitro + 45); api.playSound('boost'); }}
      else {{ car.score += 25; api.playSound('pickup'); }}
      coins.splice(i, 1);
      continue;
    }}
    if (c.y > 540) coins.splice(i, 1);
  }}

  api.setHud({{ score: Math.floor(car.score + car.dist), hp: car.hp, progress: Math.min(100, Math.floor((car.dist / 500) * 100)), label: 'Нитро ' + Math.floor(car.nitro) + '%' }});
  if (car.dist >= 500) api.win(Math.floor(car.score + 500), 'Финиш! Вы чемпион заезда!');
}}

function draw(api, ctx) {{
  api.drawTexture('{bg_outer}', 0, 0, 140, api.height, 84);
  api.drawTexture('{bg_outer}', 660, 0, 140, api.height, 84);
  api.drawTexture('{bg_track}', 140, 0, 520, api.height, 96);
  ctx.fillStyle = '#21A038';
  ctx.fillRect(132, 0, 10, api.height);
  ctx.fillRect(658, 0, 10, api.height);

  const offset = (api.time * Math.max(90, car.speed) * 1.4) % 64;
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let y = -64 + offset; y < api.height; y += 64) {{
    ctx.fillRect(396, y, 8, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(270, y, 4, 28);
    ctx.fillRect(526, y, 4, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
  }}

  for (const c of coins) api.drawModel(c.kind, c.x - 16, c.y - 16, 32, 32);
  for (const r of rivals) api.drawModel(r.model, r.x - 22, r.y - 34, 44, 68);
  api.drawModel('{player_model}', car.x - 23, car.y - 36, 46, 72, car.angle);
}}
""".strip()
                return GameManifest(
                    schema=1,
                    template="custom",
                    title=clean_title,
                    theme="space" if is_space_race else "robots",
                    hero=HeroSlot(skin="sber-bot", name="Пилот Сбер GT"),
                    custom=CustomWorld(
                        description=(
                            "Космический гипер-заезд: обгоняй НЛО и астероиды, собирай нитро и золото."
                            if is_space_race
                            else "Гоночный заезд на трассе с обгонами соперников, нитро-ускорением и сбором монет."
                        ),
                        controlsHint="A/D или стрелки — руль, W/S — газ и тормоз, Space — нитро",
                        touchPreset="racing",
                        assetsUsed=(
                            ["hero-ship", "hd-vehicle-ufo", "enemy-asteroid", "nitro-boost", "item-coin", "tex-space-stars", "tex-cyber-grid"]
                            if is_space_race
                            else ["car-green", "car-red", "car-blue", "car-police", "nitro-boost", "item-coin", "cone-road"]
                        ),
                        code=racing_code,
                    ),
                    rules=[RuleBlock(when="reach:finish", then="win")],
                )

            is_parkour = any(
                k in lower
                for k in ("geometry", "dash", "даш", "паркур", "платформ", "шип", "батут")
            )
            if is_parkour:
                dash_code = """
let p = { x: 110, y: 344, w: 34, h: 34, vy: 0, grounded: true, rot: 0, hp: 5, invuln: 0 };
let worldX = 0, targetDist = 3200, score = 0;
let spikes = [], pads = [], coins = [], trails = [];
function init(api) {
  p = { x: 110, y: 344, w: 34, h: 34, vy: 0, grounded: true, rot: 0, hp: 5, invuln: 0 };
  worldX = 0; score = 0; trails = [];
  spikes = []; pads = []; coins = [];
  for (let i = 0; i < 16; i++) {
    const x = 440 + i * 185;
    if (i % 4 === 2) pads.push({ x: x - 35, y: 368, w: 46, h: 12 });
    else spikes.push({ x, y: 348, w: 30, h: 30 });
    coins.push({ x: x + 20, y: i % 4 === 2 ? 225 : 270, w: 26, h: 26, taken: false });
  }
}
function update(api, dt) {
  if (p.invuln > 0) p.invuln -= dt;
  const spd = api.keys.Shift ? 340 : 275;
  worldX += spd * dt;
  if ((api.keys.Space || api.keys.w || api.keys.ArrowUp || api.mouse.down) && p.grounded) {
    p.vy = -530; p.grounded = false; api.playSound('jump');
    api.emitParticles(p.x + 17, p.y + 34, '#38BDF8', 6);
  }
  p.vy += 1380 * dt;
  p.y += p.vy * dt;
  if (p.y >= 344) { p.y = 344; p.vy = 0; p.grounded = true; p.rot = Math.round(p.rot / (Math.PI / 2)) * (Math.PI / 2); }
  else p.rot += 5.5 * dt;

  trails.push({ x: p.x + 17, y: p.y + 17, life: 0.28 });
  for (let i = trails.length - 1; i >= 0; i--) {
    trails[i].x -= spd * dt; trails[i].life -= dt;
    if (trails[i].life <= 0) trails.splice(i, 1);
  }
  for (const pd of pads) {
    const sx = pd.x - worldX;
    if (api.hitBox(p.x, p.y, p.w, p.h, sx, pd.y, pd.w, pd.h)) {
      p.vy = -720; p.grounded = false; api.playSound('jump');
      api.emitParticles(p.x + 17, p.y + 34, '#F472B6', 8);
    }
  }
  for (const sp of spikes) {
    const sx = sp.x - worldX;
    if (p.invuln <= 0 && api.hitBox(p.x + 5, p.y + 5, p.w - 10, p.h - 10, sx + 4, sp.y + 6, sp.w - 8, sp.h - 6)) {
      p.hp--; p.invuln = 0.85; api.shake(7); api.playSound('hit');
      api.emitParticles(p.x + 17, p.y + 17, '#EF4444', 10);
    }
  }
  for (const c of coins) {
    if (c.taken) continue;
    const sx = c.x - worldX;
    if (api.hitBox(p.x, p.y, p.w, p.h, sx, c.y, c.w, c.h)) {
      c.taken = true; score += 45; api.playSound('pickup');
      api.emitParticles(p.x + 17, p.y + 17, '#FACC15', 8);
    }
  }
  const prog = Math.min(100, Math.round((worldX / targetDist) * 100));
  api.setHud({ score: score + Math.round(worldX / 15), hp: p.hp, progress: prog, label: 'Неон-Даш · Дистанция ' + Math.round(worldX) + '/' + targetDist });
  if (p.hp <= 0) return api.lose(score, 'Столкновение с неоновым шипом!');
  if (worldX >= targetDist) return api.win(score + 300 + p.hp * 60, 'Портал Неон-Даш пройден!');
}
function draw(api, ctx) {
  api.drawSkyBackdrop('#0F172A', '#312E81');
  ctx.fillStyle = '#1E1B4B'; ctx.fillRect(0, 378, 800, 102);
  ctx.fillStyle = '#22C55E'; ctx.fillRect(0, 378, 800, 5);
  for (let gx = -((worldX * 0.5) % 40); gx < 800; gx += 40) {
    ctx.strokeStyle = 'rgba(74,222,128,0.22)'; ctx.strokeRect(gx, 383, 40, 97);
  }
  for (const t of trails) {
    ctx.fillStyle = 'rgba(56,189,248,' + (t.life * 2) + ')';
    ctx.fillRect(t.x - 10, t.y - 10, 20, 20);
  }
  for (const pd of pads) {
    const sx = pd.x - worldX;
    if (sx > -60 && sx < 840) { ctx.fillStyle = '#F472B6'; ctx.fillRect(sx, pd.y, pd.w, pd.h); }
  }
  for (const sp of spikes) {
    const sx = sp.x - worldX;
    if (sx > -50 && sx < 840) api.drawModel('hd-obj-saw', sx, sp.y, sp.w, sp.h);
  }
  for (const c of coins) {
    if (!c.taken) {
      const sx = c.x - worldX;
      if (sx > -40 && sx < 840) api.drawModel('hd-item-coin-gold', sx, c.y, c.w, c.h);
    }
  }
  const goalX = targetDist - worldX + 110;
  if (goalX > -80 && goalX < 860) api.drawModel('obj-portal', goalX, 290, 64, 88);
  api.drawSpriteCentered('hd-hero-robot', p.x + p.w / 2, p.y + p.h / 2, p.w, p.h, p.rot);
}
""".strip()
                return GameManifest(
                    schema=1,
                    template="custom",
                    title=clean_title,
                    theme="space",
                    hero=HeroSlot(skin="sber-bot", name="Неон Куб"),
                    custom=CustomWorld(
                        description="Неоновый сайд-скроллер паркур Geometry Dash с шипами, батутами, монетами и порталом.",
                        controlsHint="Space / W / клик — прыжок, Shift — ускорение",
                        mapDescription="Неоновая полоса препятствий длиной 3200 px: 16 секций с пилами-шипами, розовыми батутами супер-прыжка, золотыми монетами и финальным порталом.",
                        uiDescription="Сверху очки, HP и % пути до портала; на трассе светящийся шлейф прыжков куба.",
                        touchPreset="arcade",
                        assetsUsed=["hd-hero-robot", "hd-obj-saw", "hd-item-coin-gold", "obj-portal"],
                        code=dash_code,
                    ),
                    rules=[RuleBlock(when="reach:goal", then="win")],
                )

            is_tactical = any(
                k in lower
                for k in ("контр", "контер", "страйк", "cs", "лазертаг", "такти", "спецназ", "бравл", "brawl", "арен")
            )
            if is_tactical:
                tactical_code = """
let p = { x: 120, y: 240, w: 38, h: 38, hp: 5, score: 0, angle: 0, ammo: 12, maxAmmo: 12, reloadT: 0, cd: 0, invuln: 0 };
let crates = [];
let bots = [];
let shots = [];
let enemyShots = [];
let pickups = [];
let round = 1;
const MAX_ROUNDS = 3;

function spawnRound(r) {
  bots = [];
  enemyShots = [];
  const cnt = 3 + r * 2;
  for (let i = 0; i < cnt; i++) {
    const isBoss = (r === MAX_ROUNDS && i === 0);
    bots.push({
      x: 560 + (i % 3) * 65,
      y: 70 + ((i * 78) % 340),
      w: isBoss ? 52 : 38,
      h: isBoss ? 52 : 38,
      hp: isBoss ? 8 : 2 + Math.floor(r / 2),
      maxHp: isBoss ? 8 : 2 + Math.floor(r / 2),
      spd: isBoss ? 85 : 105 + r * 14,
      shootCd: 1.0 + Math.random() * 1.3,
      boss: isBoss,
      model: isBoss ? 'boss-mech' : (i % 2 === 0 ? 'hd-enemy-robot-red' : 'hd-enemy-uav-strike')
    });
  }
}

function init(api) {
  p = { x: 110, y: 240, w: 38, h: 38, hp: 5, score: 0, angle: 0, ammo: 12, maxAmmo: 12, reloadT: 0, cd: 0, invuln: 0 };
  crates = [
    { x: 260, y: 110, w: 54, h: 54 },
    { x: 260, y: 310, w: 54, h: 54 },
    { x: 430, y: 205, w: 62, h: 62 },
    { x: 560, y: 120, w: 50, h: 50 },
    { x: 560, y: 310, w: 50, h: 50 }
  ];
  shots = [];
  pickups = [{ x: 430, y: 80, w: 30, h: 30, kind: 'ammo' }];
  round = 1;
  spawnRound(1);
}

function update(api, dt) {
  const ox = p.x, oy = p.y;
  p.x = api.clamp(p.x + api.axisX() * 230 * dt, 24, 738);
  p.y = api.clamp(p.y + api.axisY() * 230 * dt, 24, 418);
  crates.forEach(c => {
    if (api.hitBox(p, c, 2)) { p.x = ox; p.y = oy; }
  });
  p.angle = api.angleTo(p.x + p.w / 2, p.y + p.h / 2, api.mouse.x, api.mouse.y);

  if (p.invuln > 0) p.invuln -= dt;
  if (p.cd > 0) p.cd -= dt;
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT <= 0) {
      p.ammo = p.maxAmmo;
      api.spawnFloatingText('ПЕРЕЗАРЯДКА!', p.x + 19, p.y - 10, '#4ADE80');
    }
  } else if (api.keys.r && p.ammo < p.maxAmmo) {
    p.reloadT = 1.05;
  }

  if ((api.mouse.down || api.mouse.clicked || api.keys.Space) && p.cd <= 0 && p.reloadT <= 0) {
    if (p.ammo > 0) {
      p.ammo--;
      p.cd = 0.19;
      const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      shots.push({ x: cx, y: cy, vx: Math.cos(p.angle) * 560, vy: Math.sin(p.angle) * 560 });
      api.playSound('shoot');
      if (p.ammo === 0) p.reloadT = 1.1;
    }
  }

  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.x < 0 || s.x > 800 || s.y < 0 || s.y > 480) { shots.splice(i, 1); continue; }
    if (crates.some(c => s.x > c.x && s.x < c.x + c.w && s.y > c.y && s.y < c.y + c.h)) {
      api.emitParticles(s.x, s.y, '#94A3B8', 5);
      shots.splice(i, 1);
      continue;
    }
    for (let j = bots.length - 1; j >= 0; j--) {
      const b = bots[j];
      if (api.hitCircle(s.x, s.y, 6, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.45)) {
        b.hp -= 1;
        api.emitParticles(s.x, s.y, '#38BDF8', 8);
        shots.splice(i, 1);
        if (b.hp <= 0) {
          p.score += b.boss ? 150 : 45;
          api.spawnFloatingText(b.boss ? '+150 БОСС!' : '+45', b.x + 19, b.y, '#FACC15');
          api.emitParticles(b.x + b.w / 2, b.y + b.h / 2, '#F97316', 14);
          api.playSound('pickup');
          if (Math.random() < 0.45) pickups.push({ x: b.x, y: b.y, w: 28, h: 28, kind: Math.random() < 0.5 ? 'hp' : 'ammo' });
          bots.splice(j, 1);
        } else api.playSound('hit');
        break;
      }
    }
  }

  bots.forEach((b, idx) => {
    const mv = api.moveToward(b.x, b.y, p.x + Math.sin(api.time + idx) * 90, p.y + Math.cos(api.time + idx) * 70, b.spd, dt);
    if (!crates.some(c => api.hitBox({ x: mv.x, y: mv.y, w: b.w, h: b.h }, c, 2))) {
      b.x = api.clamp(mv.x, 30, 740);
      b.y = api.clamp(mv.y, 30, 415);
    }
    b.shootCd -= dt;
    if (b.shootCd <= 0) {
      b.shootCd = b.boss ? 0.95 : 1.75;
      const ang = api.angleTo(b.x + b.w / 2, b.y + b.h / 2, p.x + p.w / 2, p.y + p.h / 2);
      enemyShots.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, vx: Math.cos(ang) * 290, vy: Math.sin(ang) * 290 });
    }
  });

  for (let i = enemyShots.length - 1; i >= 0; i--) {
    const es = enemyShots[i];
    es.x += es.vx * dt; es.y += es.vy * dt;
    if (es.x < 0 || es.x > 800 || es.y < 0 || es.y > 480) { enemyShots.splice(i, 1); continue; }
    if (crates.some(c => es.x > c.x && es.x < c.x + c.w && es.y > c.y && es.y < c.y + c.h)) {
      enemyShots.splice(i, 1); continue;
    }
    if (p.invuln <= 0 && api.hitCircle(es.x, es.y, 6, p.x + p.w / 2, p.y + p.h / 2, 18)) {
      p.hp -= 1; p.invuln = 0.85; api.shake(8); api.playSound('hit');
      api.emitParticles(p.x + 19, p.y + 19, '#EF4444', 10);
      enemyShots.splice(i, 1);
    }
  }

  for (let i = pickups.length - 1; i >= 0; i--) {
    if (api.hitBox(p, pickups[i], 2)) {
      if (pickups[i].kind === 'hp') p.hp = Math.min(5, p.hp + 1);
      else p.ammo = p.maxAmmo;
      api.playSound('pickup');
      api.spawnFloatingText(pickups[i].kind === 'hp' ? '+1 HP' : 'ПАТРОНЫ!', p.x + 19, p.y, '#4ADE80');
      pickups.splice(i, 1);
    }
  }

  if (bots.length === 0) {
    if (round >= MAX_ROUNDS) return api.win(p.score + p.hp * 40, 'Все 3 раунда зачищены! Победа команды!');
    round++;
    api.spawnFloatingText('РАУНД ' + round, 400, 120, '#38BDF8');
    spawnRound(round);
  }

  const prog = Math.min(100, Math.round(((round - 1) / MAX_ROUNDS) * 100 + (1 / MAX_ROUNDS) * 30));
  api.setHud({ score: p.score, hp: p.hp, progress: prog, label: 'Раунд ' + round + '/' + MAX_ROUNDS + ' · Заряд ' + p.ammo + '/' + p.maxAmmo });
  if (p.hp <= 0) api.lose(p.score, 'Прячься за ящиками и следи за перезарядкой!');
}

function draw(api, ctx) {
  api.drawTexture('tex-metal-bunker', 0, 0, 800, 480, 96);
  api.drawGrid(0, 0, 17, 10, 48, 'rgba(56,189,248,0.06)');
  crates.forEach(c => api.drawModel('hd-decor-crate-metal', c.x, c.y, c.w, c.h));
  pickups.forEach(pk => api.drawModel(pk.kind === 'hp' ? 'hd-item-heart' : 'hd-item-battery', pk.x, pk.y, pk.w, pk.h));
  shots.forEach(s => api.drawCircle(s.x, s.y, 4.5, '#38BDF8', '#FFFFFF', 1.5));
  enemyShots.forEach(es => api.drawCircle(es.x, es.y, 5, '#F97316', '#FEF08A', 1.5));
  bots.forEach(b => {
    api.drawModel(b.model, b.x, b.y, b.w, b.h);
    api.drawBar(b.x, b.y - 8, b.w, 5, b.hp / b.maxHp, '#EF4444');
  });
  if (p.invuln <= 0 || Math.floor(api.time * 16) % 2 === 0) {
    api.drawModel('hd-hero-topsoldier', p.x, p.y, p.w, p.h, p.angle);
  }
  // Живой прицел за мышкой и кольцо перезарядки
  api.drawLine(p.x + p.w / 2, p.y + p.h / 2, api.mouse.x, api.mouse.y, 'rgba(56,189,248,0.22)', 1.5);
  api.drawRing(api.mouse.x, api.mouse.y, 14, p.reloadT > 0 ? 1 - p.reloadT / 1.1 : p.ammo / p.maxAmmo, p.reloadT > 0 ? '#F59E0B' : '#21A038', 2.5);
  api.drawLine(api.mouse.x - 9, api.mouse.y, api.mouse.x + 9, api.mouse.y, '#4ADE80', 1.5);
  api.drawLine(api.mouse.x, api.mouse.y - 9, api.mouse.x, api.mouse.y + 9, '#4ADE80', 1.5);
  api.drawBar(16, 16, 130, 10, p.ammo / p.maxAmmo, '#4ADE80');
  api.drawText(p.reloadT > 0 ? 'ПЕРЕЗАРЯДКА...' : 'ЗАРЯД ' + p.ammo + '/' + p.maxAmmo, 16, 40, 11, '#E2E8F0');
}
"""
                return GameManifest(
                    schema=1,
                    template="custom",
                    title=clean_title,
                    theme="robots",
                    hero=HeroSlot(skin="sber-bot", name="Спецагент Сбер"),
                    custom=CustomWorld(
                        description="Тактический лазертаг с видом сверху: двигайся за укрытиями, целься мышкой и зачисти 3 раунда ботов.",
                        controlsHint="WASD / стрелки — движение, мышь — прицел, клик / Space — лазер",
                        mapDescription="Арена с металлическими укрытиями-контейнерами, точками появления волн ботов, аптечками и боеприпасами.",
                        uiDescription="Верхний HUD показывает счёт, HP, прогресс раундов (1–3) и остаток патронов; зелёный прицел следует за мышью.",
                        touchPreset="arcade",
                        assetsUsed=["hd-hero-topsoldier", "hd-enemy-robot-red", "hd-decor-crate-metal", "boss-mech", "tex-metal-bunker"],
                        code=tactical_code,
                    ),
                    rules=[RuleBlock(when="reach:goal", then="win")],
                )

            is_space_idea = any(
                k in lower
                for k in ("косм", "звёзд", "звезд", "галакт", "метеор", "перехват", "нло", "планет", "астероид")
            )
            if is_space_idea:
                shooter_code = """
let ship = { x: 400, y: 410, hp: 5, score: 0, cooldown: 0 };
let bullets = [];
let enemies = [];
let drops = [];
let waveTimer = 0;

function init(api) {
  ship = { x: 400, y: 410, hp: 5, score: 0, cooldown: 0 };
  bullets = [];
  enemies = [{ x: 220, y: 70, vx: 80, hp: 2, model: 'enemy-drone' }, { x: 520, y: 95, vx: -90, hp: 2, model: 'enemy-flyer' }];
  drops = [];
}

function update(api, dt) {
  const move = ((api.keys.ArrowRight || api.keys.d) ? 1 : 0) - ((api.keys.ArrowLeft || api.keys.a) ? 1 : 0);
  ship.x = Math.max(40, Math.min(760, ship.x + move * 320 * dt));
  if (api.mouse.down) ship.x += (api.mouse.x - ship.x) * Math.min(1, dt * 10);

  ship.cooldown -= dt;
  if ((api.keys.Space || api.keys.ArrowUp || api.keys.w || api.mouse.down) && ship.cooldown <= 0) {
    ship.cooldown = 0.22;
    bullets.push({ x: ship.x, y: ship.y - 28 });
    api.playSound('shoot');
  }

  waveTimer += dt;
  if (waveTimer > 1.15 && enemies.length < 10) {
    waveTimer = 0;
    const models = ['enemy-drone', 'enemy-flyer', 'enemy-asteroid'];
    enemies.push({
      x: 60 + Math.random() * 680,
      y: -36,
      vx: (Math.random() - 0.5) * 140,
      hp: 2,
      model: models[Math.floor(Math.random() * models.length)]
    });
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    bullets[i].y -= 520 * dt;
    if (bullets[i].y < -20) { bullets.splice(i, 1); continue; }
    for (let j = enemies.length - 1; j >= 0; j--) {
      if (Math.abs(bullets[i].x - enemies[j].x) < 28 && Math.abs(bullets[i].y - enemies[j].y) < 28) {
        enemies[j].hp -= 1;
        bullets.splice(i, 1);
        if (enemies[j].hp <= 0) {
          ship.score += 30;
          if (Math.random() < 0.45) drops.push({ x: enemies[j].x, y: enemies[j].y, kind: 'item-coin' });
          enemies.splice(j, 1);
          api.playSound('pickup');
        } else api.playSound('hit');
        break;
      }
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.x += e.vx * dt;
    e.y += 58 * dt;
    if (e.x < 35 || e.x > 765) e.vx *= -1;
    if (Math.abs(e.x - ship.x) < 34 && Math.abs(e.y - ship.y) < 34) {
      ship.hp -= 1;
      enemies.splice(i, 1);
      api.playSound('hit');
      if (ship.hp <= 0) return api.lose(ship.score, 'Щиты иссякли! Попробуй снова.');
      continue;
    }
    if (e.y > 500) enemies.splice(i, 1);
  }

  for (let i = drops.length - 1; i >= 0; i--) {
    drops[i].y += 140 * dt;
    if (Math.abs(drops[i].x - ship.x) < 32 && Math.abs(drops[i].y - ship.y) < 32) {
      ship.score += 20;
      drops.splice(i, 1);
      api.playSound('pickup');
      continue;
    }
    if (drops[i].y > 510) drops.splice(i, 1);
  }

  api.setHud({ score: ship.score, hp: ship.hp, progress: Math.min(100, Math.floor((ship.score / 360) * 100)), label: 'Цель: 360 очков' });
  if (ship.score >= 360) api.win(ship.score, 'Отличная защита сектора! Все цели сбиты!');
}

function draw(api, ctx) {
  api.drawTexture('tex-space-stars', 0, 0, 800, 480, 240);
  for (const d of drops) api.drawModel(d.kind, d.x - 14, d.y - 14, 28, 28);
  for (const b of bullets) api.drawModel('bullet-laser', b.x - 6, b.y - 16, 12, 32);
  for (const e of enemies) api.drawModel(e.model, e.x - 22, e.y - 22, 44, 44);
  api.drawModel('hero-ship', ship.x - 24, ship.y - 24, 48, 48);
}
""".strip()
                return GameManifest(
                    schema=1,
                    template="custom",
                    title=clean_title,
                    theme=theme,
                    hero=HeroSlot(skin="sber-bot", name="Пилот Сбер"),
                    custom=CustomWorld(
                        description="Космическая аркада на SberScript JS со спрайтами и волнами целей.",
                        controlsHint="A/D или мышь — движение, Space или клик — огонь",
                        touchPreset="arcade",
                        assetsUsed=["hero-ship", "enemy-drone", "enemy-flyer", "enemy-asteroid", "bullet-laser", "item-coin"],
                        code=shooter_code,
                    ),
                    rules=[RuleBlock(when="reach:score360", then="win")],
                )

            hero_spr = "hero-knight" if theme == "castle" else ("hd-hero-hitman" if any(k in lower for k in ("хотлайн", "маями", "неон", "кибер")) else "hd-hero-topsoldier")
            floor_tex = "tex-dungeon-stone" if theme == "castle" else ("tex-parquet-floor" if any(k in lower for k in ("хотлайн", "маями", "особняк")) else "tex-grass")
            wall_tex = "tex-brick-castle" if theme == "castle" else "hd-decor-crate-metal"
            arena_code = f"""
const MAP = [
  '####################',
  '#........C.........#',
  '#..####.....####...#',
  '#........C.........#',
  '#...C..........C...#',
  '#......######......#',
  '#..................#',
  '#...C..........C...#',
  '#........C.........#',
  '#..####.....####...#',
  '#..................#',
  '####################'
];
let walls = [], player = {{ x: 80, y: 220, w: 34, h: 34, hp: 6, maxHp: 6, cd: 0, invuln: 0 }}, enemies = [], bullets = [], enemyBullets = [], pickups = [], score = 0;

function init(api) {{
  walls = api.parseWallGrid(MAP, 40, '#C');
  player = {{ x: 80, y: 220, w: 34, h: 34, hp: 6, maxHp: 6, cd: 0, invuln: 0 }};
  enemies = [
    {{ x: 520, y: 120, w: 34, h: 34, hp: 3, maxHp: 3, cd: 0.6, speed: 105, sprite: 'hd-enemy-robot-red' }},
    {{ x: 640, y: 320, w: 34, h: 34, hp: 3, maxHp: 3, cd: 1.0, speed: 115, sprite: 'hd-fantasy-ninja' }},
    {{ x: 420, y: 360, w: 34, h: 34, hp: 4, maxHp: 4, cd: 0.8, speed: 110, sprite: 'hd-enemy-robot-red' }}
  ];
  pickups = [{{ x: 240, y: 120, w: 26, h: 26, kind: 'coin' }}, {{ x: 240, y: 360, w: 26, h: 26, kind: 'medkit' }}, {{ x: 680, y: 120, w: 26, h: 26, kind: 'coin' }}];
  bullets = []; enemyBullets = []; score = 0;
}}

function update(api, dt) {{
  if (player.cd > 0) player.cd -= dt;
  if (player.invuln > 0) player.invuln -= dt;
  const spd = api.keys.Shift ? 300 : 200;
  api.moveAndSlide(player, api.axisX() * spd, api.axisY() * spd, walls, dt);
  if ((api.mouse.down || api.mouse.clicked || api.keys.Space) && (player.cd || 0) <= 0) {{
    player.cd = 0.22;
    const ang = api.angleTo(player.x + 17, player.y + 17, api.mouse.x, api.mouse.y);
    bullets.push({{ x: player.x + 17, y: player.y + 17, vx: Math.cos(ang) * 460, vy: Math.sin(ang) * 460, r: 5 }});
    api.playSound('shoot');
  }}
  api.stepBullets(bullets, enemies, walls, dt, (idx, en) => {{
    en.hp -= 1;
    api.emitParticles(en.x + 17, en.y + 17, '#4ADE80', 8);
    if (en.hp <= 0) {{ enemies.splice(idx, 1); score += 50; api.playSound('pickup'); }}
  }});
  api.stepBullets(enemyBullets, [player], walls, dt, () => {{
    if (player.invuln <= 0) {{ player.hp -= 1; player.invuln = 0.8; api.shake(5); api.playSound('hit'); }}
  }});
  for (const en of enemies) api.stepBotAI(en, player, walls, dt, {{ aggroRange: 360, fireCd: 1.25 }}, enemyBullets);
  for (let i = pickups.length - 1; i >= 0; i--) {{
    if (api.hitBox(player, pickups[i])) {{
      const it = pickups[i];
      if (it.kind === 'medkit') player.hp = Math.min(player.maxHp, player.hp + 2);
      else score += 25;
      pickups.splice(i, 1); api.playSound('pickup'); continue;
    }}
  }}
  api.setHud({{ score, hp: player.hp, progress: Math.round(((3 - enemies.length) / 3) * 100), label: 'Осталось врагов: ' + enemies.length }});
  if (player.hp <= 0) return api.lose(score, 'Попробуй ещё раз!');
  if (enemies.length === 0) return api.win(score + 100, 'Сектор успешно пройден!');
}}

function draw(api, ctx) {{
  api.drawTileMap(MAP, 40, {{ '#': '{wall_tex}', 'C': 'hd-decor-crate-metal' }}, '{floor_tex}');
  for (const it of pickups) api.drawModel(it.kind === 'medkit' ? 'item-medkit' : 'hd-item-coin-gold', it.x, it.y, 26, 26);
  for (const en of enemies) {{ api.drawShadow(en.x + 17, en.y + 30, 14); api.drawModel(en.sprite, en.x, en.y, 34, 34); }}
  api.drawShadow(player.x + 17, player.y + 30, 14);
  api.drawModel('{hero_spr}', player.x, player.y, 34, 34, api.angleTo(player.x + 17, player.y + 17, api.mouse.x, api.mouse.y));
  for (const b of bullets) api.drawNeonGlowLine(b.x, b.y, b.x - b.vx * 0.03, b.y - b.vy * 0.03, '#4ADE80', 3);
  for (const b of enemyBullets) api.drawNeonGlowLine(b.x, b.y, b.x - b.vx * 0.03, b.y - b.vy * 0.03, '#F87171', 3);
  api.drawCrosshair(api.mouse.x, api.mouse.y, '#4ADE80', 7);
}}
""".strip()
            return GameManifest(
                schema=1,
                template="custom",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Герой Сбера"),
                custom=CustomWorld(
                    description="Динамичная 2D-игра на карте с видом сверху, укрытиями и прицеливанием мышкой.",
                    controlsHint="WASD / Стрелки — движение, Shift — рывок, мышь — прицел и выстрел",
                    touchPreset="arcade",
                    assetsUsed=[hero_spr, "hd-enemy-robot-red", "hd-fantasy-ninja", wall_tex, floor_tex, "item-medkit"],
                    code=arena_code,
                ),
                rules=[RuleBlock(when="reach:goal", then="win")],
            )

        if template == "arcade":
            mode = (
                "shmup"
                if "косм" in lower or "кораб" in lower
                else "brawler"
                if "драк" in lower or "бокс" in lower or "бой" in lower
                else "topdown"
                if "шутер" in lower or "арен" in lower
                else "platformer"
            )
            return GameManifest(
                schema=1,
                template="arcade",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Оператор"),
                arcade=ArcadeWorld(
                    mode=mode,
                    gravity=920 if mode == "platformer" else 0,
                    jump=450 if mode == "platformer" else 0,
                    playerSpeed=235,
                    startLevel=0,
                    sprites=[
                        ArcadeSprite(
                            id="hero-shooter",
                            name="Оператор",
                            fps=6,
                            palette={"G": "#1E823A", "S": "#F1C69B", "B": "#334155", "E": "#141413"},
                            frames=[
                                [
                                    "...GGGGGG...",
                                    "...SSSSSS...",
                                    "...SEESSS...",
                                    "..BBBBBBBB..",
                                    ".BGGGGGGGGB.",
                                    "...BB..BB...",
                                ]
                            ],
                        ),
                        ArcadeSprite(
                            id="enemy-drone",
                            name="Дрон",
                            fps=4,
                            palette={"D": "#334155", "R": "#EF4444", "M": "#94A3B8"},
                            frames=[
                                [
                                    "..MMMMMMMM..",
                                    ".DDDDDDDDDD.",
                                    "DDRRRRRRRRDD",
                                    ".DDDDDDDDDD.",
                                    "..D......D..",
                                ]
                            ],
                        ),
                        ArcadeSprite(
                            id="tile-brick",
                            name="Блок",
                            fps=1,
                            palette={"D": "#3F3F46", "L": "#71717A"},
                            frames=[["LLLLLL", "LDDDDL", "LLLLLL"]],
                        ),
                        ArcadeSprite(
                            id="obj-portal",
                            name="Портал",
                            fps=4,
                            palette={"G": "#1E823A", "W": "#ECFDF5"},
                            frames=[["GGGG", "GWWG", "GWWG", "GGGG"]],
                        ),
                        ArcadeSprite(
                            id="bullet-laser",
                            name="Заряд",
                            fps=4,
                            palette={"C": "#22D3EE", "W": "#FFFFFF"},
                            frames=[["CCWWCC", "CCWWCC"]],
                        ),
                    ],
                    types=[
                        ArcadeEntityType(
                            id="player",
                            name="Оператор",
                            kind="player",
                            sprite="hero-shooter",
                            w=32,
                            h=32,
                            hp=120,
                            weapon="laser",
                        ),
                        ArcadeEntityType(
                            id="wall",
                            name="Стена",
                            kind="solid",
                            sprite="tile-brick",
                            w=32,
                            h=32,
                            tile=True,
                        ),
                        ArcadeEntityType(
                            id="drone",
                            name="Дрон-страж",
                            kind="enemy",
                            sprite="enemy-drone",
                            w=32,
                            h=32,
                            hp=55,
                            damage=15,
                            speed=85,
                            ai="shooter",
                            fireRate=1.5,
                            bullet="ebullet",
                            bulletSpeed=220,
                            score=60,
                        ),
                        ArcadeEntityType(
                            id="portal",
                            name="Портал",
                            kind="goal",
                            sprite="obj-portal",
                            w=36,
                            h=40,
                        ),
                        ArcadeEntityType(
                            id="laser",
                            name="Лазер",
                            kind="bullet",
                            sprite="bullet-laser",
                            w=14,
                            h=10,
                            damage=25,
                            bulletSpeed=460,
                            fireRate=0.22,
                            life=1.4,
                        ),
                        ArcadeEntityType(
                            id="ebullet",
                            name="Плазма",
                            kind="bullet",
                            sprite="bullet-laser",
                            w=12,
                            h=12,
                            damage=14,
                            bulletSpeed=220,
                            life=2.0,
                        ),
                    ],
                    levels=[
                        ArcadeLevel(
                            id="lvl-1",
                            name="Сектор 1",
                            width=960,
                            height=420,
                            bg="#161B22",
                            bgStyle="grid",
                            instances=[
                                ArcadeInstance(id="p1", type="player", x=48, y=320),
                                ArcadeInstance(id="f1", type="wall", x=0, y=384, w=960, h=36),
                                ArcadeInstance(id="e1", type="drone", x=420, y=220),
                                ArcadeInstance(id="e2", type="drone", x=680, y=260),
                                ArcadeInstance(id="g1", type="portal", x=860, y=340),
                            ],
                        ),
                        ArcadeLevel(
                            id="lvl-2",
                            name="Финальный рубеж",
                            width=960,
                            height=420,
                            bg="#1A1622",
                            bgStyle="stars",
                            instances=[
                                ArcadeInstance(id="p2", type="player", x=48, y=320),
                                ArcadeInstance(id="f2", type="wall", x=0, y=384, w=960, h=36),
                                ArcadeInstance(id="e3", type="drone", x=520, y=200),
                                ArcadeInstance(id="g2", type="portal", x=860, y=340),
                            ],
                        ),
                    ],
                    variables=[ArcadeVariable(name="score", initial=0, hud=True)],
                    events=[
                        ArcadeEvent(
                            id="ev-start",
                            once=True,
                            trigger=ArcadeTrigger(kind="start"),
                            actions=[ArcadeAction(kind="text", text="Победи роботов-стражей и доберись до портала!")],
                        ),
                        ArcadeEvent(
                            id="ev-clear",
                            trigger=ArcadeTrigger(kind="allKilled"),
                            actions=[ArcadeAction(kind="text", text="Путь открыт!")],
                        ),
                    ],
                ),
                rules=[
                    RuleBlock(when="allKilled", then="text:Путь открыт!"),
                    RuleBlock(when="touch:goal", then="nextLevel / win"),
                ],
            )

        if template == "construct":
            tex = "ice" if theme == "winter" else "stone" if theme == "castle" else "metal" if theme in ("space", "robots") else "grass"
            return GameManifest(
                schema=1,
                template="construct",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Модуль А-01"),
                construct=ConstructWorld(
                    width=18,
                    height=6,
                    gravity=560,
                    jumpForce=290,
                    moveSpeed=175,
                    tileTexture=tex,
                    objects=[
                        ConstructObject(id="h1", kind="hero", x=1, y=3, texture=tex),
                        ConstructObject(id="s1", kind="solid", x=0, y=5, texture=tex),
                        ConstructObject(id="s2", kind="solid", x=1, y=5, texture=tex),
                        ConstructObject(id="s3", kind="solid", x=2, y=5, texture=tex),
                        ConstructObject(id="s4", kind="solid", x=3, y=5, texture=tex),
                        ConstructObject(id="b1", kind="bounce", x=3, y=4, texture=tex),
                        ConstructObject(id="s5", kind="solid", x=6, y=3, texture=tex),
                        ConstructObject(id="s6", kind="solid", x=7, y=3, texture=tex),
                        ConstructObject(id="s7", kind="solid", x=8, y=3, texture=tex),
                        ConstructObject(id="c1", kind="coin", x=7, y=2, texture=tex),
                        ConstructObject(id="e1", kind="enemy", x=11, y=4, texture=tex),
                        ConstructObject(id="s8", kind="solid", x=10, y=5, texture=tex),
                        ConstructObject(id="s9", kind="solid", x=11, y=5, texture=tex),
                        ConstructObject(id="s10", kind="solid", x=12, y=5, texture=tex),
                        ConstructObject(id="s11", kind="solid", x=14, y=4, texture=tex),
                        ConstructObject(id="s12", kind="solid", x=15, y=4, texture=tex),
                        ConstructObject(id="s13", kind="solid", x=16, y=4, texture=tex),
                        ConstructObject(id="g1", kind="goal", x=15, y=3, texture=tex),
                    ],
                    events=[
                        ConstructEventRow(event="collision:hero:coin", condition="always", action="score:+1"),
                        ConstructEventRow(event="collision:hero:bounce", condition="always", action="jump:1.6x"),
                        ConstructEventRow(event="collision:hero:enemy", condition="always", action="respawn"),
                        ConstructEventRow(event="collision:hero:goal", condition="always", action="win"),
                    ],
                ),
                rules=[
                    RuleBlock(when="touch:star", then="score:+1"),
                    RuleBlock(when="touch:goal", then="win"),
                ],
            )

        if template == "clinic":
            return GameManifest(
                schema=1,
                template="clinic",
                title=clean_title,
                theme="forest",
                hero=HeroSlot(skin="sber-bot", name="Доктор Бот"),
                clinic=ClinicWorld(
                    clinicName="Добрая клиника",
                    tools=[
                        {"id": "thermo", "name": "Термометр", "code": "T°"},
                        {"id": "stetho", "name": "Стетоскоп", "code": "ST"},
                        {"id": "band", "name": "Пластырь", "code": "PL"},
                        {"id": "vitamin", "name": "Витаминка", "code": "VT"},
                    ],
                    patients=[
                        ClinicPatient(
                            name="Ёжик Тимофей",
                            symptom="Поцарапал лапку на прогулке",
                            toolId="band",
                            toolLabel="Пластырь",
                            remedy="Аккуратная повязка",
                        ),
                        ClinicPatient(
                            name="Робот Пиксель",
                            symptom="Перегрелся процессор, нужен замер",
                            toolId="thermo",
                            toolLabel="Термометр",
                            remedy="Охлаждение и отдых",
                        ),
                        ClinicPatient(
                            name="Кот Марсель",
                            symptom="Устал после паркура, не хватает сил",
                            toolId="vitamin",
                            toolLabel="Витаминка",
                            remedy="Заряд бодрости",
                        ),
                    ],
                ),
                rules=[RuleBlock(when="touch:goal", then="win")],
            )

        if template == "clicker":
            presets = [
                ("Энергия", "ENG", "Солнечная панель", "Авто-дрон"),
                ("Зёрна", "COF", "Большой пресс", "Бариста-бот"),
                ("Искры", "SPK", "Усилитель катушки", "Генератор"),
            ]
            res_name, res_code, up1, up2 = presets[digest % len(presets)]
            return GameManifest(
                schema=1,
                template="clicker",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Модуль А-01"),
                clicker=ClickerWorld(
                    resourceName=res_name,
                    resourceCode=res_code,
                    targetScore=100 + (digest % 3) * 25,
                    basePerClick=2,
                    upgrades=[
                        ClickerUpgrade(id="u1", name=up1, cost=15, perClick=2, perSec=0),
                        ClickerUpgrade(id="u2", name=up2, cost=30, perClick=0, perSec=4),
                        ClickerUpgrade(id="u3", name="Турбо-блок", cost=55, perClick=4, perSec=6),
                    ],
                ),
                rules=[
                    RuleBlock(when="touch:click", then="score:+1"),
                    RuleBlock(when="reach:target", then="win"),
                ],
            )

        if template == "runner":
            return GameManifest(
                schema=1,
                template="runner",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="cosmo-cat", name="Орбита-Кот"),
                runner=RunnerWorld(
                    lanes=3,
                    targetDistance=100 + (digest % 3) * 20,
                    collectibleName="Батарея",
                    obstacleName="Барьер",
                    speed=1,
                ),
                rules=[
                    RuleBlock(when="touch:collectible", then="score:+1"),
                    RuleBlock(when="reach:distance", then="win"),
                ],
            )

        if template == "match":
            return GameManifest(
                schema=1,
                template="match",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Модуль А-01"),
                match=MatchWorld(
                    targetPairs=6,
                    symbols=[
                        {"code": "A1", "label": "Атом", "tone": "#2E4335"},
                        {"code": "B2", "label": "Блок", "tone": "#2B3945"},
                        {"code": "C3", "label": "Сигнал", "tone": "#5A4335"},
                        {"code": "D4", "label": "Узел", "tone": "#39464E"},
                        {"code": "E5", "label": "Квант", "tone": "#3D4838"},
                        {"code": "F6", "label": "Сфера", "tone": "#4E3F42"},
                    ],
                ),
                rules=[RuleBlock(when="reach:pairs", then="win")],
            )

        if template == "dressup":
            return GameManifest(
                schema=1,
                template="dressup",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Модуль А-01"),
                dressup=DressupWorld(
                    characterName="Исследователь",
                    goalHint="Собери комплект для выхода на орбиту",
                    slots=[
                        DressupSlot(
                            slot="helmet",
                            label="Шлем",
                            options=[
                                {"id": "h1", "name": "Гермошлем", "tone": "#2B3945"},
                                {"id": "h2", "name": "Визор", "tone": "#24302B"},
                                {"id": "h3", "name": "Капюшон", "tone": "#5A4335"},
                            ],
                        ),
                        DressupSlot(
                            slot="suit",
                            label="Костюм",
                            options=[
                                {"id": "s1", "name": "Полевой", "tone": "#2E4335"},
                                {"id": "s2", "name": "Орбитальный", "tone": "#343A40"},
                                {"id": "s3", "name": "Зимний", "tone": "#39464E"},
                            ],
                        ),
                        DressupSlot(
                            slot="pack",
                            label="Модуль",
                            options=[
                                {"id": "p1", "name": "Батарея", "tone": "#1E823A"},
                                {"id": "p2", "name": "Маяк", "tone": "#8B6A3E"},
                            ],
                        ),
                    ],
                ),
                rules=[RuleBlock(when="choice:confirm", then="win")],
            )

        if template == "builder":
            return GameManifest(
                schema=1,
                template="builder",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Модуль А-01"),
                builder=BuilderWorld(
                    startResources=30,
                    resourceLabel="Детали",
                    buildings=[
                        BuilderBuilding(id="gen", name="Генератор", code="GEN", cost=15, income=5, isGoal=False),
                        BuilderBuilding(id="lab", name="Мастерская", code="LAB", cost=25, income=9, isGoal=False),
                        BuilderBuilding(id="hub", name="Главный центр", code="HUB", cost=80, income=0, isGoal=True),
                    ],
                ),
                rules=[RuleBlock(when="reach:hub", then="win")],
            )

        if template == "obby":
            shift = digest % 2
            return GameManifest(
                schema=1,
                template="obby",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Модуль А-01"),
                obby=ObbyWorld(
                    platforms=[
                        (0, 3, 3),
                        (4, 2 + shift, 2),
                        (7, 2, 3),
                        (11, 1, 2),
                        (14, 2, 3),
                    ],
                    checkpoints=[(8, 2)],
                    stars=[(4, 1), (8, 1), (11, 0), (15, 1)],
                    hazards=[(6, 3), (13, 3)],
                    goal=(16, 1),
                ),
                rules=[
                    RuleBlock(when="touch:hazard", then="respawn:checkpoint"),
                    RuleBlock(when="touch:star", then="score:+1"),
                    RuleBlock(when="touch:goal", then="win"),
                ],
            )

        if template == "merge":
            item_sets = [
                [("Росток", "L1"), ("Побег", "L2"), ("Бутон", "L3"), ("Кристалл", "L4")],
                [("Винт", "M1"), ("Привод", "M2"), ("Дрон", "M3"), ("Робот", "M4")],
                [("Искра", "S1"), ("Спутник", "S2"), ("Зонд", "S3"), ("Маяк", "S4")],
            ]
            chosen = item_sets[digest % len(item_sets)]
            tones = ("#E5EFE8", "#D2E6D7", "#BBDAC3", "#1E823A")
            return GameManifest(
                schema=1,
                template="merge",
                title=clean_title,
                theme=theme,
                hero=HeroSlot(skin="sber-bot", name="Модуль А-01"),
                merge=MergeWorld(
                    targetLevel=4,
                    items=[
                        MergeItem(level=idx + 1, name=name, code=code, tone=tones[idx])
                        for idx, (name, code) in enumerate(chosen)
                    ],
                ),
                rules=[
                    RuleBlock(when="merge:same_level", then="upgrade:next_level"),
                    RuleBlock(when="reach:level_4", then="win"),
                ],
            )

        # quest из 3 сцен с гарантированно достижимыми win и lose
        artifact_names = ("Звёздная карта", "Латунный ключ", "Компас")
        artifact = artifact_names[digest % len(artifact_names)]
        return GameManifest(
            schema=1,
            template="quest",
            title=clean_title,
            theme=theme,
            hero=HeroSlot(skin="sber-bot", name="Модуль А-01"),
            quest=QuestWorld(
                start="s1",
                nodes={
                    "s1": QuestNode(
                        scene="Начало пути",
                        speaker="Помощник",
                        dialog=f"Задача по теме «{clean_title}»: нужен предмет ({artifact}).",
                        choices=[
                            QuestChoice(
                                text=f"Найти предмет ({artifact})",
                                to="s2",
                                givesItem=artifact,
                            ),
                            QuestChoice(text="Пойти к финалу сразу", to="s3"),
                        ],
                    ),
                    "s2": QuestNode(
                        scene="Тайник",
                        speaker="Хранитель",
                        dialog=f"Предмет «{artifact}» найден. Можно двигаться дальше.",
                        choices=[QuestChoice(text="Перейти к проверке", to="s3")],
                    ),
                    "s3": QuestNode(
                        scene="Главная дверь",
                        speaker="Страж",
                        dialog=f"Для прохода требуется «{artifact}».",
                        choices=[
                            QuestChoice(
                                text=f"Использовать {artifact}",
                                to="win",
                                requiresItem=artifact,
                            ),
                            QuestChoice(text="Пройти без предмета", to="lose"),
                        ],
                    ),
                    "win": QuestNode(
                        scene="Победа",
                        speaker="Наставник",
                        dialog="Цель достигнута, сценарий завершён успешно.",
                        ending="win",
                    ),
                    "lose": QuestNode(
                        scene="Тупик",
                        speaker="Страж",
                        dialog="Недостаточно предметов. Вернитесь к первому шагу.",
                        ending="lose",
                    ),
                },
            ),
            rules=[
                RuleBlock(when="enter:s2", then="give_item"),
                RuleBlock(when="choice:finish", ifCond=f"has:{artifact}", then="win"),
            ],
        )

    def edit_custom_game(self, manifest: GameManifest, instruction: str) -> GameManifest:
        if manifest.template == "game3d" and manifest.world3d:
            edited = apply_3d_voice_edit(
                manifest.world3d.model_dump(by_alias=True), instruction
            )
            return manifest.model_copy(
                update={"world3d": World3DConfig.model_validate(edited)}
            )
        if not manifest.custom:
            return manifest
        note = instruction.strip()[:140]
        updated_custom = manifest.custom.model_copy(
            update={
                "description": f"{manifest.custom.description} · Добавлено: {note}"[:200],
                "code": f"// Voice-edit: {note}\n" + manifest.custom.code,
            }
        )
        return manifest.model_copy(update={"custom": updated_custom})


class MockImageProvider:
    def __init__(self, failure_rate: float = 0.0) -> None:
        self.failure_rate = failure_rate

    def generate(self, prompt: str, slot: str) -> bytes:
        _maybe_fail(self.failure_rate)
        digest = hashlib.sha256(f"{slot}:{prompt}".encode()).digest()
        bg = (40 + digest[0] % 80, 60 + digest[1] % 90, 50 + digest[2] % 80, 255)
        img = Image.new("RGBA", (256, 256), bg)
        draw = ImageDraw.Draw(img)
        draw.rectangle([12, 12, 244, 244], outline=(244, 244, 242, 255), width=4)
        label = f"{slot.upper()}: {prompt[:16]}"
        draw.text((24, 116), label, fill=(244, 244, 242, 255))
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()


class MockSpeechToText:
    def __init__(self, failure_rate: float = 0.0) -> None:
        self.failure_rate = failure_rate

    def recognize(self, audio: bytes) -> str:
        _maybe_fail(self.failure_rate)
        _ = audio
        return "Космический паркур, где робот собирает звёзды"


class MockTextToSpeech:
    def __init__(self, failure_rate: float = 0.0) -> None:
        self.failure_rate = failure_rate

    def say(self, text: str, voice: str = "kind_robot") -> bytes:
        _maybe_fail(self.failure_rate)
        _ = (text, voice)
        return b"RIFF....WAVEfmt "


class MockModerationProvider:
    def check_text(self, text: str) -> ModerationVerdict:
        ok, reasons = check_strict_kids_safety(text)
        if not ok:
            return ModerationVerdict(verdict="block", reasons=reasons)
        lower = text.lower()
        if "спорн" in lower or "модератор" in lower:
            return ModerationVerdict(verdict="review", reasons=["требует проверки человеком"])
        return ModerationVerdict(verdict="ok", reasons=[])

    def check_image(self, file_bytes: bytes) -> ModerationVerdict:
        if len(file_bytes) > 5 * 1024 * 1024:
            return ModerationVerdict(verdict="block", reasons=["файл превышает 5 МБ"])
        return ModerationVerdict(verdict="review", reasons=["пользовательское изображение требует проверки"])
