import type {
  ArcadeAction,
  ArcadeEvent,
  ArcadeMode,
  ArcadeOp,
  ArcadeSpawnAt,
  ArcadeTrigger,
  ArcadeWorld,
  CatalogGame,
} from '../types/game';
import { cloneSpritePreset } from '../data/arcadeSprites';

export function eventsToPseudoScript(events: ArcadeEvent[]): string {
  if (!events || events.length === 0) {
    return [
      '# Пример скрипта событий',
      'when start level 0 once:',
      '  text "Уничтожь врагов и доберись до портала!"',
      '',
      'when allKilled:',
      '  sound pickup',
      '  text "Путь к выходу открыт!"',
    ].join('\n');
  }

  return events
    .map((ev) => {
      const lines: string[] = [];
      if (ev.comment) lines.push(`# ${ev.comment}`);

      const t = ev.trigger;
      let trigPart: string = t.kind;
      if (t.kind === 'every' || t.kind === 'after') {
        trigPart = `${t.kind} ${t.n ?? 2}s`;
      } else if (t.kind === 'collide') {
        trigPart = `collide ${t.a || '*'} ${t.b || '*'}`;
      } else if (t.kind === 'killed') {
        trigPart = `killed ${t.a || '*'}`;
      } else if (t.kind === 'varCompare') {
        trigPart = `var ${t.varName || 'score'} ${t.op || '>='} ${t.value ?? 0}`;
      } else if (t.kind === 'key') {
        trigPart = `key ${t.key || 'e'}`;
      }

      const mods: string[] = [];
      if (ev.levels && ev.levels.length > 0) {
        mods.push(`level ${ev.levels.join(',')}`);
      }
      if (ev.condition) {
        mods.push(`if ${ev.condition.varName} ${ev.condition.op} ${ev.condition.value}`);
      }
      if (ev.once) mods.push('once');
      if (ev.enabled === false) mods.push('disabled');

      lines.push(`when ${trigPart}${mods.length ? ' ' + mods.join(' ') : ''}:`);

      for (const act of ev.actions) {
        switch (act.kind) {
          case 'addVar':
            lines.push(`  addVar ${act.varName || 'score'} ${act.value ?? 10}`);
            break;
          case 'setVar':
            lines.push(`  setVar ${act.varName || 'score'} ${act.value ?? 0}`);
            break;
          case 'spawn':
            lines.push(
              `  spawn ${act.type || 'drone'} at ${act.at || 'randomLevel'}${
                act.count && act.count > 1 ? ` x${act.count}` : ''
              }`,
            );
            break;
          case 'destroyType':
            lines.push(`  destroyType ${act.type || 'enemy'}`);
            break;
          case 'damagePlayer':
            lines.push(`  damagePlayer ${act.value ?? 15}`);
            break;
          case 'healPlayer':
            lines.push(`  healPlayer ${act.value ?? 25}`);
            break;
          case 'text':
            lines.push(`  text "${(act.text || '').replace(/"/g, "'")}"`);
            break;
          case 'gotoLevel':
            lines.push(`  gotoLevel ${act.value ?? 0}`);
            break;
          case 'sound':
            lines.push(`  sound ${act.sound || 'pickup'}`);
            break;
          case 'shake':
            lines.push(`  shake ${act.value ?? 200}`);
            break;
          case 'setWeapon':
            lines.push(`  setWeapon ${act.type || 'laser'}`);
            break;
          case 'speedBoost':
            lines.push(`  speedBoost ${act.value ?? 5}`);
            break;
          case 'showUi':
            lines.push(
              `  showUi ${act.target || '*'}${act.text ? ` "${act.text.replace(/"/g, "'")}"` : ''}`,
            );
            break;
          case 'hideUi':
            lines.push(`  hideUi ${act.target || '*'}`);
            break;
          case 'setUiText':
            lines.push(
              `  setUiText ${act.target || 'hud_1'} "${(act.text || '').replace(/"/g, "'")}"`,
            );
            break;
          default:
            lines.push(`  ${act.kind}`);
            break;
        }
      }
      return lines.join('\n');
    })
    .join('\n\n');
}

const VALID_OPS = new Set<ArcadeOp>(['>', '>=', '<', '<=', '==', '!=']);
const VALID_SPAWN_AT = new Set<ArcadeSpawnAt>([
  'a',
  'b',
  'player',
  'xy',
  'randomTop',
  'randomEdge',
  'randomLevel',
]);

export function parsePseudoScript(code: string): {
  events: ArcadeEvent[];
  errors: string[];
} {
  const lines = code.split(/\r?\n/);
  const events: ArcadeEvent[] = [];
  const errors: string[] = [];
  let current: ArcadeEvent | null = null;
  let pendingComment: string | undefined;

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      pendingComment = trimmed.replace(/^#|\/\//, '').trim();
      continue;
    }

    if (trimmed.toLowerCase().startsWith('when ')) {
      if (current) {
        if (current.actions.length === 0) {
          errors.push(`Событие "${current.trigger.kind}" не содержит ни одного действия.`);
        } else {
          events.push(current);
        }
      }

      const header = trimmed.slice(5).replace(/:$/, '').trim();
      const tokens = header.split(/\s+/);
      const tKind = tokens[0];
      let trigger: ArcadeTrigger | null = null;
      let cursor = 1;

      if (tKind === 'start' || tKind === 'allKilled' || tKind === 'playerHit') {
        trigger = { kind: tKind };
      } else if (tKind === 'every' || tKind === 'after') {
        const nVal = Number.parseFloat((tokens[1] || '2').replace(/s$/i, ''));
        if (Number.isNaN(nVal) || nVal <= 0) {
          errors.push(`Строка ${idx + 1}: ожидалось число секунд после "${tKind}".`);
        } else {
          trigger = { kind: tKind, n: nVal };
          cursor = 2;
        }
      } else if (tKind === 'collide') {
        const a = tokens[1];
        const b = tokens[2];
        if (!a || !b) {
          errors.push(`Строка ${idx + 1}: формат "when collide <типA> <типB>:".`);
        } else {
          trigger = {
            kind: 'collide',
            a: a === '*' ? undefined : a,
            b: b === '*' ? undefined : b,
          };
          cursor = 3;
        }
      } else if (tKind === 'killed') {
        const a = tokens[1];
        trigger = { kind: 'killed', a: !a || a === '*' ? undefined : a };
        cursor = a ? 2 : 1;
      } else if (tKind === 'key') {
        trigger = { kind: 'key', key: tokens[1] || 'e' };
        cursor = 2;
      } else if (tKind === 'var') {
        const varName = tokens[1];
        const op = tokens[2] as ArcadeOp;
        const val = Number.parseFloat(tokens[3] || '');
        if (!varName || !VALID_OPS.has(op) || Number.isNaN(val)) {
          errors.push(`Строка ${idx + 1}: формат "when var <имя> >= <число>:".`);
        } else {
          trigger = { kind: 'varCompare', varName, op, value: val };
          cursor = 4;
        }
      } else {
        errors.push(`Строка ${idx + 1}: неизвестный триггер "${tKind}".`);
      }

      if (!trigger) {
        current = null;
        continue;
      }

      let once = false;
      let enabled = true;
      let levels: number[] | undefined;
      let condition: ArcadeEvent['condition'];

      while (cursor < tokens.length) {
        const tok = tokens[cursor];
        if (tok === 'once') {
          once = true;
          cursor += 1;
        } else if (tok === 'disabled') {
          enabled = false;
          cursor += 1;
        } else if (tok === 'level' && tokens[cursor + 1]) {
          levels = tokens[cursor + 1]
            .split(',')
            .map((x) => Number.parseInt(x, 10))
            .filter((n) => !Number.isNaN(n));
          cursor += 2;
        } else if (tok === 'if' && tokens[cursor + 3]) {
          const condVar = tokens[cursor + 1];
          const condOp = tokens[cursor + 2] as ArcadeOp;
          const condVal = Number.parseFloat(tokens[cursor + 3]);
          if (VALID_OPS.has(condOp) && !Number.isNaN(condVal)) {
            condition = { varName: condVar, op: condOp, value: condVal };
          }
          cursor += 4;
        } else {
          cursor += 1;
        }
      }

      current = {
        id: `ev-sc-${events.length + 1}`,
        enabled,
        comment: pendingComment,
        trigger,
        condition,
        levels,
        once: once || undefined,
        actions: [],
      };
      pendingComment = undefined;
      continue;
    }

    if (!current) {
      errors.push(`Строка ${idx + 1}: действие вне блока "when ...:".`);
      continue;
    }

    // Parse action line
    const quotedMatch = trimmed.match(/^text\s+["'](.+)["']$/i);
    if (quotedMatch) {
      current.actions.push({ kind: 'text', text: quotedMatch[1] });
      continue;
    }

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0];
    let action: ArcadeAction | null = null;

    if (cmd === 'addVar' || cmd === 'setVar') {
      const val = Number.parseFloat(parts[2] ?? '10');
      action = {
        kind: cmd,
        varName: parts[1] || 'score',
        value: Number.isNaN(val) ? 10 : val,
      };
    } else if (cmd === 'spawn') {
      const type = parts[1] || 'drone';
      let at: ArcadeSpawnAt = 'randomLevel';
      let count = 1;
      for (let i = 2; i < parts.length; i++) {
        if (parts[i] === 'at' && VALID_SPAWN_AT.has(parts[i + 1] as ArcadeSpawnAt)) {
          at = parts[i + 1] as ArcadeSpawnAt;
          i++;
        } else if (/^x\d+$/i.test(parts[i])) {
          count = Math.max(1, Math.min(12, Number.parseInt(parts[i].slice(1), 10)));
        }
      }
      action = { kind: 'spawn', type, at, count };
    } else if (
      cmd === 'destroyA' ||
      cmd === 'destroyB' ||
      cmd === 'nextLevel' ||
      cmd === 'win' ||
      cmd === 'lose' ||
      cmd === 'unlockDoors'
    ) {
      action = { kind: cmd };
    } else if (cmd === 'destroyType' || cmd === 'setWeapon') {
      action = { kind: cmd, type: parts[1] || '' };
    } else if (
      cmd === 'damagePlayer' ||
      cmd === 'healPlayer' ||
      cmd === 'gotoLevel' ||
      cmd === 'shake' ||
      cmd === 'speedBoost'
    ) {
      const v = Number.parseFloat(parts[1] ?? '15');
      action = { kind: cmd, value: Number.isNaN(v) ? 15 : v };
    } else if (cmd === 'sound') {
      action = {
        kind: 'sound',
        sound: (parts[1] as ArcadeAction['sound']) || 'pickup',
      };
    } else if (cmd === 'showUi' || cmd === 'hideUi' || cmd === 'setUiText') {
      const uiMatch = trimmed.match(/^(showUi|hideUi|setUiText)\s+(\S+)(?:\s+["'](.+)["'])?$/i);
      if (uiMatch) {
        action = {
          kind: uiMatch[1] as 'showUi' | 'hideUi' | 'setUiText',
          target: uiMatch[2],
          ...(uiMatch[3] ? { text: uiMatch[3] } : {}),
        };
      } else {
        action = { kind: cmd, target: parts[1] || '*' };
      }
    } else {
      errors.push(`Строка ${idx + 1}: неизвестная команда "${cmd}".`);
    }

    if (action) current.actions.push(action);
  }

  if (current) {
    if (current.actions.length === 0) {
      errors.push(`Последнее событие "${current.trigger.kind}" без действий.`);
    } else {
      events.push(current);
    }
  }

  return { events, errors };
}

export function generateArcadeFromIdea(ideaRaw: string): {
  title: string;
  theme: CatalogGame['theme'];
  world: ArcadeWorld;
} {
  const idea = ideaRaw.trim() || 'Новый игровой мир';
  const lower = idea.toLowerCase();

  const mode: ArcadeMode =
    lower.includes('косм') || lower.includes('кораб') || lower.includes('астероид') || lower.includes('shmup')
      ? 'shmup'
      : lower.includes('драк') || lower.includes('улиц') || lower.includes('кулак') || lower.includes('бокс')
        ? 'brawler'
        : lower.includes('шутер') || lower.includes('арен') || lower.includes('бункер') || lower.includes('танк')
          ? 'topdown'
          : 'platformer';

  const theme: CatalogGame['theme'] =
    mode === 'shmup' || lower.includes('косм')
      ? 'space'
      : lower.includes('зим') || lower.includes('снег') || lower.includes('лёд')
        ? 'winter'
        : lower.includes('храм') || lower.includes('замок') || lower.includes('рыцар')
          ? 'castle'
          : lower.includes('лес') || lower.includes('сад')
            ? 'forest'
            : 'robots';

  const bg =
    theme === 'space'
      ? '#0E131F'
      : theme === 'winter'
        ? '#16202A'
        : theme === 'castle'
          ? '#221819'
          : '#161B22';

  const bgStyle =
    mode === 'shmup' || theme === 'space'
      ? 'stars'
      : theme === 'winter'
        ? 'snow'
        : theme === 'castle'
          ? 'cave'
          : 'grid';

  const heroPreset =
    mode === 'shmup'
      ? 'hero-ship'
      : mode === 'brawler'
        ? 'hero-brawler'
        : mode === 'topdown'
          ? 'hero-shooter'
          : 'hero-knight';

  const world: ArcadeWorld = {
    mode,
    gravity: mode === 'platformer' ? 920 : 0,
    jump: mode === 'platformer' ? 460 : 0,
    playerSpeed: 235,
    airControl: 1,
    friction: 0.85,
    startLevel: 0,
    controls: {
      left: 'a',
      right: 'd',
      up: 'w',
      down: 's',
      jump: 'space',
      melee: 'j',
      shoot: 'k',
      dash: 'shift',
      doubleJump: true,
      allowDash: true,
      mouseAim: true,
      autoFire: false,
      meleeDamage: 28,
      showTouch: true,
    },
    sprites: [
      cloneSpritePreset(heroPreset),
      cloneSpritePreset('tile-brick'),
      cloneSpritePreset('tile-grass'),
      cloneSpritePreset('tile-crate'),
      cloneSpritePreset('enemy-slime'),
      cloneSpritePreset('enemy-drone'),
      cloneSpritePreset('boss-mech'),
      cloneSpritePreset('item-coin'),
      cloneSpritePreset('item-medkit'),
      cloneSpritePreset('item-key'),
      cloneSpritePreset('item-weapon'),
      cloneSpritePreset('obj-door'),
      cloneSpritePreset('obj-portal'),
      cloneSpritePreset('bullet-laser'),
      cloneSpritePreset('bullet-enemy'),
      cloneSpritePreset('hazard-spike'),
    ],
    types: [
      {
        id: 'player',
        name: 'Герой',
        kind: 'player',
        sprite: heroPreset,
        w: 32,
        h: 32,
        hp: 120,
        weapon: 'laser',
      },
      {
        id: 'wall',
        name: 'Стена',
        kind: 'solid',
        sprite: 'tile-brick',
        w: 32,
        h: 32,
        tile: true,
      },
      {
        id: 'bounce_pad',
        name: 'Батут-блок',
        kind: 'platform',
        sprite: 'tile-grass',
        w: 48,
        h: 20,
        tile: true,
        bounce: 1.45,
      },
      {
        id: 'slime',
        name: mode === 'shmup' ? 'Астероид' : 'Боец-охотник',
        kind: 'enemy',
        sprite: 'enemy-slime',
        w: 30,
        h: 28,
        hp: 50,
        damage: 15,
        speed: 92,
        ai: mode === 'brawler' ? 'brawler' : mode === 'shmup' ? 'drift' : 'chase',
        score: 45,
        drop: 'coin',
      },
      {
        id: 'drone',
        name: 'Дрон-стрелок',
        kind: 'enemy',
        sprite: 'enemy-drone',
        w: 32,
        h: 32,
        hp: 65,
        damage: 16,
        speed: 82,
        ai: 'shooter',
        fireRate: 1.4,
        bullet: 'ebullet',
        bulletSpeed: 235,
        score: 75,
        drop: 'medkit',
      },
      {
        id: 'boss',
        name: 'Босс ТИТАН',
        kind: 'enemy',
        sprite: 'boss-mech',
        w: 58,
        h: 58,
        hp: 400,
        damage: 24,
        speed: 82,
        ai: 'boss',
        fireRate: 1.15,
        bullet: 'ebullet',
        bulletSpeed: 245,
        spread: 3,
        score: 500,
      },
      {
        id: 'coin',
        name: 'Жетон',
        kind: 'pickup',
        sprite: 'item-coin',
        w: 22,
        h: 22,
        score: 35,
      },
      {
        id: 'medkit',
        name: 'Аптечка',
        kind: 'pickup',
        sprite: 'item-medkit',
        w: 24,
        h: 24,
        heal: 35,
      },
      {
        id: 'weapon_up',
        name: 'Тройной залп',
        kind: 'pickup',
        sprite: 'item-weapon',
        w: 26,
        h: 26,
        weapon: 'triple_laser',
        score: 50,
      },
      {
        id: 'portal',
        name: 'Портал',
        kind: 'goal',
        sprite: 'obj-portal',
        w: 38,
        h: 40,
      },
      {
        id: 'laser',
        name: 'Лазер',
        kind: 'bullet',
        sprite: 'bullet-laser',
        w: 16,
        h: 12,
        damage: 26,
        bulletSpeed: 470,
        fireRate: 0.2,
        spread: 1,
        life: 1.4,
      },
      {
        id: 'triple_laser',
        name: 'Тройной лазер',
        kind: 'bullet',
        sprite: 'bullet-laser',
        w: 16,
        h: 12,
        damage: 24,
        bulletSpeed: 500,
        fireRate: 0.2,
        spread: 3,
        life: 1.3,
      },
      {
        id: 'ebullet',
        name: 'Заряд врага',
        kind: 'bullet',
        sprite: 'bullet-enemy',
        w: 12,
        h: 12,
        damage: 14,
        bulletSpeed: 240,
        life: 2.2,
      },
    ],
    variables: [{ name: 'score', initial: 0, hud: true }],
    levels: [
      {
        id: 'ai-lvl-1',
        name: 'Уровень 1: Рубеж',
        width: 960,
        height: 440,
        bg,
        bgStyle,
        floorTop: mode === 'brawler' ? 185 : undefined,
        scrollSpeed: mode === 'shmup' ? 95 : undefined,
        instances: [
          ...(mode === 'platformer'
            ? [{ id: 'a-fl1', type: 'wall', x: 0, y: 404, w: 960, h: 36 }]
            : []),
          { id: 'a-p1', type: 'player', x: mode === 'shmup' ? 440 : 56, y: mode === 'shmup' ? 350 : 340 },
          ...(mode === 'platformer'
            ? [{ id: 'a-bp1', type: 'bounce_pad', x: 300, y: 340, w: 64, h: 20 }]
            : []),
          { id: 'a-e1', type: 'slime', x: 380, y: mode === 'shmup' ? 80 : 340 },
          { id: 'a-e2', type: 'drone', x: 640, y: mode === 'shmup' ? 70 : 180 },
          { id: 'a-wup', type: 'weapon_up', x: 480, y: 240 },
          { id: 'a-g1', type: 'portal', x: 860, y: mode === 'shmup' ? 40 : 340 },
        ],
      },
      {
        id: 'ai-lvl-2',
        name: 'Уровень 2: Арена Босса',
        width: 900,
        height: 440,
        bg,
        bgStyle,
        floorTop: mode === 'brawler' ? 185 : undefined,
        scrollSpeed: mode === 'shmup' ? 110 : undefined,
        instances: [
          ...(mode === 'platformer'
            ? [{ id: 'a-fl2', type: 'wall', x: 0, y: 404, w: 900, h: 36 }]
            : []),
          { id: 'a-p2', type: 'player', x: 56, y: 340 },
          { id: 'a-boss', type: 'boss', x: 650, y: mode === 'shmup' ? 60 : 310 },
          { id: 'a-med', type: 'medkit', x: 240, y: 340 },
        ],
      },
    ],
    events: [
      {
        id: 'ai-ev-1',
        once: true,
        levels: [0],
        trigger: { kind: 'start' },
        actions: [{ kind: 'text', text: `Сгенерировано по идее: ${idea.slice(0, 48)}` }],
      },
      {
        id: 'ai-ev-2',
        levels: [1],
        trigger: { kind: 'killed', a: 'boss' },
        actions: [
          { kind: 'text', text: 'Босс повержен! Победа!' },
          { kind: 'win' },
        ],
      },
    ],
  };

  world.scriptSource = eventsToPseudoScript(world.events);
  return {
    title: idea.slice(0, 46),
    theme,
    world,
  };
}
