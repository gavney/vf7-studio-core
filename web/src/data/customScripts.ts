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
  for (const r of rivals) api.drawModel(r.model, r.x - 22, r.y - 34, 44, 68);
  api.drawModel('car-green', car.x - 23, car.y - 36, 46, 72, car.angle);
}`,
};

export const ARCADE_CUSTOM_CONFIG: CustomGameConfig = {
  description: 'Кастомная JS-аркада: сбивай волны БПЛА и собирай бонусы.',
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
