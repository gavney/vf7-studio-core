import type { CustomGameConfig } from '../types/game';

export const RACING_CUSTOM_CONFIG: CustomGameConfig = {
  description: 'Гоночный заезд на трассе с обгонами соперников, нитро-ускорением и сбором монет.',
  controlsHint: 'A/D или стрелки — руль, W/S — газ и тормоз, Space — нитро',
  touchPreset: 'racing',
  assetsUsed: ['car-green', 'car-red', 'car-blue', 'car-police', 'nitro-boost', 'item-coin', 'cone-road'],
  code: `let car = { x: 400, y: 380, speed: 120, angle: 0, nitro: 100, hp: 5, dist: 0, score: 0 };
let rivals = [];
let coins = [];
let spawnT = 0;

function init(api) {
  car = { x: 400, y: 380, speed: 130, angle: 0, nitro: 100, hp: 5, dist: 0, score: 0 };
  rivals = [
    { x: 290, y: 120, vy: 155, model: 'car-red' },
    { x: 510, y: -90, vy: 170, model: 'car-blue' }
  ];
  coins = [
    { x: 380, y: 180, kind: 'item-coin' },
    { x: 450, y: 60, kind: 'nitro-boost' }
  ];
}

function update(api, dt) {
  const left = api.keys.ArrowLeft || api.keys.a;
  const right = api.keys.ArrowRight || api.keys.d;
  const up = api.keys.ArrowUp || api.keys.w;
  const down = api.keys.ArrowDown || api.keys.s;
  const boost = api.keys.Space && car.nitro > 4;

  const targetSpeed = boost ? 460 : up ? 340 : down ? 110 : 215;
  car.speed += (targetSpeed - car.speed) * Math.min(1, dt * 4);
  if (boost) car.nitro = Math.max(0, car.nitro - dt * 36);
  else car.nitro = Math.min(100, car.nitro + dt * 10);

  const steer = (right ? 1 : 0) - (left ? 1 : 0);
  car.angle += (steer * 0.28 - car.angle) * Math.min(1, dt * 8);
  car.x += steer * (175 + car.speed * 0.35) * dt;
  car.x = Math.max(165, Math.min(635, car.x));

  car.dist += (car.speed * dt) / 14;
  spawnT += dt;
  if (spawnT > 0.85) {
    spawnT = 0;
    const laneX = 200 + Math.random() * 400;
    if (Math.random() < 0.55) {
      const models = ['car-red', 'car-blue', 'car-police', 'cone-road'];
      rivals.push({
        x: laneX,
        y: -55,
        vy: 130 + Math.random() * 95,
        model: models[Math.floor(Math.random() * models.length)]
      });
    } else {
      coins.push({
        x: laneX,
        y: -40,
        kind: Math.random() < 0.28 ? 'nitro-boost' : 'item-coin'
      });
    }
  }

  for (let i = rivals.length - 1; i >= 0; i--) {
    const r = rivals[i];
    r.y += (car.speed - r.vy * 0.35) * dt;
    if (Math.abs(r.x - car.x) < 34 && Math.abs(r.y - car.y) < 54) {
      car.hp -= 1;
      car.speed = 110;
      rivals.splice(i, 1);
      api.playSound('hit');
      if (car.hp <= 0) return api.lose(Math.floor(car.score), 'Машина повреждена на трассе!');
      continue;
    }
    if (r.y > 540) { car.score += 15; rivals.splice(i, 1); }
  }

  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.y += car.speed * 0.9 * dt;
    if (Math.abs(c.x - car.x) < 34 && Math.abs(c.y - car.y) < 42) {
      if (c.kind === 'nitro-boost') { car.nitro = Math.min(100, car.nitro + 45); api.playSound('boost'); }
      else { car.score += 25; api.playSound('pickup'); }
      coins.splice(i, 1);
      continue;
    }
    if (c.y > 540) coins.splice(i, 1);
  }

  api.setHud({
    score: Math.floor(car.score + car.dist),
    hp: car.hp,
    progress: Math.min(100, Math.floor((car.dist / 480) * 100)),
    label: 'Нитро ' + Math.floor(car.nitro) + '%'
  });
  if (car.dist >= 480) api.win(Math.floor(car.score + 500), 'Финиш! Вы чемпион ночного заезда!');
}

function draw(api, ctx) {
  api.drawTexture('tex-grass', 0, 0, 140, api.height, 80);
  api.drawTexture('tex-grass', 660, 0, 140, api.height, 80);
  api.drawTexture('tex-asphalt', 140, 0, 520, api.height, 96);
  ctx.fillStyle = '#21A038';
  ctx.fillRect(132, 0, 10, api.height);
  ctx.fillRect(658, 0, 10, api.height);

  const offset = (api.time * Math.max(90, car.speed) * 1.4) % 64;
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let y = -64 + offset; y < api.height; y += 64) {
    ctx.fillRect(396, y, 8, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(270, y, 4, 28);
    ctx.fillRect(526, y, 4, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
  }

  for (const c of coins) api.drawModel(c.kind, c.x - 16, c.y - 16, 32, 32);
  for (const r of rivals) {
    if (r.model === 'cone-road') api.drawSpriteCentered(r.model, r.x, r.y, 34, 34, 0);
    else api.drawSpriteCentered(r.model, r.x, r.y, 68, 42, -Math.PI / 2);
  }
  api.drawSpriteCentered('car-green', car.x, car.y, 72, 44, car.angle - Math.PI / 2);
}`,
};

export const ARCADE_CUSTOM_CONFIG: CustomGameConfig = {
  description: 'Кастомная JS-аркада: останавливай космических роботов и собирай звёздные бонусы.',
  controlsHint: 'A/D или мышь — движение, Space или клик — лазер',
  touchPreset: 'arcade',
  assetsUsed: ['hero-ship', 'enemy-drone', 'enemy-flyer', 'enemy-asteroid', 'bullet-laser', 'item-coin', 'meme-67'],
  code: `let ship = { x: 400, y: 410, hp: 5, score: 0, cooldown: 0 };
let bullets = [];
let enemies = [];
let drops = [];
let waveTimer = 0;

function init(api) {
  ship = { x: 400, y: 410, hp: 5, score: 0, cooldown: 0 };
  bullets = [];
  enemies = [
    { x: 220, y: 70, vx: 80, hp: 2, model: 'enemy-drone' },
    { x: 520, y: 95, vx: -90, hp: 2, model: 'enemy-flyer' }
  ];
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

  api.setHud({
    score: ship.score,
    hp: ship.hp,
    progress: Math.min(100, Math.floor((ship.score / 360) * 100)),
    label: 'Цель: 360 очков'
  });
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
}`,
};

export const TACTICAL_CUSTOM_CONFIG: CustomGameConfig = {
  description: 'Тактический 2D-лазертаг с видом сверху: двигайся за ящиками, целься мышкой и зачисти 3 раунда ботов.',
  controlsHint: 'WASD / Стрелки — шаг, Мышь — прицел, Клик / Space — лазер, R — перезарядка',
  touchPreset: 'arcade',
  assetsUsed: ['hd-hero-topsoldier', 'hd-enemy-robot-red', 'hd-enemy-uav-strike', 'boss-mech', 'hd-decor-crate-metal', 'tex-metal-bunker'],
  code: `let p = {}, crates = [], bots = [], shots = [], enemyShots = [], pickups = [], round = 1;
const MAX_ROUNDS = 3;

function spawnRound(r) {
  bots = [];
  enemyShots = [];
  const cnt = 3 + r * 2;
  for (let i = 0; i < cnt; i++) {
    const isBoss = (r === MAX_ROUNDS && i === 0);
    bots.push({
      x: 560 + (i % 3) * 65,
      y: 70 + ((i * 82) % 340),
      w: isBoss ? 52 : 38,
      h: isBoss ? 52 : 38,
      hp: isBoss ? 8 : 2 + Math.floor(r / 2),
      maxHp: isBoss ? 8 : 2 + Math.floor(r / 2),
      spd: isBoss ? 88 : 108 + r * 14,
      shootCd: 0.9 + Math.random() * 1.4,
      boss: isBoss,
      model: isBoss ? 'boss-mech' : (i % 2 === 0 ? 'hd-enemy-robot-red' : 'hd-enemy-uav-strike')
    });
  }
}

function init(api) {
  p = { x: 110, y: 240, w: 38, h: 38, hp: 5, score: 0, angle: 0, ammo: 12, maxAmmo: 12, reloadT: 0, cd: 0, invuln: 0 };
  crates = [
    { x: 250, y: 105, w: 54, h: 54 },
    { x: 250, y: 315, w: 54, h: 54 },
    { x: 420, y: 205, w: 62, h: 62 },
    { x: 555, y: 120, w: 50, h: 50 },
    { x: 555, y: 310, w: 50, h: 50 }
  ];
  shots = [];
  pickups = [{ x: 425, y: 80, w: 28, h: 28, kind: 'ammo' }];
  round = 1;
  spawnRound(1);
}

function update(api, dt) {
  const ox = p.x, oy = p.y;
  p.x = api.clamp(p.x + api.axisX() * 235 * dt, 24, 738);
  p.y = api.clamp(p.y + api.axisY() * 235 * dt, 24, 418);
  crates.forEach(c => { if (api.hitBox(p, c, 2)) { p.x = ox; p.y = oy; } });
  p.angle = api.angleTo(p.x + p.w / 2, p.y + p.h / 2, api.mouse.x, api.mouse.y);

  if (p.invuln > 0) p.invuln -= dt;
  if (p.cd > 0) p.cd -= dt;
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT <= 0) {
      p.ammo = p.maxAmmo;
      api.spawnFloatingText('ОБОЙМА ПОЛНАЯ!', p.x + 19, p.y - 10, '#4ADE80');
    }
  } else if (api.keys.r && p.ammo < p.maxAmmo) {
    p.reloadT = 1.0;
  }

  if ((api.mouse.down || api.mouse.clicked || api.keys.Space) && p.cd <= 0 && p.reloadT <= 0 && p.ammo > 0) {
    p.ammo--;
    p.cd = 0.18;
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    shots.push({ x: cx, y: cy, vx: Math.cos(p.angle) * 580, vy: Math.sin(p.angle) * 580 });
    api.playSound('shoot');
    if (p.ammo === 0) p.reloadT = 1.05;
  }

  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.x < 0 || s.x > 800 || s.y < 0 || s.y > 480) { shots.splice(i, 1); continue; }
    if (crates.some(c => s.x > c.x && s.x < c.x + c.w && s.y > c.y && s.y < c.y + c.h)) {
      api.emitParticles(s.x, s.y, '#94A3B8', 5);
      shots.splice(i, 1); continue;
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
      b.shootCd = b.boss ? 0.95 : 1.7;
      const ang = api.angleTo(b.x + b.w / 2, b.y + b.h / 2, p.x + p.w / 2, p.y + p.h / 2);
      enemyShots.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, vx: Math.cos(ang) * 290, vy: Math.sin(ang) * 290 });
    }
  });

  for (let i = enemyShots.length - 1; i >= 0; i--) {
    const es = enemyShots[i];
    es.x += es.vx * dt; es.y += es.vy * dt;
    if (es.x < 0 || es.x > 800 || es.y < 0 || es.y > 480) { enemyShots.splice(i, 1); continue; }
    if (crates.some(c => es.x > c.x && es.x < c.x + c.w && es.y > c.y && es.y < c.y + c.h)) { enemyShots.splice(i, 1); continue; }
    if (p.invuln <= 0 && api.hitCircle(es.x, es.y, 6, p.x + p.w / 2, p.y + p.h / 2, 18)) {
      p.hp--; p.invuln = 0.85; api.shake(8); api.playSound('hit');
      api.emitParticles(p.x + 19, p.y + 19, '#EF4444', 10);
      enemyShots.splice(i, 1);
    }
  }

  for (let i = pickups.length - 1; i >= 0; i--) {
    if (api.hitBox(p, pickups[i], 2)) {
      if (pickups[i].kind === 'hp') p.hp = Math.min(5, p.hp + 1);
      else p.ammo = p.maxAmmo;
      api.playSound('pickup');
      api.spawnFloatingText(pickups[i].kind === 'hp' ? '+1 HP' : 'ЗАРЯД!', p.x + 19, p.y, '#4ADE80');
      pickups.splice(i, 1);
    }
  }

  if (bots.length === 0) {
    if (round >= MAX_ROUNDS) return api.win(p.score + p.hp * 40, 'Все 3 раунда пройдены! Победа!');
    round++;
    api.spawnFloatingText('РАУНД ' + round, 400, 120, '#38BDF8');
    spawnRound(round);
  }
  api.setHud({ score: p.score, hp: p.hp, progress: Math.min(100, Math.round(((round - 1) / MAX_ROUNDS) * 100 + 20)), label: 'Раунд ' + round + '/3 · Заряд ' + p.ammo + '/' + p.maxAmmo });
  if (p.hp <= 0) api.lose(p.score, 'Прячься за ящиками и перезаряжайся клавишей R!');
}

function draw(api, ctx) {
  api.drawTexture('tex-metal-bunker', 0, 0, 800, 480, 96);
  api.drawGrid(0, 0, 17, 10, 48, 'rgba(56,189,248,0.06)');
  crates.forEach(c => api.drawModel('hd-decor-crate-metal', c.x, c.y, c.w, c.h));
  pickups.forEach(pk => api.drawModel(pk.kind === 'hp' ? 'hd-item-heart' : 'hd-item-battery', pk.x, pk.y, pk.w, pk.h));
  shots.forEach(s => api.drawCircle(s.x, s.y, 4.5, '#38BDF8', '#FFFFFF', 1.5));
  enemyShots.forEach(es => api.drawCircle(es.x, es.y, 5, '#F97316', '#FEF08A', 1.5));
  bots.forEach(b => { api.drawModel(b.model, b.x, b.y, b.w, b.h); api.drawBar(b.x, b.y - 8, b.w, 5, b.hp / b.maxHp, '#EF4444'); });
  if (p.invuln <= 0 || Math.floor(api.time * 16) % 2 === 0) api.drawModel('hd-hero-topsoldier', p.x, p.y, p.w, p.h, p.angle);
  api.drawLine(p.x + p.w / 2, p.y + p.h / 2, api.mouse.x, api.mouse.y, 'rgba(56,189,248,0.22)', 1.5);
  api.drawRing(api.mouse.x, api.mouse.y, 14, p.reloadT > 0 ? 1 - p.reloadT / 1.05 : p.ammo / p.maxAmmo, p.reloadT > 0 ? '#F59E0B' : '#21A038', 2.5);
  api.drawLine(api.mouse.x - 9, api.mouse.y, api.mouse.x + 9, api.mouse.y, '#4ADE80', 1.5);
  api.drawLine(api.mouse.x, api.mouse.y - 9, api.mouse.x, api.mouse.y + 9, '#4ADE80', 1.5);
  api.drawBar(16, 16, 130, 10, p.ammo / p.maxAmmo, '#4ADE80');
  api.drawText(p.reloadT > 0 ? 'ПЕРЕЗАРЯДКА...' : 'ЗАРЯД ' + p.ammo + '/' + p.maxAmmo, 16, 40, 11, '#E2E8F0');
}`,
};

export const FOOTBALL_CUSTOM_CONFIG: CustomGameConfig = {
  description: 'Матч 2 на 2 на стадионе: веди мяч, бей по воротам мышкой или Пробелом, обходи вратаря!',
  controlsHint: 'WASD / Стрелки — бег, Клик мышью / Space — мощный удар в сторону прицела',
  touchPreset: 'arcade',
  assetsUsed: ['hd-sport-soccer', 'hd-sport-goal', 'hd-hero-green', 'hd-hero-blue', 'hd-enemy-robot-red', 'tex-football-pitch'],
  code: `let p = {}, mate = {}, rivals = [], ball = {}, myGoals = 0, botGoals = 0, timeLeft = 65, cd = 0;

function resetBall() {
  ball = { x: 400, y: 240, vx: 0, vy: 0, r: 14 };
  p.x = 240; p.y = 240;
  mate = { x: 140, y: 240, vx: 0, vy: 0 };
  rivals = [{ x: 640, y: 240, role: 'gk' }, { x: 540, y: 240, role: 'atk' }];
}

function init(api) {
  p = { x: 240, y: 240, vx: 0, vy: 0, r: 20 };
  myGoals = 0; botGoals = 0; timeLeft = 65; cd = 0;
  resetBall();
}

function kickBall(fromX, fromY, power) {
  const ang = Math.atan2(ball.y - fromY, ball.x - fromX);
  ball.vx = Math.cos(ang) * power;
  ball.vy = Math.sin(ang) * power;
}

function update(api, dt) {
  timeLeft = Math.max(0, timeLeft - dt);
  if (cd > 0) cd -= dt;
  p.x = api.clamp(p.x + api.axisX() * 270 * dt, 34, 766);
  p.y = api.clamp(p.y + api.axisY() * 270 * dt, 36, 444);

  const dPlayer = api.dist(p.x, p.y, ball.x, ball.y);
  if (dPlayer < p.r + ball.r) {
    kickBall(p.x, p.y, (api.keys.Space || api.mouse.down) ? 480 : 250);
    api.playSound('pickup');
  }
  if ((api.mouse.clicked || api.keys.Space) && dPlayer < 68 && cd <= 0) {
    cd = 0.25;
    const ang = api.angleTo(p.x, p.y, api.mouse.x, api.mouse.y);
    ball.vx = Math.cos(ang) * 520;
    ball.vy = Math.sin(ang) * 520;
    api.emitParticles(ball.x, ball.y, '#FFFFFF', 8);
    api.playSound('boost');
  }

  // Напарник-защитник страхует наши ворота
  const mGoal = api.moveToward(mate.x, mate.y, 120, api.clamp(ball.y, 150, 330), 175, dt);
  mate.x = mGoal.x; mate.y = mGoal.y;
  if (api.dist(mate.x, mate.y, ball.x, ball.y) < 32) {
    ball.vx = 310; ball.vy = (Math.random() - 0.5) * 180;
    api.playSound('hit');
  }

  // Соперники (вратарь и нападающий)
  rivals.forEach(r => {
    if (r.role === 'gk') {
      const t = api.moveToward(r.x, r.y, 735, api.clamp(ball.y, 155, 325), 165, dt);
      r.x = t.x; r.y = t.y;
    } else {
      const t = api.moveToward(r.x, r.y, ball.x + 12, ball.y, 180, dt);
      r.x = t.x; r.y = t.y;
    }
    if (api.dist(r.x, r.y, ball.x, ball.y) < 33) {
      ball.vx = -340;
      ball.vy = (ball.y - r.y) * 5;
      api.playSound('hit');
    }
  });

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vx *= 0.982;
  ball.vy *= 0.982;
  if (ball.y < 28 || ball.y > 452) { ball.vy *= -0.88; ball.y = api.clamp(ball.y, 28, 452); }

  if (ball.x > 776 && ball.y > 165 && ball.y < 315) {
    myGoals++;
    api.shake(9); api.emitParticles(770, ball.y, '#FACC15', 18);
    api.spawnFloatingText('ГОООЛ!', 400, 190, '#4ADE80');
    api.playSound('win');
    resetBall();
  } else if (ball.x < 24 && ball.y > 165 && ball.y < 315) {
    botGoals++;
    api.shake(8); api.emitParticles(30, ball.y, '#EF4444', 14);
    api.spawnFloatingText('ПРОПУСТИЛИ!', 400, 190, '#F87171');
    api.playSound('hit');
    resetBall();
  } else {
    if (ball.x < 22 || ball.x > 778) { ball.vx *= -0.85; ball.x = api.clamp(ball.x, 22, 778); }
  }

  api.setHud({ score: myGoals * 100, hp: Math.max(0, 5 - botGoals), progress: Math.min(100, Math.round((myGoals / 4) * 100)), label: 'Счёт ' + myGoals + ':' + botGoals + ' · ' + Math.ceil(timeLeft) + 'с' });
  if (myGoals >= 4) api.win(myGoals * 100 + Math.round(timeLeft * 5), 'Кубок наш! Итоговый счёт ' + myGoals + ':' + botGoals);
  else if (botGoals >= 4 || (timeLeft <= 0 && botGoals >= myGoals)) api.lose(myGoals * 100, 'Финальный свисток: ' + myGoals + ':' + botGoals + '. Нажимай Space для пушечного удара!');
  else if (timeLeft <= 0 && myGoals > botGoals) api.win(myGoals * 100, 'Победа по времени ' + myGoals + ':' + botGoals + '!');
}

function draw(api, ctx) {
  api.drawTexture('tex-football-pitch', 0, 0, 800, 480, 128);
  api.drawRect(14, 14, 772, 452, 'rgba(0,0,0,0)', 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 764, 444);
  api.drawLine(400, 18, 400, 462, 'rgba(255,255,255,0.6)', 2.5);
  api.drawCircle(400, 240, 58, null, 'rgba(255,255,255,0.6)', 2.5);
  api.drawRect(8, 165, 22, 150, 'rgba(56,189,248,0.35)', 4);
  api.drawRect(770, 165, 22, 150, 'rgba(239,68,68,0.35)', 4);
  api.drawModel('hd-sport-goal', 2, 196, 36, 88);
  api.drawModel('hd-sport-goal', 762, 196, 36, 88);
  api.drawModel('hd-hero-blue', mate.x - 19, mate.y - 19, 38, 38);
  rivals.forEach(r => api.drawModel('hd-enemy-robot-red', r.x - 20, r.y - 20, 40, 40));
  api.drawModel('hd-hero-green', p.x - 21, p.y - 21, 42, 42);
  api.drawCircle(p.x, p.y, 24, null, '#4ADE80', 2);
  api.drawModel('hd-sport-soccer', ball.x - 14, ball.y - 14, 28, 28, api.time * 4);
  api.drawText(myGoals + ' : ' + botGoals, 400, 46, 26, '#FFFFFF', 'center');
}`,
};

export const MINECRAFT_CUSTOM_CONFIG: CustomGameConfig = {
  description: '2D-песочница с киркой: копай подземные породы мышкой, собирай 10 алмазов и избегай пауков и лавы!',
  controlsHint: 'A / D или Стрелки — бег, W / Space — прыжок, ЛКМ на блок — добыть киркой',
  touchPreset: 'arcade',
  assetsUsed: ['hd-hero-adventurer', 'hd-item-gem-blue', 'hd-enemy-spider', 'obj-portal', 'tex-dungeon-stone', 'tex-grass', 'tex-lava'],
  code: `let p = {}, blocks = [], mobs = [], gems = 0, hp = 5, invuln = 0;
const COLS = 16, ROWS = 9, CELL = 48;

function init(api) {
  p = { x: 64, y: 80, w: 32, h: 38, vx: 0, vy: 0, ground: false };
  blocks = []; gems = 0; hp = 5; invuln = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (r < 3) continue;
      let type = r === 3 ? 'grass' : r === 8 ? 'lava' : 'stone';
      if (r >= 4 && r <= 7 && Math.random() < 0.22) type = 'diamond';
      else if (r >= 5 && r <= 7 && Math.random() < 0.14) type = 'empty';
      if (type !== 'empty') blocks.push({ c, r, x: c * CELL + 16, y: r * CELL + 24, w: CELL, h: CELL, type, hp: type === 'diamond' ? 2 : 1 });
    }
  }
  mobs = [
    { x: 460, y: 120, vx: -95, w: 34, h: 34 },
    { x: 650, y: 210, vx: 110, w: 34, h: 34 }
  ];
}

function update(api, dt) {
  p.vx = api.axisX() * 230;
  p.vy += 960 * dt;
  if ((api.keys.ArrowUp || api.keys.w || api.keys.Space) && p.ground) { p.vy = -420; p.ground = false; api.playSound('jump'); }

  p.x = api.clamp(p.x + p.vx * dt, 16, 750);
  blocks.forEach(b => {
    if (b.type !== 'lava' && api.hitBox(p, b, 1)) {
      if (p.vx > 0) p.x = b.x - p.w; else if (p.vx < 0) p.x = b.x + b.w;
    }
  });

  p.y += p.vy * dt;
  p.ground = false;
  blocks.forEach(b => {
    if (api.hitBox(p, b, 1)) {
      if (b.type === 'lava') {
        if (invuln <= 0) { hp--; invuln = 1.0; p.vy = -360; api.shake(8); api.playSound('hit'); }
      } else if (p.vy > 0) { p.y = b.y - p.h; p.vy = 0; p.ground = true; }
      else if (p.vy < 0) { p.y = b.y + b.h; p.vy = 0; }
    }
  });
  if (p.y > 430) { p.y = 80; hp--; invuln = 1; }
  if (invuln > 0) invuln -= dt;

  // Добыча блоков мышкой рядом с игроком
  if (api.mouse.clicked || api.mouse.down) {
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      if (b.type === 'lava') continue;
      if (api.mouse.x >= b.x && api.mouse.x <= b.x + b.w && api.mouse.y >= b.y && api.mouse.y <= b.y + b.h && api.dist(p.x + 16, p.y + 19, b.x + 24, b.y + 24) < 125) {
        if (api.mouse.clicked || Math.random() < 0.25) {
          b.hp--;
          api.emitParticles(b.x + 24, b.y + 24, b.type === 'diamond' ? '#38BDF8' : '#94A3B8', 7);
          if (b.hp <= 0) {
            if (b.type === 'diamond') { gems++; api.spawnFloatingText('+1 АЛМАЗ', b.x + 24, b.y, '#38BDF8'); api.playSound('pickup'); }
            else api.playSound('hit');
            blocks.splice(i, 1);
          }
        }
        break;
      }
    }
  }

  mobs.forEach(m => {
    m.x += m.vx * dt;
    if (m.x < 30 || m.x > 730) m.vx *= -1;
    if (invuln <= 0 && api.hitBox(p, m, 5)) { hp--; invuln = 1.0; api.shake(7); api.playSound('hit'); }
  });

  api.setHud({ score: gems * 50, hp: hp, progress: Math.min(100, Math.round((gems / 8) * 100)), label: 'Алмазы: ' + gems + '/8 · Клик — копать' });
  if (hp <= 0) api.lose(gems * 50, 'Осторожнее с пауками и лавой!');
  else if (gems >= 8) api.win(gems * 100 + hp * 30, 'Шахта покорена! Собрано 8 алмазов!');
}

function draw(api, ctx) {
  api.drawTexture('tex-dungeon-stone', 0, 0, 800, 480, 96);
  api.drawRect(0, 0, 800, 168, 'rgba(56,189,248,0.18)', 0);
  blocks.forEach(b => {
    const tex = b.type === 'grass' ? 'tex-grass' : b.type === 'lava' ? 'tex-lava' : b.type === 'diamond' ? 'tex-circuit-board' : 'tex-brick-castle';
    api.drawTexture(tex, b.x, b.y, b.w - 2, b.h - 2, 48);
    if (b.type === 'diamond') api.drawModel('hd-item-gem-blue', b.x + 10, b.y + 10, 26, 26);
  });
  mobs.forEach(m => api.drawModel('hd-enemy-spider', m.x, m.y, m.w, m.h));
  if (invuln <= 0 || Math.floor(api.time * 14) % 2 === 0) api.drawModel('hd-hero-adventurer', p.x, p.y, p.w, p.h);
  api.drawRing(api.mouse.x, api.mouse.y, 14, 1, '#38BDF8', 2);
}`,
};

export const BRAWL_CUSTOM_CONFIG: CustomGameConfig = {
  description: 'Арена кристаллов 1 против 3 ботов: забирай кристаллы из центра, стреляй прицельно и ультуй на Space!',
  controlsHint: 'WASD / Стрелки — бег, Мышь + Клик — залп, Space — супер-волна!',
  touchPreset: 'arcade',
  assetsUsed: ['hd-hero-panda', 'hd-enemy-robot-red', 'hd-item-gem-green', 'tex-forest-moss', 'tex-dungeon-stone'],
  code: `let p = {}, bots = [], gems = [], shots = [], ultCd = 0, spawnT = 0;

function init(api) {
  p = { x: 120, y: 240, w: 40, h: 40, hp: 6, gems: 0, cd: 0, invuln: 0 };
  bots = [
    { x: 660, y: 110, w: 40, h: 40, hp: 3, spd: 115, model: 'hd-enemy-robot-red' },
    { x: 680, y: 240, w: 40, h: 40, hp: 3, spd: 125, model: 'hd-enemy-villain' },
    { x: 660, y: 370, w: 40, h: 40, hp: 3, spd: 115, model: 'hd-enemy-robot-red' }
  ];
  gems = [{ x: 386, y: 226, w: 28, h: 28 }, { x: 345, y: 200, w: 28, h: 28 }, { x: 430, y: 255, w: 28, h: 28 }];
  shots = []; ultCd = 0; spawnT = 0;
}

function update(api, dt) {
  p.x = api.clamp(p.x + api.axisX() * 245 * dt, 24, 736);
  p.y = api.clamp(p.y + api.axisY() * 245 * dt, 24, 416);
  if (p.cd > 0) p.cd -= dt;
  if (ultCd > 0) ultCd -= dt;
  if (p.invuln > 0) p.invuln -= dt;

  if ((api.mouse.clicked || api.mouse.down) && p.cd <= 0) {
    p.cd = 0.24;
    const ang = api.angleTo(p.x + 20, p.y + 20, api.mouse.x, api.mouse.y);
    shots.push({ x: p.x + 20, y: p.y + 20, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520 });
    api.playSound('shoot');
  }

  if (api.keys.Space && ultCd <= 0) {
    ultCd = 3.2;
    api.shake(9); api.playSound('boost');
    api.emitParticles(p.x + 20, p.y + 20, '#4ADE80', 22);
    for (let k = 0; k < 8; k++) {
      const a = (Math.PI * 2 * k) / 8;
      shots.push({ x: p.x + 20, y: p.y + 20, vx: Math.cos(a) * 460, vy: Math.sin(a) * 460 });
    }
  }

  spawnT += dt;
  if (spawnT > 2.0 && gems.length < 7) {
    spawnT = 0;
    gems.push({ x: api.rand(330, 450), y: api.rand(170, 290), w: 28, h: 28 });
  }

  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.x < 0 || s.x > 800 || s.y < 0 || s.y > 480) { shots.splice(i, 1); continue; }
    for (let j = bots.length - 1; j >= 0; j--) {
      const b = bots[j];
      if (api.hitCircle(s.x, s.y, 7, b.x + 20, b.y + 20, 20)) {
        b.hp--; api.emitParticles(s.x, s.y, '#38BDF8', 7); shots.splice(i, 1);
        if (b.hp <= 0) {
          gems.push({ x: b.x, y: b.y, w: 28, h: 28 });
          api.spawnFloatingText('+КРИСТАЛЛ!', b.x + 20, b.y, '#4ADE80');
          b.x = 710; b.y = api.rand(60, 400); b.hp = 3;
          api.playSound('pickup');
        }
        break;
      }
    }
  }

  bots.forEach((b, idx) => {
    const mv = api.moveToward(b.x, b.y, p.x + Math.sin(api.time + idx) * 40, p.y + Math.cos(api.time + idx) * 40, b.spd, dt);
    b.x = mv.x; b.y = mv.y;
    if (p.invuln <= 0 && api.hitBox(p, b, 6)) { p.hp--; p.invuln = 0.9; api.shake(7); api.playSound('hit'); }
  });

  for (let i = gems.length - 1; i >= 0; i--) {
    if (api.hitBox(p, gems[i], 2)) {
      p.gems++; gems.splice(i, 1);
      api.emitParticles(p.x + 20, p.y + 20, '#22C55E', 10);
      api.spawnFloatingText('+1', p.x + 20, p.y - 8, '#4ADE80');
      api.playSound('pickup');
    }
  }

  api.setHud({ score: p.gems * 100, hp: p.hp, progress: Math.min(100, Math.round((p.gems / 10) * 100)), label: 'Кристаллы: ' + p.gems + '/10' });
  if (p.hp <= 0) api.lose(p.gems * 100, 'Используй супер-удар на Space для расчистки!');
  else if (p.gems >= 10) api.win(1200 + p.hp * 50, 'Арена захвачена! 10 кристаллов собрано!');
}

function draw(api, ctx) {
  api.drawTexture('tex-forest-moss', 0, 0, 800, 480, 96);
  api.drawTexture('tex-dungeon-stone', 290, 140, 220, 200, 64);
  gems.forEach(g => api.drawModel('hd-item-gem-green', g.x, g.y, g.w, g.h));
  shots.forEach(s => api.drawCircle(s.x, s.y, 5, '#4ADE80', '#FFFFFF', 1.5));
  bots.forEach(b => { api.drawModel(b.model, b.x, b.y, b.w, b.h); api.drawBar(b.x, b.y - 7, b.w, 4, b.hp / 3, '#EF4444'); });
  if (p.invuln <= 0 || Math.floor(api.time * 14) % 2 === 0) api.drawModel('hd-hero-panda', p.x, p.y, p.w, p.h);
  api.drawRing(api.mouse.x, api.mouse.y, 13, ultCd > 0 ? 1 - ultCd / 3.2 : 1, '#4ADE80', 2);
  api.drawBar(16, 16, 120, 10, ultCd > 0 ? 1 - ultCd / 3.2 : 1, '#4ADE80');
  api.drawText(ultCd > 0 ? 'СУПЕР ЗАРЯД...' : 'СУПЕР ГОТОВ (SPACE)', 16, 38, 10.5, '#E2E8F0');
}`,
};

export const FAIRY_ATELIER_CUSTOM_CONFIG: CustomGameConfig = {
  description:
    'Спокойная творческая студия стилиста без спешки: выбирай феечек, крылья, платья, причёски и стильные сумочки!',
  controlsHint:
    'Мышь / тап — выбор феи, категории и наряда • R — случайный образ • Фотосессия без таймера',
  mapDescription:
    'Сказочный подиум Алфеи с меняющимся фоном (Звёздный сад, Закатный бал, Кристальный зал) и интерактивной витриной гардероба справа.',
  uiDescription:
    'Слева — фея на подиуме с анимированными крыльями и сумочкой в руке; справа — вкладки категорий, палитра образов и кнопки случайного подбора и показа.',
  touchPreset: 'arcade',
  assetsUsed: ['hd-hero-girl-pink', 'hd-item-gem-pink', 'hd-item-coin-gold'],
  code: `const FAIRIES = [
  { name: 'Аврора (Огонь)', skin: '#FDE2C8', eye: '#0EA5E9', baseHair: '#E11D48' },
  { name: 'Селена (Солнце)', skin: '#FCE0C1', eye: '#F59E0B', baseHair: '#FACC15' },
  { name: 'Флория (Цветы)', skin: '#F5D0B5', eye: '#10B981', baseHair: '#92400E' },
  { name: 'Лира (Музыка)', skin: '#FFE4D6', eye: '#6366F1', baseHair: '#1E293B' },
];
const TABS = [
  { id: 'fairy', label: 'Фея' },
  { id: 'dress', label: 'Платье' },
  { id: 'wings', label: 'Крылья' },
  { id: 'bag', label: 'Сумочка' },
  { id: 'hair', label: 'Причёска' },
  { id: 'bg', label: 'Сцена' },
];
const DRESSES = [
  { name: 'Звёздный шёлк', c1: '#EC4899', c2: '#BE185D', style: 'flare' },
  { name: 'Солнечный неон', c1: '#F97316', c2: '#FACC15', style: 'mini' },
  { name: 'Лепесток лотоса', c1: '#10B981', c2: '#F472B6', style: 'petal' },
  { name: 'Галактика', c1: '#6366F1', c2: '#38BDF8', style: 'flare' },
  { name: 'Аметист бала', c1: '#A855F7', c2: '#E879F9', style: 'petal' },
  { name: 'Снежный бархат', c1: '#38BDF8', c2: '#E0F2FE', style: 'mini' },
];
const WINGS = [
  { name: 'Кристалл феи', c1: '#38BDF8', c2: '#A5F3FC', shape: 'classic' },
  { name: 'Золотая пыльца', c1: '#FBBF24', c2: '#FEF08A', shape: 'butterfly' },
  { name: 'Весенний лепесток', c1: '#F472B6', c2: '#BBF7D0', shape: 'petal' },
  { name: 'Сумеречная звёзда', c1: '#8B5CF6', c2: '#F0ABFC', shape: 'star' },
];
const BAGS = [
  { name: 'Клатч-сердечко', c1: '#EC4899', c2: '#FDE047', kind: 'heart' },
  { name: 'Сумка-цепочка', c1: '#A855F7', c2: '#F8FAFC', kind: 'tote' },
  { name: 'Звёздная кросс-боди', c1: '#38BDF8', c2: '#FBBF24', kind: 'star' },
  { name: 'Мини-рюкзак бантик', c1: '#FB7185', c2: '#FFF1F2', kind: 'bow' },
  { name: 'Изумрудный багет', c1: '#10B981', c2: '#FDE68A', kind: 'tote' },
  { name: 'Без сумочки', c1: '#64748B', c2: '#94A3B8', kind: 'none' },
];
const HAIRS = [
  { name: 'Длинные волны', color: '#E11D48', cut: 'long' },
  { name: 'Солнечные локоны', color: '#FACC15', cut: 'long' },
  { name: 'Высокие хвостики', color: '#1E293B', cut: 'tails' },
  { name: 'Каскад с челкой', color: '#92400E', cut: 'bob' },
  { name: 'Лавандовый шлейф', color: '#C084FC', cut: 'tails' },
];
const BGS = [
  { name: 'Звёздный сад', top: '#1E1B4B', bot: '#4C1D95', floor: '#312E81' },
  { name: 'Закат Алфеи', top: '#4C0519', bot: '#BE185D', floor: '#831843' },
  { name: 'Хрустальный зал', top: '#0F172A', bot: '#0369A1', floor: '#164E63' },
];

let tab = 'bag';
let state = { fairy: 0, dress: 0, wings: 0, bag: 0, hair: 0, bg: 0 };
let looksSaved = 0;
let flashMsg = 'Выбирай наряды и сумочки спокойно!';
let flashT = 3.0;
let rLock = false;
let doneOnce = false;

function hitRect(mx, my, x, y, w, h) {
  return mx >= x && mx <= x + w && my >= y && my <= y + h;
}

function randomizeLook(api) {
  state.dress = Math.floor(Math.random() * DRESSES.length);
  state.wings = Math.floor(Math.random() * WINGS.length);
  state.bag = Math.floor(Math.random() * (BAGS.length - 1));
  state.hair = Math.floor(Math.random() * HAIRS.length);
  api.emitParticles(210, 220, DRESSES[state.dress].c1, 20);
  api.playSound('coin');
  flashMsg = 'Подобран волшебный образ!';
  flashT = 2.4;
}

function init(api) {
  api.setHud({ score: 0, hp: 5, progress: 0, label: 'Студия без спешки' });
}

function update(api, dt) {
  if (flashT > 0) flashT -= dt;
  if (api.keys.r || api.keys.R) {
    if (!rLock) { rLock = true; randomizeLook(api); }
  } else {
    rLock = false;
  }

  if (api.mouse.clicked) {
    const mx = api.mouse.x, my = api.mouse.y;
    // Вкладки категорий
    for (let i = 0; i < TABS.length; i++) {
      const tx = 415 + (i % 3) * 124;
      const ty = 22 + Math.floor(i / 3) * 34;
      if (hitRect(mx, my, tx, ty, 116, 28)) {
        tab = TABS[i].id;
        api.playSound('pickup');
        return;
      }
    }
    // Список вариантов текущей вкладки
    const items = tab === 'fairy' ? FAIRIES : tab === 'dress' ? DRESSES : tab === 'wings' ? WINGS : tab === 'bag' ? BAGS : tab === 'hair' ? HAIRS : BGS;
    for (let i = 0; i < items.length; i++) {
      const ix = 415 + (i % 2) * 184;
      const iy = 104 + Math.floor(i / 2) * 84;
      if (hitRect(mx, my, ix, iy, 174, 72)) {
        state[tab] = i;
        api.emitParticles(210, 235, '#F9A8D4', 18);
        api.playSound('coin');
        flashMsg = 'Выбрано: ' + items[i].name;
        flashT = 2.2;
        return;
      }
    }
    // Нижние кнопки
    if (hitRect(mx, my, 415, 412, 114, 44)) {
      randomizeLook(api);
      return;
    }
    if (hitRect(mx, my, 537, 412, 114, 44)) {
      state = { fairy: 0, dress: 0, wings: 0, bag: 0, hair: 0, bg: 0 };
      api.playSound('pickup');
      flashMsg = 'Образ сброшен к начальному';
      flashT = 2.0;
      return;
    }
    if (hitRect(mx, my, 659, 412, 122, 44)) {
      looksSaved++;
      api.emitParticles(210, 180, '#FDE047', 28);
      api.playSound('coin');
      flashMsg = 'Фотосессия #' + looksSaved + ' сохранена! Продолжай творить!';
      flashT = 3.0;
      api.setHud({ score: looksSaved * 100, hp: 5, progress: Math.min(100, looksSaved * 25), label: 'Образов: ' + looksSaved });
      if (looksSaved >= 4 && !doneOnce) {
        doneOnce = true;
        api.win(looksSaved * 100, 'Великолепная коллекция из 4 сказочных образов!');
      }
    }
  }
}

function drawBag(ctx, x, y, bag) {
  if (bag.kind === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  // Ручка
  ctx.strokeStyle = bag.c2;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -14, 11, Math.PI, 0);
  ctx.stroke();
  // Тело сумочки
  ctx.fillStyle = bag.c1;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.8;
  if (bag.kind === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.bezierCurveTo(-20, 2, -18, -14, 0, -6);
    ctx.bezierCurveTo(18, -14, 20, 2, 0, 16);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(-16, -10, 32, 24, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = bag.c2;
    ctx.fillRect(-5, -2, 10, 5);
  }
  ctx.restore();
}

function drawFairy(api, ctx, cx, cy) {
  const f = FAIRIES[state.fairy];
  const d = DRESSES[state.dress];
  const w = WINGS[state.wings];
  const h = HAIRS[state.hair];
  const b = BAGS[state.bag];
  const flap = Math.sin(api.time * 4.2) * 0.14;
  const hover = Math.sin(api.time * 2.2) * 4;
  const y = cy + hover;

  // Тень на подиуме
  api.drawShadow(cx - 46, cy + 132, 92, 18);

  // Крылья
  [-1, 1].forEach((dir) => {
    ctx.save();
    ctx.translate(cx + dir * 10, y - 22);
    ctx.rotate(dir * (0.18 + flap));
    const grad = ctx.createLinearGradient(0, -60, dir * 110, 40);
    grad.addColorStop(0, w.c1 + 'DD');
    grad.addColorStop(1, w.c2 + '99');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(dir * 75, -88, dir * 124, -40, dir * 108, 12);
    ctx.bezierCurveTo(dir * 90, 48, dir * 40, 30, 0, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });

  // Длинные волосы сзади
  ctx.fillStyle = h.color;
  if (h.cut === 'long') {
    ctx.beginPath();
    ctx.ellipse(cx, y - 42, 34, 62, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (h.cut === 'tails') {
    ctx.beginPath();
    ctx.ellipse(cx - 28, y - 40, 14, 52, 0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 28, y - 40, 14, 52, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ноги и туфельки
  ctx.fillStyle = f.skin;
  ctx.fillRect(cx - 14, y + 48, 9, 64);
  ctx.fillRect(cx + 5, y + 48, 9, 64);
  ctx.fillStyle = d.c2;
  ctx.beginPath();
  ctx.roundRect(cx - 17, y + 108, 15, 14, 5);
  ctx.roundRect(cx + 3, y + 108, 15, 14, 5);
  ctx.fill();

  // Платье
  const dGrad = ctx.createLinearGradient(cx, y - 35, cx, y + 65);
  dGrad.addColorStop(0, d.c1);
  dGrad.addColorStop(1, d.c2);
  ctx.fillStyle = dGrad;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 16, y - 34);
  ctx.lineTo(cx + 16, y - 34);
  const skirtW = d.style === 'flare' ? 44 : d.style === 'petal' ? 38 : 28;
  ctx.lineTo(cx + skirtW, y + 54);
  ctx.quadraticCurveTo(cx, y + 66, cx - skirtW, y + 54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Руки
  ctx.strokeStyle = f.skin;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 16, y - 28);
  ctx.lineTo(cx - 38, y + 18);
  ctx.moveTo(cx + 16, y - 28);
  ctx.lineTo(cx + 42, y + 14);
  ctx.stroke();

  // Сумочка в правой руке!
  drawBag(ctx, cx + 44, y + 28, b);

  // Голова и лицо
  ctx.fillStyle = f.skin;
  ctx.beginPath();
  ctx.arc(cx, y - 62, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = h.color;
  ctx.beginPath();
  ctx.arc(cx, y - 68, 23, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.fillStyle = f.eye;
  ctx.beginPath();
  ctx.arc(cx - 8, y - 60, 3.2, 0, Math.PI * 2);
  ctx.arc(cx + 8, y - 60, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#E11D48';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, y - 51, 5, 0.15, Math.PI - 0.15);
  ctx.stroke();
}

function draw(api, ctx) {
  const bg = BGS[state.bg];
  api.drawSkyBackdrop(bg.top, bg.bot);

  // Подиум
  ctx.fillStyle = bg.floor;
  ctx.beginPath();
  ctx.ellipse(210, 398, 155, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F9A8D4';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  drawFairy(api, ctx, 210, 248);

  // Панель гардероба справа
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.beginPath();
  ctx.roundRect(402, 12, 386, 456, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Вкладки
  for (let i = 0; i < TABS.length; i++) {
    const t = TABS[i];
    const tx = 415 + (i % 3) * 124;
    const ty = 22 + Math.floor(i / 3) * 34;
    const act = tab === t.id;
    ctx.fillStyle = act ? '#EC4899' : '#1E293B';
    ctx.beginPath();
    ctx.roundRect(tx, ty, 116, 28, 8);
    ctx.fill();
    api.drawText(t.label, tx + 58, ty + 18, 12, '#FFFFFF', 'center');
  }

  // Карточки выбора
  const items = tab === 'fairy' ? FAIRIES : tab === 'dress' ? DRESSES : tab === 'wings' ? WINGS : tab === 'bag' ? BAGS : tab === 'hair' ? HAIRS : BGS;
  const activeIdx = state[tab];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const ix = 415 + (i % 2) * 184;
    const iy = 104 + Math.floor(i / 2) * 84;
    const sel = activeIdx === i;
    ctx.fillStyle = sel ? 'rgba(236, 72, 153, 0.25)' : '#1E293B';
    ctx.beginPath();
    ctx.roundRect(ix, iy, 174, 72, 12);
    ctx.fill();
    ctx.strokeStyle = sel ? '#F472B6' : '#334155';
    ctx.lineWidth = sel ? 2.5 : 1;
    ctx.stroke();
    const c1 = it.c1 || it.color || it.top || it.eye || '#EC4899';
    const c2 = it.c2 || it.bot || it.baseHair || '#FFFFFF';
    api.drawCircle(ix + 26, iy + 36, 13, c1, c2, 2);
    api.drawText(it.name, ix + 48, iy + 40, 12, '#F8FAFC', 'left');
  }

  // Кнопки управления снизу
  const btns = [
    { x: 415, w: 114, col: '#6366F1', txt: 'Случайный (R)' },
    { x: 537, w: 114, col: '#475569', txt: 'Сброс' },
    { x: 659, w: 122, col: '#10B981', txt: 'Фотосессия!' },
  ];
  btns.forEach((b) => {
    ctx.fillStyle = b.col;
    ctx.beginPath();
    ctx.roundRect(b.x, 412, b.w, 44, 10);
    ctx.fill();
    api.drawText(b.txt, b.x + b.w / 2, 439, 12, '#FFFFFF', 'center');
  });

  if (flashT > 0) {
    api.drawText(flashMsg, 210, 36, 13.5, '#FDE047', 'center');
  }
}`,
};


