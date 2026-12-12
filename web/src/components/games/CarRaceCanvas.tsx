import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw, Trophy, Zap } from 'lucide-react';
import type { AchievementDef } from '../../types/game';
import type { SharedMeme } from '../../data/memes';
import { soundFx } from '../../utils/soundFx';

export interface CarBuildSpecs {
  bodyColor: string;
  boostTone: string;
  bodyVariant: 'aero' | 'sprint' | 'rocket';
  winterTires: boolean;
  turboBattery: boolean;
  decalTag: string;
  decalLabel: string;
  decalMeme?: SharedMeme | null;
  maxSpeedKmh: number;
  accelPower: number;
  handlingPower: number;
  armorMax: number;
}

interface CarRaceCanvasProps {
  specs: CarBuildSpecs;
  stage: number;
  achievements?: AchievementDef[];
  onUnlockAchievement?: (ach: AchievementDef) => void;
  onFinishRace: (result: {
    place: number;
    coinsEarned: number;
    overtakes: number;
    topSpeedReached: number;
  }) => void;
  onNextStage: () => void;
  onBackToGarage: () => void;
}

interface RoadObj {
  id: number;
  kind: 'rival' | 'cone' | 'coin' | 'bolt' | 'boost';
  lane: number; // 0, 1, 2
  x: number;
  y: number;
  w: number;
  h: number;
  speedRel: number;
  color?: string;
  passed?: boolean;
}

const W = 760;
const H = 400;
const ROAD_X = 130;
const ROAD_W = 500;
const LANE_W = ROAD_W / 3;
const RIVAL_COLORS = ['#2563EB', '#EA580C', '#DC2626', '#7C3AED', '#0D9488', '#D97706'];

export const CarRaceCanvas: React.FC<CarRaceCanvasProps> = ({
  specs,
  stage,
  achievements = [],
  onUnlockAchievement,
  onFinishRace,
  onNextStage,
  onBackToGarage,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef({ left: false, right: false, nitro: false, targetLane: -1 });
  const onUnlockRef = useRef(onUnlockAchievement);
  onUnlockRef.current = onUnlockAchievement;
  const achRef = useRef(achievements);
  achRef.current = achievements;
  const unlockedRef = useRef(new Set<string>());
  const [hud, setHud] = useState({
    speedKmh: 90,
    dist: 0,
    targetDist: 1100 + (stage - 1) * 350,
    nitro: 100,
    armor: specs.armorMax,
    place: 8,
    coins: 0,
    overtakes: 0,
  });
  const [finishResult, setFinishResult] = useState<{
    place: number;
    coinsEarned: number;
    overtakes: number;
    topSpeedReached: number;
  } | null>(null);
  const [raceNotice, setRaceNotice] = useState<{ title: string; detail: string } | null>(null);
  const [raceRunId, setRaceRunId] = useState(0);

  const stageTheme =
    stage % 3 === 1
      ? { title: 'Ночной автобан', grassA: '#132A1A', grassB: '#102315', curbA: '#EF4444', curbB: '#F8FAFC' }
      : stage % 3 === 2
        ? { title: 'Осенний серпантин', grassA: '#2D2614', grassB: '#231D0F', curbA: '#F59E0B', curbB: '#1E293B' }
        : { title: 'Кибер-Гран-при Сбер', grassA: '#0E2427', grassB: '#0B1C1E', curbA: '#21A038', curbB: '#E2E8F0' };

  useEffect(() => {
    setFinishResult(null);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const triggerRaceAch = (idx: number, fallback: AchievementDef) => {
      const ach = achRef.current[idx] ?? fallback;
      if (unlockedRef.current.has(ach.id)) return;
      unlockedRef.current.add(ach.id);
      setRaceNotice({ title: `Достижение: ${ach.title}`, detail: `+${ach.rewardCoins ?? 15} 🪙` });
      window.setTimeout(() => {
        setRaceNotice((cur) => (cur?.title.includes(ach.title) ? null : cur));
      }, 2500);
      onUnlockRef.current?.(ach);
    };

    const targetDist = 1100 + (stage - 1) * 350;
    let carX = ROAD_X + ROAD_W / 2;
    let carVx = 0;
    let carTilt = 0;
    let speed = 135;
    let topSpeedReached = 135;
    let dist = 0;
    let nitro = 100;
    let armor = specs.armorMax;
    let invulnTimer = 0;
    let boostPadTimer = 0;
    let coins = 0;
    let overtakes = 0;
    let roadOffset = 0;
    let spawnTimer = 0.5;
    let nextId = 1;
    let ended = false;

    const objs: RoadObj[] = [];
    const particles: Array<{ x: number; y: number; vx: number; vy: number; color: string; r: number; life: number }> = [];

    const popNotice = (title: string, detail: string) => {
      setRaceNotice({ title, detail });
      window.setTimeout(() => {
        setRaceNotice((cur) => (cur?.detail === detail ? null : cur));
      }, 1750);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') inputRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') inputRef.current.right = true;
      if (e.key === ' ' || e.key === 'Shift') {
        e.preventDefault();
        inputRef.current.nitro = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') inputRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') inputRef.current.right = false;
      if (e.key === ' ' || e.key === 'Shift') inputRef.current.nitro = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let lastTs = performance.now();
    let hudTimer = 0;
    let rafId = 0;

    const drawTopCar = (
      x: number,
      y: number,
      w: number,
      h: number,
      bodyCol: string,
      accentCol: string,
      tilt: number,
      isPlayer: boolean,
      nitroOn: boolean,
      tagText?: string
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);

      // Контактная тень
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 4, -h / 2 + 5, w, h, 10);
      ctx.fill();

      // Лучи фар вперёд
      const beam = ctx.createLinearGradient(0, -h / 2, 0, -h / 2 - (isPlayer ? 90 : 48));
      beam.addColorStop(0, isPlayer ? 'rgba(254, 249, 195, 0.36)' : 'rgba(254, 240, 138, 0.16)');
      beam.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-w * 0.38, -h / 2 + 2);
      ctx.lineTo(-w * 0.65, -h / 2 - (isPlayer ? 88 : 44));
      ctx.lineTo(w * 0.65, -h / 2 - (isPlayer ? 88 : 44));
      ctx.lineTo(w * 0.38, -h / 2 + 2);
      ctx.closePath();
      ctx.fill();

      // Выхлоп нитро сзади
      if (nitroOn) {
        const fl = 18 + Math.random() * 14;
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.moveTo(-w * 0.25, h / 2 - 2);
        ctx.lineTo(-w * 0.15, h / 2 + fl);
        ctx.lineTo(-w * 0.05, h / 2 - 2);
        ctx.moveTo(w * 0.05, h / 2 - 2);
        ctx.lineTo(w * 0.15, h / 2 + fl);
        ctx.lineTo(w * 0.25, h / 2 - 2);
        ctx.fill();
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.arc(-w * 0.15, h / 2 + 4, 4, 0, Math.PI * 2);
        ctx.arc(w * 0.15, h / 2 + 4, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Колёса по углам
      ctx.fillStyle = '#0F172A';
      [
        [-w / 2 - 2, -h * 0.32],
        [w / 2 - 4, -h * 0.32],
        [-w / 2 - 2, h * 0.14],
        [w / 2 - 4, h * 0.14],
      ].forEach(([wx, wy]) => {
        ctx.fillRect(wx, wy, 6, 15);
      });

      // Скульптурный кузов сверху
      const bodyG = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      bodyG.addColorStop(0, bodyCol);
      bodyG.addColorStop(0.35, bodyCol);
      bodyG.addColorStop(0.5, '#FFFFFF');
      bodyG.addColorStop(0.65, bodyCol);
      bodyG.addColorStop(1, '#0B0F17');

      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, [14, 14, 9, 9]);
      ctx.fill();

      // Лёгкий металлический отблеск
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = bodyG;
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, [12, 12, 8, 8]);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Гоночная полоса по центру
      ctx.fillStyle = accentCol;
      ctx.fillRect(-3.5, -h / 2 + 2, 7, h - 8);

      // Лобовое и заднее стекло
      ctx.fillStyle = '#0EA5E9';
      ctx.beginPath();
      ctx.roundRect(-w * 0.34, -h * 0.24, w * 0.68, h * 0.22, 5);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(-w * 0.3, h * 0.08, w * 0.6, h * 0.14, 4);
      ctx.fill();

      // Крыша / номер
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.roundRect(-w * 0.28, -h * 0.04, w * 0.56, h * 0.14, 4);
      ctx.fill();
      if (tagText) {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tagText.slice(0, 6), 0, h * 0.05);
      }

      // Спойлер для Спорт/Ракета болида
      if (!isPlayer || specs.bodyVariant !== 'aero') {
        ctx.fillStyle = '#0B0F17';
        ctx.fillRect(-w * 0.46, h / 2 - 7, w * 0.92, 5);
      }

      // Передние фары и задние стоп-сигналы
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(-w * 0.36, -h / 2 + 1, 8, 4);
      ctx.fillRect(w * 0.36 - 8, -h / 2 + 1, 8, 4);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-w * 0.36, h / 2 - 4, 9, 3.5);
      ctx.fillRect(w * 0.36 - 9, h / 2 - 4, 9, 3.5);

      ctx.restore();
    };

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      if (!ended) {
        const useNitro = inputRef.current.nitro && nitro > 2;
        if (useNitro) {
          nitro = Math.max(0, nitro - 34 * dt);
        } else {
          nitro = Math.min(100, nitro + (specs.turboBattery ? 13 : 8) * dt);
        }
        if (boostPadTimer > 0) boostPadTimer = Math.max(0, boostPadTimer - dt);
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);

        const targetTop =
          specs.maxSpeedKmh * (useNitro ? 1.32 : 1) * (boostPadTimer > 0 ? 1.25 : 1);
        const accel = (specs.accelPower * 42 + 65) * (useNitro ? 1.7 : 1);
        if (speed < targetTop) {
          speed = Math.min(targetTop, speed + accel * dt);
        } else {
          speed = Math.max(targetTop, speed - 75 * dt);
        }
        topSpeedReached = Math.max(topSpeedReached, Math.round(speed));

        // Руление
        let steer = 0;
        if (inputRef.current.left) steer -= 1;
        if (inputRef.current.right) steer += 1;
        if (steer === 0 && inputRef.current.targetLane >= 0) {
          const aimX = ROAD_X + LANE_W * (inputRef.current.targetLane + 0.5);
          if (Math.abs(aimX - carX) > 6) {
            steer = aimX > carX ? 1 : -1;
          } else {
            inputRef.current.targetLane = -1;
          }
        }

        const steerMax = 240 + specs.handlingPower * 34;
        carVx += (steer * steerMax - carVx) * Math.min(1, dt * 11);
        carX += carVx * dt;
        const minX = ROAD_X + 26;
        const maxX = ROAD_X + ROAD_W - 26;
        if (carX < minX) {
          carX = minX;
          carVx = 0;
        }
        if (carX > maxX) {
          carX = maxX;
          carVx = 0;
        }
        carTilt = (carVx / steerMax) * 0.14;

        const worldPxPerSec = speed * 3.1;
        roadOffset = (roadOffset + worldPxPerSec * dt) % 80;
        dist += (speed / 3.6) * dt * 1.45;

        // Искры при нитро
        if (useNitro || boostPadTimer > 0) {
          particles.push({
            x: carX + (Math.random() - 0.5) * 14,
            y: H - 34,
            vx: (Math.random() - 0.5) * 35,
            vy: 140 + Math.random() * 90,
            color: Math.random() < 0.5 ? '#FACC15' : '#38BDF8',
            r: 2.5 + Math.random() * 2,
            life: 0.35,
          });
        }

        // Спавн соперников, монет, конусов и ускорителей
        spawnTimer -= dt;
        if (spawnTimer <= 0 && dist < targetDist - 60) {
          const lane = Math.floor(Math.random() * 3);
          const laneX = ROAD_X + LANE_W * (lane + 0.5) + (Math.random() - 0.5) * 18;
          const r = Math.random();
          if (r < 0.36) {
            objs.push({
              id: nextId++,
              kind: 'rival',
              lane,
              x: laneX,
              y: -70,
              w: 40,
              h: 68,
              speedRel: 120 + stage * 18 + Math.random() * 45,
              color: RIVAL_COLORS[Math.floor(Math.random() * RIVAL_COLORS.length)],
            });
          } else if (r < 0.56) {
            objs.push({
              id: nextId++,
              kind: 'cone',
              lane,
              x: laneX,
              y: -30,
              w: 28,
              h: 28,
              speedRel: 0,
            });
          } else if (r < 0.78) {
            objs.push({
              id: nextId++,
              kind: 'coin',
              lane,
              x: laneX,
              y: -30,
              w: 24,
              h: 24,
              speedRel: 0,
            });
          } else if (r < 0.90) {
            objs.push({
              id: nextId++,
              kind: 'bolt',
              lane,
              x: laneX,
              y: -30,
              w: 26,
              h: 26,
              speedRel: 0,
            });
          } else {
            objs.push({
              id: nextId++,
              kind: 'boost',
              lane,
              x: ROAD_X + LANE_W * (lane + 0.5),
              y: -45,
              w: 44,
              h: 52,
              speedRel: 0,
            });
          }
          spawnTimer = Math.max(0.32, 0.76 - stage * 0.06 - (speed / 450) * 0.16);
        }

        // Обновление объектов и коллизии
        const playerY = H - 72;
        const pW = 42;
        const pH = 72;
        for (const o of objs) {
          o.y += (worldPxPerSec - o.speedRel) * dt;
          if (o.kind === 'rival' && !o.passed && o.y > playerY + 35) {
            o.passed = true;
            overtakes += 1;
            coins += 5;
            soundFx.click();
            if (overtakes === 1) {
              triggerRaceAch(0, {
                id: 'race_fast_start',
                title: 'Чистый старт',
                description: 'Первый уверенный обгон на трассе',
                rewardCoins: 10,
              });
            } else if (overtakes === 3) {
              triggerRaceAch(1, {
                id: 'race_no_crash',
                title: 'Уверенный пилот',
                description: 'Тройка соперников осталась позади',
                rewardCoins: 15,
              });
            } else if (overtakes % 2 === 1) {
              popNotice(`Обгон #${overtakes}`, '+5 монет');
            }
          }
        }

        const alive: RoadObj[] = [];
        for (const o of objs) {
          const hitX = Math.abs(o.x - carX) < (o.w + pW) * 0.42;
          const hitY = Math.abs(o.y - playerY) < (o.h + pH) * 0.42;
          if (hitX && hitY) {
            if (o.kind === 'coin') {
              coins += 8;
              soundFx.pickup();
              continue;
            }
            if (o.kind === 'bolt') {
              nitro = Math.min(100, nitro + 36);
              soundFx.pickup();
              continue;
            }
            if (o.kind === 'boost') {
              boostPadTimer = 1.6;
              soundFx.pickup();
              popNotice('Турбо-стрелка', 'Максимальная скорость!');
              alive.push(o);
              o.y += 100; // avoid double trigger
              continue;
            }
            if ((o.kind === 'cone' || o.kind === 'rival') && invulnTimer <= 0) {
              soundFx.hit();
              invulnTimer = 1.1;
              armor = Math.max(0, armor - 1);
              speed = Math.max(95, speed * 0.62);
              for (let k = 0; k < 10; k++) {
                particles.push({
                  x: carX,
                  y: playerY - 12,
                  vx: (Math.random() - 0.5) * 180,
                  vy: (Math.random() - 0.5) * 160,
                  color: '#EF4444',
                  r: 3,
                  life: 0.45,
                });
              }
              if (armor <= 0) {
                armor = specs.armorMax;
                popNotice('Пит-стоп', 'Броня болида восстановлена');
              }
              if (o.kind === 'cone') continue;
            }
          }
          if (o.y < H + 90 && o.y > -160) alive.push(o);
        }
        objs.length = 0;
        objs.push(...alive);

        if (dist >= targetDist) {
          dist = targetDist;
          ended = true;
          const place = Math.max(1, 8 - overtakes);
          const placeBonus = place === 1 ? 90 : place === 2 ? 60 : place === 3 ? 40 : 20;
          const coinsEarned = coins + placeBonus;
          soundFx.win();
          if (place <= 3) {
            triggerRaceAch(2, {
              id: 'race_podium',
              title: 'Подиум трассы',
              description: `Финиш на ${place}-м месте`,
              rewardCoins: 25,
            });
          }
          const res = { place, coinsEarned, overtakes, topSpeedReached };
          setFinishResult(res);
          onFinishRace(res);
        }
      }

      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        if (particles[i].life <= 0) particles.splice(i, 1);
      }

      // ---------------- ОТРИСОВКА ТРАССЫ ----------------
      ctx.fillStyle = stageTheme.grassA;
      ctx.fillRect(0, 0, W, H);

      // Чередующиеся газоны и билборды с мемами на обочине
      for (let y = -80 + roadOffset; y < H + 80; y += 80) {
        ctx.fillStyle = stageTheme.grassB;
        ctx.fillRect(0, y, ROAD_X - 10, 40);
        ctx.fillRect(ROAD_X + ROAD_W + 10, y, W - (ROAD_X + ROAD_W + 10), 40);
      }

      // Придорожные указатели и спонсорские щиты трассы
      for (let y = -80 + roadOffset * 2; y < H + 100; y += 220) {
        const banners = ['SBER GP', 'TURBO LAB', 'DRIFT CUP', 'PRO TRACK'];
        const label = banners[Math.abs(Math.floor(y / 220)) % banners.length];
        ctx.fillStyle = '#141A16';
        ctx.fillRect(16, y, 92, 34);
        ctx.strokeStyle = '#21A038';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(16, y, 92, 34);
        ctx.fillStyle = '#4ADE80';
        ctx.font = 'bold 10px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, 62, y + 21);
      }

      // Поребрики трассы (красно-белые / зелёно-белые)
      for (let y = -80 + roadOffset; y < H + 80; y += 40) {
        ctx.fillStyle = Math.floor(y / 40) % 2 === 0 ? stageTheme.curbA : stageTheme.curbB;
        ctx.fillRect(ROAD_X - 10, y, 10, 40);
        ctx.fillRect(ROAD_X + ROAD_W, y, 10, 40);
      }

      // Асфальтовое полотно
      const asph = ctx.createLinearGradient(ROAD_X, 0, ROAD_X + ROAD_W, 0);
      asph.addColorStop(0, '#1B212C');
      asph.addColorStop(0.5, '#252D3A');
      asph.addColorStop(1, '#1B212C');
      ctx.fillStyle = asph;
      ctx.fillRect(ROAD_X, 0, ROAD_W, H);

      // Прерывистая разметка 3 полос
      ctx.fillStyle = 'rgba(248, 250, 252, 0.45)';
      for (let laneSep = 1; laneSep <= 2; laneSep++) {
        const lx = ROAD_X + LANE_W * laneSep - 2;
        for (let y = -80 + roadOffset; y < H + 80; y += 80) {
          ctx.fillRect(lx, y, 4, 42);
        }
      }

      // Финишная клетчатая арка при приближении к финишу
      if (targetDist - dist < 120) {
        const finishY = Math.round(H - 72 - ((targetDist - dist) / 120) * (H - 40));
        for (let cx = 0; cx < ROAD_W; cx += 20) {
          ctx.fillStyle = (cx / 20) % 2 === 0 ? '#FFFFFF' : '#141413';
          ctx.fillRect(ROAD_X + cx, finishY, 20, 12);
          ctx.fillStyle = (cx / 20) % 2 === 1 ? '#FFFFFF' : '#141413';
          ctx.fillRect(ROAD_X + cx, finishY + 12, 20, 12);
        }
      }

      // Ускорители, монеты, конусы и соперники
      for (const o of objs) {
        if (o.kind === 'boost') {
          ctx.fillStyle = 'rgba(33, 160, 56, 0.85)';
          ctx.beginPath();
          ctx.roundRect(o.x - 22, o.y - 24, 44, 48, 6);
          ctx.fill();
          ctx.fillStyle = '#BBF7D0';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('▲▲', o.x, o.y + 7);
        } else if (o.kind === 'coin') {
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(o.x, o.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#854D0E';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('₽', o.x, o.y + 4);
        } else if (o.kind === 'bolt') {
          ctx.fillStyle = '#0284C7';
          ctx.beginPath();
          ctx.arc(o.x, o.y, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⚡', o.x, o.y + 5);
        } else if (o.kind === 'cone') {
          ctx.fillStyle = '#F97316';
          ctx.beginPath();
          ctx.moveTo(o.x, o.y - 14);
          ctx.lineTo(o.x + 13, o.y + 12);
          ctx.lineTo(o.x - 13, o.y + 12);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(o.x - 7, o.y - 2, 14, 4);
        } else if (o.kind === 'rival') {
          drawTopCar(o.x, o.y, o.w, o.h, o.color || '#2563EB', '#E2E8F0', 0, false, false);
        }
      }

      // Частицы нитро / искры
      for (const p of particles) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life * 2);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Болид игрока
      if (invulnTimer <= 0 || Math.floor(invulnTimer * 16) % 2 === 0) {
        drawTopCar(
          carX,
          H - 72,
          44,
          74,
          specs.bodyColor,
          specs.boostTone,
          carTilt,
          true,
          (inputRef.current.nitro && nitro > 2) || boostPadTimer > 0,
          specs.decalTag || 'SBER'
        );
      }

      // Спидлайны по краям при высокой скорости
      if (speed > specs.maxSpeedKmh * 0.92) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        for (let s = 0; s < 6; s++) {
          const sx = s < 3 ? ROAD_X + 12 + s * 14 : ROAD_X + ROAD_W - 12 - (s - 3) * 14;
          const sy = ((ts * 0.9 + s * 95) % (H + 60)) - 30;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + 32);
          ctx.stroke();
        }
      }

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        setHud({
          speedKmh: Math.round(speed),
          dist: Math.floor(dist),
          targetDist,
          nitro: Math.round(nitro),
          armor,
          place: Math.max(1, 8 - overtakes),
          coins,
          overtakes,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [specs, stage, raceRunId, onFinishRace]);

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    if (relX < ROAD_X + LANE_W) inputRef.current.targetLane = 0;
    else if (relX < ROAD_X + LANE_W * 2) inputRef.current.targetLane = 1;
    else inputRef.current.targetLane = 2;
  };

  return (
    <div className="relative w-full h-full min-h-[500px] flex flex-col justify-between p-4 rounded-[14px] bg-[#10141B] border border-[#2C3645] text-[#F4F4F2] select-none">
      {/* Верхний HUD гонки */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#252E3B] text-[12px] font-mono-num">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="px-2.5 py-0.5 rounded-full bg-[#21A038] text-white font-bold">
            Этап {stage} · {stageTheme.title}
          </span>
          <span className="px-2 py-0.5 rounded-[6px] bg-[#1E293B] text-[#FACC15] font-bold">
            Место: {hud.place} / 8
          </span>
          <span>
            Дистанция: {hud.dist}/{hud.targetDist} м
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[#38BDF8] font-bold">{hud.speedKmh} км/ч</span>
          <span className="text-[#FACC15]">Нитро: {hud.nitro}%</span>
          <span className="text-[#4ADE80]">Броня: {'●'.repeat(hud.armor)}</span>
          <span className="text-[#FDE047]">+{hud.coins} 🪙</span>
        </div>
      </div>

      {/* Игровой Canvas трассы */}
      <div className="relative my-2.5 flex-1 flex items-center justify-center rounded-[12px] overflow-hidden bg-[#0A0E14] border border-[#2D3848]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handleTrackPointerDown}
          className="w-full max-w-[820px] aspect-[19/10] cursor-pointer touch-none"
        />

        {/* Уведомление трассы / достижение */}
        {raceNotice && !finishResult && (
          <div className="pointer-events-none absolute top-3 right-3 z-10 flex items-center gap-2 rounded-[10px] bg-[#141A16]/95 border border-[#21A038] px-3 py-2 shadow-xl">
            <span className="w-7 h-7 rounded-[6px] bg-[#21A038] text-white text-[13px] font-bold flex items-center justify-center shrink-0">
              ★
            </span>
            <div className="leading-tight">
              <div className="text-[11px] font-bold text-[#4ADE80]">{raceNotice.title}</div>
              <div className="text-[10.5px] text-[#E2E8F0] font-mono-num">{raceNotice.detail}</div>
            </div>
          </div>
        )}

        {/* Финишный подиум */}
        {finishResult && (
          <div className="absolute inset-0 bg-[#0B0F17]/92 flex flex-col items-center justify-center gap-3 p-5 text-center z-20">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#21A038]/20 border border-[#4ADE80]/50 text-[#4ADE80] text-[12px] font-bold font-mono-num">
              <Trophy className="w-4 h-4" />
              <span>ФИНИШ · {finishResult.place} МЕСТО ИЗ 8</span>
            </div>
            <div className="text-[22px] font-extrabold text-white">
              Призовые: +{finishResult.coinsEarned} монет в гараж!
            </div>
            <p className="text-[13px] text-[#CBD5E1] font-mono-num">
              Обгонов: {finishResult.overtakes} · Пик скорости: {finishResult.topSpeedReached} км/ч
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
              <button
                type="button"
                onClick={onNextStage}
                className="px-4 py-2 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-semibold cursor-pointer"
              >
                Трасса {stage + 1} →
              </button>
              <button
                type="button"
                onClick={() => setRaceRunId((r) => r + 1)}
                className="px-4 py-2 rounded-full bg-[#1E293B] hover:bg-[#334155] text-white text-[13px] font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Реванш
              </button>
              <button
                type="button"
                onClick={onBackToGarage}
                className="px-4 py-2 rounded-full bg-[#262623] border border-[#40403C] text-[#E2E8F0] text-[13px] cursor-pointer"
              >
                В гараж (тюнинг)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Нижнее управление гонкой (клавиатура + тач) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToGarage}
          className="px-3.5 h-10 rounded-full bg-[#1F2937] hover:bg-[#374151] text-[#CBD5E1] text-[12px] font-medium cursor-pointer"
        >
          ← В гараж
        </button>
        <span className="hidden md:inline text-[11.5px] text-[#94A3B8]">
          ← / → (или A / D) руль · ↑ / ↓ газ-тормоз · Space / Shift нитро · клик мышью по полосе
        </span>
        <div className="md:hidden flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => (inputRef.current.left = true)}
            onPointerUp={() => (inputRef.current.left = false)}
            onPointerLeave={() => (inputRef.current.left = false)}
            className="h-10 px-4 rounded-full bg-[#1F252E] border border-[#384454] active:bg-[#21A038] text-white flex items-center gap-1 cursor-pointer touch-none"
          >
            <ArrowLeft className="w-4 h-4" /> Влево
          </button>
          <button
            type="button"
            onPointerDown={() => (inputRef.current.nitro = true)}
            onPointerUp={() => (inputRef.current.nitro = false)}
            onPointerLeave={() => (inputRef.current.nitro = false)}
            className="h-10 px-4 rounded-full bg-[#F59E0B] active:brightness-110 text-[#141413] font-bold text-[12.5px] flex items-center gap-1 cursor-pointer touch-none"
          >
            <Zap className="w-4 h-4" /> Нитро
          </button>
          <button
            type="button"
            onPointerDown={() => (inputRef.current.right = true)}
            onPointerUp={() => (inputRef.current.right = false)}
            onPointerLeave={() => (inputRef.current.right = false)}
            className="h-10 px-4 rounded-full bg-[#1F252E] border border-[#384454] active:bg-[#21A038] text-white flex items-center gap-1 cursor-pointer touch-none"
          >
            Вправо <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
