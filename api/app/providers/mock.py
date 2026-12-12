from __future__ import annotations

import hashlib
import io
import random
import re
from PIL import Image, ImageDraw

from app.providers.base import ModerationVerdict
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
)

FORBIDDEN_KEYWORDS = (
    "казино",
    "ставк",
    "рулетк",
    "покер",
    "оружи",
    "автомат",
    "убий",
    "кров",
    "насил",
    "наркот",
    "алкогол",
    "водк",
    "пиво",
    "экстрем",
    "порно",
    "секс",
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
        if any(bad in lower for bad in FORBIDDEN_KEYWORDS):
            return GenerationRefusal(
                status="refused",
                message="Эту тему нельзя использовать в детских играх. Выбери одну из безопасных идей.",
                safe_themes=[
                    "Космический паркур с чекпоинтами",
                    "Кликер зарядки дронов",
                    "Сортировка кристаллов и стройка станции",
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

        clean_title = re.sub(r"\s+", " ", idea.strip())[:48] or "Новая игра"

        if template == "custom":
            is_racing = any(
                k in lower
                for k in ("гон", "машин", "дрифт", "трек", "болид", "ралли", "авто", "тачк", "f1", "racing", "заезд")
            )
            is_space_race = any(
                k in lower
                for k in ("косм", "галакт", "звёзд", "звезд", "орбит", "планет", "нло", "ракет")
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
    const models = ['enemy-drone', 'enemy-flyer', 'enemy-asteroid', 'meme-67'];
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
  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, api.width, api.height);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  for (let i = 0; i < 28; i++) {
    const sy = ((i * 53 + api.time * 75) % api.height);
    const sx = (i * 97) % api.width;
    ctx.fillRect(sx, sy, 2, 2);
  }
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
                hero=HeroSlot(skin="sber-bot", name="Агент ГигаЧата"),
                custom=CustomWorld(
                    description="Динамичная кастомная аркада на SberScript JS со спрайтами и волнами целей.",
                    controlsHint="A/D или мышь — движение, Space или клик — огонь",
                    touchPreset="arcade",
                    assetsUsed=["hero-ship", "enemy-drone", "enemy-flyer", "enemy-asteroid", "bullet-laser", "item-coin", "meme-67"],
                    code=shooter_code,
                ),
                rules=[RuleBlock(when="reach:score360", then="win")],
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
                            actions=[ArcadeAction(kind="text", text="Уничтожь дронов и доберись до портала!")],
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
        lower = text.lower()
        reasons: list[str] = []
        for pat in CONTACT_PATTERNS:
            if pat.search(text):
                reasons.append("обнаружены контакты или ссылки")
                break
        if any(bad in lower for bad in FORBIDDEN_KEYWORDS):
            reasons.append("запрещённая тема для детской аудитории")
        if reasons:
            return ModerationVerdict(verdict="block", reasons=reasons)
        if "спорн" in lower or "модератор" in lower:
            return ModerationVerdict(verdict="review", reasons=["требует проверки человеком"])
        return ModerationVerdict(verdict="ok", reasons=[])

    def check_image(self, file_bytes: bytes) -> ModerationVerdict:
        if len(file_bytes) > 5 * 1024 * 1024:
            return ModerationVerdict(verdict="block", reasons=["файл превышает 5 МБ"])
        return ModerationVerdict(verdict="review", reasons=["пользовательское изображение требует проверки"])
