import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  AchievementDef,
  ArcadeAction,
  ArcadeActionKind,
  ArcadeAI,
  ArcadeBgStyle,
  ArcadeControls,
  ArcadeEntityType,
  ArcadeEvent,
  ArcadeInstance,
  ArcadeKind,
  ArcadeLevel,
  ArcadeMode,
  ArcadeOp,
  ArcadeSprite,
  ArcadeTriggerKind,
  ArcadeWorld,
  CatalogGame,
  HeroSkin,
  RuleBlock,
} from '../types/game';
import {
  ARCADE_SPRITE_PRESETS,
  cloneSpritePreset,
  createEntityTypeFromSprite,
  fileToSpriteImageDataUrl,
  renderSpriteDataUrl,
} from '../data/arcadeSprites';
import ArcadeEngineCanvas from './ArcadeEngineCanvas';
import { AssetLibraryPanel } from './AssetLibraryPanel';
import { UiHudEditorTab } from './UiHudEditorTab';
import { BlocklyRulesEditor } from './BlocklyRulesEditor';
import { IdleRpgEditorPanel } from './IdleRpgEditorPanel';
import { createStarterIdleRpgConfig } from '../data/firestonePreset';
import { validateManifest } from '../utils/validateManifest';
import { apiClient } from '../api/client';
import {
  eventsToPseudoScript,
  generateArcadeFromIdea,
  parsePseudoScript,
} from '../utils/arcadeScript';

interface ProArcadeEditorProps {
  currentNick: string;
  activeSkin: HeroSkin;
  editSource?: CatalogGame | null;
  presets?: CatalogGame[];
  aiQuotaLeft?: number;
  onConsumeAiQuota?: () => boolean;
  onPublishGame: (game: CatalogGame) => void;
  onUpdateGame?: (game: CatalogGame) => void;
}

type EditorTab = 'scene' | 'types' | 'sprites' | 'ui' | 'events' | 'controls' | 'achievements';

const KIND_LABELS: Record<ArcadeKind, string> = {
  player: 'Игрок',
  solid: 'Стена / Блок',
  platform: 'Платформа',
  enemy: 'Враг',
  pickup: 'Предмет',
  hazard: 'Ловушка',
  goal: 'Портал / Финиш',
  door: 'Шлюз / Дверь',
  checkpoint: 'Чекпоинт',
  bullet: 'Снаряд',
  decor: 'Декор',
};

const AI_LABELS: Record<ArcadeAI, string> = {
  none: 'Нет ИИ',
  patrol: 'Патруль',
  chase: 'Преследование',
  shooter: 'Стрелок-маневр',
  turret: 'Турель',
  flyer: 'Летающий',
  drift: 'Дрейф',
  brawler: 'Боец-ближник',
  boss: 'Босс',
};

const TRIGGER_LABELS: Record<ArcadeTriggerKind, string> = {
  start: 'Старт уровня',
  every: 'Каждые N сек',
  after: 'Через N сек',
  collide: 'Столкновение A и B',
  killed: 'Уничтожен враг A',
  allKilled: 'Все враги побеждены',
  varCompare: 'Переменная (условие)',
  key: 'Нажата клавиша',
  playerHit: 'Игрок получил урон',
};

const ACTION_LABELS: Record<ArcadeActionKind, string> = {
  addVar: 'Прибавить к переменной',
  setVar: 'Задать переменную',
  spawn: 'Создать объект (Spawn)',
  destroyA: 'Удалить объект A',
  destroyB: 'Удалить объект B',
  destroyType: 'Удалить все объекты типа',
  damagePlayer: 'Нанести урон игроку',
  healPlayer: 'Вылечить игрока',
  text: 'Показать сообщение',
  nextLevel: 'Следующий уровень',
  gotoLevel: 'Перейти на уровень №',
  win: 'Победа',
  lose: 'Поражение',
  sound: 'Звук',
  shake: 'Тряска камеры',
  setWeapon: 'Сменить оружие игрока',
  unlockDoors: 'Открыть все шлюзы',
  speedBoost: 'Ускорение игрока',
  showUi: 'Показать виджет UI',
  hideUi: 'Скрыть виджет UI',
  setUiText: 'Изменить текст UI',
  achievement: 'Выдать достижение',
};

export function createStarterArcadeWorld(mode: ArcadeMode = 'platformer'): ArcadeWorld {
  const sprites: ArcadeSprite[] = [
    cloneSpritePreset(mode === 'shmup' ? 'hd-hero-ship-green' : mode === 'brawler' ? 'hd-hero-soldier' : mode === 'topdown' ? 'hd-hero-topsoldier' : 'hd-hero-adventurer'),
    cloneSpritePreset('hd-tile-grass'),
    cloneSpritePreset('hd-tile-brick-grey'),
    cloneSpritePreset('hd-enemy-slime-green'),
    cloneSpritePreset('hd-enemy-robot-red'),
    cloneSpritePreset('hd-item-coin-gold'),
    cloneSpritePreset('hd-item-pill-red'),
    cloneSpritePreset('hd-item-key-yellow'),
    cloneSpritePreset('hd-obj-door-closed'),
    cloneSpritePreset('hd-obj-door-open'),
    cloneSpritePreset('hd-bullet-laser-green'),
    cloneSpritePreset('hd-bullet-laser-red'),
    cloneSpritePreset('hd-obj-saw'),
  ];

  const types: ArcadeEntityType[] = [
    {
      id: 'player',
      name: 'Герой',
      kind: 'player',
      sprite: sprites[0].id,
      w: 32,
      h: 38,
      hp: 120,
      weapon: 'laser',
    },
    {
      id: 'wall',
      name: 'Стена',
      kind: 'solid',
      sprite: 'hd-tile-brick-grey',
      w: 36,
      h: 36,
      tile: true,
    },
    {
      id: 'ground',
      name: 'Платформа',
      kind: mode === 'platformer' ? 'platform' : 'solid',
      sprite: 'hd-tile-grass',
      w: 36,
      h: 28,
      tile: true,
    },
    {
      id: 'slime',
      name: 'Лесной слизень',
      kind: 'enemy',
      sprite: 'hd-enemy-slime-green',
      w: 32,
      h: 26,
      hp: 45,
      damage: 14,
      speed: 80,
      ai: mode === 'brawler' ? 'brawler' : mode === 'shmup' ? 'drift' : 'patrol',
      score: 40,
      drop: 'coin',
    },
    {
      id: 'drone',
      name: 'Охранный робот',
      kind: 'enemy',
      sprite: 'hd-enemy-robot-red',
      w: 34,
      h: 38,
      hp: 65,
      damage: 18,
      speed: 75,
      ai: 'shooter',
      range: 480,
      fireRate: 1.5,
      bullet: 'ebullet',
      bulletSpeed: 230,
      score: 75,
      drop: 'medkit',
    },
    {
      id: 'coin',
      name: 'Золотая монета',
      kind: 'pickup',
      sprite: 'hd-item-coin-gold',
      w: 24,
      h: 24,
      score: 25,
    },
    {
      id: 'medkit',
      name: 'Аптечка',
      kind: 'pickup',
      sprite: 'hd-item-pill-red',
      w: 26,
      h: 20,
      heal: 30,
    },
    {
      id: 'key',
      name: 'Золотой ключ',
      kind: 'pickup',
      sprite: 'hd-item-key-yellow',
      w: 26,
      h: 26,
      givesVar: 'keys',
      score: 20,
    },
    {
      id: 'door',
      name: 'Шлюз',
      kind: 'door',
      sprite: 'hd-obj-door-closed',
      w: 36,
      h: 64,
      tile: true,
    },
    {
      id: 'portal',
      name: 'Портал выхода',
      kind: 'goal',
      sprite: 'hd-obj-door-open',
      w: 38,
      h: 52,
    },
    {
      id: 'spike',
      name: 'Пила-ловушка',
      kind: 'hazard',
      sprite: 'hd-obj-saw',
      w: 32,
      h: 32,
      damage: 20,
    },
    {
      id: 'laser',
      name: 'Лазер игрока',
      kind: 'bullet',
      sprite: 'hd-bullet-laser-green',
      w: 18,
      h: 9,
      damage: 25,
      bulletSpeed: 460,
      fireRate: 0.22,
      spread: 1,
      life: 1.4,
    },
    {
      id: 'ebullet',
      name: 'Выстрел врага',
      kind: 'bullet',
      sprite: 'hd-bullet-laser-red',
      w: 16,
      h: 9,
      damage: 14,
      bulletSpeed: 230,
      life: 2.2,
    },
  ];

  const lvl1: ArcadeLevel =
    mode === 'platformer'
      ? {
          id: 'lvl-1',
          name: 'Сектор 1: Тренировочный полигон',
          width: 1080,
          height: 420,
          bg: '#161B22',
          bgStyle: 'grid',
          instances: [
            { id: 'i-floor', type: 'wall', x: 0, y: 384, w: 1080, h: 36 },
            { id: 'i-p1', type: 'player', x: 48, y: 336 },
            { id: 'i-pl1', type: 'ground', x: 180, y: 300, w: 144, h: 24 },
            { id: 'i-pl2', type: 'ground', x: 400, y: 240, w: 160, h: 24 },
            { id: 'i-pl3', type: 'ground', x: 660, y: 280, w: 160, h: 24 },
            { id: 'i-e1', type: 'slime', x: 320, y: 354 },
            { id: 'i-e2', type: 'drone', x: 470, y: 180 },
            { id: 'i-e3', type: 'slime', x: 740, y: 354 },
            { id: 'i-sp1', type: 'spike', x: 560, y: 360 },
            { id: 'i-c1', type: 'coin', x: 230, y: 268 },
            { id: 'i-c2', type: 'coin', x: 470, y: 208 },
            { id: 'i-m1', type: 'medkit', x: 720, y: 248 },
            { id: 'i-goal', type: 'portal', x: 980, y: 344 },
          ],
        }
      : {
          id: 'lvl-1',
          name: 'Арена 1',
          width: 860,
          height: 480,
          bg: '#14171C',
          bgStyle: mode === 'shmup' ? 'stars' : 'grid',
          floorTop: mode === 'brawler' ? 190 : undefined,
          scrollSpeed: mode === 'shmup' ? 80 : undefined,
          instances: [
            { id: 'i-p1', type: 'player', x: mode === 'shmup' ? 360 : 64, y: mode === 'shmup' ? 350 : 250 },
            ...(mode !== 'shmup' && mode !== 'brawler'
              ? [
                  { id: 'i-w1', type: 'wall', x: 260, y: 120, w: 64, h: 160 },
                  { id: 'i-w2', type: 'wall', x: 500, y: 200, w: 64, h: 160 },
                ]
              : []),
            { id: 'i-e1', type: 'slime', x: 360, y: mode === 'shmup' ? 70 : 260 },
            { id: 'i-e2', type: 'drone', x: 640, y: mode === 'shmup' ? 90 : 180 },
            { id: 'i-c1', type: 'coin', x: 420, y: 240 },
            { id: 'i-goal', type: 'portal', x: 780, y: mode === 'shmup' ? 40 : 240 },
          ],
        };

  const lvl2: ArcadeLevel = {
    id: 'lvl-2',
    name: 'Сектор 2: Зал стражей',
    width: 1080,
    height: 420,
    bg: '#1A1822',
    bgStyle: 'grid',
    floorTop: mode === 'brawler' ? 180 : undefined,
    instances: [
      ...(mode === 'platformer'
        ? [{ id: 'i2-floor', type: 'wall', x: 0, y: 384, w: 1080, h: 36 }]
        : []),
      { id: 'i2-p1', type: 'player', x: 48, y: 320 },
      { id: 'i2-e1', type: 'drone', x: 420, y: 180 },
      { id: 'i2-e2', type: 'drone', x: 680, y: 220 },
      { id: 'i2-e3', type: 'slime', x: 540, y: 340 },
      { id: 'i2-key', type: 'key', x: 480, y: 300 },
      { id: 'i2-door', type: 'door', x: 860, y: 320, w: 32, h: 64, props: { locked: true } },
      { id: 'i2-goal', type: 'portal', x: 980, y: 340 },
    ],
  };

  return {
    mode,
    gravity: 920,
    jump: 450,
    playerSpeed: 230,
    startLevel: 0,
    sprites,
    types,
    levels: [lvl1, lvl2],
    showTopHud: true,
    ui: [
      {
        id: 'ui_quest',
        kind: 'badge',
        x: 14,
        y: 12,
        h: 24,
        text: 'Ур. {level}/{totalLevels} · Враги: {enemies} · Очки: {score}',
        color: '#1E823A',
        bg: 'rgba(20,20,19,0.86)',
        visible: true,
      },
      {
        id: 'ui_heal_btn',
        kind: 'button',
        x: 572,
        y: 374,
        w: 134,
        h: 32,
        text: 'Аптечка (+25 HP)',
        color: '#1E823A',
        actionKind: 'healPlayer',
        actionValue: 25,
        visible: true,
      },
    ],
    variables: [
      { name: 'score', initial: 0, hud: true },
      { name: 'keys', initial: 0, hud: true },
    ],
    events: [
      {
        id: 'ev-start',
        comment: 'Приветствие на первом уровне',
        once: true,
        levels: [0],
        trigger: { kind: 'start' },
        actions: [{ kind: 'text', text: 'Уничтожь врагов и доберись до портала!' }],
      },
      {
        id: 'ev-clear',
        comment: 'Сообщение при зачистке уровня',
        trigger: { kind: 'allKilled' },
        actions: [
          { kind: 'sound', sound: 'pickup' },
          { kind: 'text', text: 'Все враги повержены — путь к порталу открыт!' },
        ],
      },
    ],
  };
}

export default function ProArcadeEditor({
  currentNick,
  activeSkin,
  editSource,
  presets = [],
  aiQuotaLeft = 5,
  onConsumeAiQuota,
  onPublishGame,
  onUpdateGame,
}: ProArcadeEditorProps) {
  const initialWorld = useMemo<ArcadeWorld>(() => {
    if (editSource?.manifest.template === 'arcade' && editSource.manifest.arcade) {
      return structuredClone(editSource.manifest.arcade);
    }
    return createStarterArcadeWorld('platformer');
  }, [editSource]);

  const [title, setTitle] = useState(
    editSource?.title ?? 'Моя аркада Pro',
  );
  const [shortHook, setShortHook] = useState(
    editSource?.shortHook ?? 'Несколько уровней, бои, стрельба и скрипты событий.',
  );
  const [theme, setTheme] = useState<CatalogGame['theme']>(
    editSource?.theme ?? 'robots',
  );
  const [world, setWorld] = useState<ArcadeWorld>(initialWorld);
  const [achievements, setAchievements] = useState<AchievementDef[]>(
    () =>
      editSource?.manifest.achievements ?? [
        {
          id: 'arc_first_stage',
          title: 'Уверенный старт',
          description: 'Преодолеть первое испытание на уровне',
          trigger: 'Первая цель / враг',
          rewardCoins: 10,
        },
        {
          id: 'arc_victory',
          title: 'Победа в плейсе',
          description: 'Пройти игру до финала',
          trigger: 'Финал игры',
          rewardCoins: 25,
        },
      ]
  );
  const [editorModeKind, setEditorModeKind] = useState<'arcade' | 'idleRpg'>(() =>
    editSource?.manifest.idleRpg ? 'idleRpg' : 'arcade'
  );
  const [tab, setTab] = useState<EditorTab>('scene');
  const [testing, setTesting] = useState(false);

  // Scene state
  const [activeLevelIdx, setActiveLevelIdx] = useState(0);
  const [toolMode, setToolMode] = useState<'select' | 'place'>('place');
  const [placeTypeId, setPlaceTypeId] = useState<string>(
    initialWorld.types[1]?.id ?? initialWorld.types[0]?.id ?? 'wall',
  );
  const [selectedInstId, setSelectedInstId] = useState<string | null>(null);
  const [snapGrid, setSnapGrid] = useState<number>(16);
  const [zoom, setZoom] = useState<number>(1);
  const [showSettings, setShowSettings] = useState(false);

  // Unified AI Place Generator state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  // Logic tab mode (Visual / PseudoScript / Blockly)
  const [logicMode, setLogicMode] = useState<'visual' | 'script' | 'blocks'>('visual');
  const [scriptText, setScriptText] = useState<string>(() =>
    initialWorld.scriptSource ?? eventsToPseudoScript(initialWorld.events),
  );
  const [scriptErrors, setScriptErrors] = useState<string[]>([]);
  const [blocklyRules, setBlocklyRules] = useState<RuleBlock[]>([
    { when: 'touch:star', ifCond: 'always', then: 'score:+1' },
    { when: 'touch:goal', ifCond: 'always', then: 'win' },
  ]);

  // Drag state on scene SVG/canvas container
  const dragStateRef = useRef<{
    kind: 'move' | 'resize';
    instId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Types state
  const [selectedTypeId, setSelectedTypeId] = useState<string>(
    initialWorld.types[0]?.id ?? '',
  );

  // Sprites state
  const [selectedSpriteId, setSelectedSpriteId] = useState<string>(
    initialWorld.sprites[0]?.id ?? '',
  );
  const [spriteFrameIdx, setSpriteFrameIdx] = useState(0);
  const [activePaletteKey, setActivePaletteKey] = useState<string>('');
  const [newColorHex, setNewColorHex] = useState('#1E823A');
  const [paintingPixel, setPaintingPixel] = useState(false);

  // Notice banner
  const navigate = useNavigate();
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string; gameId?: string } | null>(null);

  useEffect(() => {
    if (editSource?.manifest.idleRpg) {
      setEditorModeKind('idleRpg');
    } else if (editSource?.manifest.template === 'arcade' && editSource.manifest.arcade) {
      setEditorModeKind('arcade');
      const cloned = structuredClone(editSource.manifest.arcade);
      setWorld(cloned);
      setTitle(editSource.title);
      setShortHook(editSource.shortHook);
      setTheme(editSource.theme);
      setActiveLevelIdx(0);
      setSelectedTypeId(cloned.types[0]?.id ?? '');
      setSelectedSpriteId(cloned.sprites[0]?.id ?? '');
      setPlaceTypeId(cloned.types[1]?.id ?? cloned.types[0]?.id ?? '');
    }
  }, [editSource]);

  const currentLevel: ArcadeLevel =
    world.levels[activeLevelIdx] ?? world.levels[0];

  const spriteLookup = useMemo(() => {
    const m = new Map<string, ArcadeSprite>();
    for (const s of ARCADE_SPRITE_PRESETS) m.set(s.id, s);
    for (const s of world.sprites) m.set(s.id, s);
    return m;
  }, [world.sprites]);

  const typeLookup = useMemo(() => {
    const m = new Map<string, ArcadeEntityType>();
    for (const t of world.types) m.set(t.id, t);
    return m;
  }, [world.types]);

  const selectedSprite =
    world.sprites.find((s) => s.id === selectedSpriteId) ?? world.sprites[0];
  const selectedType =
    world.types.find((t) => t.id === selectedTypeId) ?? world.types[0];
  const selectedInst =
    currentLevel?.instances.find((i) => i.id === selectedInstId) ?? null;

  useEffect(() => {
    if (selectedSprite) {
      const keys = Object.keys(selectedSprite.palette);
      if (keys.length > 0 && !selectedSprite.palette[activePaletteKey]) {
        setActivePaletteKey(keys[0]);
      }
    }
  }, [selectedSprite, activePaletteKey]);

  const snapVal = (v: number) =>
    snapGrid > 0 ? Math.round(v / snapGrid) * snapGrid : Math.round(v);

  const updateCurrentLevel = (updater: (lvl: ArcadeLevel) => ArcadeLevel) => {
    setWorld((prev) => ({
      ...prev,
      levels: prev.levels.map((l, idx) => (idx === activeLevelIdx ? updater(l) : l)),
    }));
  };

  const handleStageMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!currentLevel) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const wx = (e.clientX - rect.left) / zoom;
    const wy = (e.clientY - rect.top) / zoom;

    if (toolMode === 'place') {
      const t = typeLookup.get(placeTypeId);
      if (!t) return;
      const sx = Math.max(0, Math.min(currentLevel.width - t.w, snapVal(wx - t.w / 2)));
      const sy = Math.max(0, Math.min(currentLevel.height - t.h, snapVal(wy - t.h / 2)));
      const newInst: ArcadeInstance = {
        id: `inst-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: t.id,
        x: sx,
        y: sy,
        props: t.kind === 'door' ? { locked: true } : undefined,
      };
      updateCurrentLevel((lvl) => ({
        ...lvl,
        instances: [...lvl.instances, newInst],
      }));
      setSelectedInstId(newInst.id);
    } else {
      setSelectedInstId(null);
    }
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragStateRef.current;
      if (!d) return;
      const dx = (e.clientX - d.startX) / zoom;
      const dy = (e.clientY - d.startY) / zoom;

      updateCurrentLevel((lvl) => ({
        ...lvl,
        instances: lvl.instances.map((inst) => {
          if (inst.id !== d.instId) return inst;
          if (d.kind === 'move') {
            return {
              ...inst,
              x: Math.max(0, Math.min(lvl.width - 16, snapVal(d.origX + dx))),
              y: Math.max(0, Math.min(lvl.height - 16, snapVal(d.origY + dy))),
            };
          } else {
            return {
              ...inst,
              w: Math.max(16, snapVal(d.origW + dx)),
              h: Math.max(16, snapVal(d.origH + dy)),
            };
          }
        }),
      }));
    };
    const onUp = () => {
      dragStateRef.current = null;
      setPaintingPixel(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  });

  const handleDeleteSelectedInst = () => {
    if (!selectedInstId) return;
    updateCurrentLevel((lvl) => ({
      ...lvl,
      instances: lvl.instances.filter((i) => i.id !== selectedInstId),
    }));
    setSelectedInstId(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && testing) {
        setTesting(false);
        return;
      }
      if (!selectedInstId || testing) return;
      const tgt = e.target as HTMLElement | null;
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT')) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelectedInst();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleAiGenerate = async (promptText?: string) => {
    const idea = (promptText ?? aiPrompt).trim();
    if (!idea) {
      setNotice({ kind: 'err', text: 'Опишите игровой плейс в пару слов, например: «Космо-шутер с волнами и боссом».' });
      return;
    }
    if (onConsumeAiQuota && !onConsumeAiQuota()) {
      setNotice({ kind: 'err', text: 'Лимит AI-генераций на сегодня исчерпан.' });
      return;
    }
    setAiBusy(true);
    setNotice(null);
    try {
      const res = await apiClient.generateGame('arcade', idea, currentNick);
      if (res?.status === 'refused') {
        setNotice({ kind: 'err', text: res.message ?? 'Неподходящая тема для игры.' });
        return;
      }
      if (res?.status === 'ok' && res.manifest?.arcade) {
        const w = structuredClone(res.manifest.arcade);
        setWorld(w);
        setTitle(res.manifest.title || idea.slice(0, 44));
        setTheme(res.manifest.theme || 'robots');
        setShortHook(`Создано нейронкой: ${idea.slice(0, 80)}`);
        setScriptText(w.scriptSource ?? eventsToPseudoScript(w.events));
        setActiveLevelIdx(0);
        setSelectedTypeId(w.types[0]?.id ?? '');
        setSelectedSpriteId(w.sprites[0]?.id ?? '');
        setPlaceTypeId(w.types[1]?.id ?? w.types[0]?.id ?? '');
        setAiOpen(false);
        setNotice({ kind: 'ok', text: 'Плейс сгенерирован ИИ и открыт в редакторе!' });
        return;
      }
      const local = generateArcadeFromIdea(idea);
      setWorld(local.world);
      setTitle(local.title);
      setTheme(local.theme);
      setShortHook(`Собрано по описанию: ${idea.slice(0, 80)}`);
      setScriptText(local.world.scriptSource ?? eventsToPseudoScript(local.world.events));
      setActiveLevelIdx(0);
      setSelectedTypeId(local.world.types[0]?.id ?? '');
      setSelectedSpriteId(local.world.sprites[0]?.id ?? '');
      setPlaceTypeId(local.world.types[1]?.id ?? local.world.types[0]?.id ?? '');
      setAiOpen(false);
      setNotice({ kind: 'ok', text: 'Плейс собран по описанию! Редактируйте уровни, физику и скрипты.' });
    } finally {
      setAiBusy(false);
    }
  };

  const applyPseudoScript = () => {
    const parsed = parsePseudoScript(scriptText);
    setScriptErrors(parsed.errors);
    if (parsed.errors.length === 0) {
      setWorld((prev) => ({
        ...prev,
        events: parsed.events,
        scriptSource: scriptText,
      }));
      setNotice({ kind: 'ok', text: `Скрипт скомпилирован (${parsed.events.length} правил).` });
    }
  };

  const applyBlocklyRules = (rules: RuleBlock[]) => {
    setBlocklyRules(rules);
    const mapped: ArcadeEvent[] = rules.map((r, idx) => {
      const trig: ArcadeEvent['trigger'] =
        r.when === 'start:game'
          ? { kind: 'start' }
          : r.when === 'touch:hazard'
            ? { kind: 'collide', a: 'player', b: 'spike' }
            : r.when === 'touch:goal'
              ? { kind: 'collide', a: 'player', b: 'portal' }
              : r.when === 'touch:click'
                ? { kind: 'key', key: 'e' }
                : { kind: 'collide', a: 'player', b: 'coin' };
      const act: ArcadeAction =
        r.then === 'win'
          ? { kind: 'win' }
          : r.then.startsWith('score:')
            ? { kind: 'addVar', varName: 'score', value: 25 }
            : r.then.startsWith('dialog:')
              ? { kind: 'text', text: r.then.replace('dialog:', '') }
              : { kind: 'damagePlayer', value: 20 };
      const cond =
        r.ifCond === 'score>=10'
          ? { varName: 'score', op: '>=' as ArcadeOp, value: 10 }
          : undefined;
      return {
        id: `blk-${idx + 1}`,
        comment: `Блок #${idx + 1}`,
        trigger: trig,
        condition: cond,
        actions: [act],
      };
    });
    if (mapped.length > 0) {
      setWorld((prev) => ({ ...prev, events: mapped }));
      setScriptText(eventsToPseudoScript(mapped));
    }
  };

  const addNewLevel = () => {
    const nextIdx = world.levels.length + 1;
    const pType = world.types.find((t) => t.kind === 'player')?.id ?? 'player';
    const newLvl: ArcadeLevel = {
      id: `lvl-${Date.now()}`,
      name: `Уровень ${nextIdx}`,
      width: 960,
      height: 420,
      bg: '#161B22',
      bgStyle: world.mode === 'shmup' ? 'stars' : 'grid',
      floorTop: world.mode === 'brawler' ? 185 : undefined,
      instances: [{ id: `p-${Date.now()}`, type: pType, x: 48, y: 240 }],
    };
    setWorld((prev) => ({ ...prev, levels: [...prev.levels, newLvl] }));
    setActiveLevelIdx(world.levels.length);
  };

  const duplicateCurrentLevel = () => {
    if (!currentLevel) return;
    const copy: ArcadeLevel = {
      ...structuredClone(currentLevel),
      id: `lvl-${Date.now()}`,
      name: `${currentLevel.name} (копия)`,
      instances: currentLevel.instances.map((i, idx) => ({
        ...structuredClone(i),
        id: `inst-${Date.now()}-${idx}`,
      })),
    };
    setWorld((prev) => ({
      ...prev,
      levels: [...prev.levels, copy],
    }));
    setActiveLevelIdx(world.levels.length);
  };

  const deleteCurrentLevel = () => {
    if (world.levels.length <= 1) return;
    setWorld((prev) => ({
      ...prev,
      levels: prev.levels.filter((_, idx) => idx !== activeLevelIdx),
    }));
    setActiveLevelIdx(Math.max(0, activeLevelIdx - 1));
  };

  const updateType = (patch: Partial<ArcadeEntityType>) => {
    if (!selectedType) return;
    setWorld((prev) => ({
      ...prev,
      types: prev.types.map((t) => (t.id === selectedType.id ? { ...t, ...patch } : t)),
    }));
  };

  const addNewType = () => {
    const id = `type_${Date.now().toString().slice(-4)}`;
    const newType: ArcadeEntityType = {
      id,
      name: 'Новый объект',
      kind: 'enemy',
      sprite: world.sprites[0]?.id ?? 'enemy-slime',
      w: 32,
      h: 32,
      hp: 40,
      damage: 15,
      speed: 90,
      ai: 'patrol',
      score: 30,
    };
    setWorld((prev) => ({ ...prev, types: [...prev.types, newType] }));
    setSelectedTypeId(id);
    setPlaceTypeId(id);
  };

  const paintPixel = (rowIdx: number, colIdx: number, symbol: string) => {
    if (!selectedSprite) return;
    setWorld((prev) => ({
      ...prev,
      sprites: prev.sprites.map((sp) => {
        if (sp.id !== selectedSprite.id) return sp;
        const frames = sp.frames.map((frame, fIdx) => {
          if (fIdx !== (spriteFrameIdx % sp.frames.length)) return frame;
          return frame.map((row, rIdx) => {
            if (rIdx !== rowIdx) return row;
            return row.slice(0, colIdx) + symbol + row.slice(colIdx + 1);
          });
        });
        return { ...sp, frames };
      }),
    }));
  };

  const addNewSprite = () => {
    const id = `sprite_${Date.now().toString().slice(-4)}`;
    const emptyRow = '............';
    const newSp: ArcadeSprite = {
      id,
      name: 'Свой спрайт',
      fps: 5,
      palette: {
        G: '#1E823A',
        D: '#141413',
        Y: '#FACC15',
        W: '#F9F8F6',
      },
      frames: [
        Array.from({ length: 12 }, () => emptyRow),
        Array.from({ length: 12 }, () => emptyRow),
      ],
    };
    setWorld((prev) => ({ ...prev, sprites: [...prev.sprites, newSp] }));
    setSelectedSpriteId(id);
    setSpriteFrameIdx(0);
    setActivePaletteKey('G');
  };

  const addPresetSprite = (presetId: string) => {
    const base = cloneSpritePreset(presetId);
    if (world.sprites.some((s) => s.id === base.id)) {
      base.id = `${base.id}_${Date.now().toString().slice(-3)}`;
    }
    setWorld((prev) => ({ ...prev, sprites: [...prev.sprites, base] }));
    setSelectedSpriteId(base.id);
    setSpriteFrameIdx(0);
    setNotice({ kind: 'ok', text: `Спрайт «${base.name}» добавлен в проект.` });
  };

  const createObjectFromPreset = (presetId: string) => {
    const base = cloneSpritePreset(presetId);
    const hasSprite = world.sprites.some((s) => s.id === base.id);
    const newType = createEntityTypeFromSprite(base);
    setWorld((prev) => ({
      ...prev,
      sprites: hasSprite ? prev.sprites : [...prev.sprites, base],
      types: [...prev.types, newType],
    }));
    setSelectedTypeId(newType.id);
    setPlaceTypeId(newType.id);
    setToolMode('place');
    setTab('scene');
    setNotice({
      kind: 'ok',
      text: `Объект «${newType.name}» добавлен в палитру сцены — кликните по уровню, чтобы поставить его.`,
    });
  };

  const addEvent = () => {
    const ev: ArcadeEvent = {
      id: `ev-${Date.now()}`,
      enabled: true,
      comment: 'Новое правило',
      trigger: {
        kind: 'collide',
        a: 'player',
        b: world.types.find((t) => t.kind === 'pickup')?.id ?? 'coin',
      },
      actions: [{ kind: 'addVar', varName: 'score', value: 50 }],
    };
    setWorld((prev) => ({ ...prev, events: [...prev.events, ev] }));
  };

  const updateEvent = (id: string, patch: Partial<ArcadeEvent>) => {
    setWorld((prev) => ({
      ...prev,
      events: prev.events.map((ev) => (ev.id === id ? { ...ev, ...patch } : ev)),
    }));
  };

  const handlePublish = async () => {
    if (!title.trim()) {
      setNotice({ kind: 'err', text: 'Укажите название игры перед публикацией.' });
      return;
    }
    const manifest: CatalogGame['manifest'] = {
      schema: 1,
      template: 'arcade',
      title: title.trim(),
      theme,
      hero: { skin: activeSkin.id, name: activeSkin.name },
      arcade: world,
      achievements,
      rules: [
        {
          when: `Режим: ${world.mode}`,
          ifCond: `${world.levels.length} ур. · ${world.events.length} событий`,
          then: 'Выполняется в Pro-движке с физикой, боями и скриптами',
        },
      ],
      limits: {
        maxNodes: 256,
        maxPlaySeconds: 300,
      },
    };

    const validation = validateManifest(manifest);
    if (!validation.valid) {
      setNotice({
        kind: 'err',
        text: `Проверка схемы: ${validation.errors[0] ?? 'проверьте поля'}`,
      });
      return;
    }

    let remoteId: string | undefined;
    let remoteVer: string | undefined;
    if (editSource) {
      const res = await apiClient.editGame(editSource.id, manifest, currentNick);
      if (res) {
        remoteId = res.id;
        remoteVer = res.version;
      }
    } else {
      const res = await apiClient.publishGame(manifest, undefined, currentNick);
      if (res) {
        remoteId = res.id;
        remoteVer = res.version;
      }
    }

    const gameObj: CatalogGame = {
      id: remoteId ?? editSource?.id ?? `arcade-${Date.now()}`,
      title: title.trim(),
      authorNick: editSource?.authorNick ?? currentNick,
      version: remoteVer ?? (editSource ? 'v1.1' : 'v1.0'),
      updatedAt: 'только что',
      status: 'Опубликовано',
      template: 'arcade',
      categories: ['all', 'arcade', 'recommended', 'new'],
      theme,
      rating: editSource?.rating ?? 94,
      badge: 'Новое',
      plays: editSource?.plays ?? 1,
      likes: editSource?.likes ?? 1,
      durationSec: 180,
      coverTone: '#181D1A',
      coverInk: '#F4F4F2',
      coverMotif: 'gears',
      shortHook: shortHook.trim() || 'Авторская аркада из Pro-редактора.',
      manifest,
    };

    if (editSource && onUpdateGame) {
      onUpdateGame(gameObj);
      setNotice({
        kind: 'ok',
        text: 'Изменения сохранены и обновлены в каталоге.',
        gameId: gameObj.id,
      });
    } else {
      onPublishGame(gameObj);
      setNotice({
        kind: 'ok',
        text: 'Игра опубликована в каталог!',
        gameId: gameObj.id,
      });
    }
  };

  const arcadePresets = presets.filter((g) => g.template === 'arcade' && g.manifest.arcade);

  if (editorModeKind === 'idleRpg') {
    return (
      <IdleRpgEditorPanel
        currentNick={currentNick}
        initialGame={editSource?.manifest.idleRpg ? editSource : null}
        initialConfig={editSource?.manifest.idleRpg ?? createStarterIdleRpgConfig()}
        onSwitchToArcade={() => setEditorModeKind('arcade')}
        onPublishGame={onPublishGame}
        onUpdateGame={onUpdateGame}
      />
    );
  }

  return (
    <div className="w-full px-4 py-3 flex flex-col gap-3">
      {/* Minimal Single-Row Workbench Bar */}
      <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] px-3.5 py-2.5 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Название игры..."
              className="h-8 px-2.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] text-[14px] font-semibold text-[var(--text-primary)] w-56"
            />
            <select
              value={world.mode}
              onChange={(e) => {
                if (e.target.value === '__idleRpg__') {
                  setEditorModeKind('idleRpg');
                  return;
                }
                setWorld((prev) => ({ ...prev, mode: e.target.value as ArcadeMode }));
              }}
              className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] text-[12px] text-[var(--text-primary)]"
            >
              <option value="platformer">Платформер</option>
              <option value="topdown">Вид сверху</option>
              <option value="brawler">Драки 2.5D</option>
              <option value="shmup">Космо-шутер</option>
              <option value="__idleRpg__">Idle RPG + Кат-сцены (Firestone)</option>
            </select>
            <button
              type="button"
              onClick={() => setAiOpen((v) => !v)}
              className={`h-8 px-3 rounded-[6px] text-[12px] font-medium border cursor-pointer ${
                aiOpen
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--accent-soft)] text-[#1E823A] border-[var(--accent-border)] hover:bg-[#DCF0E2]'
              }`}
            >
              Создать нейронкой ({aiQuotaLeft})
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              className="h-8 px-2.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] hover:bg-[var(--border-subtle)] rounded-[6px] text-[12px] text-[var(--text-secondary)] cursor-pointer"
            >
              {showSettings ? 'Скрыть физику' : 'Физика и описание'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value=""
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                if (val.startsWith('mode:')) {
                  const m = val.replace('mode:', '') as ArcadeMode;
                  setWorld(createStarterArcadeWorld(m));
                  setActiveLevelIdx(0);
                } else {
                  const found = arcadePresets.find((g) => g.id === val);
                  if (found?.manifest.arcade) {
                    setWorld(structuredClone(found.manifest.arcade));
                    setTitle(`${found.title} (ремикс)`);
                    setShortHook(found.shortHook);
                    setTheme(found.theme);
                    setActiveLevelIdx(0);
                  }
                }
              }}
              className="h-8 px-2.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] text-[12px] text-[var(--text-primary)]"
            >
              <option value="">Загрузить заготовку...</option>
              <optgroup label="Пустой стартер по жанру">
                <option value="mode:platformer">Стартер: Платформер</option>
                <option value="mode:topdown">Стартер: Боевик Top-Down</option>
                <option value="mode:brawler">Стартер: Уличные драки (Brawler)</option>
                <option value="mode:shmup">Стартер: Космо-шутер (Shmup)</option>
              </optgroup>
              {arcadePresets.length > 0 && (
                <optgroup label="Разобрать готовую сложную игру">
                  {arcadePresets.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({g.manifest.arcade?.levels.length ?? 1} ур.)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            <button
              type="button"
              onClick={() => setTesting(true)}
              className="h-8 px-4 rounded-[6px] text-[12.5px] font-semibold bg-[#141413] hover:bg-[#2A2A27] text-[#F4F4F2] cursor-pointer"
            >
              ▶ Запустить (на весь экран)
            </button>

            <button
              type="button"
              onClick={handlePublish}
              className="h-8 px-4 bg-[#1E823A] hover:bg-[#166B2F] text-[var(--text-inverse)] rounded-[6px] text-[12.5px] font-semibold cursor-pointer"
            >
              {editSource ? 'Сохранить' : 'Опубликовать'}
            </button>
          </div>
        </div>

        {/* AI Generator Drawer */}
        {aiOpen && (
          <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAiGenerate();
                }}
                placeholder="Опишите игру: например, «Космо-шутер с волнами дронов и боссом» или «Драки роботов на арене»..."
                className="flex-1 min-w-[260px] h-8 px-3 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] text-[13px] text-[var(--text-primary)]"
              />
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => handleAiGenerate()}
                className="h-8 px-4 bg-[#1E823A] hover:bg-[#166B2F] text-[var(--text-inverse)] rounded-[6px] text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {aiBusy ? 'Генерация...' : 'Сгенерировать плейс'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                'Космический шутер с волнами и боссом',
                'Платформер с батутами и рыцарем в замке',
                'Тактический шутер в бункере с турелями',
                'Уличные драки киборгов на арене',
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setAiPrompt(ex);
                    handleAiGenerate(ex);
                  }}
                  className="px-2 py-0.5 rounded-[4px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] hover:border-[#1E823A] text-[var(--text-secondary)] cursor-pointer"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Collapsible Physics & Description */}
        {showSettings && (
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <label className="md:col-span-3 flex flex-col gap-1 text-[11px] text-[var(--text-secondary)]">
              Описание для карточки
              <input
                value={shortHook}
                onChange={(e) => setShortHook(e.target.value)}
                className="h-8 px-2.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] text-[13px] text-[var(--text-primary)]"
              />
            </label>
            <div className="md:col-span-3 grid grid-cols-3 gap-2">
              <label className="flex flex-col gap-1 text-[11px] text-[var(--text-secondary)]">
                Гравитация
                <input
                  type="number"
                  value={world.gravity}
                  onChange={(e) =>
                    setWorld((p) => ({ ...p, gravity: Number(e.target.value) || 0 }))
                  }
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono tabular-nums text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-[var(--text-secondary)]">
                Прыжок
                <input
                  type="number"
                  value={world.jump}
                  onChange={(e) =>
                    setWorld((p) => ({ ...p, jump: Number(e.target.value) || 0 }))
                  }
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono tabular-nums text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-[var(--text-secondary)]">
                Скорость игрока
                <input
                  type="number"
                  value={world.playerSpeed}
                  onChange={(e) =>
                    setWorld((p) => ({ ...p, playerSpeed: Number(e.target.value) || 180 }))
                  }
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono tabular-nums text-[12px]"
                />
              </label>
            </div>
            <label className="md:col-span-6 inline-flex items-center gap-2 text-[12px] text-[var(--text-primary)] pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(world.endless)}
                onChange={(e) =>
                  setWorld((p) => ({ ...p, endless: e.target.checked }))
                }
              />
              <span>Бесконечный режим волн (уворачивание и выживание на рекорд + боссы каждые 5 волн)</span>
            </label>
          </div>
        )}

        {notice && (
          <div
            className={`px-3 py-1.5 rounded-[10px] border text-[12px] font-medium flex flex-wrap items-center justify-between gap-2 ${
              notice.kind === 'ok'
                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[#166534]'
                : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]'
            }`}
          >
            <span>{notice.text}</span>
            {notice.gameId && (
              <button
                type="button"
                onClick={() => navigate(`/game/${encodeURIComponent(notice.gameId!)}`)}
                className="px-2.5 py-0.5 rounded-[4px] bg-[#1E823A] text-white text-[11.5px] font-medium cursor-pointer"
              >
                Открыть страницу игры →
              </button>
            )}
          </div>
        )}
      </div>

      {/* Full-Screen Playtest Overlay */}
      {testing && (
        <div className="fixed inset-0 z-50 bg-[#141413] text-[#F4F4F2] p-3 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 border-b border-[#2C2C29] pb-2.5">
            <div className="flex items-center gap-3">
              <span className="px-2 py-0.5 rounded-[4px] bg-[#1E823A] text-white font-mono text-[11px] font-semibold">
                LIVE TEST
              </span>
              <span className="text-[15px] font-semibold truncate">{title}</span>
              <span className="text-[11px] font-mono text-[#9E9E98] hidden sm:inline">
                Нажмите Esc чтобы вернуться в редактор
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTesting(false)}
              className="h-8 px-3.5 rounded-[6px] bg-[#242422] hover:bg-[#32322F] border border-[#444440] text-[12.5px] font-medium text-[#F4F4F2] cursor-pointer"
            >
              Вернуться в редактор (Esc)
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col justify-center max-w-[1280px] w-full mx-auto">
            <ArcadeEngineCanvas world={world} fullscreen />
          </div>
        </div>
      )}

      <>
          {/* Tab Switcher */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] pb-2">
            {(
              [
                ['scene', `Сцена (${world.levels.length} ур.)`],
                ['types', `Объекты и физика (${world.types.length})`],
                ['sprites', `Ассеты и спрайты (${ARCADE_SPRITE_PRESETS.length})`],
                ['ui', `Интерфейс (${world.ui?.length ?? 0})`],
                ['events', `Логика: Блоки / Скрипт (${world.events.length})`],
                ['controls', 'Управление'],
                ['achievements', `Достижения (${achievements.length})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`h-8 px-3 rounded-[6px] text-[13px] font-medium border cursor-pointer ${
                  tab === k
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-panel)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TAB 1: SCENE & LEVELS */}
          {tab === 'scene' && currentLevel && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Sidebar: Levels + Palette */}
              <div className="lg:col-span-3 flex flex-col gap-3">
                <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[var(--text-primary)]">Уровни</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={addNewLevel}
                        className="px-2 py-0.5 text-[11px] bg-[#1E823A] text-[var(--text-inverse)] rounded-[4px] cursor-pointer"
                      >
                        + Уровень
                      </button>
                      <button
                        type="button"
                        onClick={duplicateCurrentLevel}
                        className="px-2 py-0.5 text-[11px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
                      >
                        Копия
                      </button>
                      {world.levels.length > 1 && (
                        <button
                          type="button"
                          onClick={deleteCurrentLevel}
                          className="px-2 py-0.5 text-[11px] bg-[#FEE2E2] border border-[#FCA5A5] text-[#B91C1C] rounded-[4px] cursor-pointer"
                        >
                          Уд.
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    {world.levels.map((l, idx) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          setActiveLevelIdx(idx);
                          setSelectedInstId(null);
                        }}
                        className={`text-left px-2.5 py-1.5 rounded-[6px] border text-[12px] flex items-center justify-between cursor-pointer ${
                          idx === activeLevelIdx
                            ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                            : 'bg-[var(--bg-recessed)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]'
                        }`}
                      >
                        <span className="truncate">{idx + 1}. {l.name}</span>
                        <span className="font-mono text-[10px] opacity-70">{l.instances.length}</span>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
                    <label className="col-span-2 text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                      Имя уровня
                      <input
                        value={currentLevel.name}
                        onChange={(e) =>
                          updateCurrentLevel((l) => ({ ...l, name: e.target.value }))
                        }
                        className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] text-[12px] text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                      Ширина
                      <input
                        type="number"
                        value={currentLevel.width}
                        onChange={(e) =>
                          updateCurrentLevel((l) => ({
                            ...l,
                            width: Math.max(360, Number(e.target.value) || 720),
                          }))
                        }
                        className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono text-[12px]"
                      />
                    </label>
                    <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                      Высота
                      <input
                        type="number"
                        value={currentLevel.height}
                        onChange={(e) =>
                          updateCurrentLevel((l) => ({
                            ...l,
                            height: Math.max(300, Number(e.target.value) || 420),
                          }))
                        }
                        className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono text-[12px]"
                      />
                    </label>
                    <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                      Фон
                      <select
                        value={currentLevel.bgStyle ?? 'grid'}
                        onChange={(e) =>
                          updateCurrentLevel((l) => ({
                            ...l,
                            bgStyle: e.target.value as ArcadeBgStyle,
                          }))
                        }
                        className="h-7 px-1.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] text-[11px]"
                      >
                        <option value="grid">Сетка</option>
                        <option value="stars">Звёзды</option>
                        <option value="sky">Небо</option>
                        <option value="city">Ночной город</option>
                        <option value="mansion">Особняк (паркет)</option>
                        <option value="cave">Пещера</option>
                        <option value="night">Ночь</option>
                        <option value="snow">Снег</option>
                        <option value="plain">Однотонный</option>
                      </select>
                    </label>
                    <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                      Цвет фона
                      <input
                        type="color"
                        value={currentLevel.bg}
                        onChange={(e) =>
                          updateCurrentLevel((l) => ({ ...l, bg: e.target.value }))
                        }
                        className="h-7 w-full bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] cursor-pointer"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentLevel((l) => ({
                          ...l,
                          instances: l.instances.filter(
                            (inst) => typeLookup.get(inst.type)?.kind === 'player',
                          ),
                        }))
                      }
                      className="col-span-2 h-7 px-2 bg-[var(--bg-recessed)] hover:bg-[#FEE2E2] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[#B91C1C] rounded-[4px] text-[11px] cursor-pointer"
                    >
                      Очистить объекты уровня (кроме игрока)
                    </button>
                  </div>
                </div>

                {/* Entity Palette */}
                <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[var(--text-primary)]">Палитра объектов</span>
                    <button
                      type="button"
                      onClick={() => setToolMode(toolMode === 'place' ? 'select' : 'place')}
                      className={`px-2 py-0.5 text-[11px] rounded-[4px] border cursor-pointer ${
                        toolMode === 'select'
                          ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                          : 'bg-[var(--bg-recessed)] text-[var(--text-primary)] border-[var(--border-strong)]'
                      }`}
                    >
                      {toolMode === 'select' ? 'Режим: Выбор' : 'Режим: Кисть'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-[300px] overflow-y-auto pr-0.5">
                    {world.types
                      .filter((t) => t.kind !== 'bullet')
                      .map((t) => {
                        const sp = spriteLookup.get(t.sprite) ?? ARCADE_SPRITE_PRESETS[0];
                        const active = toolMode === 'place' && placeTypeId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setToolMode('place');
                              setPlaceTypeId(t.id);
                            }}
                            className={`p-1.5 rounded-[6px] border text-left flex items-center gap-2 cursor-pointer ${
                              active
                                ? 'bg-[var(--accent-soft)] border-[#1E823A]'
                                : 'bg-[var(--bg-recessed)] border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]'
                            }`}
                          >
                            <img
                              src={renderSpriteDataUrl(sp, 0, 2)}
                              alt={t.name}
                              className="w-6 h-6 shrink-0"
                              style={{ imageRendering: 'pixelated' }}
                            />
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                                {t.name}
                              </div>
                              <div className="text-[9px] font-mono text-[var(--text-muted)] truncate">
                                {KIND_LABELS[t.kind]}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('sprites')}
                    className="h-7 px-2 bg-[var(--accent-soft)] hover:bg-[#DCF0E2] border border-[var(--accent-border)] text-[#1E823A] rounded-[5px] text-[11px] font-medium cursor-pointer"
                  >
                    + Из библиотеки ассетов ({ARCADE_SPRITE_PRESETS.length})
                  </button>
                </div>
              </div>

              {/* Center Interactive Level Stage */}
              <div className="lg:col-span-7 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setToolMode('select')}
                      className={`px-2.5 py-1 rounded-[4px] border cursor-pointer ${
                        toolMode === 'select'
                          ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                          : 'bg-[var(--bg-recessed)] border-[var(--border-strong)]'
                      }`}
                    >
                      Выбрать / Двигать
                    </button>
                    <button
                      type="button"
                      onClick={() => setToolMode('place')}
                      className={`px-2.5 py-1 rounded-[4px] border cursor-pointer ${
                        toolMode === 'place'
                          ? 'bg-[#1E823A] text-[var(--text-inverse)] border-[#1E823A]'
                          : 'bg-[var(--bg-recessed)] border-[var(--border-strong)]'
                      }`}
                    >
                      Ставить: {typeLookup.get(placeTypeId)?.name ?? placeTypeId}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <select
                      value={snapGrid}
                      onChange={(e) => setSnapGrid(Number(e.target.value))}
                      className="h-7 px-1.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px]"
                    >
                      <option value={0}>Свободно (1px)</option>
                      <option value={16}>Сетка 16px</option>
                      <option value={32}>Сетка 32px</option>
                    </select>
                    <select
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="h-7 px-1.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px]"
                    >
                      <option value={0.6}>60%</option>
                      <option value={0.8}>80%</option>
                      <option value={1}>100%</option>
                      <option value={1.2}>120%</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-auto border border-[#2C2C29] rounded-[6px] bg-[#141413] max-h-[68vh] min-h-[460px]">
                  <div
                    onMouseDown={handleStageMouseDown}
                    className="relative select-none"
                    style={{
                      width: currentLevel.width * zoom,
                      height: currentLevel.height * zoom,
                      backgroundColor: currentLevel.bg,
                      backgroundImage:
                        snapGrid > 0
                          ? 'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)'
                          : undefined,
                      backgroundSize:
                        snapGrid > 0
                          ? `${snapGrid * zoom}px ${snapGrid * zoom}px`
                          : undefined,
                    }}
                  >
                    {currentLevel.instances.map((inst) => {
                      const t = typeLookup.get(inst.type);
                      if (!t) return null;
                      const sp = spriteLookup.get(t.sprite) ?? ARCADE_SPRITE_PRESETS[0];
                      const w = inst.w ?? t.w;
                      const h = inst.h ?? t.h;
                      const isSel = selectedInstId === inst.id;
                      const dataUrl = renderSpriteDataUrl(sp, 0, 2);

                      return (
                        <div
                          key={inst.id}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            updateCurrentLevel((lvl) => ({
                              ...lvl,
                              instances: lvl.instances.filter((i) => i.id !== inst.id),
                            }));
                            if (selectedInstId === inst.id) setSelectedInstId(null);
                          }}
                          onMouseDown={(e) => {
                            if (e.button === 2) return;
                            e.stopPropagation();
                            setSelectedInstId(inst.id);
                            setToolMode('select');
                            dragStateRef.current = {
                              kind: 'move',
                              instId: inst.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              origX: inst.x,
                              origY: inst.y,
                              origW: w,
                              origH: h,
                            };
                          }}
                          style={{
                            position: 'absolute',
                            left: inst.x * zoom,
                            top: inst.y * zoom,
                            width: w * zoom,
                            height: h * zoom,
                            backgroundImage: `url(${dataUrl})`,
                            backgroundSize: t.tile
                              ? `${t.w * zoom}px ${t.h * zoom}px`
                              : '100% 100%',
                            backgroundRepeat: t.tile ? 'repeat' : 'no-repeat',
                            backgroundPosition: 'center',
                            imageRendering: sp.image ? 'auto' : 'pixelated',
                            outline: isSel ? '2px solid #4ADE80' : '1px solid rgba(255,255,255,0.12)',
                            cursor: 'move',
                          }}
                          title={`${t.name} (${inst.x}, ${inst.y})`}
                        >
                          {isSel && (
                            <div
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                dragStateRef.current = {
                                  kind: 'resize',
                                  instId: inst.id,
                                  startX: e.clientX,
                                  startY: e.clientY,
                                  origX: inst.x,
                                  origY: inst.y,
                                  origW: w,
                                  origH: h,
                                };
                              }}
                              title="Потяни, чтобы изменить размер"
                              className="w-3 h-3 bg-[#4ADE80] border border-[#141413] absolute -right-1.5 -bottom-1.5 cursor-nwse-resize"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  ЛКМ — поставить/двигать, тяни зелёный угол — размер, ПКМ или Delete — удалить объект.
                </p>
              </div>

              {/* Right Inspector */}
              <div className="lg:col-span-2 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 flex flex-col gap-2">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Инспектор объекта
                </span>
                {selectedInst ? (
                  <div className="flex flex-col gap-2 text-[12px]">
                    <div className="px-2 py-1.5 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] font-mono text-[11px]">
                      Тип: <strong>{typeLookup.get(selectedInst.type)?.name ?? selectedInst.type}</strong>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                        X
                        <input
                          type="number"
                          value={selectedInst.x}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0;
                            updateCurrentLevel((l) => ({
                              ...l,
                              instances: l.instances.map((i) =>
                                i.id === selectedInst.id ? { ...i, x: v } : i,
                              ),
                            }));
                          }}
                          className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                        />
                      </label>
                      <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                        Y
                        <input
                          type="number"
                          value={selectedInst.y}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 0;
                            updateCurrentLevel((l) => ({
                              ...l,
                              instances: l.instances.map((i) =>
                                i.id === selectedInst.id ? { ...i, y: v } : i,
                              ),
                            }));
                          }}
                          className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                        />
                      </label>
                      <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                        Ширина
                        <input
                          type="number"
                          value={selectedInst.w ?? typeLookup.get(selectedInst.type)?.w ?? 32}
                          onChange={(e) => {
                            const v = Math.max(8, Number(e.target.value) || 32);
                            updateCurrentLevel((l) => ({
                              ...l,
                              instances: l.instances.map((i) =>
                                i.id === selectedInst.id ? { ...i, w: v } : i,
                              ),
                            }));
                          }}
                          className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                        />
                      </label>
                      <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                        Высота
                        <input
                          type="number"
                          value={selectedInst.h ?? typeLookup.get(selectedInst.type)?.h ?? 32}
                          onChange={(e) => {
                            const v = Math.max(8, Number(e.target.value) || 32);
                            updateCurrentLevel((l) => ({
                              ...l,
                              instances: l.instances.map((i) =>
                                i.id === selectedInst.id ? { ...i, h: v } : i,
                              ),
                            }));
                          }}
                          className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                        />
                      </label>
                      <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                        Упругость (батут)
                        <input
                          type="number"
                          step="0.1"
                          placeholder="по типу"
                          value={selectedInst.props?.bounce ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            updateCurrentLevel((l) => ({
                              ...l,
                              instances: l.instances.map((i) =>
                                i.id === selectedInst.id
                                  ? {
                                      ...i,
                                      props: {
                                        ...i.props,
                                        bounce: raw === '' ? undefined : Number(raw),
                                      },
                                    }
                                  : i,
                              ),
                            }));
                          }}
                          className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                        />
                      </label>
                      <label className="text-[11px] text-[var(--text-secondary)] flex flex-col gap-0.5">
                        Гравит. ×
                        <input
                          type="number"
                          step="0.1"
                          placeholder="1.0"
                          value={selectedInst.props?.gravityScale ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            updateCurrentLevel((l) => ({
                              ...l,
                              instances: l.instances.map((i) =>
                                i.id === selectedInst.id
                                  ? {
                                      ...i,
                                      props: {
                                        ...i.props,
                                        gravityScale: raw === '' ? undefined : Number(raw),
                                      },
                                    }
                                  : i,
                              ),
                            }));
                          }}
                          className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                        />
                      </label>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const clone: ArcadeInstance = {
                            ...structuredClone(selectedInst),
                            id: `inst-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                            x: Math.min(currentLevel.width - 24, selectedInst.x + 24),
                            y: Math.min(currentLevel.height - 24, selectedInst.y + 24),
                          };
                          updateCurrentLevel((l) => ({
                            ...l,
                            instances: [...l.instances, clone],
                          }));
                          setSelectedInstId(clone.id);
                        }}
                        className="h-8 bg-[var(--bg-recessed)] hover:bg-[var(--border-subtle)] border border-[var(--border-strong)] text-[var(--text-primary)] rounded-[6px] text-[12px] font-medium cursor-pointer"
                      >
                        Дублировать объект
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteSelectedInst}
                        className="h-8 bg-[#FEE2E2] hover:bg-[#FECACA] border border-[#FCA5A5] text-[#B91C1C] rounded-[6px] text-[12px] font-medium cursor-pointer"
                      >
                        Удалить объект со сцены
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Выберите объект на сцене, чтобы изменить координаты, размер или удалить его.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ENTITY TYPES & AI */}
          {tab === 'types' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold">Типы сущностей</span>
                  <button
                    type="button"
                    onClick={addNewType}
                    className="px-2.5 py-1 bg-[#1E823A] text-[var(--text-inverse)] rounded-[4px] text-[11px] font-medium cursor-pointer"
                  >
                    + Новый тип
                  </button>
                </div>
                <div className="flex flex-col gap-1 max-h-[460px] overflow-y-auto">
                  {world.types.map((t) => {
                    const sp = spriteLookup.get(t.sprite) ?? ARCADE_SPRITE_PRESETS[0];
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTypeId(t.id)}
                        className={`p-2 rounded-[6px] border text-left flex items-center gap-2.5 cursor-pointer ${
                          selectedType?.id === t.id
                            ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                            : 'bg-[var(--bg-recessed)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                        }`}
                      >
                        <img
                          src={renderSpriteDataUrl(sp, 0, 2)}
                          alt={t.name}
                          className="w-7 h-7"
                          style={{ imageRendering: 'pixelated' }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-medium truncate">{t.name}</div>
                          <div className="text-[10px] font-mono opacity-75">
                            {KIND_LABELS[t.kind]} · {t.w}×{t.h}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-8 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 space-y-4">
                {/* Глобальная физика сцены */}
                <div className="p-3 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                    Общая физика мира
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11.5px]">
                    <label className="flex flex-col gap-1">
                      Гравитация
                      <input
                        type="number"
                        value={world.gravity}
                        onChange={(e) =>
                          setWorld((p) => ({ ...p, gravity: Number(e.target.value) || 0 }))
                        }
                        className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Сила прыжка
                      <input
                        type="number"
                        value={world.jump}
                        onChange={(e) =>
                          setWorld((p) => ({ ...p, jump: Number(e.target.value) || 0 }))
                        }
                        className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Скорость игрока
                      <input
                        type="number"
                        value={world.playerSpeed}
                        onChange={(e) =>
                          setWorld((p) => ({
                            ...p,
                            playerSpeed: Number(e.target.value) || 180,
                          }))
                        }
                        className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Управление в воздухе
                      <input
                        type="number"
                        step="0.1"
                        min={0.1}
                        max={2}
                        value={world.airControl ?? 1}
                        onChange={(e) =>
                          setWorld((p) => ({
                            ...p,
                            airControl: Number(e.target.value) || 1,
                          }))
                        }
                        className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Трение земли (0.1–1)
                      <input
                        type="number"
                        step="0.05"
                        min={0.05}
                        max={1}
                        value={world.friction ?? 0.85}
                        onChange={(e) =>
                          setWorld((p) => ({
                            ...p,
                            friction: Math.max(0.05, Math.min(1, Number(e.target.value) || 0.85)),
                          }))
                        }
                        className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                      />
                    </label>
                  </div>
                </div>

                {selectedType ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                      <span className="text-[13px] font-semibold">
                        Свойства и физика объекта: {selectedType.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const id = `${selectedType.id}_${Date.now().toString().slice(-3)}`;
                            const copy = {
                              ...structuredClone(selectedType),
                              id,
                              name: `${selectedType.name} (копия)`,
                            };
                            setWorld((p) => ({ ...p, types: [...p.types, copy] }));
                            setSelectedTypeId(id);
                          }}
                          className="h-7 px-2.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] text-[11px] cursor-pointer"
                        >
                          Дублировать
                        </button>
                        {world.types.length > 2 && selectedType.kind !== 'player' && (
                          <button
                            type="button"
                            onClick={() => {
                              setWorld((p) => ({
                                ...p,
                                types: p.types.filter((t) => t.id !== selectedType.id),
                              }));
                              setSelectedTypeId(world.types[0]?.id ?? '');
                            }}
                            className="h-7 px-2.5 bg-[#FEE2E2] hover:bg-[#FECACA] border border-[#FCA5A5] text-[#B91C1C] rounded-[4px] text-[11px] cursor-pointer"
                          >
                            Удалить тип
                          </button>
                        )}
                      </div>
                    </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
                    <label className="flex flex-col gap-1">
                      Название
                      <input
                        value={selectedType.name}
                        onChange={(e) => updateType({ name: e.target.value })}
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Роль (Kind)
                      <select
                        value={selectedType.kind}
                        onChange={(e) =>
                          updateType({ kind: e.target.value as ArcadeKind })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                      >
                        {Object.entries(KIND_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      Спрайт
                      <select
                        value={selectedType.sprite}
                        onChange={(e) => {
                          const sprId = e.target.value;
                          if (!world.sprites.some((s) => s.id === sprId)) {
                            const cloned = cloneSpritePreset(sprId);
                            setWorld((p) => ({
                              ...p,
                              sprites: [...p.sprites, cloned],
                            }));
                          }
                          updateType({ sprite: sprId });
                        }}
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                      >
                        <optgroup label="Спрайты в проекте">
                          {world.sprites.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Стандартные из библиотеки">
                          {ARCADE_SPRITE_PRESETS.filter(
                            (p) => !world.sprites.some((s) => s.id === p.id),
                          ).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      Ширина (px)
                      <input
                        type="number"
                        value={selectedType.w}
                        onChange={(e) =>
                          updateType({ w: Math.max(8, Number(e.target.value) || 32) })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Высота (px)
                      <input
                        type="number"
                        value={selectedType.h}
                        onChange={(e) =>
                          updateType({ h: Math.max(8, Number(e.target.value) || 32) })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>
                    <label className="flex items-center gap-2 pt-5">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedType.tile)}
                        onChange={(e) => updateType({ tile: e.target.checked })}
                      />
                      Тайлить текстуру (повтор)
                    </label>

                    <label className="flex flex-col gap-1">
                      Здоровье (HP)
                      <input
                        type="number"
                        value={selectedType.hp ?? 40}
                        onChange={(e) => updateType({ hp: Number(e.target.value) || 10 })}
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Урон
                      <input
                        type="number"
                        value={selectedType.damage ?? 15}
                        onChange={(e) =>
                          updateType({ damage: Number(e.target.value) || 0 })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Скорость
                      <input
                        type="number"
                        value={selectedType.speed ?? 80}
                        onChange={(e) =>
                          updateType({ speed: Number(e.target.value) || 0 })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Упругость / Батут (0–2)
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={2.5}
                        value={selectedType.bounce ?? 0}
                        onChange={(e) =>
                          updateType({ bounce: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Множ. гравитации
                      <input
                        type="number"
                        step="0.1"
                        min={-1}
                        max={4}
                        value={selectedType.gravityScale ?? 1}
                        onChange={(e) =>
                          updateType({ gravityScale: Number(e.target.value) })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      Трение / Масса
                      <input
                        type="number"
                        step="0.1"
                        min={0.05}
                        max={20}
                        value={selectedType.mass ?? 1}
                        onChange={(e) =>
                          updateType({ mass: Math.max(0.1, Number(e.target.value) || 1) })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>

                    {(selectedType.kind === 'enemy' || selectedType.kind === 'bullet') && (
                      <>
                        <label className="flex flex-col gap-1">
                          Поведение ИИ
                          <select
                            value={selectedType.ai ?? 'patrol'}
                            onChange={(e) =>
                              updateType({ ai: e.target.value as ArcadeAI })
                            }
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                          >
                            {Object.entries(AI_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          Снаряд (Bullet)
                          <select
                            value={selectedType.bullet ?? ''}
                            onChange={(e) => updateType({ bullet: e.target.value || undefined })}
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                          >
                            <option value="">Без выстрелов</option>
                            {world.types
                              .filter((x) => x.kind === 'bullet')
                              .map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          Залп / Веер (пуль)
                          <input
                            type="number"
                            min={1}
                            max={7}
                            value={selectedType.spread ?? 1}
                            onChange={(e) =>
                              updateType({ spread: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          Дроп после гибели
                          <select
                            value={selectedType.drop ?? ''}
                            onChange={(e) => updateType({ drop: e.target.value || undefined })}
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                          >
                            <option value="">Нет</option>
                            {world.types
                              .filter((x) => x.kind === 'pickup')
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          Перезарядка (сек)
                          <input
                            type="number"
                            step="0.1"
                            value={selectedType.fireRate ?? 1.2}
                            onChange={(e) =>
                              updateType({ fireRate: Number(e.target.value) || 0.4 })
                            }
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          Очки за победу
                          <input
                            type="number"
                            value={selectedType.score ?? 30}
                            onChange={(e) =>
                              updateType({ score: Number(e.target.value) || 0 })
                            }
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                          />
                        </label>
                      </>
                    )}

                    {selectedType.kind === 'pickup' && (
                      <>
                        <label className="flex flex-col gap-1">
                          Очки при подборе
                          <input
                            type="number"
                            value={selectedType.score ?? 0}
                            onChange={(e) =>
                              updateType({ score: Number(e.target.value) || 0 })
                            }
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          Лечение (HP)
                          <input
                            type="number"
                            value={selectedType.heal ?? 0}
                            onChange={(e) =>
                              updateType({ heal: Number(e.target.value) || 0 })
                            }
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          Выдать переменную
                          <input
                            value={selectedType.givesVar ?? ''}
                            placeholder="например: keys"
                            onChange={(e) =>
                              updateType({ givesVar: e.target.value || undefined })
                            }
                            className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                          />
                        </label>
                      </>
                    )}
                  </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* TAB 3: ASSET LIBRARY & PIXEL SPRITE EDITOR */}
          {tab === 'sprites' && (
            <div className="space-y-4">
              <AssetLibraryPanel
                onAddSprite={addPresetSprite}
                onCreateObjectFromPreset={createObjectFromPreset}
              />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-3 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold">Спрайты и картинки</span>
                  <div className="flex items-center gap-1">
                    <label className="px-2 py-0.5 bg-[#1E823A] text-[var(--text-inverse)] rounded-[4px] text-[11px] cursor-pointer">
                      + Картинка
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const dataUrl = await fileToSpriteImageDataUrl(file, 64);
                            const id = `img_${Date.now().toString().slice(-4)}`;
                            const newSp: ArcadeSprite = {
                              id,
                              name: file.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Картинка',
                              fps: 1,
                              palette: {},
                              frames: [['............']],
                              image: dataUrl,
                            };
                            setWorld((p) => ({ ...p, sprites: [...p.sprites, newSp] }));
                            setSelectedSpriteId(id);
                            setNotice({ kind: 'ok', text: `Изображение «${newSp.name}» добавлено в спрайты.` });
                          } catch {
                            setNotice({ kind: 'err', text: 'Не удалось загрузить изображение.' });
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={addNewSprite}
                      className="px-2 py-0.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[var(--text-primary)] rounded-[4px] text-[11px] cursor-pointer"
                    >
                      + Чистый
                    </button>
                  </div>
                </div>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) addPresetSprite(e.target.value);
                  }}
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] text-[11px]"
                >
                  <option value="">+ Добавить готовый пиксель-арт...</option>
                  {ARCADE_SPRITE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <div className="flex flex-col gap-1 max-h-[420px] overflow-y-auto">
                  {world.sprites.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        setSelectedSpriteId(sp.id);
                        setSpriteFrameIdx(0);
                      }}
                      className={`p-1.5 rounded-[6px] border text-left flex items-center gap-2 cursor-pointer ${
                        selectedSprite?.id === sp.id
                          ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                          : 'bg-[var(--bg-recessed)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <img
                        src={renderSpriteDataUrl(sp, 0, 2)}
                        alt={sp.name}
                        className="w-6 h-6"
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <span className="text-[12px] truncate">{sp.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-9 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 flex flex-col gap-4">
                {selectedSprite && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    <div className="md:col-span-7 flex flex-col items-center gap-3">
                      <div className="flex items-center gap-2 w-full justify-between">
                        <input
                          value={selectedSprite.name}
                          onChange={(e) =>
                            setWorld((p) => ({
                              ...p,
                              sprites: p.sprites.map((s) =>
                                s.id === selectedSprite.id ? { ...s, name: e.target.value } : s,
                              ),
                            }))
                          }
                          className="h-8 px-2.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] text-[13px] font-medium"
                        />
                        <div className="flex items-center gap-1">
                          {selectedSprite.frames.map((_, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSpriteFrameIdx(idx)}
                              className={`px-2.5 py-1 rounded-[4px] text-[11px] font-mono border cursor-pointer ${
                                (spriteFrameIdx % selectedSprite.frames.length) === idx
                                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                                  : 'bg-[var(--bg-recessed)] border-[var(--border-strong)]'
                              }`}
                            >
                              Кадр {idx + 1}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setWorld((p) => ({
                                ...p,
                                sprites: p.sprites.map((s) =>
                                  s.id === selectedSprite.id
                                    ? {
                                        ...s,
                                        frames: [
                                          ...s.frames,
                                          [...s.frames[s.frames.length - 1]],
                                        ],
                                      }
                                    : s,
                                ),
                              }))
                            }
                            className="px-2 py-1 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] text-[11px] cursor-pointer"
                          >
                            + Кадр
                          </button>
                        </div>
                      </div>

                      {/* Image Upload Preview OR 12x12 Pixel Grid */}
                      {selectedSprite.image ? (
                        <div className="w-full p-6 bg-[#141413] border border-[#2C2C29] rounded-[8px] flex flex-col items-center gap-3">
                          <img
                            src={selectedSprite.image}
                            alt={selectedSprite.name}
                            className="w-32 h-32 object-contain border border-[#2E2E2B] rounded-[6px] bg-[#1C1C1A]"
                          />
                          <div className="flex items-center gap-2">
                            <label className="px-3 py-1.5 rounded-[6px] bg-[#1E823A] text-white text-[12px] font-medium cursor-pointer">
                              Заменить картинку
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!f) return;
                                  const url = await fileToSpriteImageDataUrl(f, 64);
                                  setWorld((p) => ({
                                    ...p,
                                    sprites: p.sprites.map((s) =>
                                      s.id === selectedSprite.id ? { ...s, image: url } : s,
                                    ),
                                  }));
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setWorld((p) => ({
                                  ...p,
                                  sprites: p.sprites.map((s) =>
                                    s.id === selectedSprite.id
                                      ? {
                                          ...s,
                                          image: undefined,
                                          frames: s.frames[0]?.length > 1 ? s.frames : [Array.from({ length: 12 }, () => '............')],
                                        }
                                      : s,
                                  ),
                                }))
                              }
                              className="px-3 py-1.5 rounded-[6px] bg-[#242422] border border-[#444440] text-[#D4D4CE] text-[12px] cursor-pointer"
                            >
                              Переключить на пиксель-сетку
                            </button>
                          </div>
                        </div>
                      ) : (
                      <div
                        className="inline-grid border border-[#2C2C29] bg-[#1C1C1A] p-1 rounded-[6px] select-none"
                        style={{
                          gridTemplateColumns: `repeat(${
                            (selectedSprite.frames[spriteFrameIdx % selectedSprite.frames.length]?.[0] ?? '')
                              .length || 12
                          }, 24px)`,
                        }}
                      >
                        {(selectedSprite.frames[spriteFrameIdx % selectedSprite.frames.length] ?? []).map(
                          (row, rIdx) =>
                            row.split('').map((ch, cIdx) => {
                              const bg = ch === '.' ? 'transparent' : selectedSprite.palette[ch] ?? '#fff';
                              return (
                                <div
                                  key={`${rIdx}-${cIdx}`}
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setPaintingPixel(true);
                                    paintPixel(rIdx, cIdx, e.button === 2 ? '.' : activePaletteKey || '.');
                                  }}
                                  onMouseEnter={() => {
                                    if (paintingPixel) {
                                      paintPixel(rIdx, cIdx, activePaletteKey || '.');
                                    }
                                  }}
                                  onContextMenu={(e) => e.preventDefault()}
                                  style={{ backgroundColor: bg }}
                                  className="w-6 h-6 border border-[#2E2E2B]/70 cursor-crosshair"
                                />
                              );
                            }),
                        )}
                      </div>
                      )}
                    </div>

                    {/* Palette & Preview */}
                    <div className="md:col-span-5 flex flex-col gap-3">
                      <div className="p-3 bg-[#141413] rounded-[6px] flex items-center justify-between">
                        <div className="text-[11px] font-mono text-[#A8A8A2]">Превью 4x</div>
                        <img
                          src={renderSpriteDataUrl(
                            selectedSprite,
                            spriteFrameIdx % selectedSprite.frames.length,
                            4,
                          )}
                          alt={selectedSprite.name}
                          className="w-12 h-12"
                          style={{ imageRendering: 'pixelated' }}
                        />
                      </div>

                      <div className="flex flex-col gap-2">
                        <div className="text-[12px] font-semibold">Палитра (кисть / ластик)</div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActivePaletteKey('.')}
                            className={`px-2.5 py-1 rounded-[4px] border text-[11px] font-mono cursor-pointer ${
                              activePaletteKey === '.'
                                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                                : 'bg-[var(--bg-recessed)] border-[var(--border-strong)]'
                            }`}
                          >
                            Ластик (.)
                          </button>
                          {Object.entries(selectedSprite.palette).map(([sym, hex]) => (
                            <div
                              key={sym}
                              className={`flex items-center gap-1 p-1 rounded-[4px] border ${
                                activePaletteKey === sym
                                  ? 'border-[#1E823A] bg-[var(--accent-soft)]'
                                  : 'border-[var(--border-strong)] bg-[var(--bg-recessed)]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setActivePaletteKey(sym)}
                                className="w-5 h-5 rounded-[3px] border border-[#141413]/30 cursor-pointer"
                                style={{ backgroundColor: hex }}
                                title={`Выбрать цвет ${sym}`}
                              />
                              <input
                                type="color"
                                value={hex}
                                onChange={(e) =>
                                  setWorld((p) => ({
                                    ...p,
                                    sprites: p.sprites.map((s) =>
                                      s.id === selectedSprite.id
                                        ? {
                                            ...s,
                                            palette: { ...s.palette, [sym]: e.target.value },
                                          }
                                        : s,
                                    ),
                                  }))
                                }
                                className="w-5 h-5 border-0 p-0 cursor-pointer"
                              />
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="color"
                            value={newColorHex}
                            onChange={(e) => setNewColorHex(e.target.value)}
                            className="w-8 h-8 border border-[var(--border-strong)] rounded-[4px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
                              const nextKey =
                                alphabet.split('').find((c) => !selectedSprite.palette[c]) ?? 'Z';
                              setWorld((p) => ({
                                ...p,
                                sprites: p.sprites.map((s) =>
                                  s.id === selectedSprite.id
                                    ? {
                                        ...s,
                                        palette: { ...s.palette, [nextKey]: newColorHex },
                                      }
                                    : s,
                                ),
                              }));
                              setActivePaletteKey(nextKey);
                            }}
                            className="px-2.5 py-1 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] text-[11px] cursor-pointer"
                          >
                            + Новый цвет
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              </div>
            </div>
          )}

          {/* TAB 3.5: CUSTOM UI / HUD EDITOR */}
          {tab === 'ui' && (
            <UiHudEditorTab world={world} onChangeWorld={setWorld} />
          )}

          {/* TAB 4: EVENT SHEET & VARIABLES */}
          {tab === 'events' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold">Переменные (HUD)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setWorld((p) => ({
                        ...p,
                        variables: [
                          ...p.variables,
                          { name: `var${p.variables.length + 1}`, initial: 0, hud: true },
                        ],
                      }))
                    }
                    className="px-2 py-0.5 bg-[#1E823A] text-[var(--text-inverse)] rounded-[4px] text-[11px] cursor-pointer"
                  >
                    + Переменная
                  </button>
                </div>
                <div className="flex flex-col gap-1.5">
                  {world.variables.map((v, idx) => (
                    <div
                      key={idx}
                      className="p-2 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] flex items-center gap-2 text-[12px]"
                    >
                      <input
                        value={v.name}
                        onChange={(e) =>
                          setWorld((p) => ({
                            ...p,
                            variables: p.variables.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item,
                            ),
                          }))
                        }
                        className="w-24 h-7 px-1.5 border border-[var(--border-strong)] rounded-[4px] font-mono text-[11px]"
                      />
                      <input
                        type="number"
                        value={v.initial}
                        onChange={(e) =>
                          setWorld((p) => ({
                            ...p,
                            variables: p.variables.map((item, i) =>
                              i === idx ? { ...item, initial: Number(e.target.value) || 0 } : item,
                            ),
                          }))
                        }
                        className="w-16 h-7 px-1.5 border border-[var(--border-strong)] rounded-[4px] font-mono text-[11px]"
                      />
                      <label className="text-[11px] flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={Boolean(v.hud)}
                          onChange={(e) =>
                            setWorld((p) => ({
                              ...p,
                              variables: p.variables.map((item, i) =>
                                i === idx ? { ...item, hud: e.target.checked } : item,
                              ),
                            }))
                          }
                        />
                        HUD
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-8 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        ['visual', 'Конструктор событий'],
                        ['script', 'Псевдоскрипт (Код)'],
                        ['blocks', 'Блоки (Blockly)'],
                      ] as const
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          if (m === 'script') {
                            setScriptText(eventsToPseudoScript(world.events));
                            setScriptErrors([]);
                          }
                          setLogicMode(m);
                        }}
                        className={`h-7 px-2.5 rounded-[4px] text-[12px] font-medium border cursor-pointer ${
                          logicMode === m
                            ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                            : 'bg-[var(--bg-recessed)] text-[var(--text-secondary)] border-[var(--border-strong)]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  {logicMode === 'visual' && (
                    <button
                      type="button"
                      onClick={addEvent}
                      className="h-7 px-3 bg-[#1E823A] text-[var(--text-inverse)] rounded-[4px] text-[12px] font-semibold cursor-pointer"
                    >
                      + Добавить событие
                    </button>
                  )}
                </div>

                {logicMode === 'script' && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--text-secondary)]">
                      <span>
                        Синтаксис: <code className="font-mono">when start|every 4s|collide a b|killed a|allKilled|var score &gt;= 200 [once]:</code>
                      </span>
                      <button
                        type="button"
                        onClick={applyPseudoScript}
                        className="h-7 px-3 bg-[#1E823A] hover:bg-[#166B2F] text-white rounded-[4px] text-[12px] font-semibold cursor-pointer"
                      >
                        Скомпилировать скрипт
                      </button>
                    </div>
                    <textarea
                      value={scriptText}
                      onChange={(e) => setScriptText(e.target.value)}
                      rows={15}
                      spellCheck={false}
                      className="w-full p-3 bg-[#141413] text-[#D7E6DA] border border-[#2C2C29] rounded-[6px] font-mono text-[12.5px] leading-relaxed focus:outline-none"
                    />
                    {scriptErrors.length > 0 && (
                      <div className="p-2.5 rounded-[6px] bg-[#FEE2E2] hover:bg-[#FECACA] border border-[#FCA5A5] text-[#B91C1C] text-[12px] space-y-1">
                        {scriptErrors.map((err, i) => (
                          <div key={i}>{err}</div>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {[
                        ['+ Волна каждые 5с', '\n\nwhen every 5s:\n  spawn drone at randomEdge x2'],
                        ['+ Босс на 300 очках', '\n\nwhen var score >= 300 once:\n  spawn boss at randomEdge x1\n  text "Появился Босс!"'],
                        ['+ Победа по боссу', '\n\nwhen killed boss:\n  sound win\n  win'],
                      ].map(([lbl, snip]) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => setScriptText((s) => s + snip)}
                          className="px-2 py-1 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] hover:border-[#1E823A] cursor-pointer"
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {logicMode === 'blocks' && (
                  <div className="space-y-2">
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      Визуальное программирование блоками Blockly: правила автоматически компилируются в события игры.
                    </p>
                    <BlocklyRulesEditor rules={blocklyRules} onChange={applyBlocklyRules} />
                  </div>
                )}

                {logicMode === 'visual' && (
                <div className="flex flex-col gap-3">
                  {world.events.map((ev, eIdx) => (
                    <div
                      key={ev.id}
                      className="bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[8px] p-3 flex flex-col gap-2 text-[12px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">#{eIdx + 1}</span>
                          <input
                            value={ev.comment ?? ''}
                            placeholder="Комментарий к правилу..."
                            onChange={(e) => updateEvent(ev.id, { comment: e.target.value })}
                            className="h-7 px-2 border border-[var(--border-subtle)] rounded-[4px] text-[12px] w-56"
                          />
                          <label className="flex items-center gap-1 text-[11px]">
                            <input
                              type="checkbox"
                              checked={Boolean(ev.once)}
                              onChange={(e) => updateEvent(ev.id, { once: e.target.checked })}
                            />
                            1 раз
                          </label>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setWorld((p) => ({
                              ...p,
                              events: p.events.filter((x) => x.id !== ev.id),
                            }))
                          }
                          className="text-[11px] text-[#DC2626] hover:underline cursor-pointer"
                        >
                          Удалить
                        </button>
                      </div>

                      {/* TRIGGER ROW */}
                      <div className="flex flex-wrap items-center gap-2 bg-[var(--bg-panel)] p-2 rounded-[6px] border border-[var(--border-subtle)]">
                        <span className="font-mono text-[10px] uppercase text-[#1E823A] font-bold">
                          КОГДА
                        </span>
                        <select
                          value={ev.trigger.kind}
                          onChange={(e) =>
                            updateEvent(ev.id, {
                              trigger: { ...ev.trigger, kind: e.target.value as ArcadeTriggerKind },
                            })
                          }
                          className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] text-[12px]"
                        >
                          {Object.entries(TRIGGER_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>

                        {(ev.trigger.kind === 'collide' || ev.trigger.kind === 'killed') && (
                          <select
                            value={ev.trigger.a ?? ''}
                            onChange={(e) =>
                              updateEvent(ev.id, {
                                trigger: { ...ev.trigger, a: e.target.value || undefined },
                              })
                            }
                            className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] text-[12px]"
                          >
                            <option value="">Любой объект A</option>
                            {world.types.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {ev.trigger.kind === 'collide' && (
                          <select
                            value={ev.trigger.b ?? ''}
                            onChange={(e) =>
                              updateEvent(ev.id, {
                                trigger: { ...ev.trigger, b: e.target.value || undefined },
                              })
                            }
                            className="h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] text-[12px]"
                          >
                            <option value="">Любой объект B</option>
                            {world.types.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {(ev.trigger.kind === 'every' || ev.trigger.kind === 'after') && (
                          <input
                            type="number"
                            step="0.5"
                            value={ev.trigger.n ?? 2}
                            onChange={(e) =>
                              updateEvent(ev.id, {
                                trigger: { ...ev.trigger, n: Number(e.target.value) || 1 },
                              })
                            }
                            className="w-20 h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                          />
                        )}

                        {ev.trigger.kind === 'varCompare' && (
                          <>
                            <input
                              value={ev.trigger.varName ?? 'score'}
                              onChange={(e) =>
                                updateEvent(ev.id, {
                                  trigger: { ...ev.trigger, varName: e.target.value },
                                })
                              }
                              className="w-24 h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                            />
                            <select
                              value={ev.trigger.op ?? '>='}
                              onChange={(e) =>
                                updateEvent(ev.id, {
                                  trigger: { ...ev.trigger, op: e.target.value as ArcadeOp },
                                })
                              }
                              className="h-7 px-1.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                            >
                              {['>=', '>', '==', '<=', '<', '!='].map((op) => (
                                <option key={op} value={op}>
                                  {op}
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              value={ev.trigger.value ?? 100}
                              onChange={(e) =>
                                updateEvent(ev.id, {
                                  trigger: { ...ev.trigger, value: Number(e.target.value) || 0 },
                                })
                              }
                              className="w-20 h-7 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[4px] font-mono"
                            />
                          </>
                        )}
                      </div>

                      {/* ACTIONS LIST */}
                      <div className="flex flex-col gap-1.5 pl-3 border-l-2 border-[#1E823A]">
                        {ev.actions.map((act, aIdx) => (
                          <div key={aIdx} className="flex flex-wrap items-center gap-2">
                            <select
                              value={act.kind}
                              onChange={(e) => {
                                const nextActs = ev.actions.map((a, i) =>
                                  i === aIdx ? { kind: e.target.value as ArcadeActionKind } : a,
                                );
                                updateEvent(ev.id, { actions: nextActs });
                              }}
                              className="h-7 px-2 bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[4px] text-[12px]"
                            >
                              {Object.entries(ACTION_LABELS).map(([k, lbl]) => (
                                <option key={k} value={k}>
                                  {lbl}
                                </option>
                              ))}
                            </select>

                            {(act.kind === 'addVar' || act.kind === 'setVar') && (
                              <>
                                <input
                                  value={act.varName ?? 'score'}
                                  onChange={(e) => {
                                    const nextActs = ev.actions.map((a, i) =>
                                      i === aIdx ? { ...a, varName: e.target.value } : a,
                                    );
                                    updateEvent(ev.id, { actions: nextActs });
                                  }}
                                  className="w-24 h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                                />
                                <input
                                  type="number"
                                  value={act.value ?? 10}
                                  onChange={(e) => {
                                    const nextActs = ev.actions.map((a, i) =>
                                      i === aIdx
                                        ? { ...a, value: Number(e.target.value) || 0 }
                                        : a,
                                    );
                                    updateEvent(ev.id, { actions: nextActs });
                                  }}
                                  className="w-20 h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                                />
                              </>
                            )}

                            {(act.kind === 'spawn' || act.kind === 'destroyType' || act.kind === 'setWeapon') && (
                              <select
                                value={act.type ?? ''}
                                onChange={(e) => {
                                  const nextActs: ArcadeAction[] = ev.actions.map((a, i) =>
                                    i === aIdx ? { ...a, type: e.target.value } : a,
                                  );
                                  updateEvent(ev.id, { actions: nextActs });
                                }}
                                className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px]"
                              >
                                <option value="">Выберите тип...</option>
                                {world.types.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name}
                                  </option>
                                ))}
                              </select>
                            )}

                            {act.kind === 'spawn' && (
                              <>
                                <select
                                  value={act.at ?? 'randomLevel'}
                                  onChange={(e) => {
                                    const nextActs: ArcadeAction[] = ev.actions.map((a, i) =>
                                      i === aIdx
                                        ? { ...a, at: e.target.value as ArcadeAction['at'] }
                                        : a,
                                    );
                                    updateEvent(ev.id, { actions: nextActs });
                                  }}
                                  className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px]"
                                >
                                  <option value="randomLevel">Случайно на уровне</option>
                                  <option value="randomEdge">С края экрана</option>
                                  <option value="randomTop">Сверху</option>
                                  <option value="player">У игрока</option>
                                  <option value="a">В точке A</option>
                                  <option value="b">В точке B</option>
                                </select>
                                <input
                                  type="number"
                                  min={1}
                                  max={12}
                                  value={act.count ?? 1}
                                  title="Количество"
                                  onChange={(e) => {
                                    const nextActs = ev.actions.map((a, i) =>
                                      i === aIdx
                                        ? { ...a, count: Math.max(1, Number(e.target.value) || 1) }
                                        : a,
                                    );
                                    updateEvent(ev.id, { actions: nextActs });
                                  }}
                                  className="w-16 h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                                />
                              </>
                            )}

                            {(act.kind === 'damagePlayer' ||
                              act.kind === 'healPlayer' ||
                              act.kind === 'speedBoost' ||
                              act.kind === 'shake' ||
                              act.kind === 'gotoLevel') && (
                              <input
                                type="number"
                                value={act.value ?? (act.kind === 'gotoLevel' ? 0 : 20)}
                                onChange={(e) => {
                                  const nextActs = ev.actions.map((a, i) =>
                                    i === aIdx
                                      ? { ...a, value: Number(e.target.value) || 0 }
                                      : a,
                                  );
                                  updateEvent(ev.id, { actions: nextActs });
                                }}
                                className="w-20 h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                              />
                            )}

                            {act.kind === 'sound' && (
                              <select
                                value={act.sound ?? 'pickup'}
                                onChange={(e) => {
                                  const nextActs: ArcadeAction[] = ev.actions.map((a, i) =>
                                    i === aIdx
                                      ? { ...a, sound: e.target.value as ArcadeAction['sound'] }
                                      : a,
                                  );
                                  updateEvent(ev.id, { actions: nextActs });
                                }}
                                className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px]"
                              >
                                <option value="pickup">Подбор</option>
                                <option value="hit">Удар</option>
                                <option value="shoot">Выстрел</option>
                                <option value="explode">Взрыв</option>
                                <option value="jump">Прыжок</option>
                                <option value="win">Победа</option>
                                <option value="lose">Поражение</option>
                                <option value="click">Клик</option>
                              </select>
                            )}

                            {act.kind === 'text' && (
                              <input
                                value={act.text ?? ''}
                                placeholder="Текст уведомления"
                                onChange={(e) => {
                                  const nextActs = ev.actions.map((a, i) =>
                                    i === aIdx ? { ...a, text: e.target.value } : a,
                                  );
                                  updateEvent(ev.id, { actions: nextActs });
                                }}
                                className="flex-1 min-w-[180px] h-7 px-2 border border-[var(--border-strong)] rounded-[4px]"
                              />
                            )}

                            {(act.kind === 'showUi' ||
                              act.kind === 'hideUi' ||
                              act.kind === 'setUiText') && (
                              <>
                                <select
                                  value={act.target ?? ''}
                                  onChange={(e) => {
                                    const nextActs = ev.actions.map((a, i) =>
                                      i === aIdx ? { ...a, target: e.target.value } : a,
                                    );
                                    updateEvent(ev.id, { actions: nextActs });
                                  }}
                                  className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px]"
                                >
                                  <option value="">Виджет UI...</option>
                                  <option value="*">Все виджеты (*)</option>
                                  {(world.ui ?? []).map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {u.id} ({u.text.slice(0, 18)})
                                    </option>
                                  ))}
                                </select>
                                {(act.kind === 'showUi' || act.kind === 'setUiText') && (
                                  <input
                                    value={act.text ?? ''}
                                    placeholder="Новый текст UI (опц.)"
                                    onChange={(e) => {
                                      const nextActs = ev.actions.map((a, i) =>
                                        i === aIdx ? { ...a, text: e.target.value } : a,
                                      );
                                      updateEvent(ev.id, { actions: nextActs });
                                    }}
                                    className="flex-1 min-w-[140px] h-7 px-2 border border-[var(--border-strong)] rounded-[4px]"
                                  />
                                )}
                              </>
                            )}

                            {act.kind === 'achievement' && (
                              <>
                                <select
                                  value={act.achievementId ?? ''}
                                  onChange={(e) => {
                                    const picked = achievements.find((x) => x.id === e.target.value);
                                    const nextActs = ev.actions.map((a, i) =>
                                      i === aIdx
                                        ? {
                                            ...a,
                                            achievementId: e.target.value,
                                            text: picked?.title ?? a.text,
                                          }
                                        : a,
                                    );
                                    updateEvent(ev.id, { actions: nextActs });
                                  }}
                                  className="h-7 px-2 border border-[var(--border-strong)] rounded-[4px]"
                                >
                                  <option value="">Выберите достижение...</option>
                                  {achievements.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.title} (+{a.rewardCoins ?? 15} 🪙)
                                    </option>
                                  ))}
                                </select>
                                <input
                                  value={act.text ?? ''}
                                  placeholder="Или название вручную"
                                  onChange={(e) => {
                                    const nextActs = ev.actions.map((a, i) =>
                                      i === aIdx ? { ...a, text: e.target.value } : a,
                                    );
                                    updateEvent(ev.id, { actions: nextActs });
                                  }}
                                  className="flex-1 min-w-[140px] h-7 px-2 border border-[var(--border-strong)] rounded-[4px]"
                                />
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                const nextActs = ev.actions.filter((_, i) => i !== aIdx);
                                updateEvent(ev.id, { actions: nextActs });
                              }}
                              className="text-[11px] text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              updateEvent(ev.id, {
                                actions: [...ev.actions, { kind: 'text', text: 'Событие сработало!' }],
                              })
                            }
                            className="text-[11px] text-[#1E823A] font-medium hover:underline cursor-pointer"
                          >
                            + Добавить действие
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: CONTROLS & MECHANICS */}
          {tab === 'controls' && (() => {
            const c: ArcadeControls = world.controls ?? {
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
              meleeDamage: 26,
              showTouch: true,
            };
            const updateControls = (patch: Partial<ArcadeControls>) =>
              setWorld((p) => ({
                ...p,
                controls: { ...c, ...patch },
              }));

            return (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 space-y-3">
                  <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                    Назначение клавиш управления
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
                    {(
                      [
                        ['left', 'Влево'],
                        ['right', 'Вправо'],
                        ['up', 'Вверх'],
                        ['down', 'Вниз'],
                        ['jump', 'Прыжок'],
                        ['dash', 'Рывок (Dash)'],
                        ['melee', 'Ближний удар'],
                        ['shoot', 'Выстрел'],
                      ] as const
                    ).map(([field, lbl]) => (
                      <label key={field} className="flex flex-col gap-1 text-[11px] text-[var(--text-secondary)]">
                        {lbl}
                        <input
                          value={c[field]}
                          onChange={(e) =>
                            updateControls({
                              [field]: e.target.value.toLowerCase().trim() || 'space',
                            })
                          }
                          placeholder="напр. a, space, shift"
                          className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono text-[12px] text-[var(--text-primary)]"
                        />
                      </label>
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Стрелки и WASD также поддерживаются как запасные клавиши движения.
                  </p>
                </div>

                <div className="lg:col-span-6 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 space-y-3 text-[12.5px]">
                  <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                    Боевые и физические возможности игрока
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="p-2.5 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.doubleJump !== false}
                        onChange={(e) => updateControls({ doubleJump: e.target.checked })}
                      />
                      Двойной прыжок в воздухе
                    </label>
                    <label className="p-2.5 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.allowDash !== false}
                        onChange={(e) => updateControls({ allowDash: e.target.checked })}
                      />
                      Рывок с неуязвимостью (Dash)
                    </label>
                    <label className="p-2.5 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.mouseAim !== false}
                        onChange={(e) => updateControls({ mouseAim: e.target.checked })}
                      />
                      Стрельба и прицел по клику мыши
                    </label>
                    <label className="p-2.5 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(c.autoFire)}
                        onChange={(e) => updateControls({ autoFire: e.target.checked })}
                      />
                      Автоматическая стрельба
                    </label>
                    <label className="p-2.5 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.showTouch !== false}
                        onChange={(e) => updateControls({ showTouch: e.target.checked })}
                      />
                      Экранные кнопки снизу
                    </label>
                    <label className="p-2 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] flex items-center justify-between gap-2">
                      <span>Урон ближнего удара</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={c.meleeDamage ?? 26}
                        onChange={(e) =>
                          updateControls({
                            meleeDamage: Math.max(1, Number(e.target.value) || 26),
                          })
                        }
                        className="w-16 h-7 px-2 border border-[var(--border-strong)] rounded-[4px] font-mono"
                      />
                    </label>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 6: PER-PLACE SITUATIONAL ACHIEVEMENTS */}
          {tab === 'achievements' && (
            <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Ситуативные достижения плейса
                  </h3>
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    Создайте свои достижения под события этого мира и привяжите их во вкладке «Логика» (действие «Выдать достижение»).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAchievements((prev) => [
                      ...prev,
                      {
                        id: `ach_${Date.now().toString(36).slice(-5)}`,
                        title: `Новое достижение ${prev.length + 1}`,
                        description: 'Условие получения в этой игре',
                        trigger: 'Событие на уровне',
                        rewardCoins: 15,
                      },
                    ])
                  }
                  className="btn-primary h-8 px-3 text-[12px] font-semibold cursor-pointer"
                >
                  + Добавить достижение
                </button>
              </div>

              <div className="space-y-2.5">
                {achievements.map((ach, idx) => (
                  <div
                    key={ach.id}
                    className="p-3 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-[12px]"
                  >
                    <input
                      value={ach.title}
                      onChange={(e) =>
                        setAchievements((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, title: e.target.value } : a))
                        )
                      }
                      placeholder="Название достижения"
                      className="md:col-span-3 h-8 px-2.5 bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[5px] font-semibold"
                    />
                    <input
                      value={ach.description}
                      onChange={(e) =>
                        setAchievements((prev) =>
                          prev.map((a, i) =>
                            i === idx ? { ...a, description: e.target.value } : a
                          )
                        )
                      }
                      placeholder="Описание ситуации"
                      className="md:col-span-5 h-8 px-2.5 bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[5px]"
                    />
                    <input
                      value={ach.trigger ?? ''}
                      onChange={(e) =>
                        setAchievements((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, trigger: e.target.value } : a))
                        )
                      }
                      placeholder="Триггер"
                      className="md:col-span-2 h-8 px-2.5 bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[5px]"
                    />
                    <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={ach.rewardCoins ?? 15}
                        onChange={(e) =>
                          setAchievements((prev) =>
                            prev.map((a, i) =>
                              i === idx
                                ? { ...a, rewardCoins: Math.max(0, Math.min(200, Number(e.target.value) || 0)) }
                                : a
                            )
                          )
                        }
                        title="Награда в монетах"
                        className="w-16 h-8 px-2 bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[5px] font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => setAchievements((prev) => prev.filter((_, i) => i !== idx))}
                        className="h-8 px-2 text-[#DC2626] hover:bg-[#FEE2E2]/40 rounded-[5px] cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
      </>
    </div>
  );
}
