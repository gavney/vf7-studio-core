import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
import type { AchievementDef, HeroSkin, RunnerConfig } from '../types/game';
import { soundFx } from '../utils/soundFx';

interface PhaserRunnerCanvasProps {
  runner: RunnerConfig;
  activeSkin: HeroSkin;
  gameKey: string;
  achievements?: AchievementDef[];
  onUnlockAchievement?: (ach: AchievementDef) => void;
  onWin?: () => void;
}

type ObstacleKind = 'battery' | 'shield' | 'low' | 'high' | 'train';

interface RunnerEntity {
  id: number;
  kind: ObstacleKind;
  lane: number; // -1, 0, 1
  z: number; // 1.0 (horizon) -> 0.0 (player) -> -0.18 (behind camera)
  heightWorld: number;
  phase: number;
  obj: Phaser.GameObjects.GameObject;
  hitResolved?: boolean;
}

const WIDTH = 640;
const HEIGHT = 360;
const CENTER_X = WIDTH / 2;
const HORIZON_Y = 104;
const PLAYER_Y = 322;
const K_FAR = 0.22 / (1 + 0.22);

function project3D(laneF: number, z: number, heightWorld = 0) {
  const safeZ = Math.max(-0.14, z);
  const k = 0.22 / (safeZ + 0.22);
  const t = (k - K_FAR) / (1 - K_FAR);
  const scale = Math.max(0.12, 0.18 + 0.82 * t);
  const x = CENTER_X + laneF * 124 * scale;
  const y = HORIZON_Y + t * (PLAYER_Y - HORIZON_Y) - heightWorld * scale;
  return { x, y, scale, t };
}

function parseHex(hex: string, fallback = 0x21a038): number {
  const cleaned = hex.replace('#', '').trim();
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const PhaserRunnerCanvas: React.FC<PhaserRunnerCanvasProps> = ({
  runner,
  activeSkin,
  gameKey,
  achievements = [],
  onUnlockAchievement,
  onWin,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const actionQueueRef = useRef<Array<'left' | 'right' | 'jump' | 'roll'>>([]);
  const endlessRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const onUnlockRef = useRef(onUnlockAchievement);
  onUnlockRef.current = onUnlockAchievement;
  const achRef = useRef(achievements);
  achRef.current = achievements;
  const unlockedLocalRef = useRef(new Set<string>());
  const [achNotice, setAchNotice] = useState<AchievementDef | null>(null);

  const fireRunnerAch = (idxOrId: number | string, fallback: AchievementDef) => {
    const list = achRef.current;
    const picked =
      typeof idxOrId === 'number'
        ? list[idxOrId]
        : list.find((a) => a.id === idxOrId);
    const ach = picked ?? fallback;
    if (unlockedLocalRef.current.has(ach.id)) return;
    unlockedLocalRef.current.add(ach.id);
    setAchNotice(ach);
    window.setTimeout(() => {
      setAchNotice((cur) => (cur?.id === ach.id ? null : cur));
    }, 2800);
    onUnlockRef.current?.(ach);
  };

  const [dist, setDist] = useState(0);
  const [batteries, setBatteries] = useState(0);
  const [hp, setHp] = useState(3);
  const [shieldActive, setShieldActive] = useState(false);
  const [streak, setStreak] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [endlessMode, setEndlessMode] = useState(false);
  const [bestRecord, setBestRecord] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`runner-best-${gameKey}`);
      return saved ? Number(saved) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [resetTick, setResetTick] = useState(0);

  const pushAction = (act: 'left' | 'right' | 'jump' | 'roll') => {
    actionQueueRef.current.push(act);
  };

  useEffect(() => {
    endlessRef.current = false;
    actionQueueRef.current = [];
    setDist(0);
    setBatteries(0);
    setHp(3);
    setShieldActive(false);
    setStreak(0);
    setStatus('playing');
    setEndlessMode(false);
  }, [gameKey, resetTick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const skinColor = parseHex(activeSkin.swatch, 0x21a038);
    let targetLane = 0; // -1, 0, 1
    let smoothLane = 0;
    let jumpY = 0;
    let jumpVy = 0;
    let rollTimer = 0;
    let invulnTimer = 0;
    let shieldTimer = 0;
    let distance = 0;
    let batteryCount = 0;
    let lives = 3;
    let combo = 0;
    let scrollPhase = 0;
    let spawnCooldown = 0.4;
    let nextEntityId = 1;
    let halted = false;
    let winAwarded = false;

    const entities: RunnerEntity[] = [];

    let skyGfx: Phaser.GameObjects.Graphics;
    let trackGfx: Phaser.GameObjects.Graphics;
    let archGfx: Phaser.GameObjects.Graphics;
    let shadowGfx: Phaser.GameObjects.Graphics;
    let heroContainer: Phaser.GameObjects.Container;
    let heroSprite: Phaser.GameObjects.Image;
    let heroJetGlow: Phaser.GameObjects.Ellipse;
    let shieldRing: Phaser.GameObjects.Arc;
    let speedLinesGfx: Phaser.GameObjects.Graphics;

    const createObstacleGraphic = (scene: Phaser.Scene, kind: 'low' | 'high' | 'train') => {
      const g = scene.add.graphics();
      if (kind === 'low') {
        // Низкий барьер на рельсах — перепрыгивается (W / ↑ / Space)
        g.fillStyle(0x1f2937, 1);
        g.fillRoundedRect(-50, -34, 100, 34, 5);
        g.fillStyle(0xf59e0b, 1);
        for (let sx = -44; sx < 44; sx += 20) {
          g.fillRect(sx, -31, 10, 14);
        }
        g.fillStyle(0xef4444, 1);
        g.fillRect(-46, -12, 92, 6);
        g.lineStyle(2, 0xfef3c7, 0.8);
        g.strokeRoundedRect(-50, -34, 100, 34, 5);
        // Стрелка вверх
        g.fillStyle(0xffffff, 0.9);
        g.fillTriangle(0, -44, -8, -36, 8, -36);
      } else if (kind === 'high') {
        // Верхняя лазерная балка — проезд подкатом снизу (S / ↓)
        g.fillStyle(0x334155, 1);
        g.fillRect(-52, -108, 10, 108);
        g.fillRect(42, -108, 10, 108);
        // Верхний щит-перекладина
        g.fillStyle(0x991b1b, 1);
        g.fillRoundedRect(-56, -112, 112, 54, 6);
        g.fillStyle(0xef4444, 0.95);
        g.fillRect(-48, -96, 96, 12);
        g.fillStyle(0xfef08a, 0.9);
        for (let sx = -46; sx < 46; sx += 18) {
          g.fillRect(sx, -76, 9, 10);
        }
        g.lineStyle(2, 0xfca5a5, 0.9);
        g.strokeRoundedRect(-56, -112, 112, 54, 6);
      } else {
        // Встречный вагон монорельса — нужно сменить полосу (← / →)
        g.fillStyle(0x0f172a, 0.45);
        g.fillEllipse(0, 4, 108, 16);
        // Крыша в 3D-перспективе
        g.fillStyle(0x475569, 1);
        g.fillPoints(
          [
            new Phaser.Math.Vector2(-46, -94),
            new Phaser.Math.Vector2(46, -94),
            new Phaser.Math.Vector2(34, -120),
            new Phaser.Math.Vector2(-34, -120),
          ],
          true
        );
        // Передняя стенка вагона
        g.fillStyle(0x1e293b, 1);
        g.fillRoundedRect(-48, -96, 96, 94, 8);
        // Акцентная полоса Сбер/метро
        g.fillStyle(0x16a34a, 1);
        g.fillRect(-48, -32, 96, 16);
        // Лобовое стекло
        g.fillStyle(0x38bdf8, 0.85);
        g.fillRoundedRect(-38, -86, 76, 36, 5);
        g.fillStyle(0xe0f2fe, 0.35);
        g.fillRect(-32, -82, 26, 28);
        // Фары
        g.fillStyle(0xfef08a, 1);
        g.fillCircle(-30, -10, 7);
        g.fillCircle(30, -10, 7);
        g.lineStyle(2, 0x94a3b8, 0.7);
        g.strokeRoundedRect(-48, -96, 96, 94, 8);
      }
      return g;
    };

    const spawnPattern = (scene: Phaser.Scene) => {
      const speedNorm = Math.min(2.3, 1 + distance / 180);
      const laneOptions = [-1, 0, 1];

      // Выбираем шаблон в стиле Subway Surfers: всегда минимум 1 свободная полоса
      const patternRoll = Math.random();
      if (patternRoll < 0.34) {
        // Вагон на 1-2 полосах + дорожка батарей на свободной
        const safeLane = laneOptions[Math.floor(Math.random() * 3)];
        for (const l of laneOptions) {
          if (l !== safeLane && Math.random() < 0.78) {
            const g = createObstacleGraphic(scene, 'train');
            entities.push({
              id: nextEntityId++,
              kind: 'train',
              lane: l,
              z: 1.0,
              heightWorld: 0,
              phase: 0,
              obj: g,
            });
          }
        }
        for (let i = 0; i < 4; i += 1) {
          const sp = scene.add.image(0, 0, 'rn-hd-bolt').setDisplaySize(32, 32);
          entities.push({
            id: nextEntityId++,
            kind: 'battery',
            lane: safeLane,
            z: 0.96 + i * 0.085,
            heightWorld: 24,
            phase: i * 0.6,
            obj: sp,
          });
        }
        spawnCooldown = Math.max(0.75, 1.35 / speedNorm);
      } else if (patternRoll < 0.68) {
        // Низкий барьер с дугой батарей сверху (награда за прыжок) + верхняя балка на соседней полосе
        const jumpLane = laneOptions[Math.floor(Math.random() * 3)];
        const lowG = createObstacleGraphic(scene, 'low');
        entities.push({
          id: nextEntityId++,
          kind: 'low',
          lane: jumpLane,
          z: 1.0,
          heightWorld: 0,
          phase: 0,
          obj: lowG,
        });
        for (let i = -1; i <= 1; i += 1) {
          const arcH = i === 0 ? 64 : 42;
          const sp = scene.add.image(0, 0, 'rn-hd-bolt').setDisplaySize(30, 30);
          entities.push({
            id: nextEntityId++,
            kind: 'battery',
            lane: jumpLane,
            z: 1.0 + i * 0.06,
            heightWorld: arcH,
            phase: i * 0.5,
            obj: sp,
          });
        }
        const otherLane = laneOptions.find((l) => l !== jumpLane) ?? 0;
        if (Math.random() < 0.72) {
          const highG = createObstacleGraphic(scene, 'high');
          entities.push({
            id: nextEntityId++,
            kind: 'high',
            lane: otherLane,
            z: 1.0,
            heightWorld: 0,
            phase: 0,
            obj: highG,
          });
        }
        spawnCooldown = Math.max(0.68, 1.15 / speedNorm);
      } else {
        // Верхняя лазерная балка (подкат) + щит/батареи
        const slideLane = laneOptions[Math.floor(Math.random() * 3)];
        const highG = createObstacleGraphic(scene, 'high');
        entities.push({
          id: nextEntityId++,
          kind: 'high',
          lane: slideLane,
          z: 1.0,
          heightWorld: 0,
          phase: 0,
          obj: highG,
        });
        for (let i = 0; i < 3; i += 1) {
          const sp = scene.add.image(0, 0, 'rn-hd-bolt').setDisplaySize(30, 30);
          entities.push({
            id: nextEntityId++,
            kind: 'battery',
            lane: slideLane,
            z: 0.94 + i * 0.075,
            heightWorld: 14,
            phase: i * 0.7,
            obj: sp,
          });
        }
        if (Math.random() < 0.24 && shieldTimer <= 0) {
          const bonusLane = laneOptions.find((l) => l !== slideLane) ?? 0;
          const sh = scene.add.image(0, 0, 'rn-hd-shield').setDisplaySize(34, 34);
          entities.push({
            id: nextEntityId++,
            kind: 'shield',
            lane: bonusLane,
            z: 1.05,
            heightWorld: 26,
            phase: 0,
            obj: sh,
          });
        }
        spawnCooldown = Math.max(0.65, 1.05 / speedNorm);
      }
    };

    const drawStaticBackdrop = () => {
      skyGfx.clear();
      // Горизонт и небо над монорельсом (яркий вечерний мегаполис)
      skyGfx.fillGradientStyle(0x0f2544, 0x0f2544, 0x1f3a60, 0x1e4d45, 1);
      skyGfx.fillRect(0, 0, WIDTH, HORIZON_Y + 8);
      skyGfx.fillStyle(0x141d29, 1);
      skyGfx.fillRect(0, HORIZON_Y, WIDTH, HEIGHT - HORIZON_Y);

      // Городская трава / обочины вдоль насыпи монорельса
      skyGfx.fillGradientStyle(0x162922, 0x162922, 0x0f1a16, 0x0f1a16, 1);
      skyGfx.fillRect(0, HORIZON_Y + 4, WIDTH, HEIGHT - HORIZON_Y);

      // Силуэты небоскрёбов на горизонте
      const bldgs = [
        [20, 44, 46],
        [72, 32, 68],
        [110, 52, 52],
        [170, 38, 76],
        [220, 44, 40],
        [376, 46, 54],
        [432, 36, 74],
        [478, 54, 48],
        [542, 42, 66],
        [592, 44, 42],
      ];
      bldgs.forEach(([bx, bw, bh], idx) => {
        skyGfx.fillStyle(idx % 2 === 0 ? 0x172033 : 0x1e293b, 1);
        skyGfx.fillRect(bx, HORIZON_Y - bh, bw, bh + 4);
        skyGfx.fillStyle(0x38bdf8, 0.3);
        for (let wy = HORIZON_Y - bh + 8; wy < HORIZON_Y - 8; wy += 12) {
          skyGfx.fillRect(bx + 6, wy, 5, 6);
          skyGfx.fillRect(bx + bw - 12, wy, 5, 6);
        }
      });

      // Тёплая полоса горизонта
      skyGfx.fillStyle(0x22c55e, 0.14);
      skyGfx.fillRect(0, HORIZON_Y - 4, WIDTH, 8);
    };

    const draw3DTrack = () => {
      trackGfx.clear();
      archGfx.clear();

      const fl = project3D(-1.75, 1.0);
      const fr = project3D(1.75, 1.0);
      const nl = project3D(-1.75, -0.1);
      const nr = project3D(1.75, -0.1);

      // Насыпь под тремя путями
      trackGfx.fillStyle(0x1f2937, 1);
      trackGfx.fillPoints(
        [
          new Phaser.Math.Vector2(fl.x, fl.y),
          new Phaser.Math.Vector2(fr.x, fr.y),
          new Phaser.Math.Vector2(nr.x, nr.y),
          new Phaser.Math.Vector2(nl.x, nl.y),
        ],
        true
      );

      // Жёлтые предупредительные бордюры по краям платформы
      trackGfx.lineStyle(3, 0xeab308, 0.75);
      trackGfx.lineBetween(fl.x, fl.y, nl.x, nl.y);
      trackGfx.lineBetween(fr.x, fr.y, nr.x, nr.y);

      // Бегущие шпалы по перспективе
      const sleeperCount = 14;
      for (let i = 0; i < sleeperCount; i += 1) {
        const z = ((i / sleeperCount) - (scrollPhase % (1 / sleeperCount)) + 1) % 1;
        const pL = project3D(-1.55, z);
        const pR = project3D(1.55, z);
        trackGfx.lineStyle(Math.max(1, 5 * pL.scale), 0x334155, 0.9);
        trackGfx.lineBetween(pL.x, pL.y, pR.x, pR.y);
      }

      // Три пары рельсов (полосы -1, 0, +1)
      [-1, 0, 1].forEach((lane) => {
        const railOffset = 0.28;
        const lFar = project3D(lane - railOffset, 1.0);
        const lNear = project3D(lane - railOffset, -0.1);
        const rFar = project3D(lane + railOffset, 1.0);
        const rNear = project3D(lane + railOffset, -0.1);
        const cFar = project3D(lane, 1.0);
        const cNear = project3D(lane, -0.1);

        // Светящаяся направляющая внутри монорельса
        trackGfx.lineStyle(2, 0x22c55e, 0.25);
        trackGfx.lineBetween(cFar.x, cFar.y, cNear.x, cNear.y);

        // Стальные рельсы
        trackGfx.lineStyle(3, 0x94a3b8, 0.9);
        trackGfx.lineBetween(lFar.x, lFar.y, lNear.x, lNear.y);
        trackGfx.lineBetween(rFar.x, rFar.y, rNear.x, rNear.y);
      });

      // Пролетающие над головой опорные арки монорельса
      const archCount = 4;
      for (let i = 0; i < archCount; i += 1) {
        const z = ((i / archCount) - (scrollPhase % (1 / archCount)) + 1) % 1;
        if (z < 0.04) continue;
        const pL = project3D(-1.75, z);
        const pR = project3D(1.75, z);
        const h = 158 * pL.scale;
        const thick = Math.max(1.5, 5 * pL.scale);
        archGfx.lineStyle(thick, 0x475569, 0.45 + (1 - z) * 0.35);
        archGfx.lineBetween(pL.x, pL.y, pL.x, pL.y - h);
        archGfx.lineBetween(pR.x, pR.y, pR.x, pR.y - h);
        archGfx.lineBetween(pL.x, pL.y - h, pR.x, pR.y - h);
      }
    };

    const sceneConfig: Phaser.Types.Scenes.CreateSceneFromObjectConfig = {
      preload(this: Phaser.Scene) {
        const loadIfMissing = (k: string, url: string) => {
          if (!this.textures.exists(k)) this.load.image(k, url);
        };
        loadIfMissing('rn-hd-hero', '/assets/hd/hd-hero-adventurer.png');
        loadIfMissing('rn-hd-bolt', '/assets/hd/hd-item-bolt.png');
        loadIfMissing('rn-hd-shield', '/assets/hd/hd-item-shield.png');
      },
      create(this: Phaser.Scene) {
        skyGfx = this.add.graphics().setDepth(1);
        trackGfx = this.add.graphics().setDepth(2);
        archGfx = this.add.graphics().setDepth(4);
        speedLinesGfx = this.add.graphics().setDepth(1800);
        shadowGfx = this.add.graphics().setDepth(1480);

        drawStaticBackdrop();

        // Герой (вид со спины/четверти на рельсах)
        heroJetGlow = this.add.ellipse(0, 14, 24, 12, skinColor, 0.55);
        heroSprite = this.add.image(0, -32, 'rn-hd-hero').setDisplaySize(54, 54);
        shieldRing = this.add.circle(0, -30, 34, 0x38bdf8, 0.14);
        shieldRing.setStrokeStyle(2.5, 0x38bdf8, 0.85);
        shieldRing.setVisible(false);
        heroContainer = this.add
          .container(CENTER_X, PLAYER_Y, [heroJetGlow, heroSprite, shieldRing])
          .setDepth(1500);

        const queueKey = (act: 'left' | 'right' | 'jump' | 'roll') => {
          actionQueueRef.current.push(act);
        };
        this.input.keyboard?.on('keydown-LEFT', () => queueKey('left'));
        this.input.keyboard?.on('keydown-A', () => queueKey('left'));
        this.input.keyboard?.on('keydown-RIGHT', () => queueKey('right'));
        this.input.keyboard?.on('keydown-D', () => queueKey('right'));
        this.input.keyboard?.on('keydown-UP', () => queueKey('jump'));
        this.input.keyboard?.on('keydown-W', () => queueKey('jump'));
        this.input.keyboard?.on('keydown-SPACE', () => queueKey('jump'));
        this.input.keyboard?.on('keydown-DOWN', () => queueKey('roll'));
        this.input.keyboard?.on('keydown-S', () => queueKey('roll'));
      },
      update(this: Phaser.Scene, time: number, delta: number) {
        if (halted && endlessRef.current && winAwarded && lives > 0) {
          halted = false;
        }
        if (halted) return;
        const dt = Math.min(0.05, delta / 1000);

        // Обработка нажатий / свайпов
        while (actionQueueRef.current.length > 0) {
          const act = actionQueueRef.current.shift()!;
          if (act === 'left' && targetLane > -1) {
            targetLane -= 1;
            soundFx.click();
          } else if (act === 'right' && targetLane < 1) {
            targetLane += 1;
            soundFx.click();
          } else if (act === 'jump' && jumpY <= 1) {
            jumpVy = 460;
            rollTimer = 0;
            soundFx.jump();
          } else if (act === 'roll') {
            if (jumpY > 4) {
              // Быстрый рывок вниз прямо из прыжка (как в Subway Surfers)
              jumpVy = -580;
            }
            rollTimer = 0.62;
            soundFx.click();
          }
        }

        // Скорость мира возрастает по мере прогресса
        const baseSpeed = runner.speed >= 2 ? 0.56 : 0.44;
        const worldSpeed = baseSpeed * Math.min(2.1, 1 + distance / 240);
        scrollPhase += dt * worldSpeed * 1.6;
        distance += dt * (runner.speed >= 2 ? 17 : 13);
        const roundedDist = Math.floor(distance);
        setDist(endlessRef.current ? roundedDist : Math.min(runner.targetDistance, roundedDist));

        if (!endlessRef.current && distance >= runner.targetDistance * 0.35) {
          fireRunnerAch(0, {
            id: 'runner_streak',
            title: 'Серия сборов',
            description: 'Уверенно пройдена первая треть трассы',
            rewardCoins: 10,
          });
        }
        if (!endlessRef.current && distance >= runner.targetDistance * 0.7) {
          fireRunnerAch(1, {
            id: 'runner_shield',
            title: 'Крепкие рефлексы',
            description: 'Полоса препятствий почти позади',
            rewardCoins: 15,
          });
        }

        if (!winAwarded && !endlessRef.current && distance >= runner.targetDistance) {
          winAwarded = true;
          halted = true;
          setStatus('won');
          soundFx.win();
          fireRunnerAch(2, {
            id: 'runner_finish',
            title: 'Чемпион дистанции',
            description: 'Трасса пройдена полностью',
            rewardCoins: 25,
          });
          onWin?.();
          return;
        }

        // Физика бегуна
        smoothLane += (targetLane - smoothLane) * Math.min(1, dt * 16);
        if (jumpY > 0 || jumpVy !== 0) {
          jumpY += jumpVy * dt;
          jumpVy -= 1350 * dt;
          if (jumpY <= 0) {
            jumpY = 0;
            jumpVy = 0;
          }
        }
        if (rollTimer > 0) rollTimer = Math.max(0, rollTimer - dt);
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (shieldTimer > 0) {
          shieldTimer = Math.max(0, shieldTimer - dt);
          if (shieldTimer <= 0) setShieldActive(false);
        }

        const heroProj = project3D(smoothLane, 0, jumpY);
        const runBob = jumpY === 0 && rollTimer <= 0 ? Math.sin(time * 0.022) * 3 : 0;
        heroContainer.setPosition(heroProj.x, heroProj.y + runBob);
        heroContainer.setRotation((targetLane - smoothLane) * 0.25);
        heroContainer.setScale(1, rollTimer > 0 ? 0.55 : 1);
        heroContainer.setAlpha(invulnTimer > 0 && Math.floor(time / 80) % 2 === 0 ? 0.4 : 1);
        shieldRing.setVisible(shieldTimer > 0);
        heroJetGlow.setScale(1 + Math.sin(time * 0.03) * 0.15);

        // Тень на рельсах под героем
        shadowGfx.clear();
        const shadowScale = Math.max(0.45, 1 - jumpY / 110);
        shadowGfx.fillStyle(0x000000, 0.45 * shadowScale);
        shadowGfx.fillEllipse(heroProj.x, PLAYER_Y + 4, 46 * shadowScale, 14 * shadowScale);

        draw3DTrack();

        // Спавн препятствий и батарей
        spawnCooldown -= dt;
        if (spawnCooldown <= 0) {
          spawnPattern(this);
        }

        // Эффект скорости по краям экрана
        speedLinesGfx.clear();
        speedLinesGfx.lineStyle(1.5, 0x22c55e, 0.18);
        for (let s = 0; s < 5; s += 1) {
          const sx = s % 2 === 0 ? 18 + s * 11 : WIDTH - 18 - s * 11;
          const sy = ((time * 0.6 + s * 73) % (HEIGHT - 120)) + HORIZON_Y;
          speedLinesGfx.lineBetween(sx, sy, sx, sy + 28);
        }

        // Обновление и коллизии объектов на трассе
        for (let i = entities.length - 1; i >= 0; i -= 1) {
          const ent = entities[i];
          ent.z -= dt * worldSpeed * (ent.kind === 'train' ? 1.24 : 1.0);
          if (ent.z < -0.15) {
            ent.obj.destroy();
            entities.splice(i, 1);
            continue;
          }

          const bob =
            ent.kind === 'battery' || ent.kind === 'shield'
              ? Math.sin(time * 0.008 + ent.phase) * 5
              : 0;
          const pos = project3D(ent.lane, ent.z, ent.heightWorld + bob);
          const itemObj = ent.obj as Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
          itemObj.setPosition(pos.x, pos.y);
          itemObj.setScale(pos.scale);
          itemObj.setDepth(Math.round((1.5 - ent.z) * 1000));

          // Проверка столкновения в плоскости игрока
          if (!ent.hitResolved && ent.z <= 0.08 && ent.z >= -0.05) {
            const laneHit = Math.abs(ent.lane - smoothLane) < 0.44;
            if (!laneHit) continue;

            if (ent.kind === 'battery') {
              if (Math.abs(jumpY - (ent.heightWorld - 14)) < 58 || jumpY < 62) {
                ent.hitResolved = true;
                ent.obj.destroy();
                entities.splice(i, 1);
                combo += 1;
                const gain = combo >= 5 ? 2 : 1;
                batteryCount += gain;
                setBatteries(batteryCount);
                setStreak(combo);
                soundFx.pickup();
              }
            } else if (ent.kind === 'shield') {
              ent.hitResolved = true;
              ent.obj.destroy();
              entities.splice(i, 1);
              shieldTimer = 10;
              setShieldActive(true);
              soundFx.pickup();
            } else {
              // Препятствия: low (перепрыгнуть), high (проехать подкатом), train (объехать)
              const dodgedLow = ent.kind === 'low' && jumpY >= 25;
              const dodgedHigh = ent.kind === 'high' && rollTimer > 0.02;
              if (dodgedLow || dodgedHigh) continue;

              ent.hitResolved = true;
              if (shieldTimer > 0) {
                shieldTimer = 0;
                setShieldActive(false);
                invulnTimer = 0.85;
                this.cameras.main.shake(110, 0.01);
                soundFx.click();
              } else if (invulnTimer <= 0) {
                lives -= 1;
                setHp(lives);
                combo = 0;
                setStreak(0);
                invulnTimer = 1.1;
                this.cameras.main.shake(170, 0.018);
                soundFx.hit();
                if (lives <= 0) {
                  halted = true;
                  setStatus('lost');
                  try {
                    const prevBest = Number(localStorage.getItem(`runner-best-${gameKey}`) || '0');
                    const nextBest = Math.max(prevBest, Math.floor(distance));
                    localStorage.setItem(`runner-best-${gameKey}`, String(nextBest));
                    setBestRecord(nextBest);
                  } catch {
                    // ignore
                  }
                }
              }
            }
          }
        }
      },
    };

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      width: WIDTH,
      height: HEIGHT,
      parent: el,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: sceneConfig,
    });

    return () => {
      game.destroy(true);
    };
  }, [runner, activeSkin.swatch, gameKey, resetTick, onWin]);

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCanvasPointerUp = (e: React.PointerEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 18 && Math.abs(dy) < 18) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (e.clientX - rect.left < rect.width * 0.45) pushAction('left');
      else if (e.clientX - rect.left > rect.width * 0.55) pushAction('right');
      else pushAction('jump');
      return;
    }
    if (Math.abs(dx) >= Math.abs(dy)) {
      pushAction(dx < 0 ? 'left' : 'right');
    } else {
      pushAction(dy < 0 ? 'jump' : 'roll');
    }
  };

  return (
    <div className="relative w-full h-full flex flex-col justify-between rounded-[6px] bg-[#1C1C1A] border border-[#343430] text-[#F9F8F6] select-none overflow-hidden">
      <div className="flex items-center justify-between flex-wrap gap-2 px-3.5 py-2 border-b border-[#2E2E2A] text-[12px]">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-mono-num text-[#D4D4CE]">
            {endlessMode
              ? `Забег: ${dist} м`
              : `Дистанция: ${dist} / ${runner.targetDistance} м`}
          </span>
          <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#243B2E] text-[#78B98D]">
            Броня: {'●'.repeat(Math.max(0, hp))}{'○'.repeat(Math.max(0, 3 - hp))}
          </span>
          {bestRecord > 0 && (
            <span className="font-mono-num text-[11px] text-[#A2A29B]">
              Рекорд: {bestRecord} м
            </span>
          )}
          {shieldActive && (
            <span className="font-mono-num text-[10px] text-[#38BDF8] px-1.5 py-0.5 rounded-[4px] bg-[#1D2F3B]">
              Энергощит
            </span>
          )}
          {streak >= 5 && (
            <span className="font-mono-num text-[10px] text-[#FACC15]">x2 заряд</span>
          )}
        </div>
        <span className="font-mono-num text-[#E3B84F]">
          {runner.collectibleName}: {batteries}
        </span>
      </div>

      <div
        className="relative flex-1 min-h-[340px] p-2 flex items-center justify-center bg-[#0D141D] touch-none"
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
      >
        <div ref={containerRef} className="w-full max-w-[840px] aspect-video max-h-[470px] rounded-[10px] overflow-hidden shadow-2xl border border-[#2C3E4A]" />

        {/* Ситуативное достижение трассы */}
        {status === 'playing' && achNotice && (
          <div className="pointer-events-none absolute top-4 right-4 z-10 flex items-center gap-2.5 rounded-[10px] bg-[#141A16]/95 border border-[#21A038] px-3 py-2 shadow-lg">
            <span className="w-7 h-7 rounded-[6px] bg-[#21A038] text-white text-[13px] font-bold flex items-center justify-center shrink-0">
              ★
            </span>
            <div className="leading-tight">
              <div className="text-[10px] font-bold text-[#4ADE80] uppercase font-mono-num">
                Достижение · +{achNotice.rewardCoins ?? 15} 🪙
              </div>
              <div className="text-[11.5px] font-semibold text-white">{achNotice.title}</div>
            </div>
          </div>
        )}

        {status === 'won' && (
          <div className="absolute inset-0 bg-[#141413]/90 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <div className="font-mono-num text-[11px] uppercase tracking-wider text-[#64C47E]">
              Дистанция пройдена
            </div>
            <div className="text-[18px] font-semibold">Начислено +25 монет</div>
            <p className="text-[12px] text-[#A2A29B] font-mono-num">
              Собрано ({runner.collectibleName}): {batteries}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => {
                  endlessRef.current = true;
                  setEndlessMode(true);
                  setStatus('playing');
                }}
                className="px-3.5 py-1.5 rounded-[6px] bg-[var(--accent)] text-white text-[12px] font-medium cursor-pointer"
              >
                Бесконечный забег
              </button>
              <button
                type="button"
                onClick={() => setResetTick((t) => t + 1)}
                className="px-3.5 py-1.5 rounded-[6px] bg-[#2A2A27] border border-[#40403B] text-white text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Заново
              </button>
            </div>
          </div>
        )}

        {status === 'lost' && (
          <div className="absolute inset-0 bg-[#141413]/92 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
            <div className="font-mono-num text-[11px] uppercase tracking-wider text-[#F87171]">
              Столкновение на монорельсе
            </div>
            <div className="text-[18px] font-semibold">
              Пробег {dist} м · {runner.collectibleName}: {batteries}
            </div>
            <button
              type="button"
              onClick={() => setResetTick((t) => t + 1)}
              className="mt-1 px-4 py-2 rounded-[6px] bg-[var(--accent)] text-white text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Забег заново
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] touch-none select-none">
        <span className="text-[11px] text-[var(--text-muted)] hidden md:inline">
          ← / → полоса · ↑ / Space прыжок · ↓ подкат · клик по полосе
        </span>
        <div className="md:hidden grid grid-cols-4 gap-1.5 w-full">
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              pushAction('left');
            }}
            className="h-10 sm:h-9 px-3 rounded-[6px] bg-[var(--bg-recessed)] text-[var(--text-primary)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] text-[12px] font-medium flex items-center justify-center gap-1 cursor-pointer touch-none"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Влево</span>
          </button>
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              pushAction('jump');
            }}
            className="h-10 sm:h-9 px-3 rounded-[6px] bg-[var(--bg-recessed)] text-[var(--text-primary)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] text-[12px] font-medium flex items-center justify-center gap-1 cursor-pointer touch-none"
          >
            <ArrowUp className="w-4 h-4" />
            Прыжок
          </button>
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              pushAction('roll');
            }}
            className="h-10 sm:h-9 px-3 rounded-[6px] bg-[var(--bg-recessed)] text-[var(--text-primary)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] text-[12px] font-medium flex items-center justify-center gap-1 cursor-pointer touch-none"
          >
            <ArrowDown className="w-4 h-4" />
            Подкат
          </button>
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              pushAction('right');
            }}
            className="h-10 sm:h-9 px-3 rounded-[6px] bg-[var(--bg-recessed)] text-[var(--text-primary)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] text-[12px] font-medium flex items-center justify-center gap-1 cursor-pointer touch-none"
          >
            <span className="hidden sm:inline">Вправо</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
