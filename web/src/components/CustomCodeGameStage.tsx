import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Info, Mic, Play, RotateCcw, Trophy } from 'lucide-react';
import type { AchievementDef, CustomGameConfig } from '../types/game';
import { ASSETS_CATALOG } from '../data/assetsCatalog';

interface CustomCodeGameStageProps {
  title: string;
  config: CustomGameConfig;
  achievements?: AchievementDef[];
  onUnlockAchievement?: (ach: AchievementDef) => void;
  onWin?: (score: number) => void;
  onUpdateCode?: (nextCode: string) => void;
  onVoiceEdit?: () => void;
  fullscreen?: boolean;
  kidsMode?: boolean;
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

function buildSandboxHtml(
  userCode: string,
  origin: string,
  worldData?: Record<string, unknown> | null
): string {
  const safeEncodedCode = JSON.stringify(userCode);
  const safeWorldJson = JSON.stringify(worldData ?? null);
  const urlMap: Record<string, string> = {};
  const animMap: Record<string, { frames: string[]; fps: number }> = {};
  for (const item of ASSETS_CATALOG) {
    urlMap[item.id] = `${origin}${item.url}`;
    if (Array.isArray(item.frames) && item.frames.length > 0) {
      animMap[item.id] = { frames: item.frames, fps: item.fps || 10 };
    }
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
  const safeAnimMap = JSON.stringify(animMap);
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
  const mouse = { x: 400, y: 240, worldX: 400, worldY: 240, down: false, clicked: false, leftClicked: false };
  const WORLD_DATA = ${safeWorldJson};
  let camX = 0, camY = 0;
  let worldW = (WORLD_DATA && Number(WORLD_DATA.worldWidth)) >= 800 ? Number(WORLD_DATA.worldWidth) : 800;
  let worldH = (WORLD_DATA && Number(WORLD_DATA.worldHeight)) >= 480 ? Number(WORLD_DATA.worldHeight) : 480;
  let worldSpaceActive = false;
  let activeDialogueId = null;
  let dialogueBtnRects = [];
  const storyFlags = Object.create(null);
  const inventory = [];
  const relations = Object.create(null);
  function syncMouseWorld() {
    mouse.worldX = mouse.x + camX;
    mouse.worldY = mouse.y + camY;
  }
  function applyDialogueChoice(ch) {
    if (!ch) { activeDialogueId = null; return; }
    const eff = ch.effects || {};
    if (typeof eff.setFlag === 'string' && eff.setFlag) storyFlags[eff.setFlag] = true;
    if (Array.isArray(eff.setFlags)) eff.setFlags.forEach(function (fl) { if (fl) storyFlags[fl] = true; });
    if (typeof eff.giveItem === 'string' && eff.giveItem && inventory.indexOf(eff.giveItem) === -1) {
      inventory.push(eff.giveItem);
      spawnFloatingText('+ ' + eff.giveItem, 400, 120, '#4ADE80');
      playSound('pickup');
    }
    if (eff.relation && typeof eff.relation === 'object') {
      Object.keys(eff.relation).forEach(function (k) {
        relations[k] = (relations[k] || 0) + Number(eff.relation[k] || 0);
      });
    }
    if (typeof eff.heal === 'number' && eff.heal) api.dialogueHeal = (api.dialogueHeal || 0) + Number(eff.heal);
    if (typeof eff.rewardScore === 'number' && eff.rewardScore) api.dialogueScoreDelta = (api.dialogueScoreDelta || 0) + Number(eff.rewardScore);
    if (eff.openZone) storyFlags['zone:' + String(eff.openZone)] = true;
    if (eff.startLevel) api.pendingLevel = eff.startLevel;
    api.lastDialogueEffect = eff;
    activeDialogueId = ch.next && WORLD_DATA && WORLD_DATA.dialogues && WORLD_DATA.dialogues[ch.next] ? ch.next : null;
    if (!activeDialogueId) playSound('pickup');
  }
  function drawDialogueOverlay() {
    dialogueBtnRects = [];
    if (!activeDialogueId || !WORLD_DATA || !WORLD_DATA.dialogues) return;
    const node = WORLD_DATA.dialogues[activeDialogueId];
    if (!node) { activeDialogueId = null; return; }
    const choices = Array.isArray(node.choices) ? node.choices.slice(0, 4) : [];
    const boxH = choices.length > 2 ? 182 : choices.length > 0 ? 150 : 122;
    const bx = 24, by = 480 - boxH - 12, bw = 752;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 16, 13, 0.94)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, boxH, 12); ctx.fill();
    ctx.strokeStyle = '#21A038';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#4ADE80';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(node.speaker || 'Персонаж'), bx + 16, by + 24);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '500 14px system-ui, sans-serif';
    const words = String(node.text || '').split(/\s+/);
    let line = '', ty = by + 46;
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > bw - 34 && line) {
        ctx.fillText(line, bx + 16, ty);
        line = words[i];
        ty += 19;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, bx + 16, ty);
    if (choices.length > 0) {
      const cols = choices.length > 2 ? 2 : choices.length;
      const cw = (bw - 32 - (cols - 1) * 8) / cols;
      const startY = by + boxH - (choices.length > 2 ? 72 : 42);
      for (let idx = 0; idx < choices.length; idx++) {
        const col = idx % cols, row = Math.floor(idx / cols);
        const cx = bx + 16 + col * (cw + 8), cy = startY + row * 32, chH = 27;
        const hovered = mouse.x >= cx && mouse.x <= cx + cw && mouse.y >= cy && mouse.y <= cy + chH;
        ctx.fillStyle = hovered ? 'rgba(33, 160, 56, 0.35)' : 'rgba(255, 255, 255, 0.08)';
        ctx.strokeStyle = hovered ? '#4ADE80' : 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(cx, cy, cw, chH, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.fillText('[' + (idx + 1) + '] ' + String(choices[idx].text || '').slice(0, 46), cx + 10, cy + 17);
        dialogueBtnRects.push({ x: cx, y: cy, w: cw, h: chH, choice: choices[idx] });
      }
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 11.5px system-ui, sans-serif';
      ctx.fillText('Нажми Space / клик для продолжения', bx + 16, by + boxH - 14);
    }
    ctx.restore();
  }
  function setKeyState(k, down) {
    keys[k] = down;
    const low = k.toLowerCase();
    keys[low] = down;
    if (low.length === 1) keys[low.toUpperCase()] = down;
    if (k === 'ArrowUp' || k === 'Up') { keys.ArrowUp = down; keys.Up = down; }
    if (k === 'ArrowDown' || k === 'Down') { keys.ArrowDown = down; keys.Down = down; }
    if (k === 'ArrowLeft' || k === 'Left') { keys.ArrowLeft = down; keys.Left = down; }
    if (k === 'ArrowRight' || k === 'Right') { keys.ArrowRight = down; keys.Right = down; }
    if (k === ' ' || k === 'Space') { keys.Space = down; keys[' '] = down; }
  }
  const ASSET_URLS = ${safeAssetMap};
  const ANIM_SEQUENCES = ${safeAnimMap};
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

  function drawModel(id, x, y, w, h, angleRad, flipX) {
    const rw = Number.isFinite(w) && w > 0 ? w : 36;
    const rh = Number.isFinite(h) && h > 0 ? h : 36;
    const cx = Number(x) + rw / 2;
    const cy = Number(y) + rh / 2;
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
    let resolvedId = id;
    if (resolvedId && ANIM_SEQUENCES[resolvedId] && ANIM_SEQUENCES[resolvedId].frames.length > 0) {
      const seq = ANIM_SEQUENCES[resolvedId];
      const idx = Math.floor((performance.now() / 1000) * (seq.fps || 10)) % seq.frames.length;
      resolvedId = seq.frames[idx];
    }
    const loadedImg = getLoadedImage(resolvedId);
    if (resolvedId !== 'hd-decor-castle' && resolvedId !== 'hd-fantasy-tower' && loadedImg && !String(resolvedId || '').startsWith('car-')) {
      ctx.save();
      ctx.translate(cx, cy);
      if (angleRad) ctx.rotate(angleRad);
      if (flipX) ctx.scale(-1, 1);
      if (String(resolvedId || '').startsWith('meme-')) {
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
    if (flipX) ctx.scale(-1, 1);
    const sx = rw / 48;
    const sy = rh / 48;
    ctx.scale(sx, sy);

    if (id === 'hd-decor-castle') {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath(); ctx.ellipse(0, 18, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#64748B';
      ctx.fillRect(-19, -8, 11, 26); ctx.fillRect(8, -8, 11, 26);
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(-12, -16, 24, 34);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-20, -12, 13, 5); ctx.fillRect(7, -12, 13, 5);
      ctx.fillRect(-13, -20, 6, 5); ctx.fillRect(-3, -20, 6, 5); ctx.fillRect(7, -20, 6, 5);
      ctx.fillStyle = '#78350F';
      ctx.beginPath(); ctx.roundRect(-6, 2, 12, 16, [6, 6, 0, 0]); ctx.fill();
      ctx.fillStyle = '#21A038';
      ctx.fillRect(0, -23, 2, 7);
      ctx.beginPath(); ctx.moveTo(2, -23); ctx.lineTo(13, -19); ctx.lineTo(2, -16); ctx.closePath(); ctx.fill();
    } else if (id === 'hd-fantasy-tower') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(0, 14, 18, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.arc(0, 2, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, -5, 20, 10);
      ctx.fillStyle = '#21A038';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#86EFAC';
      ctx.beginPath(); ctx.arc(-2, -2, 3, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'car-green' || id === 'car-red' || id === 'car-blue' || id === 'car-police') {
      ctx.restore();
      ctx.save();
      ctx.translate(cx, cy);
      if (angleRad) ctx.rotate(angleRad);
      if (flipX) ctx.scale(-1, 1);
      ctx.scale(rw / 68, rh / 48);
      ctx.rotate(Math.PI / 2);
      if (id === 'car-green') drawCar(ctx, '#21A038', '#A7F3D0', false);
      else if (id === 'car-red') drawCar(ctx, '#DC2626', '#FECACA', false);
      else if (id === 'car-blue') drawCar(ctx, '#2563EB', '#BFDBFE', false);
      else drawCar(ctx, '#0F172A', '#F8FAFC', true);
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
      ctx.rotate(Math.PI / 2);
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
      ctx.rotate(Math.PI / 2);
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
      const sid = String(id || '');
      const isHero = sid.indexOf('hero') !== -1;
      const isEnemy = sid.indexOf('enemy') !== -1 || sid.indexOf('villain') !== -1;
      ctx.fillStyle = sid.indexOf('red') !== -1 ? '#DC2626' : sid.indexOf('blue') !== -1 ? '#2563EB' : sid.indexOf('pink') !== -1 ? '#EC4899' : isHero ? '#21A038' : isEnemy ? '#E11D48' : '#38BDF8';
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
    worldWidth: worldW,
    worldHeight: worldH,
    time: 0,
    world: WORLD_DATA || {},
    storyFlags: storyFlags,
    inventory: inventory,
    relations: relations,
    pendingLevel: null,
    lastDialogueEffect: null,
    dialogueScoreDelta: 0,
    dialogueHeal: 0,
    keys: keys,
    mouse: mouse,
    setCamera: function (x, y, ww, wh) {
      if (typeof ww === 'number' && ww >= 800) { worldW = ww; api.worldWidth = ww; }
      if (typeof wh === 'number' && wh >= 480) { worldH = wh; api.worldHeight = wh; }
      camX = Math.max(0, Math.min(Math.max(0, worldW - 800), Number(x) || 0));
      camY = Math.max(0, Math.min(Math.max(0, worldH - 480), Number(y) || 0));
      syncMouseWorld();
    },
    followCamera: function (ent, ww, wh) {
      if (!ent) return;
      if (typeof ww === 'number' && ww >= 800) { worldW = ww; api.worldWidth = ww; }
      if (typeof wh === 'number' && wh >= 480) { worldH = wh; api.worldHeight = wh; }
      const ex = (Number(ent.x) || 0) + (Number(ent.w) || 32) / 2;
      const ey = (Number(ent.y) || 0) + (Number(ent.h) || 32) / 2;
      api.setCamera(ex - 400, ey - 240, worldW, worldH);
    },
    beginWorld: function () {
      if (!worldSpaceActive) {
        ctx.save();
        ctx.translate(-camX, -camY);
        worldSpaceActive = true;
      }
    },
    endWorld: function () {
      if (worldSpaceActive) {
        ctx.restore();
        worldSpaceActive = false;
      }
    },
    startDialogue: function (nodeId) {
      if (nodeId && WORLD_DATA && WORLD_DATA.dialogues && WORLD_DATA.dialogues[nodeId]) {
        activeDialogueId = nodeId;
        playSound('pickup');
        return true;
      }
      return false;
    },
    isDialogueOpen: function () {
      return Boolean(activeDialogueId);
    },
    closeDialogue: function () {
      activeDialogueId = null;
    },
    consumeDialogueScore: function () {
      const v = api.dialogueScoreDelta || 0;
      api.dialogueScoreDelta = 0;
      return v;
    },
    consumePendingLevel: function () {
      const v = api.pendingLevel;
      api.pendingLevel = null;
      return v;
    },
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
    hitBox: function (a, b, pad, ah, bx, by, bw, bh) {
      if (typeof a === 'number' && typeof ah === 'number' && typeof bx === 'number') {
        const ax = a, ay = b, aw = Number(pad) || 32, ah2 = Number(ah) || 32;
        const rx = Number(bx) || 0, ry = Number(by) || 0, rw = Number(bw) || 32, rh = Number(bh) || 32;
        return ax < rx + rw && ax + aw > rx && ay < ry + rh && ay + ah2 > ry;
      }
      if (!a || !b) return false;
      const p = pad || 0;
      const aw = (a.w || a.width || a.size || 36) - p * 2;
      const ah2 = (a.h || a.height || a.size || 36) - p * 2;
      const bw2 = (b.w || b.width || b.size || 36) - p * 2;
      const bh2 = (b.h || b.height || b.size || 36) - p * 2;
      return (a.x + p) < (b.x + p + bw2) && (a.x + p + aw) > (b.x + p) && (a.y + p) < (b.y + p + bh2) && (a.y + p + ah2) > (b.y + p);
    },
    hitTest: function (a, b, pad, ah, bx, by, bw, bh) {
      return api.hitBox(a, b, pad, ah, bx, by, bw, bh);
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
    hitsAny: function (x, y, rOrW, rectsOrH, maybeRects) {
      if (Array.isArray(maybeRects)) {
        const rw = rOrW || 32, rh = rectsOrH || 32;
        for (let i = 0; i < maybeRects.length; i++) {
          const w = maybeRects[i];
          if (!w) continue;
          const ww = w.w || w.width || 40, wh = w.h || w.height || 40;
          if (x < w.x + ww && x + rw > w.x && y < w.y + wh && y + rh > w.y) return true;
        }
        return false;
      }
      if (!Array.isArray(rectsOrH)) return false;
      const rad = rOrW || 4;
      for (let i = 0; i < rectsOrH.length; i++) {
        const w = rectsOrH[i];
        if (!w) continue;
        const ww = w.w || w.width || 40, wh = w.h || w.height || 40;
        if (x + rad > w.x && x - rad < w.x + ww && y + rad > w.y && y - rad < w.y + wh) return true;
      }
      return false;
    },
    hasLineOfSight: function (x1, y1, x2, y2, walls) {
      if (!Array.isArray(walls) || !walls.length) return true;
      const d = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.min(48, Math.ceil(d / 14)));
      for (let s = 1; s < steps; s++) {
        const px = x1 + ((x2 - x1) * s) / steps;
        const py = y1 + ((y2 - y1) * s) / steps;
        if (api.hitsAny(px, py, 3, walls)) return false;
      }
      return true;
    },
    parseWallGrid: function (rows, tileSize, solidChars) {
      const ts = tileSize || 40;
      const solids = solidChars || '#WCBX';
      const out = [];
      if (!Array.isArray(rows)) return out;
      for (let r = 0; r < rows.length; r++) {
        const rowItem = rows[r];
        const cells = Array.isArray(rowItem) ? rowItem : String(rowItem || '').split('');
        for (let c = 0; c < cells.length; c++) {
          const ch = cells[c] == null ? '' : String(cells[c]);
          if (ch && solids.indexOf(ch) !== -1) {
            out.push({ x: c * ts, y: r * ts, w: ts, h: ts, ch: ch, row: r, col: c });
          }
        }
      }
      return out;
    },
    drawTileMap: function (rows, tileSize, mapping, floorTex) {
      const ts = tileSize || 40;
      const isObjArray = Array.isArray(rows) && rows.length > 0 && typeof rows[0] === 'object' && rows[0] !== null && !Array.isArray(rows[0]);
      let mapCols = 20, mapRows = 12;
      if (!isObjArray && Array.isArray(rows) && rows.length > 0) {
        mapRows = rows.length;
        const firstRow = rows[0];
        mapCols = Array.isArray(firstRow) ? firstRow.length : String(firstRow || '').length;
      }
      const fullW = Math.max(800, worldW, mapCols * ts);
      const fullH = Math.max(480, worldH, mapRows * ts);
      if (fullW > worldW) { worldW = fullW; api.worldWidth = fullW; }
      if (fullH > worldH) { worldH = fullH; api.worldHeight = fullH; }
      const viewX0 = worldSpaceActive ? Math.max(0, camX - ts) : 0;
      const viewY0 = worldSpaceActive ? Math.max(0, camY - ts) : 0;
      const viewX1 = worldSpaceActive ? Math.min(fullW, camX + 800 + ts) : fullW;
      const viewY1 = worldSpaceActive ? Math.min(fullH, camY + 480 + ts) : fullH;
      if (typeof floorTex === 'string') {
        drawTexture(floorTex, viewX0, viewY0, viewX1 - viewX0, viewY1 - viewY0, Math.max(48, ts * 2));
      } else if (floorTex !== false && !isObjArray) {
        drawTexture('tex-sand', viewX0, viewY0, viewX1 - viewX0, viewY1 - viewY0, Math.max(48, ts * 2));
      }
      if (!Array.isArray(rows)) return;
      const mapCfg = mapping || {};
      if (rows.length > 0 && typeof rows[0] === 'object' && rows[0] !== null && !Array.isArray(rows[0])) {
        const wallVal = mapCfg['#'] || 'tex-brick-castle';
        for (let i = 0; i < rows.length; i++) {
          const w = rows[i];
          if (!w) continue;
          const ww = w.w || ts, wh = w.h || ts;
          if (w.x + ww < viewX0 || w.x > viewX1 || w.y + wh < viewY0 || w.y > viewY1) continue;
          const val = w.id || w.tex || w.sprite || (w.ch && mapCfg[w.ch]) || w.color || wallVal;
          ctx.save();
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
          ctx.fillRect(w.x + 3, w.y + 5, ww, wh);
          if (String(val).charAt(0) === '#') {
            ctx.fillStyle = val;
            ctx.fillRect(w.x, w.y, ww, wh);
          } else if (String(val).indexOf('tex-') === 0) {
            drawTexture(val, w.x, w.y, ww, wh, ts);
          } else {
            drawModel(val, w.x + 2, w.y + 2, ww - 4, wh - 4);
          }
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fillRect(w.x, w.y, ww, 3);
          ctx.restore();
        }
        return;
      }
      const rStart = worldSpaceActive ? Math.max(0, Math.floor(viewY0 / ts)) : 0;
      const rEnd = worldSpaceActive ? Math.min(rows.length, Math.ceil(viewY1 / ts) + 1) : rows.length;
      for (let r = rStart; r < rEnd; r++) {
        const rowItem = rows[r];
        const cells = Array.isArray(rowItem) ? rowItem : String(rowItem || '').split('');
        const cStart = worldSpaceActive ? Math.max(0, Math.floor(viewX0 / ts)) : 0;
        const cEnd = worldSpaceActive ? Math.min(cells.length, Math.ceil(viewX1 / ts) + 1) : cells.length;
        for (let c = cStart; c < cEnd; c++) {
          const ch = cells[c] == null ? '' : String(cells[c]);
          if (!ch || ch === '.' || ch === ' ') continue;
          const x = c * ts, y = r * ts;
          const val = mapCfg[ch] || (ch.indexOf('tex-') === 0 || ch.indexOf('hd-') === 0 ? ch : null);
          if (!val) continue;
          if (val.charAt(0) === '#') {
            ctx.save();
            ctx.fillStyle = 'rgba(0,0,0,0.34)';
            ctx.fillRect(x + 3, y + 6, ts, ts);
            ctx.fillStyle = val;
            ctx.fillRect(x, y, ts, ts);
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(x, y, ts, 4);
            ctx.strokeStyle = 'rgba(0,0,0,0.35)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, ts, ts);
            ctx.restore();
          } else if (val.indexOf('tex-') === 0) {
            ctx.save();
            ctx.fillStyle = 'rgba(0,0,0,0.36)';
            ctx.fillRect(x + 3, y + 5, ts, ts);
            drawTexture(val, x, y, ts, ts, ts);
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(x, y, ts, 3);
            ctx.strokeStyle = 'rgba(0,0,0,0.4)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, ts, ts);
            ctx.restore();
          } else {
            ctx.save();
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.beginPath();
            ctx.ellipse(x + ts / 2, y + ts * 0.85, ts * 0.36, ts * 0.14, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            drawModel(val, x + 2, y + 2, ts - 4, ts - 4);
          }
        }
      }
    },
    moveAndSlide: function (ent, vx, vy, walls, dt, bounds) {
      if (!ent) return ent;
      const stepDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      const ew = ent.w || ent.width || 30;
      const eh = ent.h || ent.height || 30;
      const list = Array.isArray(walls) ? walls : [];
      const bnd = bounds || { x: 0, y: 0, w: worldW, h: worldH };
      ent.grounded = false;
      ent.hitWall = false;
      const overlaps = (nx, ny) => {
        for (let i = 0; i < list.length; i++) {
          const w = list[i];
          if (!w) continue;
          const ww = w.w || w.width || 40, wh = w.h || w.height || 40;
          if (nx < w.x + ww && nx + ew > w.x && ny < w.y + wh && ny + eh > w.y) return true;
        }
        return false;
      };
      if (overlaps(ent.x, ent.y)) {
        const nudges = [4, 8, 14, 22, 34];
        let freed = false;
        for (let k = 0; k < nudges.length && !freed; k++) {
          const s = nudges[k];
          const dirs = [[0, -s], [-s, 0], [s, 0], [0, s]];
          for (let d = 0; d < dirs.length; d++) {
            const tx = Math.max(bnd.x, Math.min(bnd.x + bnd.w - ew, ent.x + dirs[d][0]));
            const ty = Math.max(bnd.y, Math.min(bnd.y + bnd.h - eh, ent.y + dirs[d][1]));
            if (!overlaps(tx, ty)) { ent.x = tx; ent.y = ty; freed = true; break; }
          }
        }
      }
      const dx = (Number.isFinite(vx) ? vx : 0) * stepDt;
      if (dx !== 0) {
        const candX = Math.max(bnd.x, Math.min(bnd.x + bnd.w - ew, ent.x + dx));
        if (!overlaps(candX, ent.y)) ent.x = candX;
        else ent.hitWall = true;
      }
      const dy = (Number.isFinite(vy) ? vy : 0) * stepDt;
      if (dy !== 0) {
        const rawY = ent.y + dy;
        const candY = Math.max(bnd.y, Math.min(bnd.y + bnd.h - eh, rawY));
        if (overlaps(ent.x, candY) || rawY >= bnd.y + bnd.h - eh) {
          if (dy > 0) ent.grounded = true;
          if (typeof ent.vy === 'number' && ((dy > 0 && ent.vy > 0) || (dy < 0 && ent.vy < 0))) {
            ent.vy = 0;
          }
          if (!overlaps(ent.x, candY)) ent.y = candY;
        } else {
          ent.y = candY;
        }
      }
      ent.x = Math.max(bnd.x, Math.min(bnd.x + bnd.w - ew, Number.isFinite(ent.x) ? ent.x : bnd.x));
      ent.y = Math.max(bnd.y, Math.min(bnd.y + bnd.h - eh, Number.isFinite(ent.y) ? ent.y : bnd.y));
      return ent;
    },
    stepBullets: function (bullets, walls, targets, dt, onHitTarget, onHitWall) {
      if (!Array.isArray(bullets)) return;
      const stepDt = Math.min(0.05, dt || 0.016);
      const tList = Array.isArray(targets) ? targets : [];
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        if (!b) { bullets.splice(i, 1); continue; }
        const spd = b.speed || 420;
        const bxVel = b.vx != null ? b.vx : Math.cos(b.angle || 0) * spd;
        const byVel = b.vy != null ? b.vy : Math.sin(b.angle || 0) * spd;
        b.x += bxVel * stepDt;
        b.y += byVel * stepDt;
        if (b.life != null) b.life -= stepDt;
        if (b.x < -20 || b.x > worldW + 20 || b.y < -20 || b.y > worldH + 20 || (b.life != null && b.life <= 0)) {
          bullets.splice(i, 1);
          continue;
        }
        if (Array.isArray(walls) && api.hitsAny(b.x, b.y, b.r || 4, walls)) {
          emitParticles(b.x, b.y, '#FDE047', 4);
          if (typeof onHitWall === 'function') onHitWall(b);
          bullets.splice(i, 1);
          continue;
        }
        let hit = false;
        for (let j = tList.length - 1; j >= 0; j--) {
          const t = tList[j];
          if (!t) continue;
          const tw = t.w || t.width || 32, th = t.h || t.height || 32;
          const tx = t.x + tw / 2, ty = t.y + th / 2;
          if (Math.hypot(b.x - tx, b.y - ty) <= (b.r || 5) + Math.min(tw, th) * 0.48) {
            const dmg = b.damage || 1;
            const curHp = t.hp != null ? t.hp : (t.health != null ? t.health : 1);
            t.hp = curHp - dmg;
            t.health = t.hp;
            hit = true;
            if (typeof onHitTarget === 'function') onHitTarget(t, b, j);
            break;
          }
        }
        if (hit) bullets.splice(i, 1);
      }
    },
    stepBotAI: function (bot, player, walls, dt, opts, maybeBullets) {
      if (!bot || !player) return false;
      const cfg = opts || {};
      const speed = cfg.speed || bot.speed || 95;
      const range = cfg.vision || cfg.aggroRange || 360;
      const stopDist = cfg.stopDist || 120;
      const bw = bot.w || 30, bh = bot.h || 30;
      const pw = player.w || 30, ph = player.h || 30;
      const bx = bot.x + bw / 2, by = bot.y + bh / 2;
      const px = player.x + pw / 2, py = player.y + ph / 2;
      const d = Math.hypot(px - bx, py - by);
      const sees = d <= range && api.hasLineOfSight(bx, by, px, py, walls);
      if (bot.hp == null) bot.hp = bot.health != null ? bot.health : 3;
      if (bot.patrolAngle == null) bot.patrolAngle = Math.random() * Math.PI * 2;
      if (bot.cd == null) bot.cd = 0.5 + Math.random();
      bot.cd = Math.max(0, bot.cd - dt);
      let vx = 0, vy = 0;
      if (sees) {
        const ang = Math.atan2(py - by, px - bx);
        bot.angle = ang;
        if (d > stopDist) {
          vx = Math.cos(ang) * speed;
          vy = Math.sin(ang) * speed;
        } else {
          const strafe = bot.id && bot.id % 2 === 0 ? 1 : -1;
          vx = Math.cos(ang + Math.PI / 2 * strafe) * speed * 0.6;
          vy = Math.sin(ang + Math.PI / 2 * strafe) * speed * 0.6;
        }
      } else {
        const prevX = bot.x, prevY = bot.y;
        vx = Math.cos(bot.patrolAngle) * speed * 0.55;
        vy = Math.sin(bot.patrolAngle) * speed * 0.55;
        bot.angle = bot.patrolAngle;
        api.moveAndSlide(bot, vx, vy, walls, dt);
        if (Math.hypot(bot.x - prevX, bot.y - prevY) < 0.4) {
          bot.patrolAngle += Math.PI * (0.6 + Math.random() * 0.8);
        }
        return false;
      }
      api.moveAndSlide(bot, vx, vy, walls, dt);
      if (bot.cd <= 0 && d <= (cfg.shootRange || cfg.aggroRange || 340)) {
        bot.cd = cfg.fireRate || cfg.fireCd || 1.25;
        if (Array.isArray(maybeBullets)) {
          maybeBullets.push({ x: bx, y: by, vx: Math.cos(bot.angle) * 285, vy: Math.sin(bot.angle) * 285, angle: bot.angle, speed: 285, damage: 1, r: 5 });
        }
        return true;
      }
      return false;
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
    drawShadow: function (x, y, rx, ry) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx || 16, ry || 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    drawCrosshair: function (x, y, color, spread) {
      const s = spread || 7, gap = 4, col = color || '#4ADE80';
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(x - s - gap, y); ctx.lineTo(x - gap, y);
      ctx.moveTo(x + gap, y); ctx.lineTo(x + s + gap, y);
      ctx.moveTo(x, y - s - gap); ctx.lineTo(x, y - gap);
      ctx.moveTo(x, y + gap); ctx.lineTo(x, y + s + gap);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },
    drawNeonGlowLine: function (x1, y1, x2, y2, color, width) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = color || '#F43F5E';
      ctx.lineWidth = (width || 3) * 3;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color || '#F43F5E';
      ctx.lineWidth = width || 3;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1, (width || 3) * 0.45);
      ctx.stroke();
      ctx.restore();
    },
    drawMinimap: function (x, y, w, h, walls, entities, player, mapW, mapH) {
      const mw = w || 128, mh = h || 76;
      const sx = mw / Math.max(800, mapW || worldW || 800);
      const sy = mh / Math.max(480, mapH || worldH || 480);
      ctx.save();
      ctx.fillStyle = 'rgba(10, 15, 13, 0.78)';
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
      ctx.lineWidth = 1.2;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, mw, mh, 6); ctx.fill(); ctx.stroke(); }
      else { ctx.fillRect(x, y, mw, mh); ctx.strokeRect(x, y, mw, mh); }
      ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
      if (Array.isArray(walls)) {
        for (let i = 0; i < walls.length; i++) {
          const wl = walls[i];
          ctx.fillRect(x + wl.x * sx, y + wl.y * sy, Math.max(2, (wl.w || 40) * sx), Math.max(2, (wl.h || 40) * sy));
        }
      }
      if (Array.isArray(entities)) {
        ctx.fillStyle = '#EF4444';
        for (let i = 0; i < entities.length; i++) {
          const e = entities[i];
          if (!e) continue;
          ctx.fillRect(x + (e.x + 12) * sx - 2, y + (e.y + 12) * sy - 2, 4, 4);
        }
      }
      if (player) {
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.arc(x + (player.x + (player.w || 32) / 2) * sx, y + (player.y + (player.h || 32) / 2) * sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
    drawBadge: function (text, x, y, bgColor, textColor) {
      const str = String(text || '');
      ctx.save();
      ctx.font = '700 11px system-ui, sans-serif';
      const tw = ctx.measureText(str).width + 14;
      ctx.fillStyle = bgColor || 'rgba(20, 26, 22, 0.88)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - tw / 2, y - 10, tw, 20, 6);
      else ctx.rect(x - tw / 2, y - 10, tw, 20);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = textColor || '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(str, x, y + 4);
      ctx.restore();
    },
    drawRoadScene: function (opts) {
      const cfg = opts || {};
      const bgTex = cfg.bgTex || 'tex-grass';
      const roadTex = cfg.roadTex || 'tex-asphalt';
      const rl = cfg.roadLeft != null ? cfg.roadLeft : 140;
      const rw = cfg.roadWidth != null ? cfg.roadWidth : 520;
      const scroll = Number.isFinite(cfg.scroll) ? (cfg.scroll % 64) : 0;
      const lanes = cfg.lanes || 4;
      drawTexture(bgTex, 0, 0, 800, 480, 96);
      drawTexture(roadTex, rl, 0, rw, 480, 96);
      for (let y = -64 + scroll; y < 520; y += 64) {
        ctx.fillStyle = cfg.curbA || '#DC2626';
        ctx.fillRect(rl - 10, y, 10, 32); ctx.fillRect(rl + rw, y, 10, 32);
        ctx.fillStyle = cfg.curbB || '#F8FAFC';
        ctx.fillRect(rl - 10, y + 32, 10, 32); ctx.fillRect(rl + rw, y + 32, 10, 32);
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        for (let l = 1; l < lanes; l++) {
          ctx.fillRect(rl + (rw / lanes) * l - 3, y + 10, 6, 34);
        }
      }
      if (cfg.finishY != null) {
        drawTexture('tex-checker-finish', rl, cfg.finishY, rw, 36, 36);
      }
    },
    drawTowerPath: function (waypoints, roadWidth, roadColor, curbColor) {
      if (!Array.isArray(waypoints) || waypoints.length < 2) return;
      const w = roadWidth || 44;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = curbColor || '#1E293B';
      ctx.lineWidth = w + 10;
      ctx.beginPath();
      ctx.moveTo(waypoints[0].x, waypoints[0].y);
      for (let i = 1; i < waypoints.length; i++) ctx.lineTo(waypoints[i].x, waypoints[i].y);
      ctx.stroke();
      ctx.strokeStyle = roadColor || '#475569';
      ctx.lineWidth = w;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.32)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 12]);
      ctx.stroke();
      ctx.restore();
    },
    drawBuildPad: function (x, y, size, occupied, canAfford, level, cost) {
      const s = size || 44;
      const hx = x - s / 2, hy = y - s / 2;
      ctx.save();
      ctx.fillStyle = occupied ? 'rgba(33, 160, 56, 0.22)' : canAfford ? 'rgba(33, 160, 56, 0.28)' : 'rgba(51, 65, 85, 0.45)';
      ctx.strokeStyle = occupied ? '#4ADE80' : canAfford ? '#22C55E' : '#64748B';
      ctx.lineWidth = 2;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(hx, hy, s, s, 8); ctx.fill(); ctx.stroke(); }
      else { ctx.fillRect(hx, hy, s, s); ctx.strokeRect(hx, hy, s, s); }
      if (!occupied) {
        ctx.fillStyle = canAfford ? '#86EFAC' : '#94A3B8';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('+', x, y + 4);
        if (cost != null) {
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText(String(cost), x, hy + s - 4);
        }
      } else if (level && level > 1) {
        ctx.fillStyle = '#FACC15';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Ур.' + level, x, hy - 4);
      }
      ctx.restore();
    },
    drawTurret: function (cx, cy, size, level, angle) {
      const s = size || 40;
      const lvl = Math.max(1, Number(level) || 1);
      ctx.save();
      ctx.translate(cx, cy);
      if (angle) ctx.rotate(angle);
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lvl >= 3 ? '#F59E0B' : lvl === 2 ? '#38BDF8' : '#21A038';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(0, -s * 0.1, s * 0.48, s * 0.2);
      ctx.restore();
    },
    drawSkyBackdrop: function (topColor, bottomColor) {
      ctx.save();
      const g = ctx.createLinearGradient(0, 0, 0, 480);
      g.addColorStop(0, topColor || '#0EA5E9');
      g.addColorStop(1, bottomColor || '#BAE6FD');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 800, 480);
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      [[110, 72, 34], [320, 56, 42], [580, 84, 38], [710, 54, 28]].forEach(([cx, cy, r]) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.7, cy + 4, r * 0.75, 0, Math.PI * 2);
        ctx.arc(cx - r * 0.7, cy + 5, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    },
    drawFootballPitch: function () {
      drawTexture('tex-football-pitch', 0, 0, 800, 480, 96);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.strokeRect(36, 28, 728, 424);
      ctx.beginPath(); ctx.moveTo(400, 28); ctx.lineTo(400, 452); ctx.stroke();
      ctx.beginPath(); ctx.arc(400, 240, 62, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeRect(36, 140, 84, 200);
      ctx.strokeRect(680, 140, 84, 200);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(14, 175, 22, 130);
      ctx.fillRect(764, 175, 22, 130);
      ctx.strokeRect(14, 175, 22, 130);
      ctx.strokeRect(764, 175, 22, 130);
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
    drawAnim: function (idOrFrames, x, y, w, h, fps, angleRad, flipX) {
      if (Array.isArray(idOrFrames) && idOrFrames.length > 0) {
        const idx = Math.floor((performance.now() / 1000) * (fps || 10)) % idOrFrames.length;
        drawModel(idOrFrames[idx], x, y, w, h, angleRad, flipX);
        return;
      }
      if (typeof idOrFrames === 'string' && ANIM_SEQUENCES[idOrFrames] && ANIM_SEQUENCES[idOrFrames].frames.length > 0) {
        const seq = ANIM_SEQUENCES[idOrFrames];
        const idx = Math.floor((performance.now() / 1000) * (fps || seq.fps || 10)) % seq.frames.length;
        drawModel(seq.frames[idx], x, y, w, h, angleRad, flipX);
        return;
      }
      drawModel(idOrFrames, x, y, w, h, angleRad, flipX);
    },
    drawParallax: function (layerIds, scrollX, yOffset) {
      const list = Array.isArray(layerIds) ? layerIds : [layerIds];
      const baseScroll = Number(scrollX) || 0;
      for (let i = 0; i < list.length; i++) {
        const lid = list[i];
        const img = getLoadedImage(lid);
        if (!img) continue;
        const factor = (i + 1) / Math.max(1, list.length);
        const shift = -((baseScroll * factor * 0.4) % 800);
        const py = (Number(yOffset) || 0) + i * 24;
        const ph = 480 - py;
        ctx.drawImage(img, shift, py, 800, ph);
        ctx.drawImage(img, shift + 800, py, 800, ph);
        if (shift > 0) ctx.drawImage(img, shift - 800, py, 800, ph);
      }
    },
    drawTexture: drawTexture,
    drawSpriteCentered: function (id, cx, cy, w, h, ang, flipX) { drawModel(id, cx - (w||36)/2, cy - (h||36)/2, w, h, ang, flipX); },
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
    if (activeDialogueId && WORLD_DATA && WORLD_DATA.dialogues && WORLD_DATA.dialogues[activeDialogueId]) {
      const node = WORLD_DATA.dialogues[activeDialogueId];
      const choices = Array.isArray(node.choices) ? node.choices : [];
      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        if (choices[idx]) { applyDialogueChoice(choices[idx]); e.preventDefault(); return; }
      }
      if (e.key === 'Escape') { activeDialogueId = null; e.preventDefault(); return; }
      if (e.key === 'Enter' || e.code === 'Space') {
        if (choices.length > 0) applyDialogueChoice(choices[0]);
        else activeDialogueId = node.next && WORLD_DATA.dialogues[node.next] ? node.next : null;
        e.preventDefault();
        return;
      }
    }
    setKeyState(e.key, true);
    if (e.code === 'Space') setKeyState('Space', true);
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
  });
  window.addEventListener('keyup', function (e) {
    setKeyState(e.key, false);
    if (e.code === 'Space') setKeyState('Space', false);
  });
  window.addEventListener('message', function (ev) {
    if (!ev.data) return;
    if (ev.data.type === 'vkey') {
      setKeyState(String(ev.data.key || ''), !!ev.data.down);
    }
  });

  function updateMouse(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    mouse.x = ((e.clientX - r.left) / r.width) * 800;
    mouse.y = ((e.clientY - r.top) / r.height) * 480;
    syncMouseWorld();
  }
  canvas.addEventListener('pointermove', updateMouse);
  canvas.addEventListener('pointerdown', function (e) {
    updateMouse(e);
    if (activeDialogueId && WORLD_DATA && WORLD_DATA.dialogues && WORLD_DATA.dialogues[activeDialogueId]) {
      for (let i = 0; i < dialogueBtnRects.length; i++) {
        const b = dialogueBtnRects[i];
        if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) {
          applyDialogueChoice(b.choice);
          return;
        }
      }
      const node = WORLD_DATA.dialogues[activeDialogueId];
      if (!Array.isArray(node.choices) || node.choices.length === 0) {
        activeDialogueId = node.next && WORLD_DATA.dialogues[node.next] ? node.next : null;
        return;
      }
    }
    mouse.down = true; mouse.clicked = true; mouse.leftClicked = true;
  });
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
        if (worldSpaceActive) { ctx.restore(); worldSpaceActive = false; }
        ctx.save();
        if (camX || camY) ctx.translate(-camX, -camY);
        stepAndDrawParticles(dt);
        stepAndDrawFloatingTexts(dt);
        ctx.restore();
        ctx.restore();
        drawDialogueOverlay();
      } catch (err) {
        stopped = true;
        window.parent.postMessage({ type: 'error', payload: String(err && err.message ? err.message : err) }, '*');
        return;
      }
      mouse.clicked = false;
      mouse.leftClicked = false;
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
  onVoiceEdit,
  fullscreen = false,
  kidsMode = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onUnlockRef = useRef(onUnlockAchievement);
  onUnlockRef.current = onUnlockAchievement;
  const achRef = useRef(achievements);
  achRef.current = achievements;
  const unlockedRunRef = useRef(new Set<string>());
  const baselineScoreRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(Date.now());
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
  const [showBrief, setShowBrief] = useState(false);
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
    baselineScoreRef.current = null;
    startedAtRef.current = Date.now();
    unlockedRunRef.current.clear();
    setRunSeed((s) => s + 1);
  }, [config.code, config.worldData]);

  const safetyViolation = useMemo(() => {
    const low = codeDraft.toLowerCase();
    return UNSAFE_PATTERNS.find((pat) => low.includes(pat)) ?? null;
  }, [codeDraft]);

  const srcDoc = useMemo(() => {
    if (safetyViolation) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return buildSandboxHtml(codeDraft, origin, config.worldData ?? null);
  }, [codeDraft, safetyViolation, config.worldData]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'hud' && ev.data.payload) {
        setHud(ev.data.payload);
        const sc = Number(ev.data.payload?.score ?? 0);
        if (baselineScoreRef.current === null) {
          baselineScoreRef.current = Number.isFinite(sc) ? sc : 0;
        } else if (
          Number.isFinite(sc) &&
          sc >= baselineScoreRef.current + 30 &&
          Date.now() - startedAtRef.current > 2500 &&
          achRef.current.length > 0
        ) {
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
    <div
      className={
        fullscreen
          ? 'w-full flex-1 min-h-0 flex flex-col gap-2'
          : 'w-full max-w-[920px] mx-auto space-y-2.5'
      }
    >
      {/* Верхний HUD игры */}
      <div className="shrink-0 rounded-[12px] bg-[#141A16] border border-[#26332C] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-white">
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
          {onVoiceEdit && (
            <button
              type="button"
              onClick={onVoiceEdit}
              className="h-7 px-2.5 rounded-[7px] bg-[#21A038]/20 hover:bg-[#21A038]/35 border border-[#21A038]/60 text-[11.5px] font-medium text-[#86EFAC] flex items-center gap-1 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span>{kidsMode ? 'Доработать голосом' : 'Редактировать голосом'}</span>
            </button>
          )}
          {!kidsMode && (
            <button
              type="button"
              onClick={() => setShowCodeEditor((v) => !v)}
              className="h-7 px-2.5 rounded-[7px] bg-white/10 hover:bg-white/15 text-[11.5px] font-medium flex items-center gap-1 cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-[#64C47E]" />
              <span>{showCodeEditor ? 'Скрыть код' : 'Код SberScript'}</span>
            </button>
          )}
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
      <div
        className={
          fullscreen
            ? 'relative w-full flex-1 min-h-[280px] rounded-[12px] overflow-hidden border border-[#2A3730] bg-[#0B1210]'
            : 'relative w-full aspect-[5/3] rounded-[14px] overflow-hidden border border-[#2A3730] bg-[#0B1210]'
        }
      >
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
      <div className="shrink-0 rounded-[12px] bg-[#141A16] border border-[#26332C] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-white">
        <span className="text-[11.5px] text-[#98A89D]">
          {config.controlsHint} · ПК: клавиатура + мышь по экрану игры
        </span>
        {(config.mapDescription || config.uiDescription) && (
          <button
            type="button"
            onClick={() => setShowBrief((v) => !v)}
            className="h-7 px-2.5 rounded-[7px] bg-white/10 hover:bg-white/15 text-[11px] font-medium text-[#A7F3D0] flex items-center gap-1 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>{showBrief ? 'Скрыть гид по карте' : 'Карта и HUD'}</span>
          </button>
        )}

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

      {showBrief && (config.mapDescription || config.uiDescription) && (
        <div
          className={`shrink-0 rounded-[12px] bg-[#111915] border border-[#26332C] px-3.5 py-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px] text-[#D1FAE5] ${
            fullscreen ? 'max-h-[180px] overflow-y-auto dark-scrollbar' : ''
          }`}
        >
          {config.mapDescription && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#4ADE80]">
                Описание карты и мира
              </div>
              <p className="text-[#CBD5E1] leading-relaxed">{config.mapDescription}</p>
            </div>
          )}
          {config.uiDescription && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#38BDF8]">
                Интерфейс и индикаторы HUD
              </div>
              <p className="text-[#CBD5E1] leading-relaxed">{config.uiDescription}</p>
            </div>
          )}
        </div>
      )}

      {/* Редактор кода скрипта от ГигаЧата */}
      {showCodeEditor && (
        <div
          className={`shrink-0 rounded-[12px] bg-[#101512] border border-[#2A3730] p-3 space-y-2 text-white ${
            fullscreen ? 'max-h-[220px] overflow-y-auto dark-scrollbar' : ''
          }`}
        >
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
