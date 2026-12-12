import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Play, RotateCcw, Trophy } from 'lucide-react';
import type { AchievementDef, CustomGameConfig } from '../types/game';
import { ASSETS_CATALOG } from '../data/assetsCatalog';

interface CustomCodeGameStageProps {
  title: string;
  config: CustomGameConfig;
  achievements?: AchievementDef[];
  onUnlockAchievement?: (ach: AchievementDef) => void;
  onWin?: (score: number) => void;
  onUpdateCode?: (nextCode: string) => void;
}

const UNSAFE_PATTERNS = [
  'fetch(',
  'xmlhttprequest',
  'websocket',
  'window.parent',
  'window.top',
  'document.cookie',
  'localstorage',
  'eval(',
  'new function',
  '<script',
  'http://',
  'https://',
];

function buildSandboxHtml(userCode: string, origin: string): string {
  const safeEncodedCode = JSON.stringify(userCode);
  const urlMap: Record<string, string> = {};
  for (const item of ASSETS_CATALOG) {
    urlMap[item.id] = `${origin}${item.url}`;
  }
  urlMap['meme-lenya'] = `${origin}/assets/memes/voronin.jpg`;
  urlMap['meme-67'] = `${origin}/assets/memes/meme67.jpg`;
  urlMap['meme-mognu'] = `${origin}/assets/memes/mognu.jpg`;
  urlMap['meme-chinas'] = `${origin}/assets/memes/chinazes.jpg`;
  urlMap['meme-altushka'] = `${origin}/assets/memes/altushka.jpg`;
  if (urlMap['tex-checker-finish']) {
    urlMap['hd-checker-finish'] = urlMap['tex-checker-finish'];
  }
  const safeAssetMap = JSON.stringify(urlMap);
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #0B1210; display: flex; align-items: center; justify-content: center; font-family: system-ui, -apple-system, sans-serif; }
  canvas { width: 100%; height: 100%; object-fit: contain; display: block; touch-action: none; }
</style>
</head>
<body>
<canvas id="stage" width="800" height="480"></canvas>
<script>
(function () {
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const keys = Object.assign(Object.create(null), {
    ArrowLeft: false,
    ArrowRight: false,
    ArrowUp: false,
    ArrowDown: false,
    Space: false,
    w: false,
    a: false,
    s: false,
    d: false,
    r: false,
    e: false,
    f: false,
    j: false,
    Shift: false,
    ' ': false,
  });
  const mouse = { x: 400, y: 240, down: false, clicked: false };
  const ASSET_URLS = ${safeAssetMap};
  const IMG_CACHE = Object.create(null);
  function getLoadedImage(id) {
    if (!id) return null;
    const url = ASSET_URLS[id];
    if (!url) return null;
    let rec = IMG_CACHE[id];
    if (!rec) {
      rec = { img: new Image(), ready: false };
      rec.img.onload = function () { rec.ready = true; };
      rec.img.onerror = function () { rec.ready = false; };
      rec.img.src = url;
      IMG_CACHE[id] = rec;
    }
    return rec.ready ? rec.img : null;
  }

  function drawTexture(texId, x, y, w, h, tileSize) {
    const rx = x || 0, ry = y || 0, rw = w || canvas.width, rh = h || canvas.height;
    const size = Math.max(16, tileSize || 64);
    const img = getLoadedImage(texId) || getLoadedImage('tex-' + String(texId || '').replace(/^tex-/, ''));
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();
      for (let py = ry; py < ry + rh; py += size) {
        for (let px = rx; px < rx + rw; px += size) {
          ctx.drawImage(img, px, py, size, size);
        }
      }
      ctx.restore();
      return;
    }
    const fallbacks = {
      'tex-asphalt': '#1E293B',
      'tex-grass': '#1E6B34',
      'tex-football-pitch': '#1F7A3A',
      'tex-cyber-grid': '#0E1C16',
      'tex-space-stars': '#090D1C',
      'tex-brick-castle': '#475569',
      'tex-brick-red': '#8C3B2B',
      'tex-wood-plank': '#7C4D2B',
      'tex-clinic-tile': '#DCEEE6',
      'tex-sand': '#C9A968',
      'tex-snow': '#E2EEF8',
      'tex-ice': '#7CC4EC',
      'tex-lava': '#A82610',
      'tex-water': '#1C78C0',
      'tex-metal-bunker': '#4B5563',
      'tex-mud-farm': '#5C3C24',
      'tex-night-city': '#0E121E',
      'tex-ocean-deep': '#0C448E',
      'tex-volcano-rock': '#262024',
      'tex-desert-dunes': '#D6AC68',
      'tex-dungeon-stone': '#2A303C',
      'tex-forest-moss': '#1C602C',
      'tex-circuit-board': '#092C22',
      'tex-candy-stripes': '#FBCFE8',
      'tex-race-curb': '#222934',
      'tex-galaxy-nebula': '#1C1844',
      'tex-parquet-floor': '#9C6C3E',
      'tex-toxic-slime': '#1C8226',
    };
    ctx.fillStyle = fallbacks[texId] || '#17251D';
    ctx.fillRect(rx, ry, rw, rh);
  }
  let startTs = performance.now();
  let lastTs = startTs;
  let stopped = false;
  let lastHudEmit = 0;

  let audioCtx = null;
  function playSound(name) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      const map = {
        pickup: ['triangle', 660, 990, 0.11],
        shoot: ['square', 480, 180, 0.08],
        hit: ['sawtooth', 170, 65, 0.14],
        jump: ['sine', 300, 560, 0.12],
        boost: ['sawtooth', 240, 740, 0.18],
        win: ['triangle', 520, 1040, 0.3],
        lose: ['sawtooth', 240, 95, 0.3],
      };
      const cfg = map[name] || map.pickup;
      osc.type = cfg[0];
      osc.frequency.setValueAtTime(cfg[1], now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, cfg[2]), now + cfg[3]);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + cfg[3]);
      osc.start(now);
      osc.stop(now + cfg[3]);
    } catch (e) {}
  }

  function drawCar(c, bodyColor, stripeColor, isPolice) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.roundRect(-20, -32, 44, 70, 11); c.fill();
    // Wheels
    c.fillStyle = '#111827';
    c.fillRect(-24, -26, 7, 16); c.fillRect(17, -26, 7, 16);
    c.fillRect(-24, 10, 7, 16); c.fillRect(17, 10, 7, 16);
    // Chassis
    c.fillStyle = bodyColor;
    c.beginPath(); c.roundRect(-19, -34, 38, 68, 10); c.fill();
    // Stripe / roof
    c.fillStyle = stripeColor;
    c.fillRect(-4, -34, 8, 68);
    // Windshield
    c.fillStyle = '#93C5FD';
    c.beginPath(); c.roundRect(-13, -15, 26, 15, 4); c.fill();
    c.fillStyle = '#1E293B';
    c.beginPath(); c.roundRect(-11, 2, 22, 12, 3); c.fill();
    // Headlights
    c.fillStyle = '#FEF08A';
    c.fillRect(-15, -34, 7, 4); c.fillRect(8, -34, 7, 4);
    if (isPolice) {
      const blink = Math.floor(performance.now() / 160) % 2 === 0;
      c.fillStyle = blink ? '#EF4444' : '#3B82F6';
      c.fillRect(-10, -2, 10, 5);
      c.fillStyle = blink ? '#3B82F6' : '#EF4444';
      c.fillRect(0, -2, 10, 5);
    }
    c.restore();
  }

  function drawModel(id, x, y, w, h, angleRad) {
    const rw = w || 36;
    const rh = h || 36;
    const cx = x + rw / 2;
    const cy = y + rh / 2;
    const loadedImg = getLoadedImage(id);
    if (loadedImg && !String(id || '').startsWith('car-')) {
      ctx.save();
      ctx.translate(cx, cy);
      if (angleRad) ctx.rotate(angleRad);
      if (String(id || '').startsWith('meme-')) {
        ctx.beginPath();
        ctx.roundRect(-rw / 2, -rh / 2, rw, rh, 6);
        ctx.clip();
      }
      ctx.drawImage(loadedImg, -rw / 2, -rh / 2, rw, rh);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    if (angleRad) ctx.rotate(angleRad);
    const sx = rw / 48;
    const sy = rh / 48;
    ctx.scale(sx, sy);

    if (id === 'car-green') {
      ctx.scale(1, 0.72);
      drawCar(ctx, '#21A038', '#A7F3D0', false);
    } else if (id === 'car-red') {
      ctx.scale(1, 0.72);
      drawCar(ctx, '#DC2626', '#FECACA', false);
    } else if (id === 'car-blue') {
      ctx.scale(1, 0.72);
      drawCar(ctx, '#2563EB', '#BFDBFE', false);
    } else if (id === 'car-police') {
      ctx.scale(1, 0.72);
      drawCar(ctx, '#0F172A', '#F8FAFC', true);
    } else if (id === 'nitro-boost') {
      ctx.fillStyle = '#0EA5E9';
      ctx.beginPath(); ctx.roundRect(-10, -16, 20, 28, 6); ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath(); ctx.moveTo(-6, 12); ctx.lineTo(0, 23); ctx.lineTo(6, 12); ctx.fill();
      ctx.fillStyle = '#FFF';
      ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N2O', 0, 2);
    } else if (id === 'cone-road') {
      ctx.fillStyle = '#F97316';
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(14, 16); ctx.lineTo(-14, 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFF';
      ctx.fillRect(-7, -2, 14, 5);
    } else if (id === 'flag-finish') {
      ctx.fillStyle = '#E5E7EB'; ctx.fillRect(-16, -20, 3, 40);
      for (let r = 0; r < 4; r++) for (let col = 0; col < 5; col++) {
        ctx.fillStyle = (r + col) % 2 === 0 ? '#111' : '#FFF';
        ctx.fillRect(-13 + col * 6, -20 + r * 5, 6, 5);
      }
    } else if (id === 'hero-ship') {
      ctx.fillStyle = '#21A038';
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(18, 16); ctx.lineTo(6, 12); ctx.lineTo(0, 20); ctx.lineTo(-6, 12); ctx.lineTo(-18, 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#93C5FD';
      ctx.beginPath(); ctx.ellipse(0, -4, 5, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FACC15'; ctx.fillRect(-4, 16, 8, 6);
    } else if (id === 'enemy-drone' || id === 'enemy-flyer') {
      const spin = (performance.now() * 0.025);
      ctx.strokeStyle = '#94A3B8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, -12); ctx.lineTo(16, 12); ctx.moveTo(16, -12); ctx.lineTo(-16, 12); ctx.stroke();
      [[-16,-12],[16,-12],[-16,12],[16,12]].forEach(([px,py]) => {
        ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(px, py, 7, 2 + Math.abs(Math.sin(spin))*4, 0, 0, Math.PI*2); ctx.stroke();
      });
      ctx.fillStyle = id === 'enemy-flyer' ? '#7C3AED' : '#334155';
      ctx.beginPath(); ctx.roundRect(-10, -8, 20, 16, 5); ctx.fill();
      ctx.fillStyle = '#EF4444'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'boss-mech') {
      ctx.fillStyle = '#B91C1C';
      ctx.beginPath(); ctx.roundRect(-20, -18, 40, 36, 8); ctx.fill();
      ctx.fillStyle = '#FACC15'; ctx.fillRect(-14, -8, 10, 6); ctx.fillRect(4, -8, 10, 6);
      ctx.fillStyle = '#1F2937'; ctx.fillRect(-24, -4, 6, 18); ctx.fillRect(18, -4, 6, 18);
    } else if (id === 'enemy-asteroid') {
      ctx.fillStyle = '#78716C';
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#57534E';
      ctx.beginPath(); ctx.arc(-6, -5, 5, 0, Math.PI*2); ctx.arc(7, 4, 4, 0, Math.PI*2); ctx.fill();
    } else if (id === 'bullet-laser' || id === 'bullet-fire' || id === 'bullet-enemy') {
      ctx.fillStyle = id === 'bullet-enemy' ? '#FB7185' : id === 'bullet-fire' ? '#F97316' : '#EF4444';
      ctx.beginPath(); ctx.roundRect(-4, -18, 8, 36, 4); ctx.fill();
      ctx.fillStyle = '#FFF'; ctx.fillRect(-1.5, -14, 3, 28);
    } else if (id === 'item-coin') {
      ctx.fillStyle = '#F59E0B'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FDE047'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#92400E'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('₽', 0, 5);
    } else if (id === 'item-medkit') {
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(-16, -13, 32, 26, 5); ctx.fill();
      ctx.fillStyle = '#EF4444'; ctx.fillRect(-3, -9, 6, 18); ctx.fillRect(-9, -3, 18, 6);
    } else if (id === 'tile-grass' || id === 'tile-brick' || id === 'tile-crate') {
      ctx.fillStyle = id === 'tile-grass' ? '#16A34A' : id === 'tile-brick' ? '#9A3412' : '#B45309';
      ctx.beginPath(); ctx.roundRect(-22, -22, 44, 44, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.strokeRect(-20, -20, 40, 40);
    } else if (id === 'hazard-spike') {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath(); ctx.moveTo(-18, 18); ctx.lineTo(0, -18); ctx.lineTo(18, 18); ctx.closePath(); ctx.fill();
    } else if (id === 'obj-portal') {
      ctx.strokeStyle = '#22C55E'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(0, 0, 16, 20, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(34,197,94,0.35)'; ctx.fill();
    } else if (id && id.startsWith('meme-')) {
      const label = id === 'meme-lenya' ? 'ЛЁНЯ' : id === 'meme-67' ? '67!' : id === 'meme-mognu' ? 'МОГНУ' : id === 'meme-chinas' ? 'ЧИНА' : 'АЛЬТ';
      const bg = id === 'meme-67' ? '#F59E0B' : id === 'meme-lenya' ? '#0EA5E9' : '#EC4899';
      ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(-18, -18, 36, 36, 8); ctx.fill();
      ctx.fillStyle = '#FFE4C4'; ctx.beginPath(); ctx.arc(0, -4, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111827'; ctx.fillRect(-5, -7, 3, 3); ctx.fillRect(2, -7, 3, 3);
      ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, 0, 14);
    } else {
      const isHero = id && id.startsWith('hero');
      const isEnemy = id && id.startsWith('enemy');
      ctx.fillStyle = isHero ? '#21A038' : isEnemy ? '#E11D48' : '#38BDF8';
      ctx.beginPath(); ctx.roundRect(-16, -18, 32, 36, 9); ctx.fill();
      ctx.fillStyle = '#FFF'; ctx.fillRect(-8, -7, 5, 5); ctx.fillRect(3, -7, 5, 5);
    }
    ctx.restore();
  }

  let particles = [];
  let floatingTexts = [];
  let shakeMag = 0;
  const unlockedMap = {};

  function spawnFloatingText(text, x, y, color) {
    if (floatingTexts.length > 40) floatingTexts.shift();
    floatingTexts.push({
      text: String(text),
      x: x,
      y: y,
      life: 0.9,
      maxLife: 0.9,
      color: color || '#FACC15',
    });
  }

  function stepAndDrawFloatingTexts(dt) {
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const f = floatingTexts[i];
      f.life -= dt;
      if (f.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      f.y -= 42 * dt;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / f.maxLife));
      ctx.font = '800 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(f.text, f.x + 1.5, f.y + 1.5);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function emitParticles(x, y, color, count) {
    const n = Math.min(28, Math.max(1, count || 10));
    for (let i = 0; i < n; i++) {
      if (particles.length > 180) particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 3 + Math.random() * 4,
        color: color || '#4ADE80',
      });
    }
  }

  function stepAndDrawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const api = {
    width: 800,
    height: 480,
    time: 0,
    keys: keys,
    mouse: mouse,
    assets: [],
    entities: [],
    removeAsset: function () {},
    axisX: function () { return (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0); },
    axisY: function () { return (keys.ArrowDown || keys.s ? 1 : 0) - (keys.ArrowUp || keys.w ? 1 : 0); },
    clamp: function (v, min, max) { return Math.max(min, Math.min(max, v)); },
    lerp: function (a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); },
    rand: function (min, max) { return min + Math.random() * (max - min); },
    randInt: function (min, max) { return Math.floor(min + Math.random() * (max - min + 1)); },
    dist: function (x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); },
    angleTo: function (x1, y1, x2, y2) { return Math.atan2(y2 - y1, x2 - x1); },
    hitBox: function (a, b, pad) {
      if (!a || !b) return false;
      const p = pad || 0;
      const aw = (a.w || a.width || a.size || 36) - p * 2;
      const ah = (a.h || a.height || a.size || 36) - p * 2;
      const bw = (b.w || b.width || b.size || 36) - p * 2;
      const bh = (b.h || b.height || b.size || 36) - p * 2;
      return (a.x + p) < (b.x + p + bw) && (a.x + p + aw) > (b.x + p) && (a.y + p) < (b.y + p + bh) && (a.y + p + ah) > (b.y + p);
    },
    hitCircle: function (ax, ay, ar, bx, by, br) {
      return Math.hypot(bx - ax, by - ay) <= (ar || 16) + (br || 16);
    },
    moveToward: function (x, y, tx, ty, speed, dt) {
      const dx = tx - x, dy = ty - y;
      const d = Math.hypot(dx, dy);
      const step = (speed || 120) * (dt || 0.016);
      if (d <= step || d < 0.001) return { x: tx, y: ty, vx: 0, vy: 0, arrived: true };
      const vx = (dx / d) * speed, vy = (dy / d) * speed;
      return { x: x + (dx / d) * step, y: y + (dy / d) * step, vx: vx, vy: vy, arrived: false };
    },
    drawRect: function (x, y, w, h, color, radius) {
      ctx.save();
      ctx.fillStyle = color || '#21A038';
      if (radius && ctx.roundRect) {
        ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
      } else {
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();
    },
    drawCircle: function (x, y, r, color, strokeColor, lineWidth) {
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, Math.max(1, r || 10), 0, Math.PI * 2);
      if (color) { ctx.fillStyle = color; ctx.fill(); }
      if (strokeColor) { ctx.strokeStyle = strokeColor; ctx.lineWidth = lineWidth || 2; ctx.stroke(); }
      ctx.restore();
    },
    drawLine: function (x1, y1, x2, y2, color, width) {
      ctx.save();
      ctx.strokeStyle = color || '#FFFFFF';
      ctx.lineWidth = width || 2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.restore();
    },
    drawRing: function (x, y, r, progress, color, width) {
      const p = Math.max(0, Math.min(1, progress == null ? 1 : progress));
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = width || 4;
      ctx.beginPath(); ctx.arc(x, y, Math.max(4, r || 20), 0, Math.PI * 2); ctx.stroke();
      if (p > 0) {
        ctx.strokeStyle = color || '#21A038';
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(x, y, Math.max(4, r || 20), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); ctx.stroke();
      }
      ctx.restore();
    },
    drawGrid: function (x, y, cols, rows, cellSize, color) {
      const cs = cellSize || 48, cw = (cols || 8) * cs, ch = (rows || 6) * cs;
      ctx.save();
      ctx.strokeStyle = color || 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      for (let c = 0; c <= (cols || 8); c++) {
        ctx.beginPath(); ctx.moveTo(x + c * cs, y); ctx.lineTo(x + c * cs, y + ch); ctx.stroke();
      }
      for (let r = 0; r <= (rows || 6); r++) {
        ctx.beginPath(); ctx.moveTo(x, y + r * cs); ctx.lineTo(x + cw, y + r * cs); ctx.stroke();
      }
      ctx.restore();
    },
    drawPolygon: function (points, fillColor, strokeColor) {
      if (!Array.isArray(points) || points.length < 3) return;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(points[0].x ?? points[0][0], points[0].y ?? points[0][1]);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x ?? points[i][0], points[i].y ?? points[i][1]);
      }
      ctx.closePath();
      if (fillColor) { ctx.fillStyle = fillColor; ctx.fill(); }
      if (strokeColor) { ctx.strokeStyle = strokeColor; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
    },
    spawnFloatingText: spawnFloatingText,
    playTone: function (freq, durationMs, waveType) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = waveType || 'sine';
        o.frequency.value = freq || 440;
        const dur = Math.max(0.03, Math.min(0.6, (durationMs || 90) / 1000));
        g.gain.setValueAtTime(0.08, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(); o.stop(audioCtx.currentTime + dur);
      } catch {}
    },
    drawText: function (text, x, y, size, color, align) {
      ctx.save();
      ctx.font = '700 ' + (size || 16) + 'px system-ui, -apple-system, sans-serif';
      ctx.textAlign = align || 'left';
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(String(text), x + 1.5, y + 1.5);
      ctx.fillStyle = color || '#FFFFFF';
      ctx.fillText(String(text), x, y);
      ctx.restore();
    },
    drawBar: function (x, y, w, h, ratio, fillColor, bgColor) {
      const r = Math.max(0, Math.min(1, ratio || 0));
      ctx.save();
      ctx.fillStyle = bgColor || 'rgba(15,23,42,0.75)';
      ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(6, h / 2)); ctx.fill();
      if (r > 0) {
        ctx.fillStyle = fillColor || '#21A038';
        ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * r), h, Math.min(6, h / 2)); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(6, h / 2)); ctx.stroke();
      ctx.restore();
    },
    emitParticles: emitParticles,
    shake: function (intensity) { shakeMag = Math.max(shakeMag, Math.min(18, intensity || 6)); },
    drawModel: drawModel,
    drawTexture: drawTexture,
    drawSpriteCentered: function (id, cx, cy, w, h, ang) { drawModel(id, cx - (w||36)/2, cy - (h||36)/2, w, h, ang); },
    playSound: playSound,
    unlockAchievement: function (id, title, description, rewardCoins) {
      const cleanId = String(id || 'custom_ach').slice(0, 48);
      if (unlockedMap[cleanId]) return;
      unlockedMap[cleanId] = true;
      window.parent.postMessage({
        type: 'achievement',
        payload: {
          id: cleanId,
          title: String(title || 'Достижение'),
          description: String(description || ''),
          rewardCoins: typeof rewardCoins === 'number' ? rewardCoins : 15,
        }
      }, '*');
    },
    setHud: function (hud) {
      const now = performance.now();
      if (now - lastHudEmit > 90) {
        lastHudEmit = now;
        window.parent.postMessage({ type: 'hud', payload: hud }, '*');
      }
    },
    win: function (score, message) {
      if (stopped) return;
      stopped = true;
      playSound('win');
      window.parent.postMessage({ type: 'win', payload: { score: Number(score || 0), message: message || 'Победа!' } }, '*');
    },
    lose: function (score, message) {
      if (stopped) return;
      stopped = true;
      playSound('lose');
      window.parent.postMessage({ type: 'lose', payload: { score: Number(score || 0), message: message || 'Попробуй ещё раз!' } }, '*');
    }
  };

  window.addEventListener('keydown', function (e) {
    keys[e.key] = true;
    keys[e.key.toLowerCase()] = true;
    if (e.code === 'Space') keys.Space = true;
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
  });
  window.addEventListener('keyup', function (e) {
    keys[e.key] = false;
    keys[e.key.toLowerCase()] = false;
    if (e.code === 'Space') keys.Space = false;
  });
  window.addEventListener('message', function (ev) {
    if (!ev.data) return;
    if (ev.data.type === 'vkey') {
      const k = String(ev.data.key || '');
      const down = !!ev.data.down;
      keys[k] = down;
      if (k.length === 1) keys[k.toLowerCase()] = down;
      if (k === ' ') keys.Space = down;
    }
  });

  function updateMouse(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    mouse.x = ((e.clientX - r.left) / r.width) * 800;
    mouse.y = ((e.clientY - r.top) / r.height) * 480;
  }
  canvas.addEventListener('pointermove', updateMouse);
  canvas.addEventListener('pointerdown', function (e) { updateMouse(e); mouse.down = true; mouse.clicked = true; });
  window.addEventListener('pointerup', function () { mouse.down = false; });

  try {
    const userSource = ${safeEncodedCode};
    const runner = new Function(
      'api',
      'ctx',
      userSource + '; return { init: typeof init === "function" ? init : null, update: typeof update === "function" ? update : null, draw: typeof draw === "function" ? draw : null };'
    );
    const hooks = runner(api, ctx);
    if (hooks.init) hooks.init(api);
    function frame(now) {
      if (stopped) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      api.time = (now - startTs) / 1000;
      try {
        if (hooks.update) hooks.update(api, dt);
        ctx.save();
        if (shakeMag > 0.2) {
          ctx.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);
          shakeMag *= 0.85;
        } else {
          shakeMag = 0;
        }
        if (hooks.draw) hooks.draw(api, ctx);
        stepAndDrawParticles(dt);
        stepAndDrawFloatingTexts(dt);
        ctx.restore();
      } catch (err) {
        stopped = true;
        window.parent.postMessage({ type: 'error', payload: String(err && err.message ? err.message : err) }, '*');
        return;
      }
      mouse.clicked = false;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  } catch (err) {
    window.parent.postMessage({ type: 'error', payload: String(err && err.message ? err.message : err) }, '*');
  }
})();
</script>
</body>
</html>`;
}

export const CustomCodeGameStage: React.FC<CustomCodeGameStageProps> = ({
  title,
  config,
  achievements = [],
  onUnlockAchievement,
  onWin,
  onUpdateCode,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onUnlockRef = useRef(onUnlockAchievement);
  onUnlockRef.current = onUnlockAchievement;
  const achRef = useRef(achievements);
  achRef.current = achievements;
  const unlockedRunRef = useRef(new Set<string>());
  const [achToast, setAchToast] = useState<AchievementDef | null>(null);

  const fireAch = (ach: AchievementDef) => {
    if (unlockedRunRef.current.has(ach.id)) return;
    unlockedRunRef.current.add(ach.id);
    setAchToast(ach);
    window.setTimeout(() => {
      setAchToast((cur) => (cur?.id === ach.id ? null : cur));
    }, 3000);
    onUnlockRef.current?.(ach);
  };
  const [runSeed, setRunSeed] = useState(1);
  const [codeDraft, setCodeDraft] = useState(config.code);
  const [showCodeEditor, setShowCodeEditor] = useState(false);
  const [hud, setHud] = useState<{ score?: number; hp?: number; progress?: number; label?: string }>({
    score: 0,
    hp: 5,
    progress: 0,
    label: config.description,
  });
  const [outcome, setOutcome] = useState<{
    kind: 'win' | 'lose';
    score: number;
    message: string;
  } | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  useEffect(() => {
    setCodeDraft(config.code);
    setOutcome(null);
    setRuntimeError(null);
    setRunSeed((s) => s + 1);
  }, [config.code]);

  const safetyViolation = useMemo(() => {
    const low = codeDraft.toLowerCase();
    return UNSAFE_PATTERNS.find((pat) => low.includes(pat)) ?? null;
  }, [codeDraft]);

  const srcDoc = useMemo(() => {
    if (safetyViolation) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return buildSandboxHtml(codeDraft, origin);
  }, [codeDraft, safetyViolation]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'hud' && ev.data.payload) {
        setHud(ev.data.payload);
        const sc = Number(ev.data.payload?.score ?? 0);
        if (sc >= 30 && achRef.current.length > 0) {
          fireAch(achRef.current[0]);
        }
      } else if (ev.data.type === 'achievement' && ev.data.payload) {
        const p = ev.data.payload;
        const found = achRef.current.find((a) => a.id === p.id);
        fireAch(
          found ?? {
            id: String(p.id || 'custom_ach'),
            title: String(p.title || 'Достижение'),
            description: String(p.description || ''),
            rewardCoins: typeof p.rewardCoins === 'number' ? p.rewardCoins : 15,
          }
        );
      } else if (ev.data.type === 'win') {
        const score = Number(ev.data.payload?.score ?? 100);
        setOutcome({
          kind: 'win',
          score,
          message: String(ev.data.payload?.message ?? 'Победа!'),
        });
        const winAch =
          achRef.current[achRef.current.length - 1] ?? {
            id: 'place_win',
            title: 'Победа в плейсе',
            description: `Успешное завершение игры «${title}»`,
            rewardCoins: 25,
          };
        fireAch(winAch);
        onWin?.(score);
      } else if (ev.data.type === 'lose') {
        setOutcome({
          kind: 'lose',
          score: Number(ev.data.payload?.score ?? 0),
          message: String(ev.data.payload?.message ?? 'Попробуй ещё раз!'),
        });
      } else if (ev.data.type === 'error') {
        setRuntimeError(String(ev.data.payload ?? 'Ошибка выполнения скрипта'));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onWin]);

  // Передаём нажатия клавиатуры из родительского окна внутрь песочницы,
  // чтобы управление работало сразу без клика по iframe.
  useEffect(() => {
    const forward = (down: boolean) => (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(ev.key)) {
        ev.preventDefault();
      }
      const keyName = ev.code === 'Space' ? 'Space' : ev.key;
      iframeRef.current?.contentWindow?.postMessage({ type: 'vkey', key: keyName, down }, '*');
    };
    const onDown = forward(true);
    const onUp = forward(false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const sendVirtualKey = (key: string, down: boolean) => {
    iframeRef.current?.contentWindow?.postMessage({ type: 'vkey', key, down }, '*');
  };

  const holdButtonProps = (key: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      sendVirtualKey(key, true);
    },
    onPointerUp: () => sendVirtualKey(key, false),
    onPointerLeave: () => sendVirtualKey(key, false),
    onPointerCancel: () => sendVirtualKey(key, false),
  });

  const handleRestart = () => {
    setOutcome(null);
    setRuntimeError(null);
    setHud({ score: 0, hp: 5, progress: 0, label: config.description });
    setRunSeed((s) => s + 1);
  };

  return (
    <div className="w-full max-w-[920px] mx-auto space-y-2.5">
      {/* Верхний HUD игры */}
      <div className="rounded-[12px] bg-[#141A16] border border-[#26332C] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-white">
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-semibold text-[#64C47E]">{title}</span>
          <span className="font-mono-num text-[12px] px-2 py-0.5 rounded-[6px] bg-white/10">
            Очки: {typeof hud.score === 'number' ? Math.round(hud.score) : hud.score ?? 0}
          </span>
          {typeof hud.hp === 'number' && (
            <span className="font-mono-num text-[12px] px-2 py-0.5 rounded-[6px] bg-[#EF4444]/20 text-[#FCA5A5]">
              HP: {Math.round(hud.hp)}
            </span>
          )}
          {typeof hud.progress === 'number' && (
            <span className="font-mono-num text-[12px] px-2 py-0.5 rounded-[6px] bg-[#21A038]/25 text-[#86EFAC]">
              {Math.max(0, Math.min(100, Math.round(hud.progress)))}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hud.label && (
            <span className="text-[11.5px] text-[#A7B8AE] hidden sm:inline">
              {hud.label}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowCodeEditor((v) => !v)}
            className="h-7 px-2.5 rounded-[7px] bg-white/10 hover:bg-white/15 text-[11.5px] font-medium flex items-center gap-1 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-[#64C47E]" />
            <span>{showCodeEditor ? 'Скрыть код' : 'Код SberScript'}</span>
          </button>
          <button
            type="button"
            onClick={handleRestart}
            className="h-7 px-2.5 rounded-[7px] bg-[#21A038] hover:bg-[#198B2E] text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Заново</span>
          </button>
        </div>
      </div>

      {/* Изолированная сцена */}
      <div className="relative w-full aspect-[5/3] rounded-[14px] overflow-hidden border border-[#2A3730] bg-[#0B1210]">
        {achToast && !outcome && (
          <div className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-2.5 rounded-[10px] bg-[#141A16]/95 border border-[#21A038] px-3 py-2 shadow-xl">
            <span className="w-7 h-7 rounded-[6px] bg-[#21A038] text-white text-[13px] font-bold flex items-center justify-center shrink-0">
              ★
            </span>
            <div className="leading-tight">
              <div className="text-[10px] font-bold text-[#4ADE80] uppercase font-mono-num">
                Достижение · +{achToast.rewardCoins ?? 15} 🪙
              </div>
              <div className="text-[11.5px] font-semibold text-white">{achToast.title}</div>
            </div>
          </div>
        )}
        {safetyViolation ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white space-y-2">
            <div className="text-[15px] font-bold text-[#FCA5A5]">
              Скрипт остановлен проверкой безопасности
            </div>
            <div className="text-[12.5px] text-[#CBD5E1]">
              Обнаружена запрещённая конструкция: <code>{safetyViolation}</code>
            </div>
          </div>
        ) : (
          <iframe
            key={runSeed}
            ref={iframeRef}
            title={title}
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className="w-full h-full border-0"
          />
        )}

        {runtimeError && (
          <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
            <div className="text-[15px] font-bold text-[#FCA5A5]">
              Ошибка в скрипте игры
            </div>
            <div className="text-[12px] font-mono-num text-[#E2E8F0] max-w-md bg-white/10 p-3 rounded-[8px]">
              {runtimeError}
            </div>
            <button
              type="button"
              onClick={handleRestart}
              className="h-9 px-4 rounded-full bg-[#21A038] text-white text-[13px] font-semibold cursor-pointer"
            >
              Перезапустить
            </button>
          </div>
        )}

        {outcome && (
          <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center text-white space-y-3">
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center ${
                outcome.kind === 'win' ? 'bg-[#21A038]' : 'bg-[#DC2626]'
              }`}
            >
              <Trophy className="w-6 h-6" />
            </div>
            <div className="text-[20px] font-bold">
              {outcome.kind === 'win' ? 'Победа!' : 'Финиш заезда'}
            </div>
            <div className="text-[13.5px] text-[#D1FAE5]">{outcome.message}</div>
            <div className="font-mono-num text-[14px] font-semibold text-[#FACC15]">
              Итоговый счёт: {outcome.score}
            </div>
            <button
              type="button"
              onClick={handleRestart}
              className="h-9 px-5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Сыграть ещё
            </button>
          </div>
        )}
      </div>

      {/* Подсказка клавиатуры/мыши на ПК и сенсорные кнопки только на телефоне */}
      <div className="rounded-[12px] bg-[#141A16] border border-[#26332C] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-white">
        <span className="text-[11.5px] text-[#98A89D]">
          {config.controlsHint} · ПК: клавиатура + мышь по экрану игры
        </span>

        <div className="md:hidden flex items-center gap-1.5 select-none">
          <button
            type="button"
            {...holdButtonProps('ArrowLeft')}
            className="h-9 w-11 rounded-[8px] bg-white/10 active:bg-[#21A038] font-bold text-[14px] cursor-pointer"
          >
            ◀
          </button>
          <button
            type="button"
            {...holdButtonProps('ArrowUp')}
            className="h-9 px-3 rounded-[8px] bg-white/10 active:bg-[#21A038] text-[12px] font-semibold cursor-pointer"
          >
            {config.touchPreset === 'racing' ? 'Газ' : '▲'}
          </button>
          <button
            type="button"
            {...holdButtonProps('ArrowDown')}
            className="h-9 px-3 rounded-[8px] bg-white/10 active:bg-[#21A038] text-[12px] font-semibold cursor-pointer"
          >
            {config.touchPreset === 'racing' ? 'Тормоз' : '▼'}
          </button>
          <button
            type="button"
            {...holdButtonProps('ArrowRight')}
            className="h-9 w-11 rounded-[8px] bg-white/10 active:bg-[#21A038] font-bold text-[14px] cursor-pointer"
          >
            ▶
          </button>
          <button
            type="button"
            {...holdButtonProps('Space')}
            className="h-9 px-3.5 rounded-[8px] bg-[#21A038] active:bg-[#167C29] text-[12px] font-bold cursor-pointer ml-1"
          >
            {config.touchPreset === 'racing' ? 'Нитро' : 'Огонь / Прыжок'}
          </button>
        </div>
      </div>

      {/* Редактор кода скрипта от ГигаЧата */}
      {showCodeEditor && (
        <div className="rounded-[12px] bg-[#101512] border border-[#2A3730] p-3 space-y-2 text-white">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-[#64C47E]">
              Живой код SberScript JS (init / update / draw + api.drawModel)
            </span>
            <button
              type="button"
              onClick={() => {
                onUpdateCode?.(codeDraft);
                handleRestart();
              }}
              className="h-7 px-3 rounded-[6px] bg-[#21A038] hover:bg-[#198B2E] text-[11.5px] font-semibold cursor-pointer"
            >
              Применить код и перезапустить
            </button>
          </div>
          <textarea
            value={codeDraft}
            onChange={(e) => setCodeDraft(e.target.value)}
            rows={12}
            spellCheck={false}
            className="w-full p-2.5 rounded-[8px] bg-[#070A08] border border-[#223028] font-mono-num text-[12px] text-[#E2E8F0] focus:outline-none focus:border-[#21A038]"
          />
        </div>
      )}
    </div>
  );
};
