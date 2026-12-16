import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AchievementDef,
  ArcadeAction,
  ArcadeEntityType,
  ArcadeEvent,
  ArcadeLevel,
  ArcadeOp,
  ArcadeSprite,
  ArcadeUiWidget,
  ArcadeWorld,
} from '../types/game';
import {
  ARCADE_SPRITE_PRESETS,
  getLoadedSpriteImage,
  renderSpriteToCanvas,
} from '../data/arcadeSprites';
import { playSound } from '../utils/soundFx';

interface Props {
  world: ArcadeWorld;
  onScore?: (score: number, won?: boolean) => void;
  achievements?: AchievementDef[];
  onUnlockAchievement?: (ach: AchievementDef) => void;
  compact?: boolean;
  fullscreen?: boolean;
}

interface RuntimeEnt {
  uid: number;
  typeId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  dir: number; // 1 right, -1 left
  aimX: number;
  aimY: number;
  aiTimer: number;
  fireCd: number;
  hitFlash: number;
  locked: boolean;
  fromPlayer?: boolean;
  life?: number;
  onGround?: boolean;
  dead?: boolean;
  z?: number; // brawler visual jump height
  vz?: number;
  customProps?: {
    bounce?: number;
    friction?: number;
    gravityScale?: number;
  };
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

interface MeleeArc {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: number;
  life: number;
}

const VIEW_W = 720;
const VIEW_H = 420;

function compareOp(a: number, op: ArcadeOp | undefined, b: number): boolean {
  switch (op) {
    case '>':
      return a > b;
    case '>=':
      return a >= b;
    case '<':
      return a < b;
    case '<=':
      return a <= b;
    case '!=':
      return a !== b;
    case '==':
    default:
      return a === b;
  }
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export default function ArcadeEngineCanvas({
  world,
  onScore,
  achievements = [],
  onUnlockAchievement,
  compact = false,
  fullscreen = false,
}: Props) {
  const onUnlockRef = useRef(onUnlockAchievement);
  onUnlockRef.current = onUnlockAchievement;
  const achievementsRef = useRef(achievements);
  achievementsRef.current = achievements;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [runId, setRunId] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [hudState, setHudState] = useState<{
    hp: number;
    maxHp: number;
    levelIdx: number;
    levelName: string;
    totalLevels: number;
    weaponName: string;
    vars: Array<{ name: string; value: number }>;
    banner: string;
    enemiesLeft: number;
    wave: number;
    bestScore: number;
  }>({
    hp: 100,
    maxHp: 100,
    levelIdx: 0,
    levelName: world.levels[0]?.name ?? 'Уровень 1',
    totalLevels: Math.max(1, world.levels.length),
    weaponName: 'Стандарт',
    vars: [],
    banner: '',
    enemiesLeft: 0,
    wave: 1,
    bestScore: Number(localStorage.getItem(`arcade-best-${world.mode}`) || 0),
  });

  const keysRef = useRef<Set<string>>(new Set());
  const virtualInputRef = useRef<{
    left: boolean;
    right: boolean;
    up: boolean;
    down: boolean;
    jump: boolean;
    melee: boolean;
    shoot: boolean;
    dash: boolean;
  }>({
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    melee: false,
    shoot: false,
    dash: false,
  });

  const spriteMap = useMemo(() => {
    const map = new Map<string, ArcadeSprite>();
    for (const s of ARCADE_SPRITE_PRESETS) map.set(s.id, s);
    for (const s of world.sprites) map.set(s.id, s);
    return map;
  }, [world.sprites]);

  const typeMap = useMemo(() => {
    const map = new Map<string, ArcadeEntityType>();
    for (const t of world.types) map.set(t.id, t);
    return map;
  }, [world.types]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const code = e.code;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
      ) {
        e.preventDefault();
      }
      keysRef.current.add(code);
      keysRef.current.add(code.toLowerCase());
      keysRef.current.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      keysRef.current.delete(e.code.toLowerCase());
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setStatus('playing');

    let rafId = 0;
    let lastTs = performance.now();
    let uidCounter = 1;
    let gameOverState: 'playing' | 'won' | 'lost' = 'playing';

    const vars: Record<string, number> = { score: 0, keys: 0, kills: 0 };
    for (const v of world.variables) {
      vars[v.name] = v.initial;
    }

    let levelIdx = Math.max(0, Math.min(world.levels.length - 1, world.startLevel ?? 0));
    let ents: RuntimeEnt[] = [];
    let particles: Particle[] = [];
    let floats: FloatingText[] = [];
    let meleeArcs: MeleeArc[] = [];
    let stars: Array<{ x: number; y: number; s: number; spd: number }> = [];

    let playerEnt: RuntimeEnt | null = null;
    let playerInvuln = 0;
    let playerMeleeCd = 0;
    let playerShootCd = 0;
    let playerDashCd = 0;
    let playerDashTimer = 0;
    let jumpsLeft = 2;
    let prevJumpDown = false;
    let prevDashDown = false;
    let speedBoostTimer = 0;
    let activeWeaponTypeId = '';
    let spawnX = 64;
    let spawnY = 200;

    let camX = 0;
    let camY = 0;
    let shakeTimer = 0;
    let levelTime = 0;
    let totalTime = 0;
    let endlessWave = 1;
    let endlessSpawnTimer = 0;
    let endlessWaveTimer = 0;
    let endlessRewarded = false;
    let bannerText = '';
    let bannerTimer = 0;
    let achToast: { title: string; subtitle: string; rewardCoins: number; timer: number } | null = null;
    const unlockedIds = new Set<string>();
    const unlockSituationalAch = (ach: AchievementDef) => {
      if (unlockedIds.has(ach.id)) return;
      unlockedIds.add(ach.id);
      const reward = typeof ach.rewardCoins === 'number' ? ach.rewardCoins : 15;
      achToast = {
        title: ach.title,
        subtitle: ach.description,
        rewardCoins: reward,
        timer: 3.1,
      };
      onUnlockRef.current?.({ ...ach, rewardCoins: reward });
    };
    let hadEnemiesOnLevel = false;
    let allKilledFiredForLevel = false;
    let prevTriggerKeys = new Set<string>();
    let pointerDown = false;
    let pointerRightDown = false;
    let pointerWorldX = 0;
    let pointerWorldY = 0;

    const eventTimers = new Map<string, number>();
    const firedOnce = new Set<string>();
    const runtimeUi: ArcadeUiWidget[] = (world.ui ?? []).map((u) => ({
      ...u,
      visible: u.visible !== false,
    }));

    const formatUiText = (raw: string): string => {
      const enemiesLeft = ents.filter((e) => findType(e.typeId)?.kind === 'enemy').length;
      return raw.replace(/\{([a-zA-Z0-9_а-яА-ЯёЁ]+)\}/g, (_m, key: string) => {
        if (key === 'hp') return String(Math.round(playerEnt?.hp ?? 0));
        if (key === 'maxHp') return String(Math.round(playerEnt?.maxHp ?? 100));
        if (key === 'level') return String(levelIdx + 1);
        if (key === 'totalLevels') return String(world.levels.length);
        if (key === 'enemies') return String(enemiesLeft);
        if (key === 'time') return String(Math.floor(totalTime));
        if (key in vars) return String(Math.round(vars[key] ?? 0));
        return '0';
      });
    };

    const defaultBulletType =
      world.types.find((t) => t.kind === 'bullet' && t.id.includes('player')) ??
      world.types.find((t) => t.kind === 'bullet');
    activeWeaponTypeId = defaultBulletType?.id ?? '';

    const findType = (id: string): ArcadeEntityType | undefined => typeMap.get(id);

    const addFloat = (x: number, y: number, text: string, color = '#F4F4F2') => {
      floats.push({ x, y, text, color, life: 0.9 });
    };

    const spawnBurst = (x: number, y: number, color: string, count = 8) => {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 40 + Math.random() * 90;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          color,
          size: 3 + Math.floor(Math.random() * 3),
          life: 0.3 + Math.random() * 0.25,
        });
      }
    };

    const spawnEntity = (
      typeId: string,
      x: number,
      y: number,
      wOverride?: number,
      hOverride?: number,
      props?: {
        locked?: boolean;
        vx?: number;
        vy?: number;
        dir?: number;
        bounce?: number;
        friction?: number;
        gravityScale?: number;
      },
    ): RuntimeEnt | null => {
      const t = findType(typeId);
      if (!t) return null;
      const w = wOverride ?? t.w;
      const h = hOverride ?? t.h;
      const hp = t.hp ?? (t.kind === 'player' ? 100 : t.kind === 'enemy' ? 40 : 10);
      const ent: RuntimeEnt = {
        uid: uidCounter++,
        typeId: t.id,
        x,
        y,
        w,
        h,
        vx: props?.vx ?? 0,
        vy: props?.vy ?? 0,
        hp,
        maxHp: hp,
        dir: props?.dir ?? (t.kind === 'enemy' ? -1 : 1),
        aimX: world.mode === 'shmup' ? 0 : 1,
        aimY: world.mode === 'shmup' ? -1 : 0,
        aiTimer: Math.random() * 1.2,
        fireCd: 0.4 + Math.random() * 0.8,
        hitFlash: 0,
        locked: props?.locked ?? t.kind === 'door',
        life: t.life,
        z: 0,
        vz: 0,
        customProps: props
          ? {
              bounce: props.bounce,
              friction: props.friction,
              gravityScale: props.gravityScale,
            }
          : undefined,
      };
      ents.push(ent);
      if (t.kind === 'enemy') hadEnemiesOnLevel = true;
      return ent;
    };

    const currentLevel = (): ArcadeLevel =>
      world.levels[levelIdx] ?? {
        id: 'lvl-fallback',
        name: 'Сцена',
        width: VIEW_W,
        height: VIEW_H,
        bg: '#161B22',
        bgStyle: 'grid',
        instances: [],
      };

    const initStars = (lvl: ArcadeLevel) => {
      stars = [];
      if (lvl.bgStyle === 'stars' || lvl.bgStyle === 'snow' || lvl.bgStyle === 'night') {
        const count = lvl.bgStyle === 'stars' ? 95 : 55;
        for (let i = 0; i < count; i++) {
          stars.push({
            x: Math.random() * Math.max(VIEW_W, lvl.width),
            y: Math.random() * Math.max(VIEW_H, lvl.height),
            s: Math.random() > 0.7 ? 2 : 1,
            spd: 24 + Math.random() * 75,
          });
        }
      }
    };

    const loadLevel = (idx: number, preserveHp = true) => {
      const prevHp = playerEnt?.hp ?? 100;
      const prevMaxHp = playerEnt?.maxHp ?? 100;
      levelIdx = Math.max(0, Math.min(world.levels.length - 1, idx));
      const lvl = currentLevel();
      ents = [];
      particles = [];
      floats = [];
      meleeArcs = [];
      playerEnt = null;
      levelTime = 0;
      hadEnemiesOnLevel = false;
      allKilledFiredForLevel = false;
      eventTimers.clear();

      for (const inst of lvl.instances) {
        const created = spawnEntity(inst.type, inst.x, inst.y, inst.w, inst.h, inst.props);
        const t = findType(inst.type);
        if (created && t?.kind === 'player' && !playerEnt) {
          playerEnt = created;
          if (preserveHp) {
            playerEnt.maxHp = prevMaxHp;
            playerEnt.hp = Math.min(prevMaxHp, Math.max(20, prevHp));
          }
          spawnX = created.x;
          spawnY = created.y;
          const pWeapon = t.weapon;
          if (pWeapon) activeWeaponTypeId = pWeapon;
        }
      }

      if (!playerEnt) {
        const pType = world.types.find((t) => t.kind === 'player');
        if (pType) {
          playerEnt = spawnEntity(pType.id, 48, Math.min(lvl.height - 64, 240));
          spawnX = playerEnt?.x ?? 48;
          spawnY = playerEnt?.y ?? 240;
          if (playerEnt && preserveHp) playerEnt.hp = Math.min(playerEnt.maxHp, Math.max(20, prevHp));
        }
      }

      initStars(lvl);
      camX = playerEnt ? Math.max(0, Math.min(lvl.width - VIEW_W, playerEnt.x - VIEW_W / 2)) : 0;
      camY = playerEnt ? Math.max(0, Math.min(lvl.height - VIEW_H, playerEnt.y - VIEW_H / 2)) : 0;
      bannerText = `${lvl.name}`;
      bannerTimer = 2.0;

      runTrigger('start');
    };

    const endGame = (outcome: 'won' | 'lost') => {
      if (gameOverState !== 'playing') return;
      gameOverState = outcome;
      setStatus(outcome);
      const sc = Math.round(vars.score ?? 0);
      const bestKey = `arcade-best-${world.mode}`;
      const prevBest = Number(localStorage.getItem(bestKey) || 0);
      if (sc > prevBest) {
        localStorage.setItem(bestKey, String(sc));
      }
      if (outcome === 'won') {
        playSound('win');
        const list = achievementsRef.current;
        const winAch = list[list.length - 1] ?? {
          id: 'arc_victory',
          title: 'Победа на арене',
          description: 'Испытание завершено с победой',
          rewardCoins: 25,
        };
        unlockSituationalAch(winAch);
        onScore?.(sc, true);
      } else {
        playSound('lose');
        onScore?.(sc, world.endless ? endlessRewarded : false);
      }
    };

    const damagePlayer = (amount: number, knockX = 0, knockY = 0) => {
      if (!playerEnt || playerInvuln > 0 || gameOverState !== 'playing') return;
      playerEnt.hp = Math.max(0, playerEnt.hp - amount);
      playerEnt.hitFlash = 0.25;
      playerInvuln = 0.75;
      playerEnt.vx += knockX;
      playerEnt.vy += knockY;
      shakeTimer = 0.16;
      playSound('hit');
      addFloat(playerEnt.x + playerEnt.w / 2, playerEnt.y - 6, `-${amount}`, '#EF4444');
      spawnBurst(playerEnt.x + playerEnt.w / 2, playerEnt.y + playerEnt.h / 2, '#EF4444', 7);
      runTrigger('playerHit');
      if (playerEnt.hp <= 0) {
        endGame('lost');
      }
    };

    const executeActions = (
      actions: ArcadeAction[],
      entA?: RuntimeEnt,
      entB?: RuntimeEnt,
    ) => {
      const lvl = currentLevel();
      for (const act of actions) {
        if (gameOverState !== 'playing') return;
        switch (act.kind) {
          case 'addVar': {
            if (act.varName) {
              vars[act.varName] = (vars[act.varName] ?? 0) + (act.value ?? 1);
            }
            break;
          }
          case 'setVar': {
            if (act.varName) {
              vars[act.varName] = act.value ?? 0;
            }
            break;
          }
          case 'spawn': {
            if (!act.type) break;
            const count = Math.max(1, Math.min(12, act.count ?? 1));
            for (let i = 0; i < count; i++) {
              let sx = act.x ?? 100;
              let sy = act.y ?? 100;
              if (act.at === 'a' && entA) {
                sx = entA.x;
                sy = entA.y;
              } else if (act.at === 'b' && entB) {
                sx = entB.x;
                sy = entB.y;
              } else if (act.at === 'player' && playerEnt) {
                sx = playerEnt.x;
                sy = playerEnt.y;
              } else if (act.at === 'randomTop') {
                sx = 32 + Math.random() * Math.max(100, lvl.width - 96);
                sy = 24;
              } else if (act.at === 'randomEdge') {
                const side = Math.floor(Math.random() * 4);
                if (side === 0) {
                  sx = 24;
                  sy = 48 + Math.random() * Math.max(60, lvl.height - 120);
                } else if (side === 1) {
                  sx = lvl.width - 64;
                  sy = 48 + Math.random() * Math.max(60, lvl.height - 120);
                } else if (side === 2) {
                  sx = 48 + Math.random() * Math.max(60, lvl.width - 120);
                  sy = 24;
                } else {
                  sx = 48 + Math.random() * Math.max(60, lvl.width - 120);
                  sy = lvl.height - 64;
                }
              } else if (act.at === 'randomLevel') {
                sx = 48 + Math.random() * Math.max(80, lvl.width - 120);
                sy = 48 + Math.random() * Math.max(80, lvl.height - 120);
              }
              spawnEntity(act.type, sx, sy);
            }
            break;
          }
          case 'destroyA': {
            if (entA && entA !== playerEnt) entA.dead = true;
            break;
          }
          case 'destroyB': {
            if (entB && entB !== playerEnt) entB.dead = true;
            break;
          }
          case 'destroyType': {
            if (act.type) {
              for (const e of ents) {
                if (e.typeId === act.type && e !== playerEnt) e.dead = true;
              }
            }
            break;
          }
          case 'damagePlayer': {
            damagePlayer(act.value ?? 15);
            break;
          }
          case 'healPlayer': {
            if (playerEnt) {
              const heal = act.value ?? 25;
              playerEnt.hp = Math.min(playerEnt.maxHp, playerEnt.hp + heal);
              addFloat(playerEnt.x + playerEnt.w / 2, playerEnt.y - 6, `+${heal} HP`, '#4ADE80');
              playSound('pickup');
            }
            break;
          }
          case 'text': {
            if (act.text) {
              bannerText = act.text;
              bannerTimer = 2.6;
            }
            break;
          }
          case 'nextLevel': {
            if (levelIdx + 1 < world.levels.length) {
              playSound('win');
              loadLevel(levelIdx + 1, true);
              return;
            } else {
              endGame('won');
              return;
            }
          }
          case 'gotoLevel': {
            const target = Math.max(0, Math.min(world.levels.length - 1, act.value ?? 0));
            loadLevel(target, true);
            return;
          }
          case 'win': {
            endGame('won');
            return;
          }
          case 'lose': {
            endGame('lost');
            return;
          }
          case 'sound': {
            if (act.sound) playSound(act.sound);
            break;
          }
          case 'shake': {
            shakeTimer = Math.max(shakeTimer, (act.value ?? 200) / 1000);
            break;
          }
          case 'setWeapon': {
            if (act.type) {
              activeWeaponTypeId = act.type;
              addFloat(playerEnt?.x ?? 100, (playerEnt?.y ?? 100) - 10, 'Оружие улучшено', '#22D3EE');
            }
            break;
          }
          case 'unlockDoors': {
            for (const e of ents) {
              const t = findType(e.typeId);
              if (t?.kind === 'door') e.locked = false;
            }
            addFloat(playerEnt?.x ?? 120, (playerEnt?.y ?? 120) - 10, 'Шлюзы открыты', '#4ADE80');
            break;
          }
          case 'speedBoost': {
            speedBoostTimer = Math.max(speedBoostTimer, act.value ?? 5);
            addFloat(playerEnt?.x ?? 120, (playerEnt?.y ?? 120) - 10, 'Ускорение!', '#FACC15');
            break;
          }
          case 'showUi': {
            const target = act.target || act.type;
            for (const w of runtimeUi) {
              if (!target || target === '*' || w.id === target) {
                w.visible = true;
                if (act.text) w.text = act.text;
              }
            }
            break;
          }
          case 'hideUi': {
            const target = act.target || act.type;
            for (const w of runtimeUi) {
              if (!target || target === '*' || w.id === target) {
                w.visible = false;
              }
            }
            break;
          }
          case 'setUiText': {
            const target = act.target || act.type;
            for (const w of runtimeUi) {
              if (!target || w.id === target) {
                w.text = act.text ?? '';
                w.visible = true;
              }
            }
            break;
          }
          case 'achievement': {
            const aid = act.achievementId || act.target || 'custom_event_ach';
            const found = achievementsRef.current.find((a) => a.id === aid);
            unlockSituationalAch(
              found ?? {
                id: aid,
                title: act.text || 'Особое достижение',
                description: 'Получено за событие на уровне',
                rewardCoins: act.value ?? 15,
              }
            );
            break;
          }
        }
      }
    };

    const eventMatchesContext = (ev: ArcadeEvent): boolean => {
      if (ev.enabled === false) return false;
      if (ev.once && firedOnce.has(ev.id)) return false;
      if (ev.levels && ev.levels.length > 0 && !ev.levels.includes(levelIdx)) return false;
      if (ev.condition) {
        const cur = vars[ev.condition.varName] ?? 0;
        if (!compareOp(cur, ev.condition.op, ev.condition.value)) return false;
      }
      return true;
    };

    const runTrigger = (
      kind: ArcadeEvent['trigger']['kind'],
      aType?: string,
      bType?: string,
      entA?: RuntimeEnt,
      entB?: RuntimeEnt,
      keyArg?: string,
    ) => {
      for (const ev of world.events) {
        if (ev.trigger.kind !== kind) continue;
        if (!eventMatchesContext(ev)) continue;

        if (kind === 'collide') {
          const matchForward =
            (!ev.trigger.a || ev.trigger.a === aType) && (!ev.trigger.b || ev.trigger.b === bType);
          const matchSwap =
            (!ev.trigger.a || ev.trigger.a === bType) && (!ev.trigger.b || ev.trigger.b === aType);
          if (!matchForward && !matchSwap) continue;
          if (ev.once) firedOnce.add(ev.id);
          executeActions(ev.actions, matchForward ? entA : entB, matchForward ? entB : entA);
        } else if (kind === 'killed') {
          if (ev.trigger.a && ev.trigger.a !== aType) continue;
          if (ev.once) firedOnce.add(ev.id);
          executeActions(ev.actions, entA, entB);
        } else if (kind === 'key') {
          if (ev.trigger.key && ev.trigger.key !== keyArg) continue;
          if (ev.once) firedOnce.add(ev.id);
          executeActions(ev.actions, playerEnt ?? undefined);
        } else {
          if (ev.once) firedOnce.add(ev.id);
          executeActions(ev.actions, entA ?? playerEnt ?? undefined, entB);
        }
      }
    };

    const killEnemy = (enemy: RuntimeEnt) => {
      if (enemy.dead) return;
      enemy.dead = true;
      const t = findType(enemy.typeId);
      const pts = t?.score ?? 25;
      vars.score = (vars.score ?? 0) + pts;
      vars.kills = (vars.kills ?? 0) + 1;
      playSound('explode');
      spawnBurst(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, '#F97316', 11);
      addFloat(enemy.x + enemy.w / 2, enemy.y - 4, `+${pts}`, '#FACC15');
      if (t?.drop && Math.random() < 0.75) {
        spawnEntity(t.drop, enemy.x + enemy.w / 4, enemy.y + enemy.h / 4);
      }
      if (t?.ai === 'boss') {
        const list = achievementsRef.current;
        const bossAch = list.find((a) => a.id.includes('boss') || a.id.includes('stage2')) ?? {
          id: 'arc_boss_slain',
          title: 'Победитель босса',
          description: `${t?.name ?? 'Главный босс'} повержен в бою`,
          rewardCoins: 20,
        };
        unlockSituationalAch(bossAch);
      } else if ((vars.kills ?? 0) === 1) {
        const firstAch = achievementsRef.current[0] ?? {
          id: 'arc_first_stage',
          title: 'Уверенный старт',
          description: `Первая боевая цель (${t?.name ?? 'враг'}) устранена`,
          rewardCoins: 10,
        };
        unlockSituationalAch(firstAch);
      }
      runTrigger('killed', enemy.typeId, undefined, enemy);
    };

    const fireWeapon = (
      shooter: RuntimeEnt,
      bulletTypeId: string,
      fromPlayer: boolean,
      dx: number,
      dy: number,
      spreadOverride?: number,
      speedOverride?: number,
    ) => {
      const bType = findType(bulletTypeId);
      if (!bType) return;
      if (fromPlayer && world.mode === 'shmup') {
        const spd = speedOverride ?? bType.bulletSpeed ?? bType.speed ?? 680;
        const b = spawnEntity(
          bType.id,
          shooter.x + shooter.w / 2 - bType.w / 2,
          shooter.y - bType.h + 6,
          bType.w,
          bType.h,
        );
        if (b) {
          b.vx = 0;
          b.vy = -spd;
          b.fromPlayer = true;
          b.life = bType.life ?? 1.2;
        }
        playSound('shoot');
        return;
      }
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;
      const baseAngle = Math.atan2(ny, nx);
      const count = Math.max(1, spreadOverride ?? bType.spread ?? 1);
      const spd = speedOverride ?? bType.bulletSpeed ?? bType.speed ?? 360;
      const arcStep = count > 1 ? 0.16 : 0;
      const startAngle = baseAngle - (arcStep * (count - 1)) / 2;

      for (let i = 0; i < count; i++) {
        const ang = startAngle + i * arcStep;
        const b = spawnEntity(
          bType.id,
          shooter.x + shooter.w / 2 - bType.w / 2 + Math.cos(ang) * (shooter.w * 0.45),
          shooter.y + shooter.h / 2 - bType.h / 2 + Math.sin(ang) * (shooter.h * 0.45),
          bType.w,
          bType.h,
        );
        if (b) {
          b.vx = Math.cos(ang) * spd;
          b.vy = Math.sin(ang) * spd;
          b.fromPlayer = fromPlayer;
          b.life = bType.life ?? 1.8;
        }
      }
      playSound('shoot');
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = VIEW_W / rect.width;
      const scaleY = VIEW_H / rect.height;
      const sx = (e.clientX - rect.left) * scaleX;
      const sy = (e.clientY - rect.top) * scaleY;

      // Проверяем клик по интерактивным UI-кнопкам на сцене
      for (let i = runtimeUi.length - 1; i >= 0; i--) {
        const w = runtimeUi[i];
        if (w.visible === false || w.kind !== 'button') continue;
        const bw = w.w ?? 128;
        const bh = w.h ?? 30;
        if (sx >= w.x && sx <= w.x + bw && sy >= w.y && sy <= w.y + bh) {
          playSound('click');
          const ak = w.actionKind ?? 'addVar';
          const av = w.actionVar || 'score';
          const val = w.actionValue ?? 10;
          if (ak === 'addVar') {
            vars[av] = (vars[av] ?? 0) + val;
            if (av === 'score') onScore?.(vars.score ?? 0, false);
          } else if (ak === 'setVar') {
            vars[av] = val;
            if (av === 'score') onScore?.(vars.score ?? 0, false);
          } else if (ak === 'healPlayer' && playerEnt) {
            playerEnt.hp = Math.min(playerEnt.maxHp, playerEnt.hp + val);
            addFloat(playerEnt.x + playerEnt.w / 2, playerEnt.y - 6, `+${val} HP`, '#4ADE80');
          } else if (ak === 'nextLevel') {
            if (levelIdx + 1 < world.levels.length) loadLevel(levelIdx + 1, true);
            else endGame('won');
          } else if (ak === 'text' && w.actionText) {
            bannerText = w.actionText;
            bannerTimer = 2.6;
          } else if (ak === 'triggerKey') {
            runTrigger(
              'key',
              undefined,
              undefined,
              undefined,
              undefined,
              (w.actionText || w.id).toLowerCase(),
            );
          }
          pointerDown = false;
          pointerRightDown = false;
          return;
        }
      }

      pointerWorldX = sx + camX;
      pointerWorldY = sy + camY;
      if (e.button === 2) {
        pointerRightDown = true;
      } else {
        pointerDown = true;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!pointerDown && !pointerRightDown) return;
      const rect = canvas.getBoundingClientRect();
      pointerWorldX = (e.clientX - rect.left) * (VIEW_W / rect.width) + camX;
      pointerWorldY = (e.clientY - rect.top) * (VIEW_H / rect.height) + camY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) pointerRightDown = false;
      else if (e.button === 0) pointerDown = false;
      else {
        pointerDown = false;
        pointerRightDown = false;
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    loadLevel(levelIdx, false);

    const isSolidAt = (ent: RuntimeEnt): boolean => {
      const t = findType(ent.typeId);
      if (!t) return false;
      if (t.kind === 'solid') return true;
      if (t.kind === 'door' && ent.locked) return true;
      return false;
    };

    const stepSimulation = (dt: number) => {
      const lvl = currentLevel();
      levelTime += dt;
      totalTime += dt;
      if (playerInvuln > 0) playerInvuln = Math.max(0, playerInvuln - dt);
      if (playerMeleeCd > 0) playerMeleeCd = Math.max(0, playerMeleeCd - dt);
      if (playerShootCd > 0) playerShootCd = Math.max(0, playerShootCd - dt);
      if (playerDashCd > 0) playerDashCd = Math.max(0, playerDashCd - dt);
      if (playerDashTimer > 0) playerDashTimer = Math.max(0, playerDashTimer - dt);
      if (speedBoostTimer > 0) speedBoostTimer = Math.max(0, speedBoostTimer - dt);
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
      if (achToast) {
        achToast.timer -= dt;
        if (achToast.timer <= 0) achToast = null;
      }
      if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);

      // Animate stars/snow background
      for (const st of stars) {
        st.y += st.spd * dt * (lvl.scrollSpeed ? lvl.scrollSpeed / 60 : 1);
        if (st.y > Math.max(VIEW_H, lvl.height)) {
          st.y = 0;
          st.x = Math.random() * Math.max(VIEW_W, lvl.width);
        }
      }

      // Бесконечный режим выживания: возрастающие волны, ускорение со временем, метеоры, эскадрильи, дропы и боссы
      if (world.endless && gameOverState === 'playing') {
        const hasBossAlive = ents.some(
          (e) => !e.dead && findType(e.typeId)?.kind === 'enemy' && findType(e.typeId)?.ai === 'boss',
        );
        const timeDifficulty = 1 + totalTime / 24 + (endlessWave - 1) * 0.16;
        endlessSpawnTimer += dt;
        if (!hasBossAlive) endlessWaveTimer += dt;

        if (endlessWaveTimer >= 10) {
          endlessWaveTimer = 0;
          endlessWave += 1;
          vars.wave = endlessWave;
          playSound('pickup');
          bannerText =
            endlessWave % 5 === 0
              ? `ВОЛНА ${endlessWave}: ВНИМАНИЕ, БОСС!`
              : `Волна ${endlessWave} — скорость и плотность выше!`;
          bannerTimer = 2.2;

          if (endlessWave >= 3 && !endlessRewarded) {
            endlessRewarded = true;
            onScore?.(Math.round(vars.score ?? 0), true);
          }

          // Бонусные щиты, очки и апгрейд оружия между волнами
          const pickups = world.types.filter((t) => t.kind === 'pickup');
          const dropPool = pickups.filter((p) => (endlessWave % 2 === 0 ? p.heal || p.weapon : true));
          const chosenPickup = (dropPool[0] ? dropPool : pickups)[
            endlessWave % Math.max(1, (dropPool[0] ? dropPool : pickups).length)
          ];
          if (chosenPickup) {
            spawnEntity(
              chosenPickup.id,
              48 + Math.random() * Math.max(120, lvl.width - 120),
              -20,
            );
          }

          if (endlessWave % 5 === 0) {
            const bossType = world.types.find((t) => t.kind === 'enemy' && t.ai === 'boss');
            if (bossType) {
              const spawnedBoss = spawnEntity(bossType.id, lvl.width / 2 - bossType.w / 2, 34);
              if (spawnedBoss) {
                const hpMult = Math.min(3.5, 1 + totalTime / 48 + (endlessWave - 1) * 0.16);
                spawnedBoss.hp = Math.round(spawnedBoss.hp * hpMult);
                spawnedBoss.maxHp = spawnedBoss.hp;
              }
            }
          }
        }

        const spawnEvery = Math.max(0.28, 1.24 / Math.min(3.2, timeDifficulty));
        if (endlessSpawnTimer >= spawnEvery) {
          endlessSpawnTimer = 0;
          const regularEnemies = world.types.filter(
            (t) => t.kind === 'enemy' && t.ai !== 'boss',
          );
          if (regularEnemies.length > 0 && (!hasBossAlive || Math.random() < 0.42)) {
            const poolLimit = Math.min(regularEnemies.length, 1 + Math.ceil(timeDifficulty));
            const spawnCount = timeDifficulty >= 1.65 && Math.random() < 0.36 ? 2 : 1;
            for (let s = 0; s < spawnCount; s += 1) {
              const picked = regularEnemies[Math.floor(Math.random() * poolLimit)];
              const sx = 24 + Math.random() * Math.max(80, lvl.width - picked.w - 48);
              const spawned = spawnEntity(picked.id, sx, -picked.h + 4 - s * 22);
              if (spawned) {
                const hpScale = Math.min(3.2, 1 + totalTime / 42 + (endlessWave - 1) * 0.1);
                spawned.hp = Math.round(spawned.hp * hpScale);
                spawned.maxHp = spawned.hp;
              }
            }
          }
        }
      }

      // Timed events & variable triggers
      for (const ev of world.events) {
        if (!eventMatchesContext(ev)) continue;
        if (ev.trigger.kind === 'every') {
          const interval = Math.max(0.25, ev.trigger.n ?? 2);
          const acc = (eventTimers.get(ev.id) ?? 0) + dt;
          if (acc >= interval) {
            eventTimers.set(ev.id, acc - interval);
            if (ev.once) firedOnce.add(ev.id);
            executeActions(ev.actions, playerEnt ?? undefined);
          } else {
            eventTimers.set(ev.id, acc);
          }
        } else if (ev.trigger.kind === 'after') {
          const delay = ev.trigger.n ?? 3;
          if (levelTime >= delay && !eventTimers.has(`after:${ev.id}`)) {
            eventTimers.set(`after:${ev.id}`, 1);
            if (ev.once) firedOnce.add(ev.id);
            executeActions(ev.actions, playerEnt ?? undefined);
          }
        } else if (ev.trigger.kind === 'varCompare') {
          const cur = vars[ev.trigger.varName ?? 'score'] ?? 0;
          if (compareOp(cur, ev.trigger.op, ev.trigger.value ?? 0)) {
            if (!eventTimers.has(`var:${ev.id}`)) {
              eventTimers.set(`var:${ev.id}`, 1);
              if (ev.once) firedOnce.add(ev.id);
              executeActions(ev.actions, playerEnt ?? undefined);
            }
          } else {
            eventTimers.delete(`var:${ev.id}`);
          }
        }
      }

      if (gameOverState !== 'playing') return;

      // Key triggers & custom controls
      const keys = keysRef.current;
      const vInput = virtualInputRef.current;
      const ctrl = world.controls;
      const hasBound = (bound: string | undefined, fallbackKeys: string[]) => {
        if (bound) {
          const b = bound.toLowerCase();
          if (b === 'space' && (keys.has('Space') || keys.has(' '))) return true;
          if (b === 'shift' && (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('shift'))) return true;
          if (b === 'enter' && keys.has('Enter')) return true;
          if (keys.has(b) || keys.has(`key${b}`)) return true;
        }
        return fallbackKeys.some((fk) => keys.has(fk));
      };

      const moveLeft = hasBound(ctrl?.left, ['ArrowLeft', 'KeyA', 'a']) || vInput.left;
      const moveRight = hasBound(ctrl?.right, ['ArrowRight', 'KeyD', 'd']) || vInput.right;
      const moveUp = hasBound(ctrl?.up, ['ArrowUp', 'KeyW', 'w']) || vInput.up;
      const moveDown = hasBound(ctrl?.down, ['ArrowDown', 'KeyS', 's']) || vInput.down;
      const jumpPressed =
        hasBound(ctrl?.jump, ['Space', 'ArrowUp', 'KeyW', 'w']) || vInput.jump;
      const brawlerMouseCombat = world.mode === 'brawler';
      const meleePressed =
        hasBound(ctrl?.melee, ['KeyJ', 'KeyF', 'j', 'f']) ||
        vInput.melee ||
        (brawlerMouseCombat && pointerDown);
      const dashPressed =
        (ctrl?.allowDash !== false) &&
        (hasBound(ctrl?.dash, ['ShiftLeft', 'ShiftRight', 'KeyC', 'c']) || vInput.dash);
      const shootPressed =
        Boolean(ctrl?.autoFire) ||
        hasBound(ctrl?.shoot, ['KeyK', 'KeyX', 'Enter', 'k', 'x']) ||
        (world.mode === 'shmup' && keys.has('Space')) ||
        vInput.shoot ||
        (brawlerMouseCombat ? pointerRightDown : ctrl?.mouseAim !== false && pointerDown);

      const justJumped = jumpPressed && !prevJumpDown;
      prevJumpDown = jumpPressed;
      const justDashed = dashPressed && !prevDashDown;
      prevDashDown = dashPressed;

      for (const k of keys) {
        if (!prevTriggerKeys.has(k)) {
          runTrigger('key', undefined, undefined, undefined, undefined, k.toLowerCase());
        }
      }
      prevTriggerKeys = new Set(keys);

      // Player movement & combat
      if (playerEnt) {
        if (playerEnt.hitFlash > 0) playerEnt.hitFlash = Math.max(0, playerEnt.hitFlash - dt);
        const speedMult = (speedBoostTimer > 0 ? 1.45 : 1) * (playerDashTimer > 0 ? 2.4 : 1);
        const pSpd = (world.playerSpeed || 220) * speedMult;
        const pType = findType(playerEnt.typeId);
        const pGravScale = playerEnt.customProps?.gravityScale ?? pType?.gravityScale ?? 1;

        if (justDashed && playerDashCd <= 0) {
          playerDashCd = 1.0;
          playerDashTimer = 0.16;
          playerInvuln = Math.max(playerInvuln, 0.22);
          playSound('jump');
          spawnBurst(playerEnt.x + playerEnt.w / 2, playerEnt.y + playerEnt.h / 2, '#4ADE80', 6);
        }

        if (world.mode === 'platformer') {
          let ax = 0;
          if (moveLeft) {
            ax = -1;
            playerEnt.dir = -1;
            playerEnt.aimX = -1;
            playerEnt.aimY = 0;
          } else if (moveRight) {
            ax = 1;
            playerEnt.dir = 1;
            playerEnt.aimX = 1;
            playerEnt.aimY = 0;
          }
          const airFactor = playerEnt.onGround ? 1 : (world.airControl ?? 1);
          const groundFric = world.friction ?? 0.85;
          if (ax !== 0) {
            playerEnt.vx = ax * pSpd * airFactor;
          } else if (playerDashTimer > 0) {
            playerEnt.vx = playerEnt.dir * pSpd;
          } else {
            playerEnt.vx *= Math.max(0, 1 - groundFric * 14 * dt);
            if (Math.abs(playerEnt.vx) < 4) playerEnt.vx = 0;
          }
          playerEnt.vy += (world.gravity || 920) * pGravScale * dt;
          if (playerEnt.onGround) {
            jumpsLeft = ctrl?.doubleJump !== false ? 2 : 1;
          }
          if (justJumped && (playerEnt.onGround || jumpsLeft > 0)) {
            playerEnt.vy = -(world.jump || 440);
            playerEnt.onGround = false;
            jumpsLeft = Math.max(0, jumpsLeft - 1);
            playSound('jump');
          }
        } else if (world.mode === 'brawler') {
          let dx = 0;
          let dy = 0;
          if (moveLeft) {
            dx -= 1;
            playerEnt.dir = -1;
          }
          if (moveRight) {
            dx += 1;
            playerEnt.dir = 1;
          }
          if (moveUp) dy -= 1;
          if (moveDown) dy += 1;
          const len = Math.hypot(dx, dy) || 1;
          playerEnt.vx =
            dx !== 0 || dy !== 0
              ? (dx / len) * pSpd
              : playerDashTimer > 0
                ? playerEnt.dir * pSpd
                : 0;
          playerEnt.vy = dx !== 0 || dy !== 0 ? (dy / len) * (pSpd * 0.72) : 0;
          playerEnt.aimX = playerEnt.dir;
          playerEnt.aimY = 0;
          if (justJumped && (playerEnt.z ?? 0) === 0) {
            playerEnt.vz = 280;
            playSound('jump');
          }
          if ((playerEnt.z ?? 0) > 0 || (playerEnt.vz ?? 0) !== 0) {
            playerEnt.z = (playerEnt.z ?? 0) + (playerEnt.vz ?? 0) * dt;
            playerEnt.vz = (playerEnt.vz ?? 0) - 900 * dt;
            if ((playerEnt.z ?? 0) <= 0) {
              playerEnt.z = 0;
              playerEnt.vz = 0;
            }
          }
        } else {
          // topdown or shmup
          let dx = 0;
          let dy = 0;
          if (moveLeft) dx -= 1;
          if (moveRight) dx += 1;
          if (moveUp) dy -= 1;
          if (moveDown) dy += 1;

          if (world.mode === 'shmup' && pointerDown && dx === 0 && dy === 0) {
            const tx = pointerWorldX - playerEnt.w / 2;
            const ty = pointerWorldY - playerEnt.h / 2;
            const pdx = tx - playerEnt.x;
            const pdy = ty - playerEnt.y;
            const pd = Math.hypot(pdx, pdy);
            if (pd > 6) {
              dx = pdx / pd;
              dy = pdy / pd;
            }
          }

          const len = Math.hypot(dx, dy) || 1;
          playerEnt.vx =
            dx !== 0 || dy !== 0
              ? (dx / len) * pSpd
              : playerDashTimer > 0
                ? (playerEnt.aimX || playerEnt.dir) * pSpd
                : 0;
          playerEnt.vy =
            dx !== 0 || dy !== 0
              ? (dy / len) * pSpd
              : playerDashTimer > 0
                ? (playerEnt.aimY || 0) * pSpd
                : 0;
          if (world.mode === 'shmup') {
            playerEnt.aimX = 0;
            playerEnt.aimY = -1;
          } else if (pointerDown && ctrl?.mouseAim !== false) {
            playerEnt.aimX = pointerWorldX - (playerEnt.x + playerEnt.w / 2);
            playerEnt.aimY = pointerWorldY - (playerEnt.y + playerEnt.h / 2);
            if (playerEnt.aimX !== 0) playerEnt.dir = playerEnt.aimX >= 0 ? 1 : -1;
          } else if (dx !== 0 || dy !== 0) {
            playerEnt.aimX = dx;
            playerEnt.aimY = dy;
            if (dx !== 0) playerEnt.dir = dx > 0 ? 1 : -1;
          }
        }

        if (
          world.mode !== 'shmup' &&
          (Math.abs(playerEnt.vx) > 35 || Math.abs(playerEnt.vy) > 35) &&
          (world.mode !== 'platformer' || playerEnt.onGround) &&
          Math.random() < dt * 11
        ) {
          particles.push({
            x: playerEnt.x + playerEnt.w / 2 - playerEnt.dir * 6,
            y: playerEnt.y + playerEnt.h - 2,
            vx: -playerEnt.dir * (18 + Math.random() * 20),
            vy: -14 - Math.random() * 14,
            color: 'rgba(226, 232, 240, 0.55)',
            size: 3 + Math.random() * 2,
            life: 0.24,
          });
        }

        // Melee attack (поддержка удара в сторону курсора при клике ЛКМ)
        if (meleePressed && playerMeleeCd <= 0) {
          if (brawlerMouseCombat && pointerDown) {
            const cx = playerEnt.x + playerEnt.w / 2;
            playerEnt.dir = pointerWorldX >= cx ? 1 : -1;
          }
          playerMeleeCd = 0.26;
          const reach = 38;
          const mx =
            playerEnt.dir >= 0 ? playerEnt.x + playerEnt.w - 4 : playerEnt.x - reach + 4;
          const my = playerEnt.y - 2;
          const mh = playerEnt.h + 4;
          meleeArcs.push({ x: mx, y: my, w: reach, h: mh, dir: playerEnt.dir, life: 0.14 });
          playSound('click');

          for (const e of ents) {
            if (e.dead) continue;
            const et = findType(e.typeId);
            if (et?.kind !== 'enemy') continue;
            if (rectsOverlap(mx, my, reach, mh, e.x, e.y, e.w, e.h)) {
              const dmg = ctrl?.meleeDamage ?? 26;
              e.hp -= dmg;
              e.hitFlash = 0.16;
              e.x += playerEnt.dir * 12;
              addFloat(e.x + e.w / 2, e.y - 6, `-${dmg}`, '#FFFFFF');
              playSound('hit');
              spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#FACC15', 5);
              if (e.hp <= 0) killEnemy(e);
            }
          }
        }

        // Shoot weapon (с поддержкой прицеливания ПКМ и конечного запаса патронов ammo)
        if (shootPressed && playerShootCd <= 0 && activeWeaponTypeId) {
          const bType = findType(activeWeaponTypeId);
          playerShootCd = bType?.fireRate ?? 0.22;
          if (vars.ammo !== undefined && vars.ammo <= 0) {
            playerShootCd = 0.35;
            addFloat(playerEnt.x + playerEnt.w / 2, playerEnt.y - 10, 'Нет патронов!', '#F87171');
            playSound('click');
          } else {
            if (vars.ammo !== undefined) {
              vars.ammo = Math.max(0, vars.ammo - 1);
            }
            const usePointerAim =
              world.mode !== 'shmup' &&
              ((brawlerMouseCombat && pointerRightDown) || (!brawlerMouseCombat && pointerDown && ctrl?.mouseAim !== false));
            const aimX =
              world.mode === 'shmup'
                ? 0
                : usePointerAim
                  ? pointerWorldX - (playerEnt.x + playerEnt.w / 2)
                  : playerEnt.aimX !== 0
                    ? playerEnt.aimX
                    : playerEnt.dir || 1;
            const aimY =
              world.mode === 'shmup'
                ? -1
                : usePointerAim
                  ? pointerWorldY - (playerEnt.y + playerEnt.h / 2)
                  : playerEnt.aimY || 0;
            if (usePointerAim && aimX !== 0) {
              playerEnt.dir = aimX >= 0 ? 1 : -1;
            }
            fireWeapon(playerEnt, activeWeaponTypeId, true, aimX, aimY);
          }
        }
      }

      // Enemy AI & projectile update
      for (const e of ents) {
        if (e.dead || e === playerEnt) continue;
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
        const t = findType(e.typeId);
        if (!t) continue;

        if (t.kind === 'bullet') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.life !== undefined) {
            e.life -= dt;
            if (e.life <= 0) e.dead = true;
          }
          if (e.x < -60 || e.y < -60 || e.x > lvl.width + 60 || e.y > lvl.height + 60) {
            e.dead = true;
          }
          continue;
        }

        if (t.kind === 'pickup' && world.mode === 'shmup') {
          e.y += 62 * dt;
          if (e.y > lvl.height + 40) e.dead = true;
          continue;
        }

        if (t.kind !== 'enemy') continue;

        const ai = t.ai ?? 'patrol';
        const spd = t.speed ?? 75;
        e.aiTimer += dt;
        e.fireCd -= dt;

        const px = playerEnt ? playerEnt.x + playerEnt.w / 2 : lvl.width / 2;
        const py = playerEnt ? playerEnt.y + playerEnt.h / 2 : lvl.height / 2;
        const ex = e.x + e.w / 2;
        const ey = e.y + e.h / 2;
        const dist = Math.hypot(px - ex, py - ey);

        if (ai === 'patrol') {
          e.vx = e.dir * spd;
          if (world.mode === 'platformer' && t.gravity !== false) {
            e.vy += (world.gravity || 920) * dt;
          }
          if (e.x <= 8) e.dir = 1;
          if (e.x + e.w >= lvl.width - 8) e.dir = -1;
        } else if (ai === 'chase') {
          if (dist < (t.range ?? 420)) {
            if (world.mode === 'platformer') {
              e.dir = px >= ex ? 1 : -1;
              e.vx = e.dir * spd;
              e.vy += (world.gravity || 920) * dt;
              if (e.onGround && py < ey - 28 && e.aiTimer > 1.2) {
                e.vy = -340;
                e.aiTimer = 0;
              }
            } else {
              const ang = Math.atan2(py - ey, px - ex);
              e.vx = Math.cos(ang) * spd;
              e.vy = Math.sin(ang) * spd;
              e.dir = e.vx >= 0 ? 1 : -1;
            }
          } else {
            e.vx = 0;
            if (world.mode === 'platformer') e.vy += (world.gravity || 920) * dt;
          }
        } else if (ai === 'brawler') {
          if (dist < (t.range ?? 520)) {
            const targetX = px + (ex > px ? 26 : -26);
            const dx = targetX - ex;
            const dy = py - ey;
            const d = Math.hypot(dx, dy) || 1;
            e.vx = Math.abs(dx) > 8 ? (dx / d) * spd : 0;
            e.vy = Math.abs(dy) > 4 ? (dy / d) * (spd * 0.72) : 0;
            e.dir = px >= ex ? 1 : -1;
          } else {
            e.vx = 0;
            e.vy = 0;
          }
        } else if (ai === 'flyer') {
          if (world.mode === 'shmup') {
            const speedRamp = world.endless ? Math.min(2.35, 1 + totalTime * 0.015) : 1;
            e.vy = Math.max(52, spd * 0.65 * speedRamp);
            e.vx = Math.sin(e.aiTimer * 2.8) * (spd * 0.92);
            if (e.x < 10) e.vx = Math.abs(e.vx);
            if (e.x + e.w > lvl.width - 10) e.vx = -Math.abs(e.vx);
            if (e.y > lvl.height + 44) e.dead = true;
            if (e.fireCd <= 0 && e.y > 0 && e.y < lvl.height - 80) {
              e.fireCd = t.fireRate ?? 1.75;
              const bId = t.bullet ?? world.types.find((x) => x.kind === 'bullet')?.id;
              if (bId) {
                fireWeapon(e, bId, false, (px - ex) * 0.35, 250, t.spread, t.bulletSpeed ?? 235);
              }
            }
          } else if (dist < (t.range ?? 460)) {
            const ang = Math.atan2(py - ey, px - ex);
            e.vx = Math.cos(ang) * spd;
            e.vy = Math.sin(ang) * spd + Math.sin(e.aiTimer * 4) * 35;
            e.dir = e.vx >= 0 ? 1 : -1;
          } else {
            e.vx = Math.cos(e.aiTimer * 1.5) * spd * 0.6;
            e.vy = Math.sin(e.aiTimer * 3) * 40;
          }
        } else if (ai === 'drift') {
          if (world.mode === 'shmup') {
            const speedRamp = world.endless ? Math.min(2.4, 1 + totalTime * 0.016) : 1;
            e.vy = spd * speedRamp;
            e.vx = Math.sin(e.aiTimer * 2.2) * (spd * 0.42);
            if (e.y > lvl.height + 44) e.dead = true;
          } else {
            if (e.vx === 0 && e.vy === 0) {
              e.vx = e.dir * spd;
            }
            if (e.x < 8 || e.x + e.w > lvl.width - 8) e.vx = -e.vx;
            if (e.y < 8 || e.y + e.h > lvl.height - 8) e.vy = -e.vy;
          }
        } else if (ai === 'shooter' || ai === 'turret') {
          if (ai === 'shooter') {
            if (world.mode === 'shmup') {
              e.vy = Math.min(40, spd * 0.5);
              e.vx = Math.sin(e.aiTimer * 2) * spd;
              if (e.x < 12) e.vx = Math.abs(e.vx);
              if (e.x + e.w > lvl.width - 12) e.vx = -Math.abs(e.vx);
              if (e.y > lvl.height + 40) e.dead = true;
            } else if (world.mode === 'platformer') {
              e.vx = e.dir * spd * 0.65;
              e.vy += (world.gravity || 920) * dt;
            } else {
              const keepDist = 170;
              if (dist > keepDist && dist < (t.range ?? 480)) {
                e.vx = ((px - ex) / dist) * spd;
                e.vy = ((py - ey) / dist) * spd;
              } else if (dist < 110) {
                e.vx = (-(px - ex) / dist) * spd * 0.7;
                e.vy = (-(py - ey) / dist) * spd * 0.7;
              } else {
                e.vx = 0;
                e.vy = 0;
              }
            }
          }
          e.dir = px >= ex ? 1 : -1;
          if (e.fireCd <= 0 && dist < (t.range ?? 520)) {
            e.fireCd = t.fireRate ?? 1.45;
            const bId = t.bullet ?? world.types.find((x) => x.kind === 'bullet')?.id;
            if (bId) {
              const aimDx = world.mode === 'shmup' && ai === 'shooter' ? (px - ex) * 0.35 : px - ex;
              const aimDy = world.mode === 'shmup' && ai === 'shooter' ? 240 : py - ey;
              fireWeapon(e, bId, false, aimDx, aimDy, t.spread, t.bulletSpeed ?? 240);
            }
          }
        } else if (ai === 'boss') {
          e.dir = px >= ex ? 1 : -1;
          if (world.mode === 'shmup') {
            e.vx = Math.sin(e.aiTimer * 1.4) * spd;
            if (e.x < 18) e.vx = Math.abs(e.vx);
            if (e.x + e.w > lvl.width - 18) e.vx = -Math.abs(e.vx);
            e.vy = e.y < 52 ? 42 : Math.sin(e.aiTimer * 1.1) * 16;
          } else if (world.mode === 'platformer') {
            e.vx = Math.sin(e.aiTimer * 1.6) * spd;
            e.vy += (world.gravity || 920) * dt;
            if (e.onGround && Math.floor(e.aiTimer) % 3 === 0 && e.vy === 0) {
              e.vy = -380;
            }
          } else {
            if (dist > 140) {
              e.vx = ((px - ex) / Math.max(1, dist)) * spd;
              e.vy = ((py - ey) / Math.max(1, dist)) * spd;
            } else {
              e.vx = Math.cos(e.aiTimer * 2) * spd;
              e.vy = Math.sin(e.aiTimer * 2) * spd;
            }
          }
          if (e.fireCd <= 0) {
            e.fireCd = t.fireRate ?? 1.25;
            const bId = t.bullet ?? world.types.find((x) => x.kind === 'bullet')?.id;
            if (bId) {
              fireWeapon(
                e,
                bId,
                false,
                world.mode === 'shmup' ? 0 : px - ex,
                world.mode === 'shmup' ? 1 : py - ey,
                t.spread ?? 3,
                t.bulletSpeed ?? 250,
              );
            }
          }
        }
      }

      // Move & resolve solids for dynamic entities (player + non-flyer/non-drift/non-bullet enemies)
      const solids = ents.filter((s) => !s.dead && isSolidAt(s));
      const platforms = ents.filter((s) => !s.dead && findType(s.typeId)?.kind === 'platform');

      for (const e of ents) {
        if (e.dead) continue;
        const t = findType(e.typeId);
        if (!t || (t.kind !== 'player' && t.kind !== 'enemy')) continue;

        const ignoreSolids = t.kind === 'enemy' && (t.ai === 'flyer' || t.ai === 'drift');
        // X axis
        e.x += e.vx * dt;
        e.x = Math.max(0, Math.min(lvl.width - e.w, e.x));
        if (!ignoreSolids) {
          for (const s of solids) {
            if (s === e) continue;
            if (rectsOverlap(e.x, e.y, e.w, e.h, s.x, s.y, s.w, s.h)) {
              // Key auto-unlock check for player touching locked door
              const st = findType(s.typeId);
              if (e === playerEnt && st?.kind === 'door' && s.locked && (vars.keys ?? 0) > 0) {
                vars.keys -= 1;
                s.locked = false;
                playSound('pickup');
                addFloat(s.x + s.w / 2, s.y - 6, 'Шлюз открыт!', '#4ADE80');
                continue;
              }
              if (e.vx > 0) {
                e.x = s.x - e.w;
                if (t.kind === 'enemy') e.dir = -1;
              } else if (e.vx < 0) {
                e.x = s.x + s.w;
                if (t.kind === 'enemy') e.dir = 1;
              }
            }
          }
        }

        // Y axis
        const prevBottom = e.y + e.h;
        e.y += e.vy * dt;
        e.onGround = false;

        if (world.mode === 'brawler') {
          const minY = lvl.floorTop ?? Math.floor(lvl.height * 0.44);
          e.y = Math.max(minY, Math.min(lvl.height - e.h - 4, e.y));
        } else if (world.mode === 'shmup' && t.kind === 'enemy' && t.ai !== 'boss') {
          // В космическом шутере метеоры и корабли свободно пролетают вниз за край экрана и исчезают
          if (e.y > lvl.height + 44) {
            e.dead = true;
          }
        } else {
          if (e.y < 0) {
            e.y = 0;
            if (e.vy < 0) e.vy = 0;
          }
          if (e.y + e.h > lvl.height) {
            e.y = lvl.height - e.h;
            e.vy = 0;
            e.onGround = true;
          }
        }

        if (!ignoreSolids) {
          for (const s of solids) {
            if (s === e) continue;
            if (rectsOverlap(e.x, e.y, e.w, e.h, s.x, s.y, s.w, s.h)) {
              const st = findType(s.typeId);
              if (e === playerEnt && st?.kind === 'door' && s.locked && (vars.keys ?? 0) > 0) {
                vars.keys -= 1;
                s.locked = false;
                playSound('pickup');
                addFloat(s.x + s.w / 2, s.y - 6, 'Шлюз открыт!', '#4ADE80');
                continue;
              }
              if (e.vy > 0) {
                e.y = s.y - e.h;
                const sType = findType(s.typeId);
                const bounceVal = s.customProps?.bounce ?? sType?.bounce ?? t.bounce ?? 0;
                if (bounceVal > 0 && world.mode === 'platformer') {
                  e.vy = -(world.jump || 440) * Math.max(0.7, bounceVal);
                  e.onGround = false;
                  if (e === playerEnt) playSound('jump');
                } else {
                  e.vy = 0;
                  e.onGround = true;
                }
              } else if (e.vy < 0) {
                e.y = s.y + s.h;
                e.vy = 0;
              }
            }
          }

          if (world.mode === 'platformer' && e.vy >= 0) {
            for (const p of platforms) {
              if (
                prevBottom <= p.y + 8 &&
                e.y + e.h >= p.y &&
                e.x + e.w > p.x + 2 &&
                e.x < p.x + p.w - 2
              ) {
                e.y = p.y - e.h;
                const pType = findType(p.typeId);
                const bounceVal = p.customProps?.bounce ?? pType?.bounce ?? 0;
                if (bounceVal > 0) {
                  e.vy = -(world.jump || 440) * Math.max(0.7, bounceVal);
                  e.onGround = false;
                  if (e === playerEnt) playSound('jump');
                } else {
                  e.vy = 0;
                  e.onGround = true;
                }
              }
            }
          }
        }
      }

      // Bullet collisions & player interactions
      for (const b of ents) {
        if (b.dead) continue;
        const bt = findType(b.typeId);
        if (bt?.kind !== 'bullet') continue;

        for (const s of solids) {
          if (rectsOverlap(b.x, b.y, b.w, b.h, s.x, s.y, s.w, s.h)) {
            b.dead = true;
            spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#94A3B8', 3);
            break;
          }
        }
        if (b.dead) continue;

        if (b.fromPlayer) {
          for (const enemy of ents) {
            if (enemy.dead) continue;
            const et = findType(enemy.typeId);
            if (et?.kind !== 'enemy') continue;
            if (rectsOverlap(b.x, b.y, b.w, b.h, enemy.x, enemy.y, enemy.w, enemy.h)) {
              b.dead = true;
              const dmg = bt.damage ?? 20;
              enemy.hp -= dmg;
              enemy.hitFlash = 0.14;
              addFloat(enemy.x + enemy.w / 2, enemy.y - 4, `-${dmg}`, '#FACC15');
              playSound('hit');
              spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#22D3EE', 4);
              runTrigger('collide', b.typeId, enemy.typeId, b, enemy);
              if (enemy.hp <= 0) killEnemy(enemy);
              break;
            }
          }
        } else if (playerEnt) {
          if (
            rectsOverlap(
              b.x,
              b.y,
              b.w,
              b.h,
              playerEnt.x + 3,
              playerEnt.y + 3,
              playerEnt.w - 6,
              playerEnt.h - 6,
            )
          ) {
            b.dead = true;
            damagePlayer(bt.damage ?? 12);
          }
        }
      }

      // Player vs pickups, hazards, checkpoints, enemies, goals, custom collide events
      if (playerEnt) {
        for (const other of ents) {
          if (other.dead || other === playerEnt) continue;
          const ot = findType(other.typeId);
          if (!ot || ot.kind === 'bullet' || ot.kind === 'decor') continue;
          if (!rectsOverlap(playerEnt.x, playerEnt.y, playerEnt.w, playerEnt.h, other.x, other.y, other.w, other.h)) {
            continue;
          }

          runTrigger('collide', playerEnt.typeId, other.typeId, playerEnt, other);
          if (other.dead || gameOverState !== 'playing') continue;

          if (ot.kind === 'pickup') {
            other.dead = true;
            playSound('pickup');
            if (ot.score) {
              vars.score = (vars.score ?? 0) + ot.score;
              addFloat(other.x + other.w / 2, other.y - 4, `+${ot.score}`, '#FACC15');
            }
            if (ot.heal) {
              playerEnt.hp = Math.min(playerEnt.maxHp, playerEnt.hp + ot.heal);
              addFloat(other.x + other.w / 2, other.y - 12, `+${ot.heal} HP`, '#4ADE80');
            }
            if (ot.weapon) {
              activeWeaponTypeId = ot.weapon;
              const wt = findType(ot.weapon);
              addFloat(other.x + other.w / 2, other.y - 12, wt?.name ?? 'Оружие+', '#22D3EE');
            }
            if (ot.givesVar) {
              const inc = ot.givesVar === 'ammo' ? Math.max(6, ot.score ? Math.round(ot.score / 2) : 8) : 1;
              vars[ot.givesVar] = (vars[ot.givesVar] ?? 0) + inc;
              if (ot.givesVar === 'keys') {
                addFloat(other.x + other.w / 2, other.y - 10, 'Ключ +1', '#38BDF8');
              } else if (ot.givesVar === 'ammo') {
                addFloat(other.x + other.w / 2, other.y - 10, `Патроны +${inc}`, '#38BDF8');
              }
            }
          } else if (ot.kind === 'checkpoint') {
            if (spawnX !== other.x || spawnY !== other.y) {
              spawnX = other.x;
              spawnY = other.y;
              addFloat(other.x + other.w / 2, other.y - 8, 'Чекпоинт', '#4ADE80');
              playSound('click');
            }
          } else if (ot.kind === 'hazard') {
            const dmg = ot.damage ?? 20;
            damagePlayer(dmg, 0, world.mode === 'platformer' ? -220 : 0);
          } else if (ot.kind === 'enemy') {
            if ((playerEnt.z ?? 0) > 16) continue;
            const dmg = ot.damage ?? 15;
            const push = playerEnt.x < other.x ? -180 : 180;
            damagePlayer(dmg, push, world.mode === 'platformer' ? -180 : 0);
          } else if (ot.kind === 'goal') {
            const hasCustomGoal = world.events.some(
              (ev) =>
                ev.enabled !== false &&
                ev.trigger.kind === 'collide' &&
                (ev.trigger.a === ot.id || ev.trigger.b === ot.id),
            );
            if (!hasCustomGoal) {
              if (levelIdx + 1 < world.levels.length) {
                playSound('win');
                loadLevel(levelIdx + 1, true);
                return;
              } else {
                endGame('won');
                return;
              }
            }
          }
        }
      }

      // Cleanup dead entities
      ents = ents.filter((e) => !e.dead);

      // Check allKilled trigger
      const remainingEnemies = ents.filter((e) => findType(e.typeId)?.kind === 'enemy').length;
      if (hadEnemiesOnLevel && remainingEnemies === 0 && !allKilledFiredForLevel) {
        allKilledFiredForLevel = true;
        runTrigger('allKilled');
      }

      // Particles, melee arcs & floating texts
      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      particles = particles.filter((p) => p.life > 0);

      for (const m of meleeArcs) {
        m.life -= dt;
      }
      meleeArcs = meleeArcs.filter((m) => m.life > 0);

      for (const f of floats) {
        f.y -= 28 * dt;
        f.life -= dt;
      }
      floats = floats.filter((f) => f.life > 0);

      // Smooth camera follow
      if (playerEnt) {
        const targetX = Math.max(0, Math.min(lvl.width - VIEW_W, playerEnt.x + playerEnt.w / 2 - VIEW_W / 2));
        const targetY = Math.max(0, Math.min(lvl.height - VIEW_H, playerEnt.y + playerEnt.h / 2 - VIEW_H / 2));
        camX += (targetX - camX) * Math.min(1, dt * 8);
        camY += (targetY - camY) * Math.min(1, dt * 8);
      }
    };

    const drawScene = () => {
      const lvl = currentLevel();
      ctx.imageSmoothingEnabled = false;

      // Background fill
      ctx.fillStyle = lvl.bg || '#161B22';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      const shakeX = shakeTimer > 0 ? (Math.random() - 0.5) * 8 : 0;
      const shakeY = shakeTimer > 0 ? (Math.random() - 0.5) * 8 : 0;

      ctx.save();
      ctx.translate(-Math.round(camX - shakeX), -Math.round(camY - shakeY));

      // Background styles (многослойные задники уровня Яндекс Игр + мем-пасхалки)
      if (lvl.bgStyle === 'grid') {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, lvl.height);
        bgGrad.addColorStop(0, '#0F161D');
        bgGrad.addColorStop(0.55, '#17212B');
        bgGrad.addColorStop(1, '#10171E');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, lvl.width, lvl.height);

        // Металлические опоры, серверные стойки и радары бункера
        for (let bx = 60; bx < lvl.width; bx += 220) {
          ctx.fillStyle = '#1E2A36';
          ctx.fillRect(bx, 0, 44, lvl.height);
          ctx.fillStyle = '#283848';
          ctx.fillRect(bx + 6, 0, 6, lvl.height);
          ctx.fillRect(bx + 32, 0, 6, lvl.height);
          // Световой конус сверху
          const spot = ctx.createRadialGradient(bx + 22, 48, 4, bx + 22, 90, 140);
          spot.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
          spot.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = spot;
          ctx.fillRect(bx - 110, 0, 264, 240);

          // Монитор / серверный шкаф на фоне
          ctx.fillStyle = '#121922';
          ctx.fillRect(bx + 68, 128, 96, 62);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          ctx.strokeRect(bx + 68, 128, 96, 62);
          ctx.fillStyle = Math.floor(totalTime * 2 + bx) % 2 === 0 ? '#22C55E' : '#38BDF8';
          ctx.fillRect(bx + 76, 138, 12, 5);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
          ctx.fillRect(bx + 76, 150, 78, 30);
        }

        // Индустриальная сетка-обшивка
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
        ctx.lineWidth = 1;
        for (let x = 0; x <= lvl.width; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, lvl.height);
          ctx.stroke();
        }
        for (let y = 0; y <= lvl.height; y += 48) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(lvl.width, y);
          ctx.stroke();
        }
      } else if (lvl.bgStyle === 'stars') {
        const sg = ctx.createLinearGradient(0, 0, 0, lvl.height);
        sg.addColorStop(0, '#060B16');
        sg.addColorStop(0.5, '#0D1729');
        sg.addColorStop(1, '#09121F');
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, lvl.width, lvl.height);
        // Космическая туманность (мягкое бирюзово-золотое свечение без дешёвого фиолета)
        const neb1 = ctx.createRadialGradient(lvl.width * 0.28, 120, 12, lvl.width * 0.28, 120, 190);
        neb1.addColorStop(0, 'rgba(33, 160, 56, 0.16)');
        neb1.addColorStop(1, 'rgba(33, 160, 56, 0)');
        ctx.fillStyle = neb1;
        ctx.fillRect(0, 0, lvl.width, lvl.height);
        // Далёкая планета с кольцом
        const px = Math.min(lvl.width - 130, 520);
        ctx.fillStyle = '#1E3A5F';
        ctx.beginPath();
        ctx.arc(px, 110, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(px, 112, 68, 14, -0.22, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(226,232,240,0.78)';
        for (const st of stars) {
          ctx.fillRect(Math.round(st.x), Math.round(st.y), st.s, st.s);
        }
      } else if (lvl.bgStyle === 'sky' || lvl.bgStyle === 'night' || lvl.bgStyle === 'snow') {
        const isNight = lvl.bgStyle === 'night';
        const isSnow = lvl.bgStyle === 'snow';
        const skyGrad = ctx.createLinearGradient(0, 0, 0, lvl.height);
        if (isNight) {
          skyGrad.addColorStop(0, '#0D1526');
          skyGrad.addColorStop(1, '#1E2D45');
        } else if (isSnow) {
          skyGrad.addColorStop(0, '#1B324B');
          skyGrad.addColorStop(1, '#2D4D6B');
        } else {
          skyGrad.addColorStop(0, '#1B4965');
          skyGrad.addColorStop(0.55, '#2C6E7F');
          skyGrad.addColorStop(1, '#1E3E33');
        }
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, lvl.width, lvl.height);

        if (isNight || isSnow) {
          ctx.fillStyle = 'rgba(241,245,249,0.7)';
          for (const st of stars) {
            ctx.fillRect(Math.round(st.x), Math.round(st.y), st.s, st.s);
          }
          // Луна
          ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.beginPath();
          ctx.arc(Math.min(lvl.width - 140, 560), 78, 28, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Мягкое солнце и пушистые облака
          ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
          ctx.beginPath();
          ctx.arc(160, 82, 46, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          for (let cx = 80; cx < lvl.width; cx += 230) {
            const cy = 62 + ((cx / 230) % 2) * 24;
            ctx.beginPath();
            ctx.arc(cx, cy, 20, 0, Math.PI * 2);
            ctx.arc(cx + 22, cy - 8, 26, 0, Math.PI * 2);
            ctx.arc(cx + 46, cy, 20, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Далёкие холмы и силуэт замка на горизонте
        ctx.fillStyle = isNight ? '#162436' : '#18362B';
        ctx.beginPath();
        ctx.moveTo(0, lvl.height);
        for (let hx = 0; hx <= lvl.width + 120; hx += 120) {
          ctx.quadraticCurveTo(hx + 60, lvl.height - 155 - ((hx / 120) % 2) * 35, hx + 120, lvl.height - 105);
        }
        ctx.lineTo(lvl.width, lvl.height);
        ctx.closePath();
        ctx.fill();

        for (let tx = 280; tx < lvl.width; tx += 460) {
          ctx.fillStyle = isNight ? '#111A29' : '#122921';
          ctx.fillRect(tx, lvl.height - 210, 48, 120);
          ctx.fillRect(tx + 48, lvl.height - 180, 62, 90);
          ctx.fillRect(tx + 110, lvl.height - 224, 42, 134);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.5)';
          ctx.fillRect(tx + 18, lvl.height - 184, 10, 14);
          ctx.fillRect(tx + 125, lvl.height - 196, 10, 14);
        }
      } else if (lvl.bgStyle === 'city') {
        const floorTop = lvl.floorTop ?? Math.floor(lvl.height * 0.44);
        const skyG = ctx.createLinearGradient(0, 0, 0, floorTop);
        skyG.addColorStop(0, '#0B1220');
        skyG.addColorStop(1, '#1A273E');
        ctx.fillStyle = skyG;
        ctx.fillRect(0, 0, lvl.width, floorTop);

        for (let bx = 10, bi = 0; bx < lvl.width; bx += 78, bi += 1) {
          const bh = 68 + ((bi * 37) % 88);
          const bw = 58 + ((bi * 19) % 18);
          const by = floorTop - bh - 18;
          ctx.fillStyle = bi % 2 === 0 ? '#182235' : '#1E2B40';
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = bi % 3 === 0 ? 'rgba(250, 204, 21, 0.55)' : 'rgba(56, 189, 248, 0.45)';
          for (let wy = by + 10; wy < floorTop - 28; wy += 16) {
            for (let wx = bx + 8; wx < bx + bw - 12; wx += 14) {
              if ((wx + wy + bi) % 5 !== 0) {
                ctx.fillRect(wx, wy, 7, 8);
              }
            }
          }
          // Неоновые вывески кибер-квартала
          if (bi % 4 === 1 && bh > 86) {
            const signs = ['CYBER LAB', 'SBER TECH', 'DRONE HUB', 'SECTOR 07'];
            const label = signs[bi % signs.length];
            const mbY = by + 10;
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(bx + 2, mbY, 74, 24);
            ctx.strokeStyle = '#21A038';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(bx + 2, mbY, 74, 24);
            ctx.fillStyle = '#4ADE80';
            ctx.font = 'bold 9px "Inter", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(label, bx + 39, mbY + 15);
          }
        }

        // Тротуар и бордюр
        ctx.fillStyle = '#334155';
        ctx.fillRect(0, floorTop - 22, lvl.width, 22);
        ctx.fillStyle = '#475569';
        for (let sx = 0; sx < lvl.width; sx += 48) {
          ctx.fillRect(sx, floorTop - 22, 46, 3);
          ctx.fillRect(sx, floorTop - 6, 46, 6);
        }

        // Дорожная плитка кибер-квартала + зебра
        ctx.fillStyle = '#1E242E';
        ctx.fillRect(0, floorTop, lvl.width, lvl.height - floorTop);
        for (let ty = floorTop + 4, row = 0; ty < lvl.height; ty += 32, row += 1) {
          const offset = (row % 2) * 26;
          for (let tx = -offset; tx < lvl.width; tx += 52) {
            ctx.fillStyle = (tx + row) % 3 === 0 ? '#262E3B' : '#212834';
            ctx.fillRect(tx + 1, ty + 1, 50, 30);
          }
        }
        // Фонари и зебра
        for (let lx = 110; lx < lvl.width; lx += 220) {
          ctx.fillStyle = '#64748B';
          ctx.fillRect(lx, floorTop - 72, 4, 54);
          ctx.fillStyle = '#FACC15';
          ctx.fillRect(lx - 4, floorTop - 74, 12, 5);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.08)';
          ctx.beginPath();
          ctx.moveTo(lx + 2, floorTop - 68);
          ctx.lineTo(lx - 44, floorTop + 40);
          ctx.lineTo(lx + 48, floorTop + 40);
          ctx.closePath();
          ctx.fill();
        }
        for (let zx = 180; zx < lvl.width; zx += 340) {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
          for (let zy = floorTop + 26; zy < lvl.height - 20; zy += 26) {
            ctx.fillRect(zx, zy, 44, 14);
          }
        }
      } else if (lvl.bgStyle === 'mansion') {
        // Тёплый паркет старого особняка + бордюр стен + ковровая дорожка + мемные портреты
        ctx.fillStyle = '#2B1F18';
        ctx.fillRect(0, 0, lvl.width, lvl.height);
        for (let ty = 48, r = 0; ty < lvl.height - 24; ty += 24, r += 1) {
          const off = (r % 2) * 28;
          for (let tx = -off; tx < lvl.width; tx += 56) {
            ctx.fillStyle = (Math.floor(tx / 56) + r) % 2 === 0 ? '#3E2C20' : '#35251A';
            ctx.fillRect(tx + 1, ty + 1, 54, 22);
          }
        }
        // Стена холла сверху с позолоченными мем-портретами (с запасом под прокрутку камеры)
        ctx.fillStyle = '#1E1510';
        ctx.fillRect(0, 0, lvl.width, 64);
        ctx.fillRect(0, lvl.height - 24, lvl.width, 24);
        ctx.fillStyle = '#8B6244';
        ctx.fillRect(0, 62, lvl.width, 4);
        for (let px = 88, pi = 0; px < lvl.width - 80; px += 190, pi += 1) {
          ctx.fillStyle = '#D9A74A';
          ctx.fillRect(px - 3, 23, 42, 36);
          ctx.fillStyle = pi % 2 === 0 ? '#1E293B' : '#2E1F27';
          ctx.fillRect(px, 26, 36, 30);
          ctx.fillStyle = '#FDE68A';
          ctx.beginPath();
          ctx.arc(px + 18, 37, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(px + 11, 44, 14, 10);
        }
        // Ковровая дорожка через холл
        const midY = Math.floor(lvl.height / 2) - 46;
        ctx.fillStyle = '#5B1E28';
        ctx.fillRect(36, midY, lvl.width - 72, 92);
        ctx.strokeStyle = '#D9A74A';
        ctx.lineWidth = 3;
        ctx.strokeRect(40, midY + 4, lvl.width - 80, 84);
        // Тёплое свечение люстр
        for (let gx = 180; gx < lvl.width; gx += 280) {
          const lg = ctx.createRadialGradient(gx, midY + 46, 8, gx, midY + 46, 135);
          lg.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
          lg.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = lg;
          ctx.fillRect(gx - 140, midY - 95, 280, 280);
        }
      } else if (lvl.bgStyle === 'cave') {
        const isWarm = /2|3|1/.test(lvl.bg?.slice(1, 2) ?? '2');
        const cg = ctx.createLinearGradient(0, 0, 0, lvl.height);
        cg.addColorStop(0, '#140F16');
        cg.addColorStop(0.55, lvl.bg || '#26181A');
        cg.addColorStop(1, isWarm ? '#3B1912' : '#162834');
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, lvl.width, lvl.height);
        // Подземные каменные арки и колонны
        for (let ax = 40; ax < lvl.width; ax += 200) {
          ctx.fillStyle = 'rgba(15, 15, 18, 0.45)';
          ctx.fillRect(ax, 0, 32, lvl.height);
          ctx.beginPath();
          ctx.arc(ax + 100, 90, 68, Math.PI, 0);
          ctx.lineWidth = 18;
          ctx.strokeStyle = 'rgba(15, 15, 18, 0.36)';
          ctx.stroke();
        }
        // Сталактиты сверху
        ctx.fillStyle = '#120D10';
        for (let cx = 20; cx < lvl.width; cx += 64) {
          const sh = 24 + ((cx * 7) % 36);
          ctx.beginPath();
          ctx.moveTo(cx, 0);
          ctx.lineTo(cx + 26, 0);
          ctx.lineTo(cx + 13, sh);
          ctx.closePath();
          ctx.fill();
        }
        // Отблески магмы / кристаллов снизу
        const glow = ctx.createLinearGradient(0, lvl.height - 90, 0, lvl.height);
        glow.addColorStop(0, 'rgba(249, 115, 22, 0)');
        glow.addColorStop(1, isWarm ? 'rgba(249, 115, 22, 0.22)' : 'rgba(56, 189, 248, 0.18)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, lvl.height - 90, lvl.width, 90);
      }

      if (world.mode === 'brawler') {
        const floorTop = lvl.floorTop ?? Math.floor(lvl.height * 0.44);
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(0, floorTop, lvl.width, lvl.height - floorTop);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(0, floorTop, lvl.width, 2);
      }

      // Draw entities sorted by layer (decor/solids first, then y-order for brawler/topdown)
      const sorted = [...ents].sort((a, b) => {
        const ka = findType(a.typeId)?.kind ?? 'decor';
        const kb = findType(b.typeId)?.kind ?? 'decor';
        const rank = (k: string) =>
          k === 'decor' ? 0 : k === 'solid' || k === 'platform' || k === 'door' ? 1 : k === 'bullet' ? 4 : 3;
        const ra = rank(ka);
        const rb = rank(kb);
        if (ra !== rb) return ra - rb;
        return a.y + a.h - (b.y + b.h);
      });

      let activeBoss: { name: string; hp: number; maxHp: number } | null = null;

      for (const e of sorted) {
        const t = findType(e.typeId);
        if (!t) continue;
        if (t.kind === 'door' && !e.locked) continue;

        if (t.kind === 'enemy' && t.ai === 'boss') {
          activeBoss = { name: t.name, hp: Math.max(0, e.hp), maxHp: e.maxHp };
        }

        // Player invulnerability blink
        if (e === playerEnt && playerInvuln > 0 && Math.floor(totalTime * 18) % 2 === 0) {
          continue;
        }

        const sprite = spriteMap.get(t.sprite) ?? ARCADE_SPRITE_PRESETS[0];
        const fps = sprite.fps ?? 4;
        const frameIdx = Math.floor(totalTime * fps) % Math.max(1, sprite.frames.length);
        const uploadedImg = sprite.image ? getLoadedSpriteImage(sprite.image) : null;
        const sprSource: CanvasImageSource = uploadedImg ?? renderSpriteToCanvas(sprite, frameIdx);
        ctx.imageSmoothingEnabled = Boolean(uploadedImg);

        const drawY = e.y - (e.z ?? 0);

        // Shadow under brawler entities
        if (world.mode === 'brawler' && (t.kind === 'player' || t.kind === 'enemy')) {
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(Math.round(e.x + 4), Math.round(e.y + e.h - 4), Math.max(8, e.w - 8), 5);
        }

        if (t.kind === 'bullet' && e.fromPlayer && world.mode === 'shmup') {
          const lx = Math.round(e.x + e.w / 2);
          const ly = Math.round(drawY);
          const lh = Math.max(24, Math.round(e.h));
          ctx.save();
          ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
          ctx.fillRect(lx - 4, ly - 2, 8, lh + 4);
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(lx - 2, ly, 4, lh);
          ctx.fillStyle = '#FEE2E2';
          ctx.fillRect(lx - 1, ly + 2, 2, Math.max(8, lh - 4));
          ctx.restore();
        } else if (t.tile && (e.w > t.w || e.h > t.h)) {
          const tw = Math.max(16, t.w);
          const th = Math.max(16, t.h);
          for (let tx = 0; tx < e.w; tx += tw) {
            for (let ty = 0; ty < e.h; ty += th) {
              const cw = Math.min(tw, e.w - tx);
              const ch = Math.min(th, e.h - ty);
              ctx.drawImage(sprSource, Math.round(e.x + tx), Math.round(drawY + ty), cw, ch);
            }
          }
        } else {
          const isActor = t.kind === 'player' || t.kind === 'enemy';
          const isFloatingLoot = t.kind === 'pickup' || t.kind === 'goal';
          const moveSpd = Math.hypot(e.vx, e.vy);
          const isMoving = moveSpd > 14;
          const airborne = world.mode === 'platformer' && !e.onGround;

          let animY = 0;
          let tilt = 0;
          let scaleX = 1;
          let scaleY = 1;

          if (isActor && world.mode !== 'shmup') {
            if (airborne) {
              scaleY = e.vy < 0 ? 1.08 : 0.94;
              scaleX = e.vy < 0 ? 0.94 : 1.06;
              tilt = e.dir * (e.vy < 0 ? -0.05 : 0.05);
            } else if (isMoving) {
              const stride = totalTime * 15 + e.uid;
              animY = -Math.abs(Math.sin(stride)) * 4;
              tilt = Math.sin(stride) * 0.085;
              scaleX = 1 + Math.sin(stride * 2) * 0.045;
              scaleY = 1 - Math.sin(stride * 2) * 0.045;
            } else {
              const breath = totalTime * 3.6 + e.uid;
              scaleY = 1 + Math.sin(breath) * 0.025;
              scaleX = 1 - Math.sin(breath) * 0.015;
            }
          } else if (isFloatingLoot) {
            animY = Math.sin(totalTime * 4.2 + e.uid) * 3;
          } else if (t.kind === 'decor' && /torch|fire/i.test(t.id + t.sprite)) {
            scaleY = 1 + Math.sin(totalTime * 14 + e.uid) * 0.06;
          }

          const flipX = e.dir < 0 && isActor && world.mode !== 'shmup' ? -1 : 1;
          let shmupRot = 0;
          if (world.mode === 'shmup' && uploadedImg) {
            if (t.kind === 'player' && /ship|rocket|jet|plane/i.test(t.sprite)) {
              shmupRot = -Math.PI / 2;
            } else if (t.kind === 'enemy' && /ship|rocket|jet|plane/i.test(t.sprite)) {
              shmupRot = Math.PI / 2;
            } else if (t.kind === 'bullet') {
              shmupRot = Math.atan2(e.vy || 0, e.vx || 0);
            }
          }
          ctx.save();
          if (shmupRot !== 0) {
            ctx.translate(Math.round(e.x + e.w / 2), Math.round(drawY + e.h / 2 + animY));
            ctx.rotate(shmupRot);
            ctx.scale(flipX * scaleX, scaleY);
            ctx.drawImage(sprSource, -e.w / 2, -e.h / 2, e.w, e.h);
          } else {
            ctx.translate(Math.round(e.x + e.w / 2), Math.round(drawY + e.h + animY));
            ctx.rotate(tilt);
            ctx.scale(flipX * scaleX, scaleY);
            ctx.drawImage(sprSource, -e.w / 2, -e.h, e.w, e.h);
          }
          ctx.restore();
        }

        if (e.hitFlash > 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          ctx.fillRect(Math.round(e.x), Math.round(drawY), e.w, e.h);
        }

        // Enemy HP mini bar
        if (t.kind === 'enemy' && e.hp < e.maxHp && t.ai !== 'boss') {
          const bw = e.w;
          ctx.fillStyle = '#141413';
          ctx.fillRect(Math.round(e.x), Math.round(drawY - 6), bw, 4);
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(
            Math.round(e.x),
            Math.round(drawY - 6),
            Math.max(1, Math.round((bw * e.hp) / Math.max(1, e.maxHp))),
            4,
          );
        }
      }

      // Melee arcs
      for (const m of meleeArcs) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.fillRect(Math.round(m.x), Math.round(m.y), m.w, m.h);
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2;
        ctx.strokeRect(Math.round(m.x), Math.round(m.y), m.w, m.h);
      }

      // Particles
      for (const p of particles) {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }

      // Floating text
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (const f of floats) {
        ctx.fillStyle = '#141413';
        ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
      }

      ctx.restore();

      // Boss health bar overlay
      if (activeBoss) {
        const bw = 320;
        const bx = (VIEW_W - bw) / 2;
        ctx.fillStyle = 'rgba(20, 20, 19, 0.88)';
        ctx.fillRect(bx - 6, 10, bw + 12, 24);
        ctx.strokeStyle = '#40403C';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx - 6, 10, bw + 12, 24);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(
          bx,
          24,
          Math.max(0, Math.round((bw * activeBoss.hp) / Math.max(1, activeBoss.maxHp))),
          6,
        );
        ctx.fillStyle = '#F4F4F2';
        ctx.font = 'bold 11px "Inter", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(activeBoss.name.toUpperCase(), bx, 21);
      }

      // Level / script banner (не перекрывает нижний UI-диалог)
      if (bannerTimer > 0 && bannerText) {
        const hasBottomUi = runtimeUi.some((u) => u.visible !== false && u.y > 260);
        const by = hasBottomUi ? 44 : VIEW_H - 44;
        ctx.fillStyle = 'rgba(20, 20, 19, 0.90)';
        ctx.fillRect(VIEW_W / 2 - 190, by, 380, 28);
        ctx.strokeStyle = '#1E823A';
        ctx.lineWidth = 1;
        ctx.strokeRect(VIEW_W / 2 - 190, by, 380, 28);
        ctx.fillStyle = '#F4F4F2';
        ctx.font = '600 12px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(bannerText, VIEW_W / 2, by + 18);
      }

      // Пользовательские UI-виджеты (интерфейс игры)
      for (const w of runtimeUi) {
        if (w.visible === false) continue;
        const txt = formatUiText(w.text || '');
        const x = Math.round(w.x);
        const y = Math.round(w.y);
        const accent = w.color || '#1E823A';
        const bg = w.bg || 'rgba(20, 20, 19, 0.86)';

        if (w.kind === 'bar') {
          const bw = Math.round(w.w ?? 160);
          const bh = Math.round(w.h ?? 20);
          const curVal =
            w.varName === 'hp'
              ? (playerEnt?.hp ?? 0)
              : w.varName === 'enemies'
                ? ents.filter((e) => findType(e.typeId)?.kind === 'enemy').length
                : (vars[w.varName ?? 'score'] ?? 0);
          const maxV = Math.max(
            1,
            w.varName === 'hp' ? (w.maxValue ?? playerEnt?.maxHp ?? 100) : (w.maxValue ?? 100),
          );
          const pct = Math.max(0, Math.min(1, curVal / maxV));
          ctx.fillStyle = bg;
          ctx.fillRect(x, y, bw, bh);
          ctx.fillStyle = accent;
          ctx.fillRect(x + 2, y + 2, Math.round((bw - 4) * pct), bh - 4);
          ctx.strokeStyle = '#40403C';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, bw, bh);
          if (txt) {
            ctx.fillStyle = '#F4F4F2';
            ctx.font = '600 11px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(txt, x + bw / 2, y + bh / 2 + 4);
          }
        } else if (w.kind === 'badge') {
          ctx.font = '600 12px "JetBrains Mono", monospace';
          const tw = Math.max(w.w ?? 0, Math.ceil(ctx.measureText(txt).width) + 18);
          const bh = Math.round(w.h ?? 24);
          ctx.fillStyle = bg;
          ctx.fillRect(x, y, tw, bh);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, tw, bh);
          ctx.fillStyle = '#F4F4F2';
          ctx.textAlign = 'left';
          ctx.fillText(txt, x + 9, y + bh / 2 + 4);
        } else if (w.kind === 'panel' || w.kind === 'dialog') {
          const pw = Math.round(w.w ?? 260);
          const ph = Math.round(w.h ?? 64);
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(x, y, pw, ph, 10);
          ctx.fillStyle = bg;
          ctx.fill();
          ctx.strokeStyle = w.kind === 'dialog' ? accent : '#40403C';
          ctx.lineWidth = w.kind === 'dialog' ? 2 : 1;
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = '#F4F4F2';
          ctx.font = '500 12px "Inter", sans-serif';
          ctx.textAlign = 'left';
          const lines = txt.split('\n');
          let ly = y + 20;
          const wrapW = w.id === 'ui_dialog' ? pw - 62 : pw - 20;
          for (const rawLine of lines) {
            const words = rawLine.split(' ');
            let curLine = '';
            for (const word of words) {
              const test = curLine ? `${curLine} ${word}` : word;
              if (ctx.measureText(test).width > wrapW && curLine) {
                if (ly <= y + ph - 8) ctx.fillText(curLine, x + 12, ly);
                curLine = word;
                ly += 16;
              } else {
                curLine = test;
              }
            }
            if (curLine && ly <= y + ph - 8) {
              ctx.fillText(curLine, x + 12, ly);
              ly += 16;
            }
          }
        } else if (w.kind === 'button') {
          const bw = Math.round(w.w ?? 128);
          const bh = Math.round(w.h ?? 30);
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(x, y, bw, bh, 8);
          ctx.fillStyle = w.bg || accent;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '600 12px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(txt || 'Кнопка', x + bw / 2, y + bh / 2 + 4);
        } else {
          // 'label'
          ctx.font = '700 13px "JetBrains Mono", monospace';
          ctx.textAlign = w.align ?? 'left';
          ctx.fillStyle = '#141413';
          ctx.fillText(txt, x + 1, y + 1);
          ctx.fillStyle = w.color || '#F4F4F2';
          ctx.fillText(txt, x, y);
        }
      }

      // Ситуативное достижение плейса (Сбер-тост)
      if (achToast) {
        const tw = 248;
        const th = 54;
        const tx = VIEW_W - tw - 12;
        const ty = activeBoss ? 44 : 12;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(tx, ty, tw, th, 10);
        ctx.fillStyle = 'rgba(20, 26, 22, 0.96)';
        ctx.fill();
        ctx.strokeStyle = '#21A038';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(tx + 8, ty + 11, 32, 32, 8);
        ctx.fillStyle = '#21A038';
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 14px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★', tx + 24, ty + 32);
        ctx.restore();
        ctx.fillStyle = '#4ADE80';
        ctx.font = 'bold 10px "Inter", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`ДОСТИЖЕНИЕ · +${achToast.rewardCoins} 🪙`, tx + 48, ty + 19);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 12px "Inter", sans-serif';
        ctx.fillText(achToast.title.slice(0, 26), tx + 48, ty + 36);
      }
    };

    let hudAccum = 0;
    const loop = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      stepSimulation(dt);
      drawScene();

      hudAccum += dt;
      if (hudAccum >= 0.1) {
        hudAccum = 0;
        const lvl = currentLevel();
        const enemiesLeft = ents.filter((e) => findType(e.typeId)?.kind === 'enemy').length;
        const hudVars: Array<{ name: string; value: number }> = [
          { name: 'Очки', value: Math.round(vars.score ?? 0) },
        ];
        if ((vars.keys ?? 0) > 0) {
          hudVars.push({ name: 'Ключи', value: vars.keys });
        }
        for (const v of world.variables) {
          if (v.hud && v.name !== 'score' && v.name !== 'keys') {
            const label = v.name === 'ammo' ? 'Патроны' : v.name;
            hudVars.push({ name: label, value: Math.round(vars[v.name] ?? 0) });
          }
        }
        const wt = findType(activeWeaponTypeId);
        const curScore = Math.round(vars.score ?? 0);
        const bestKey = `arcade-best-${world.mode}`;
        const bestVal = Math.max(curScore, Number(localStorage.getItem(bestKey) || 0));
        if (curScore > Number(localStorage.getItem(bestKey) || 0)) {
          localStorage.setItem(bestKey, String(curScore));
        }
        setHudState({
          hp: Math.round(playerEnt?.hp ?? 0),
          maxHp: Math.round(playerEnt?.maxHp ?? 100),
          levelIdx,
          levelName: lvl.name,
          totalLevels: world.levels.length,
          weaponName: wt?.name ?? 'Ближний бой',
          vars: hudVars,
          banner: bannerTimer > 0 ? bannerText : '',
          enemiesLeft,
          wave: endlessWave,
          bestScore: bestVal,
        });
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [world, spriteMap, typeMap, runId, onScore]);

  const setV = (key: keyof typeof virtualInputRef.current, val: boolean) => {
    virtualInputRef.current[key] = val;
  };

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Compact telemetry HUD bar */}
      {world.showTopHud !== false && (
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#141413] text-[#F4F4F2] border border-[#2C2C29] rounded-[6px] px-3 py-2 text-[12px]">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[#9E9E98] uppercase tracking-wider text-[10px]">HP</span>
            <div className="w-24 h-2.5 bg-[#2A2A27] rounded-[3px] overflow-hidden border border-[#3B3B37]">
              <div
                className="h-full bg-[#1E823A] transition-all duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (hudState.hp / Math.max(1, hudState.maxHp)) * 100))}%`,
                }}
              />
            </div>
            <span className="font-mono tabular-nums text-[12px]">
              {hudState.hp}/{hudState.maxHp}
            </span>
          </div>

          <span className="text-[#4A4A46]">|</span>
          <span className="font-mono tabular-nums text-[#D4D4CE]">
            {world.endless
              ? `Волна ${hudState.wave} · Рекорд: ${hudState.bestScore}`
              : `Ур. ${hudState.levelIdx + 1}/${hudState.totalLevels}: ${hudState.levelName}`}
          </span>
          <span className="text-[#4A4A46]">|</span>
          <span className="font-mono tabular-nums text-[#9E9E98]">
            Враги: <strong className="text-[#F4F4F2]">{hudState.enemiesLeft}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3">
          {hudState.vars.map((v) => (
            <span key={v.name} className="font-mono tabular-nums text-[#D4D4CE]">
              {v.name}: <strong className="text-[#4ADE80]">{v.value}</strong>
            </span>
          ))}
          <span className="px-1.5 py-0.5 bg-[#242422] border border-[#383834] rounded-[4px] text-[11px] font-mono text-[#D4D4CE]">
            {hudState.weaponName}
          </span>
          <button
            type="button"
            onClick={() => setRunId((n) => n + 1)}
            className="px-2 py-0.5 bg-[#242422] hover:bg-[#32322F] border border-[#444440] rounded-[4px] text-[11px] font-medium text-[#F4F4F2] cursor-pointer"
          >
            Заново
          </button>
        </div>
      </div>
      )}

      {/* Main 2D pixel-art canvas stage */}
      <div className="relative bg-[#141413] border border-[#2C2C29] rounded-[8px] overflow-hidden select-none flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={VIEW_W}
          height={VIEW_H}
          onContextMenu={(e) => e.preventDefault()}
          className={
            fullscreen
              ? 'w-full max-h-[calc(100vh-145px)] h-auto object-contain block cursor-crosshair'
              : 'w-full h-auto block cursor-crosshair'
          }
          style={{ imageRendering: 'pixelated' }}
        />

        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#141413]/85 flex flex-col items-center justify-center p-6 text-center">
            <div className="bg-[var(--bg-panel)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[8px] px-6 py-5 max-w-sm w-full">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1">
                {status === 'won' ? 'Миссия выполнена' : 'Поражение'}
              </div>
              <h3 className="text-[20px] font-bold tracking-[-0.02em] mb-2">
                {status === 'won'
                  ? 'Уровни пройдены'
                  : world.endless
                    ? `Достигнута волна ${hudState.wave}`
                    : 'Персонаж повержен'}
              </h3>
              <p className="text-[13px] text-[var(--text-secondary)] font-mono tabular-nums mb-4">
                Итоговый счёт: {hudState.vars.find((v) => v.name === 'Очки')?.value ?? 0}
                {world.endless ? ` · Рекорд: ${hudState.bestScore}` : ''}
              </p>
              <button
                type="button"
                onClick={() => setRunId((n) => n + 1)}
                className="w-full h-9 bg-[#1E823A] hover:bg-[#166B2F] text-[var(--text-inverse)] rounded-[6px] text-[13px] font-semibold cursor-pointer"
              >
                Играть снова
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Панель управления: клавиатура + сенсорный геймпад для телефона */}
      {!compact && world.controls?.showTouch !== false && (
        <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[6px] px-2.5 sm:px-3 py-2 space-y-2 select-none">
          <div className="hidden md:flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-secondary)] border-b border-[var(--border-subtle)] pb-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                {(world.controls?.left ?? 'A').toUpperCase()}/
                {(world.controls?.right ?? 'D').toUpperCase()} — движение
              </span>
              {world.mode === 'platformer' || world.mode === 'brawler' ? (
                <span>· {(world.controls?.jump ?? 'Пробел').toUpperCase()} — прыжок</span>
              ) : null}
              {world.controls?.allowDash !== false && (
                <span>· {(world.controls?.dash ?? 'Shift').toUpperCase()} — рывок</span>
              )}
              <span>
                · {world.mode === 'brawler' ? 'ЛКМ / ' : ''}
                {(world.controls?.melee ?? 'J').toUpperCase()} — удар
              </span>
              <span>
                · {world.mode === 'brawler' ? 'ПКМ / ' : 'Клик / '}
                {(world.controls?.shoot ?? 'K').toUpperCase()} — выстрел
              </span>
            </div>
            <span className="text-[10.5px] text-[var(--text-muted)] hidden md:inline">Мышь и клавиатура активны</span>
            <span className="text-[10.5px] text-[var(--text-muted)] md:hidden">Сенсорные кнопки ниже</span>
          </div>

          <div className="md:hidden flex items-center justify-between gap-2 touch-none">
            {/* Левая зона: крестовина D-Pad для телефона */}
            <div className="grid grid-cols-3 gap-1 shrink-0 sm:flex sm:items-center sm:gap-1.5">
              <div className="sm:hidden" />
              <button
                type="button"
                aria-label="Вверх"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setV('up', true);
                }}
                onPointerUp={() => setV('up', false)}
                onPointerLeave={() => setV('up', false)}
                onPointerCancel={() => setV('up', false)}
                className="w-11 h-10 sm:w-9 sm:h-9 bg-[var(--bg-recessed)] hover:bg-[var(--border-subtle)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] rounded-[6px] text-[15px] font-mono text-[var(--text-primary)] flex items-center justify-center cursor-pointer touch-none select-none"
              >
                ↑
              </button>
              <div className="sm:hidden" />

              <button
                type="button"
                aria-label="Влево"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setV('left', true);
                }}
                onPointerUp={() => setV('left', false)}
                onPointerLeave={() => setV('left', false)}
                onPointerCancel={() => setV('left', false)}
                className="w-11 h-10 sm:w-9 sm:h-9 sm:-order-1 bg-[var(--bg-recessed)] hover:bg-[var(--border-subtle)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] rounded-[6px] text-[15px] font-mono text-[var(--text-primary)] flex items-center justify-center cursor-pointer touch-none select-none"
              >
                ←
              </button>
              <button
                type="button"
                aria-label="Вниз"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setV('down', true);
                }}
                onPointerUp={() => setV('down', false)}
                onPointerLeave={() => setV('down', false)}
                onPointerCancel={() => setV('down', false)}
                className="w-11 h-10 sm:w-9 sm:h-9 bg-[var(--bg-recessed)] hover:bg-[var(--border-subtle)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] rounded-[6px] text-[15px] font-mono text-[var(--text-primary)] flex items-center justify-center cursor-pointer touch-none select-none"
              >
                ↓
              </button>
              <button
                type="button"
                aria-label="Вправо"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  setV('right', true);
                }}
                onPointerUp={() => setV('right', false)}
                onPointerLeave={() => setV('right', false)}
                onPointerCancel={() => setV('right', false)}
                className="w-11 h-10 sm:w-9 sm:h-9 bg-[var(--bg-recessed)] hover:bg-[var(--border-subtle)] active:bg-[var(--accent)] active:text-white border border-[var(--border-strong)] rounded-[6px] text-[15px] font-mono text-[var(--text-primary)] flex items-center justify-center cursor-pointer touch-none select-none"
              >
                →
              </button>
            </div>

            {/* Правая зона: крупные кнопки действий */}
            <div className="grid grid-cols-2 gap-1.5 sm:flex sm:items-center sm:gap-1.5">
              {(
                [
                  ...(world.mode === 'platformer' || world.mode === 'brawler'
                    ? ([['jump', 'Прыжок', true]] as const)
                    : []),
                  ...(world.controls?.allowDash !== false
                    ? ([['dash', 'Рывок', false]] as const)
                    : []),
                  ['melee', 'Удар', false],
                  ['shoot', 'Огонь', true],
                ] as const
              ).map(([k, label, primary]) => (
                <button
                  key={k}
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setV(k, true);
                  }}
                  onPointerUp={() => setV(k, false)}
                  onPointerLeave={() => setV(k, false)}
                  onPointerCancel={() => setV(k, false)}
                  className={`min-w-[74px] sm:min-w-[68px] h-11 sm:h-9 px-3 rounded-[6px] text-[12px] font-semibold border cursor-pointer touch-none select-none flex items-center justify-center ${
                    primary
                      ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:brightness-110 text-white border-[var(--accent-border)]'
                      : 'bg-[var(--bg-recessed)] hover:bg-[var(--border-subtle)] active:bg-[var(--accent)] active:text-white text-[var(--text-primary)] border-[var(--border-strong)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
