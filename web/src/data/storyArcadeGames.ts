import type {
  ArcadeEntityType,
  ArcadeEvent,
  ArcadeInstance,
  ArcadeUiWidget,
  CatalogGame,
} from '../types/game';
import { cloneSpritePreset } from './arcadeSprites';

function spList(ids: string[]) {
  return ids.map((id) => cloneSpritePreset(id));
}

function instGrid(
  prefix: string,
  type: string,
  x0: number,
  y0: number,
  w: number,
  h: number,
): ArcadeInstance {
  return { id: `${prefix}`, type, x: x0, y: y0, w, h };
}

function storyUi(
  questTitle: string,
  introDialog: string,
  healLabel = 'Аптечка (+35 HP)',
  healAmount = 35,
  accent = '#1E823A',
): ArcadeUiWidget[] {
  return [
    {
      id: 'ui_bar_hp',
      kind: 'bar',
      x: 14,
      y: 12,
      w: 168,
      h: 22,
      text: 'HP {hp}/{maxHp}',
      varName: 'hp',
      maxValue: 120,
      color: accent,
      bg: 'rgba(20,20,19,0.88)',
      visible: true,
    },
    {
      id: 'ui_badge_quest',
      kind: 'badge',
      x: 192,
      y: 12,
      h: 22,
      text: `${questTitle} · Ур.{level}/{totalLevels} · Очки: {score}`,
      color: accent,
      bg: 'rgba(20,20,19,0.88)',
      visible: true,
    },
    {
      id: 'ui_dialog',
      kind: 'dialog',
      x: 140,
      y: 296,
      w: 440,
      h: 64,
      text: introDialog,
      color: accent,
      bg: 'rgba(18,20,24,0.92)',
      visible: true,
    },
    {
      id: 'ui_btn_heal',
      kind: 'button',
      x: 564,
      y: 374,
      w: 142,
      h: 32,
      text: healLabel,
      color: accent,
      actionKind: 'healPlayer',
      actionValue: healAmount,
      visible: true,
    },
    {
      id: 'ui_btn_next',
      kind: 'button',
      x: 14,
      y: 374,
      w: 120,
      h: 32,
      text: 'Закрыть диалог',
      color: '#334155',
      actionKind: 'triggerKey',
      actionText: 'hidedlg',
      visible: true,
    },
  ];
}

function storyDialogEvents(dialogs: string[]): ArcadeEvent[] {
  const res: ArcadeEvent[] = dialogs.map((msg, idx) => ({
    id: `ev-dlg-${idx}`,
    trigger: { kind: 'start' },
    levels: [idx],
    once: true,
    actions: [{ kind: 'setUiText', target: 'ui_dialog', text: msg }],
  }));
  res.push({
    id: 'ev-dlg-autohide',
    trigger: { kind: 'after', n: 6.5 },
    actions: [{ kind: 'hideUi', target: 'ui_dialog' }],
  });
  res.push({
    id: 'ev-dlg-closebtn',
    trigger: { kind: 'key', key: 'hidedlg' },
    actions: [{ kind: 'hideUi', target: 'ui_dialog' }],
  });
  return res;
}

const commonWallTypes = (wallSprite: string, crateSprite: string): ArcadeEntityType[] => [
  { id: 'wall', name: 'Стена', kind: 'solid', sprite: wallSprite, w: 36, h: 36, tile: true },
  { id: 'crate', name: 'Укрытие', kind: 'solid', sprite: crateSprite, w: 36, h: 36, tile: true },
];

function buildFireTempleLevels() {
  const names = [
    'Зал 1: Порог Огня и Льда',
    'Зал 2: Мосты над лавой',
    'Зал 3: Пилы катакомб',
    'Зал 4: Ледяная расщелина',
    'Зал 5: Врата Стража (Босс)',
    'Зал 6: Шахты багровых пил',
    'Зал 7: Башня синих кристаллов',
    'Зал 8: Висячий каньон',
    'Зал 9: Склеп близнецов',
    'Зал 10: Трон Хранителя (Финал)',
  ];
  return names.map((name, idx) => {
    const isBoss = idx === 4 || idx === 9;
    const isFrost = idx % 2 === 1;
    const width = isBoss ? 1040 : 1260;
    const instances: ArcadeInstance[] = [{ id: `fp-${idx}`, type: 'player', x: 52, y: 365 }];

    if (isBoss) {
      instances.push(
        instGrid(`f${idx}-fl`, 'stone', 0, 420, width, 60),
        instGrid(`f${idx}-b1`, 'bridge', 170, 305, 175, 24),
        instGrid(`f${idx}-b2`, 'bridge', 460, 225, 160, 24),
        instGrid(`f${idx}-b3`, 'bridge', 720, 305, 175, 24),
        { id: `f${idx}-t1`, type: 'torch', x: 130, y: 384 },
        { id: `f${idx}-t2`, type: 'torch', x: 880, y: 384 },
        { id: `f${idx}-sw`, type: 'saw', x: 520, y: 388 },
        { id: `f${idx}-hr1`, type: 'heart', x: 245, y: 270 },
        { id: `f${idx}-hr2`, type: 'heart', x: 790, y: 270 },
        { id: `f${idx}-boss`, type: 'boss', x: 740, y: 356 },
        { id: `f${idx}-po`, type: 'portal', x: width - 82, y: 364 },
      );
    } else {
      // Сложный паркур с ямами лавы, высокими мостами, пилами и ключом от двери
      const shift = (idx % 3) * 28;
      instances.push(
        instGrid(`f${idx}-s1`, 'stone', 0, 428, 250, 52),
        instGrid(`f${idx}-lv1`, 'lava', 250, 446, 260, 34),
        instGrid(`f${idx}-s2`, 'stone', 510, 428, 170, 52),
        instGrid(`f${idx}-lv2`, 'lava', 680, 446, 280, 34),
        instGrid(`f${idx}-s3`, 'stone', 960, 428, 300, 52),
        instGrid(`f${idx}-b1`, 'bridge', 235, 340 - shift, 125, 24),
        instGrid(`f${idx}-b2`, 'bridge', 405, 255 - (shift % 40), 130, 24),
        instGrid(`f${idx}-b3`, 'bridge', 590, 185, 145, 24),
        instGrid(`f${idx}-b4`, 'bridge', 790, 270, 140, 24),
        instGrid(`f${idx}-b5`, 'bridge', 890, 155, 130, 24),
        instGrid(`f${idx}-st1`, 'stone', 1055, 0, 36, 360),
        { id: `f${idx}-dr`, type: 'door', x: 1055, y: 360, w: 36, h: 68, props: { locked: true } },
        { id: `f${idx}-sw1`, type: 'saw', x: 455, y: 223 - (shift % 40) },
        { id: `f${idx}-sw2`, type: 'saw', x: 840, y: 238 },
        { id: `f${idx}-fg`, type: 'flag', x: 645, y: 147 },
        { id: `f${idx}-be`, type: 'bee', x: 520, y: 120 },
        { id: `f${idx}-gh`, type: 'ghost', x: 840, y: 115 },
        { id: `f${idx}-sl`, type: 'slime', x: 560, y: 400 },
        { id: `f${idx}-gr`, type: 'gem_red', x: 290, y: 300 - shift },
        { id: `f${idx}-gb`, type: 'gem_blue', x: 660, y: 150 },
        { id: `f${idx}-ky`, type: 'key', x: 945, y: 118 },
        { id: `f${idx}-hr`, type: 'heart', x: 590, y: 392 },
        { id: `f${idx}-po`, type: 'portal', x: 1170, y: 372 },
      );
      if (idx >= 3) {
        instances.push({ id: `f${idx}-sw3`, type: 'saw', x: 590, y: 396 });
      }
      if (idx >= 6) {
        instances.push({ id: `f${idx}-gh2`, type: 'ghost', x: 700, y: 310 });
      }
    }
    return {
      id: `ft-${idx + 1}`,
      name,
      width,
      height: 480,
      bg: isFrost ? '#182433' : '#291B16',
      bgStyle: 'cave' as const,
      instances,
    };
  });
}

function buildCyberBrawlerLevels() {
  const districts = [
    'Район 1: Портовые доки',
    'Район 2: Станция монорельса',
    'Район 3: Торговая аллея',
    'Район 4: Переулок неона',
    'Район 5: Блокпост Капо (Босс)',
    'Район 6: Автомастерская',
    'Район 7: Парк небоскрёбов',
    'Район 8: Крыши Сити-центра',
    'Район 9: Эстакада Сбера',
    'Район 10: Площадь Банды (Босс)',
    'Район 11: Склад контейнеров',
    'Район 12: Подземный переход',
    'Район 13: Завод киборгов',
    'Район 14: Проспект огней',
    'Район 15: Цитадель Стрелков (Босс)',
    'Район 16: Восточный квартал',
    'Район 17: Диспетчерская вышка',
    'Район 18: Заброшенный вокзал',
    'Район 19: Кордон элиты',
    'Район 20: Башня Синдиката (Финал)',
  ];
  return districts.map((name, idx) => {
    const isBoss = (idx + 1) % 5 === 0;
    const width = isBoss ? 1040 : 1180;
    const instances: ArcadeInstance[] = [
      { id: `bp-${idx}`, type: 'player', x: 68, y: 278 },
      { id: `b${idx}-cr1`, type: 'crate', x: 310 + (idx % 3) * 40, y: 215, w: 36, h: 36 },
      { id: `b${idx}-am1`, type: 'ammo_box', x: 260, y: 310 },
      { id: `b${idx}-dn1`, type: 'donut', x: 560, y: 245 },
      { id: `b${idx}-po`, type: 'portal', x: width - 85, y: 272 },
    ];
    if (isBoss) {
      instances.push(
        { id: `b${idx}-boss`, type: 'boss', x: 720, y: 265 },
        { id: `b${idx}-am2`, type: 'ammo_box', x: 500, y: 340 },
        { id: `b${idx}-dr1`, type: 'cyber_drone', x: 640, y: 210 },
      );
      if (idx >= 9) instances.push({ id: `b${idx}-rb1`, type: 'robot', x: 820, y: 335 });
    } else {
      instances.push(
        { id: `b${idx}-pk1`, type: 'punk', x: 360, y: 295 },
        { id: `b${idx}-pk2`, type: 'punk', x: 590, y: 230 },
      );
      if (idx >= 1) instances.push({ id: `b${idx}-rb1`, type: 'robot', x: 740, y: 325 });
      if (idx >= 2) instances.push({ id: `b${idx}-dr1`, type: 'cyber_drone', x: 680, y: 210 });
      if (idx >= 4) instances.push({ id: `b${idx}-nj1`, type: 'ninja', x: 470, y: 345 });
      if (idx >= 6) instances.push({ id: `b${idx}-br1`, type: 'bruiser', x: 860, y: 265 });
      if (idx >= 11) {
        instances.push(
          { id: `b${idx}-rb2`, type: 'robot', x: 920, y: 330 },
          { id: `b${idx}-am2`, type: 'ammo_box', x: 760, y: 225 },
        );
      }
      if (idx >= 15) {
        instances.push({ id: `b${idx}-dr2`, type: 'cyber_drone', x: 880, y: 210 });
      }
    }
    return {
      id: `br-${idx + 1}`,
      name,
      width,
      height: 430,
      bg: '#131A2B',
      bgStyle: 'city' as const,
      floorTop: 185,
      instances,
    };
  });
}

function buildDroneBunkerLevels() {
  return Array.from({ length: 15 }, (_, idx) => {
    const floor = idx + 1;
    const isBoss = floor === 5 || floor === 10 || floor === 15;
    const width = isBoss ? 1040 : 1200;
    const instances: ArcadeInstance[] = [
      { id: `dp-${idx}`, type: 'player', x: 56, y: 370 },
      instGrid(`d${idx}-fl`, 'floor', 0, 420, width, 60),
      { id: `d${idx}-bn1`, type: 'bounce', x: 225, y: 388, w: 64, h: 32 },
      instGrid(`d${idx}-p1`, 'floor', 355, 270, 210, 26),
      { id: `d${idx}-fg`, type: 'flag', x: 420, y: 232 },
      { id: `d${idx}-po`, type: 'portal', x: width - 90, y: 372 },
    ];
    if (isBoss) {
      instances.push(
        { id: `d${idx}-villain`, type: 'boss', x: 700, y: 356 },
        { id: `d${idx}-uav1`, type: 'drone_uav', x: 560, y: 150 },
        { id: `d${idx}-m1`, type: 'medkit', x: 440, y: 235 },
        { id: `d${idx}-wup`, type: 'wup', x: 240, y: 345 },
      );
      if (floor === 15) {
        instances.push({ id: `d${idx}-uav2`, type: 'drone_uav', x: 790, y: 165 });
      }
    } else {
      instances.push(
        { id: `d${idx}-bn2`, type: 'bounce', x: 640, y: 388, w: 64, h: 32 },
        instGrid(`d${idx}-p2`, 'floor', 745, 195, 200, 26),
        { id: `d${idx}-w`, type: 'floor', x: 960, y: 0, w: 36, h: 352 },
        { id: `d${idx}-dr`, type: 'door', x: 960, y: 352, w: 36, h: 68, props: { locked: true } },
        { id: `d${idx}-ky`, type: 'key', x: 845, y: 158 },
        { id: `d${idx}-sw1`, type: 'saw', x: 470, y: 388 },
        { id: `d${idx}-sc1`, type: 'drone', x: 495, y: 165 },
        { id: `d${idx}-uav`, type: 'drone_uav', x: 800, y: 130 },
        { id: `d${idx}-gd`, type: 'guard', x: 760, y: 380 },
        { id: `d${idx}-m1`, type: 'medkit', x: 520, y: 235 },
      );
      if (idx % 3 === 1) instances.push({ id: `d${idx}-wup`, type: 'wup', x: 400, y: 235 });
      if (idx >= 5) instances.push({ id: `d${idx}-sw2`, type: 'saw', x: 850, y: 388 });
      if (idx >= 8) instances.push({ id: `d${idx}-uav2`, type: 'drone_uav', x: 615, y: 115 });
    }
    const label = isBoss
      ? `Этаж ${floor}: Главный Злодей Вектор`
      : floor % 2 === 0
        ? `Этаж ${floor}: Ангар БПЛА`
        : `Этаж ${floor}: Режимный сектор`;
    return {
      id: `db-${floor}`,
      name: label,
      width,
      height: 480,
      bg: isBoss ? '#221626' : floor % 2 ? '#151D24' : '#18242C',
      bgStyle: (isBoss ? 'cave' : 'grid') as 'cave' | 'grid',
      instances,
    };
  });
}

function buildKnightKingdomLevels() {
  return Array.from({ length: 18 }, (_, idx) => {
    const ch = idx + 1;
    const isBoss = ch === 6 || ch === 12 || ch === 18;
    const isNight = ch >= 7 && ch <= 12;
    const isCastle = ch >= 13;
    const width = isBoss ? 1020 : 1160;
    const instances: ArcadeInstance[] = [
      { id: `kp-${ch}`, type: 'player', x: 58, y: 360 },
      instGrid(`k${ch}-fl`, 'dirt', 0, 410, width, 50),
      instGrid(`k${ch}-g1`, 'grass', 210, 315, 175, 30),
      instGrid(`k${ch}-g2`, 'grass', 515, 240, 195, 30),
      { id: `k${ch}-tr`, type: 'tree', x: 140, y: 358 },
      { id: `k${ch}-bs`, type: 'bush', x: 765, y: 384 },
      { id: `k${ch}-fl2`, type: 'flag', x: 540, y: 202 },
      { id: `k${ch}-po`, type: 'portal', x: width - 90, y: 354 },
    ];
    if (isBoss) {
      instances.push(
        { id: `k${ch}-boss`, type: 'boss', x: 690, y: 354 },
        { id: `k${ch}-ap`, type: 'apple', x: 280, y: 278 },
        { id: `k${ch}-sw`, type: 'sword', x: 590, y: 202 },
      );
    } else {
      instances.push(
        { id: `k${ch}-fg1`, type: 'frog', x: 310, y: 285 },
        { id: `k${ch}-sl1`, type: 'slime', x: 615, y: 212 },
        { id: `k${ch}-gm1`, type: 'gem', x: 270, y: 278 },
        { id: `k${ch}-gm2`, type: 'gem', x: 845, y: 370 },
        { id: `k${ch}-ap1`, type: 'apple', x: 600, y: 376 },
      );
      if (ch % 3 === 1) instances.push({ id: `k${ch}-sw`, type: 'sword', x: 585, y: 202 });
      if (ch >= 3) instances.push({ id: `k${ch}-fg2`, type: 'frog', x: 830, y: 378 });
      if (ch >= 8) instances.push({ id: `k${ch}-wasp`, type: 'wasp', x: 460, y: 150 });
      if (ch >= 11) instances.push({ id: `k${ch}-sl2`, type: 'slime', x: 720, y: 378 });
    }
    const chapterName = isBoss
      ? `Глава ${ch}: Цитадель Владыки (Босс)`
      : isCastle
        ? `Глава ${ch}: Стены Замка`
        : isNight
          ? `Глава ${ch}: Сумеречный лес`
          : `Глава ${ch}: Изумрудная долина`;
    return {
      id: `kr-${ch}`,
      name: chapterName,
      width,
      height: 460,
      bg: isCastle ? '#261D26' : isNight ? '#1B2130' : '#1A2C24',
      bgStyle: (isCastle ? 'cave' : isNight ? 'night' : 'sky') as 'cave' | 'night' | 'sky',
      instances,
    };
  });
}

export const STORY_ARCADE_GAMES: CatalogGame[] = [
  // =========================================================================
  // 1. ЦИТАДЕЛЬ СТРЕЛКА: ПРОТОКОЛ СБЕР-7 (4 больших уровня)
  // =========================================================================
  {
    id: 'citadel-shooter',
    title: 'Цитадель Стрелка',
    shortHook: '4-главная тактическая операция: прорыв шлюзов, зачистка реактора и бой с танком-боссом',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'arcade',
    categories: ['all', 'arcade', 'recommended', 'top', 'new'],
    theme: 'robots',
    plays: 1450,
    featured: true,
    authorNick: 'sber_lab',
    version: '3.0',
    rating: 97,
    likes: 412,
    badge: 'Выбор редакции',
    coverTone: '#1B2430',
    coverInk: '#4ADE80',
    coverMotif: 'gate',
    durationSec: 360,
    manifest: {
      schema: 1,
      template: 'arcade',
      title: 'Цитадель Стрелка',
      theme: 'robots',
      hero: { skin: 'sber-bot', name: 'Герой-7' },
      limits: { maxNodes: 256, maxPlaySeconds: 360 },
      rules: [],
      arcade: {
        mode: 'topdown',
        gravity: 0,
        jump: 0,
        playerSpeed: 240,
        showTopHud: true,
        controls: {
          left: 'a', right: 'd', up: 'w', down: 's', jump: 'space',
          melee: 'j', shoot: 'k', dash: 'shift',
          doubleJump: false, allowDash: true, mouseAim: true, autoFire: false, meleeDamage: 32, showTouch: true,
        },
        sprites: spList([
          'hd-hero-topsoldier', 'hd-tile-brick-grey', 'hd-decor-crate-metal', 'hd-obj-barricade',
          'hd-enemy-robot-red', 'hd-obj-cannon', 'hd-enemy-tank-red', 'hd-item-coin-gold',
          'hd-item-pill-red', 'hd-item-key-yellow', 'hd-item-bolt', 'hd-obj-door-closed',
          'hd-obj-door-open', 'hd-obj-flag-green', 'hd-bullet-laser-green', 'hd-bullet-laser-red',
        ]),
        types: [
          { id: 'player', name: 'Оператор', kind: 'player', sprite: 'hd-hero-topsoldier', w: 34, h: 34, hp: 140, weapon: 'laser' },
          ...commonWallTypes('hd-tile-brick-grey', 'hd-decor-crate-metal'),
          { id: 'barricade', name: 'Баррикада', kind: 'solid', sprite: 'hd-obj-barricade', w: 36, h: 32, tile: true },
          { id: 'robot', name: 'Охранный робот', kind: 'enemy', sprite: 'hd-enemy-robot-red', w: 36, h: 40, hp: 80, damage: 16, speed: 90, ai: 'shooter', range: 480, fireRate: 1.5, bullet: 'ebullet', bulletSpeed: 240, score: 85, drop: 'coin' },
          { id: 'turret', name: 'Пушка периметра', kind: 'enemy', sprite: 'hd-obj-cannon', w: 38, h: 30, hp: 110, damage: 20, speed: 0, ai: 'turret', range: 520, fireRate: 1.35, bullet: 'ebullet', bulletSpeed: 270, score: 110, drop: 'medkit' },
          { id: 'boss', name: 'Танк Титан-М9', kind: 'enemy', sprite: 'hd-enemy-tank-red', w: 58, h: 58, hp: 420, damage: 26, speed: 70, ai: 'boss', range: 620, fireRate: 1.15, bullet: 'ebullet', bulletSpeed: 280, score: 600, drop: 'key' },
          { id: 'coin', name: 'Кредит', kind: 'pickup', sprite: 'hd-item-coin-gold', w: 24, h: 24, score: 30 },
          { id: 'medkit', name: 'Стимулятор HP', kind: 'pickup', sprite: 'hd-item-pill-red', w: 26, h: 20, heal: 40 },
          { id: 'key', name: 'Ключ-доступ', kind: 'pickup', sprite: 'hd-item-key-yellow', w: 28, h: 28, givesVar: 'keys', score: 40 },
          { id: 'weapon_up', name: 'Тройной бластер', kind: 'pickup', sprite: 'hd-item-bolt', w: 26, h: 26, weapon: 'triple_laser', score: 60 },
          { id: 'flag', name: 'Чекпоинт', kind: 'checkpoint', sprite: 'hd-obj-flag-green', w: 30, h: 38 },
          { id: 'door', name: 'Бронешлюз', kind: 'door', sprite: 'hd-obj-door-closed', w: 36, h: 72, tile: true },
          { id: 'portal', name: 'Переход сектора', kind: 'goal', sprite: 'hd-obj-door-open', w: 38, h: 54 },
          { id: 'laser', name: 'Импульс Сбер', kind: 'bullet', sprite: 'hd-bullet-laser-green', w: 18, h: 9, damage: 30, speed: 480, life: 1.6 },
          { id: 'triple_laser', name: 'Тройной залп', kind: 'bullet', sprite: 'hd-bullet-laser-green', w: 18, h: 9, damage: 24, speed: 460, spread: 3, life: 1.5 },
          { id: 'ebullet', name: 'Плазма врага', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 16, h: 9, damage: 15, speed: 245, life: 2.2 },
        ],
        ui: storyUi('Операция Цитадель', 'Штаб: Найди жёлтый ключ в отсеке 1 и открой бронешлюз.', 'Медпакет (+35 HP)', 35, '#1E823A'),
        variables: [{ name: 'score', initial: 0, hud: true }, { name: 'keys', initial: 0, hud: true }],
        levels: [
          {
            id: 'cit-1', name: 'Глава 1: Шлюзовой отсек', width: 1200, height: 480, bg: '#131720', bgStyle: 'grid',
            instances: [
              { id: 'p1', type: 'player', x: 60, y: 220 },
              instGrid('c1-w1', 'wall', 280, 0, 36, 170),
              instGrid('c1-w2', 'wall', 280, 290, 36, 190),
              instGrid('c1-c1', 'crate', 470, 180, 72, 72),
              instGrid('c1-b1', 'barricade', 680, 100, 36, 100),
              instGrid('c1-w3', 'wall', 980, 0, 36, 180),
              instGrid('c1-w4', 'wall', 980, 270, 36, 210),
              { id: 'c1-d1', type: 'door', x: 980, y: 180, w: 36, h: 90, props: { locked: true } },
              { id: 'c1-fl', type: 'flag', x: 560, y: 220 },
              { id: 'c1-r1', type: 'robot', x: 400, y: 110 },
              { id: 'c1-r2', type: 'robot', x: 420, y: 360 },
              { id: 'c1-r3', type: 'robot', x: 800, y: 220 },
              { id: 'c1-t1', type: 'turret', x: 860, y: 80 },
              { id: 'c1-k1', type: 'key', x: 880, y: 390 },
              { id: 'c1-m1', type: 'medkit', x: 640, y: 390 },
              { id: 'c1-cn1', type: 'coin', x: 380, y: 230 },
              { id: 'c1-cn2', type: 'coin', x: 760, y: 120 },
              { id: 'c1-po', type: 'portal', x: 1100, y: 205 },
            ],
          },
          {
            id: 'cit-2', name: 'Глава 2: Грузовой терминал', width: 1280, height: 500, bg: '#171C26', bgStyle: 'grid',
            instances: [
              { id: 'p2', type: 'player', x: 64, y: 230 },
              instGrid('c2-c1', 'crate', 260, 110, 72, 72),
              instGrid('c2-c2', 'crate', 260, 310, 72, 72),
              instGrid('c2-w1', 'wall', 540, 140, 36, 220),
              instGrid('c2-b1', 'barricade', 820, 60, 36, 130),
              instGrid('c2-b2', 'barricade', 820, 300, 36, 130),
              { id: 'c2-fl', type: 'flag', x: 620, y: 230 },
              { id: 'c2-wup', type: 'weapon_up', x: 170, y: 120 },
              { id: 'c2-r1', type: 'robot', x: 410, y: 120 },
              { id: 'c2-r2', type: 'robot', x: 410, y: 360 },
              { id: 'c2-t1', type: 'turret', x: 700, y: 90 },
              { id: 'c2-t2', type: 'turret', x: 700, y: 390 },
              { id: 'c2-r3', type: 'robot', x: 1020, y: 160 },
              { id: 'c2-r4', type: 'robot', x: 1020, y: 330 },
              { id: 'c2-m1', type: 'medkit', x: 620, y: 120 },
              { id: 'c2-m2', type: 'medkit', x: 960, y: 410 },
              { id: 'c2-cn1', type: 'coin', x: 480, y: 240 },
              { id: 'c2-cn2', type: 'coin', x: 890, y: 240 },
              { id: 'c2-po', type: 'portal', x: 1180, y: 225 },
            ],
          },
          {
            id: 'cit-3', name: 'Глава 3: Реакторный зал', width: 1200, height: 500, bg: '#1D1824', bgStyle: 'cave',
            instances: [
              { id: 'p3', type: 'player', x: 64, y: 240 },
              instGrid('c3-w1', 'wall', 340, 0, 36, 180),
              instGrid('c3-w2', 'wall', 340, 300, 36, 200),
              instGrid('c3-w3', 'wall', 760, 120, 36, 260),
              instGrid('c3-w4', 'wall', 1020, 0, 36, 190),
              instGrid('c3-w5', 'wall', 1020, 280, 36, 220),
              { id: 'c3-d1', type: 'door', x: 1020, y: 190, w: 36, h: 90, props: { locked: true } },
              { id: 'c3-fl', type: 'flag', x: 460, y: 240 },
              { id: 'c3-wup', type: 'weapon_up', x: 220, y: 400 },
              { id: 'c3-r1', type: 'robot', x: 520, y: 100 },
              { id: 'c3-r2', type: 'robot', x: 520, y: 380 },
              { id: 'c3-t1', type: 'turret', x: 660, y: 230 },
              { id: 'c3-r3', type: 'robot', x: 900, y: 120 },
              { id: 'c3-r4', type: 'robot', x: 900, y: 380 },
              { id: 'c3-k1', type: 'key', x: 900, y: 240 },
              { id: 'c3-m1', type: 'medkit', x: 650, y: 420 },
              { id: 'c3-po', type: 'portal', x: 1120, y: 220 },
            ],
          },
          {
            id: 'cit-4', name: 'Глава 4: Цитадель Титана', width: 1040, height: 500, bg: '#21151C', bgStyle: 'grid',
            instances: [
              { id: 'p4', type: 'player', x: 70, y: 240 },
              instGrid('c4-c1', 'crate', 280, 120, 56, 56),
              instGrid('c4-c2', 'crate', 280, 330, 56, 56),
              instGrid('c4-b1', 'barricade', 540, 200, 36, 100),
              { id: 'c4-wup', type: 'weapon_up', x: 180, y: 240 },
              { id: 'c4-boss', type: 'boss', x: 820, y: 220 },
              { id: 'c4-t1', type: 'turret', x: 740, y: 60 },
              { id: 'c4-t2', type: 'turret', x: 740, y: 410 },
              { id: 'c4-m1', type: 'medkit', x: 420, y: 80 },
              { id: 'c4-m2', type: 'medkit', x: 420, y: 410 },
              { id: 'c4-po', type: 'portal', x: 960, y: 225 },
            ],
          },
        ],
        events: [
          ...storyDialogEvents([
            'Глава 1: Найди жёлтый ключ в углу ангара, открой бронешлюз и пройди к порталу.',
            'Глава 2: Забери энерго-бустер для тройного залпа и прорви грузовой терминал!',
            'Глава 3: Сквозь реакторный отсек — добудь ключ от шлюза штаба босса.',
            'Финал: Уничтожь тяжёлый танк Титан-М9 и освободи Цитадель!',
          ]),
          { id: 'cit-key', trigger: { kind: 'collide', a: 'player', b: 'key' }, actions: [{ kind: 'unlockDoors' }, { kind: 'text', text: 'Ключ-доступ принят: бронешлюзы открыты!' }] },
          { id: 'cit-boss', trigger: { kind: 'killed', a: 'boss' }, levels: [3], once: true, actions: [{ kind: 'addVar', varName: 'score', value: 500 }, { kind: 'text', text: 'Титан-М9 повержен! Войди в портал победы.' }, { kind: 'sound', sound: 'win' }] },
        ],
      },
    },
  },

  // =========================================================================
  // 2. ХРАМ ОГНЯ И ЛЬДА: 10 УРОВНЕЙ СЛОЖНОГО ПАРКУРА
  // =========================================================================
  {
    id: 'fire-temple-knight',
    title: 'Храм Огня и Льда',
    shortHook: '10 залов сложного паркура: лавовые разломы, вращающиеся пилы, ключи и древние стражи',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'arcade',
    categories: ['all', 'arcade', 'recommended', 'top', 'new'],
    theme: 'robots',
    plays: 1450,
    featured: true,
    authorNick: 'sber_lab',
    version: '4.0',
    rating: 96,
    likes: 344,
    badge: 'Топ',
    coverTone: '#2A2319',
    coverInk: '#F59E0B',
    coverMotif: 'ridge',
    durationSec: 420,
    manifest: {
      schema: 1,
      template: 'arcade',
      title: 'Храм Огня и Льда',
      theme: 'castle',
      hero: { skin: 'sber-bot', name: 'Рыцарь' },
      limits: { maxNodes: 256, maxPlaySeconds: 420 },
      rules: [],
      arcade: {
        mode: 'platformer',
        gravity: 960,
        jump: 485,
        playerSpeed: 245,
        showTopHud: true,
        controls: {
          left: 'a', right: 'd', up: 'w', down: 's', jump: 'space',
          melee: 'j', shoot: 'k', dash: 'shift',
          doubleJump: true, allowDash: true, mouseAim: true, autoFire: false, meleeDamage: 32, showTouch: true,
        },
        sprites: spList([
          'hd-hero-adventurer', 'hd-tile-stone', 'hd-tile-bridge', 'hd-tile-lava',
          'hd-obj-saw', 'hd-enemy-slime-green', 'hd-enemy-bee', 'hd-enemy-ghost',
          'hd-enemy-bear', 'hd-item-gem-red', 'hd-item-gem-blue', 'hd-item-key-blue',
          'hd-item-heart', 'hd-obj-flag-green', 'hd-obj-door-closed', 'hd-obj-door-open',
          'hd-decor-torch', 'hd-bullet-laser-blue', 'hd-bullet-laser-red',
        ]),
        types: [
          { id: 'player', name: 'Искатель храма', kind: 'player', sprite: 'hd-hero-adventurer', w: 30, h: 38, hp: 135, weapon: 'crystal' },
          { id: 'stone', name: 'Камень храма', kind: 'solid', sprite: 'hd-tile-stone', w: 36, h: 36, tile: true },
          { id: 'bridge', name: 'Навесной мост', kind: 'platform', sprite: 'hd-tile-bridge', w: 36, h: 24, tile: true },
          { id: 'lava', name: 'Поток лавы', kind: 'hazard', sprite: 'hd-tile-lava', w: 36, h: 28, damage: 30, tile: true },
          { id: 'saw', name: 'Пила ловушки', kind: 'hazard', sprite: 'hd-obj-saw', w: 32, h: 32, damage: 24 },
          { id: 'torch', name: 'Факел', kind: 'decor', sprite: 'hd-decor-torch', w: 24, h: 36 },
          { id: 'slime', name: 'Храмовый слизень', kind: 'enemy', sprite: 'hd-enemy-slime-green', w: 32, h: 26, hp: 50, damage: 14, speed: 90, ai: 'patrol', score: 50, drop: 'gem_blue' },
          { id: 'bee', name: 'Крылатый страж', kind: 'enemy', sprite: 'hd-enemy-bee', w: 32, h: 28, hp: 55, damage: 16, speed: 112, ai: 'flyer', range: 440, score: 65, drop: 'heart' },
          { id: 'ghost', name: 'Дух катакомб', kind: 'enemy', sprite: 'hd-enemy-ghost', w: 32, h: 34, hp: 70, damage: 18, speed: 95, ai: 'shooter', range: 470, fireRate: 1.65, bullet: 'ebullet', bulletSpeed: 220, score: 85, drop: 'gem_red' },
          { id: 'boss', name: 'Древний Медведь-Страж', kind: 'enemy', sprite: 'hd-enemy-bear', w: 54, h: 54, hp: 380, damage: 25, speed: 90, ai: 'boss', range: 540, fireRate: 1.25, bullet: 'ebullet', bulletSpeed: 245, score: 500, drop: 'key' },
          { id: 'gem_red', name: 'Рубин Огня', kind: 'pickup', sprite: 'hd-item-gem-red', w: 26, h: 26, score: 50 },
          { id: 'gem_blue', name: 'Сапфир Льда', kind: 'pickup', sprite: 'hd-item-gem-blue', w: 26, h: 26, score: 50 },
          { id: 'heart', name: 'Сердце жизни', kind: 'pickup', sprite: 'hd-item-heart', w: 26, h: 24, heal: 35 },
          { id: 'key', name: 'Ключ Зала', kind: 'pickup', sprite: 'hd-item-key-blue', w: 28, h: 28, givesVar: 'keys', score: 35 },
          { id: 'flag', name: 'Чекпоинт', kind: 'checkpoint', sprite: 'hd-obj-flag-green', w: 30, h: 38 },
          { id: 'door', name: 'Дверь зала', kind: 'door', sprite: 'hd-obj-door-closed', w: 36, h: 68, tile: true },
          { id: 'portal', name: 'Дверь выхода', kind: 'goal', sprite: 'hd-obj-door-open', w: 38, h: 56 },
          { id: 'crystal', name: 'Ледяная стрела', kind: 'bullet', sprite: 'hd-bullet-laser-blue', w: 18, h: 9, damage: 28, speed: 460, life: 1.4 },
          { id: 'ebullet', name: 'Огненный сгусток', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 16, h: 9, damage: 15, speed: 225, life: 2.0 },
        ],
        ui: [
          ...storyUi('Храм 10 залов', 'Прыгай (Пробел x2), хватай ключ сверху и избегай лавы и пил!', 'Сердце (+35 HP)', 35, '#D97706'),
          {
            id: 'ui_timer',
            kind: 'badge',
            x: 590,
            y: 12,
            h: 22,
            text: 'Время: {time} с',
            color: '#F59E0B',
            bg: 'rgba(20,20,19,0.88)',
            visible: true,
          },
        ],
        variables: [{ name: 'score', initial: 0, hud: true }, { name: 'keys', initial: 0, hud: true }],
        levels: buildFireTempleLevels(),
        events: [
          ...storyDialogEvents([
            'Зал 1: Доберись до ключа наверху и не упади в лаву!',
            'Зал 2: Перепрыгивай пилы на навесных мостах.',
            'Зал 3: Темп растёт — берегись летучих стражей!',
            'Зал 4: Ледяная расщелина хранит следующий ключ.',
            'Зал 5: Сразись со Стражем середины Храма!',
            'Зал 6: Подземные шахты с двойными пилами.',
            'Зал 7: Забирайся на самый верх башни за ключом.',
            'Зал 8: Висячий каньон — используй Shift для рывка в воздухе!',
            'Зал 9: Предпоследнее испытание огнём и духами.',
            'Финал: Победи последнего Хранителя и забери реликвию!',
          ]),
          { id: 'ft-key', trigger: { kind: 'collide', a: 'player', b: 'key' }, actions: [{ kind: 'unlockDoors' }, { kind: 'text', text: 'Дверь Храма отперта!' }] },
          { id: 'ft-boss', trigger: { kind: 'killed', a: 'boss' }, levels: [9], once: true, actions: [{ kind: 'addVar', varName: 'score', value: 500 }, { kind: 'sound', sound: 'win' }, { kind: 'text', text: 'Хранитель повержен! Вперед в портал!' }] },
        ],
      },
    },
  },

  // =========================================================================
  // 3. ЗВЁЗДНЫЙ ПЕРЕХВАТЧИК: БЕСКОНЕЧНОЕ ВЫЖИВАНИЕ (УВОРОТЫ И СТРЕЛЬБА)
  // =========================================================================
  {
    id: 'star-interceptor',
    title: 'Звёздный перехватчик',
    shortHook: 'Бесконечный космо-шутер: уворачивайся от метеоритов и плазмы, подбирай щиты и бей Дредноутов каждые 5 волн',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'arcade',
    categories: ['all', 'arcade', 'recommended', 'top', 'new', 'space'],
    theme: 'space',
    plays: 1450,
    featured: true,
    authorNick: 'antigrav_dev',
    version: '3.0',
    rating: 97,
    likes: 318,
    badge: 'Топ',
    coverTone: '#0D1321',
    coverInk: '#38BDF8',
    coverMotif: 'crater',
    durationSec: 320,
    manifest: {
      schema: 1,
      template: 'arcade',
      title: 'Звёздный перехватчик',
      theme: 'space',
      hero: { skin: 'cosmo-cat', name: 'Пилот' },
      limits: { maxNodes: 256, maxPlaySeconds: 320 },
      rules: [],
      arcade: {
        mode: 'shmup',
        endless: true,
        gravity: 0,
        jump: 0,
        playerSpeed: 315,
        showTopHud: true,
        controls: {
          left: 'a', right: 'd', up: 'w', down: 's', jump: 'space',
          melee: 'j', shoot: 'space', dash: 'shift',
          doubleJump: false, allowDash: true, mouseAim: true, autoFire: true, meleeDamage: 25, showTouch: true,
        },
        sprites: spList([
          'hd-hero-ship-green', 'hd-enemy-meteor-big', 'hd-enemy-meteor-med',
          'hd-enemy-ufo-green', 'hd-enemy-ufo-red', 'hd-enemy-ship-black',
          'hd-enemy-ship-red', 'hd-item-shield', 'hd-item-bolt', 'hd-item-star',
          'hd-bullet-laser-green', 'hd-bullet-laser-red',
        ]),
        types: [
          { id: 'player', name: 'Перехватчик Сбер', kind: 'player', sprite: 'hd-hero-ship-green', w: 38, h: 36, hp: 140, weapon: 'red_laser' },
          { id: 'meteor', name: 'Метеорит', kind: 'enemy', sprite: 'hd-enemy-meteor-med', w: 34, h: 34, hp: 38, damage: 18, speed: 125, ai: 'drift', score: 45, drop: 'star' },
          { id: 'meteor_big', name: 'Астероид-гигант', kind: 'enemy', sprite: 'hd-enemy-meteor-big', w: 50, h: 48, hp: 85, damage: 26, speed: 88, ai: 'drift', score: 95, drop: 'shield' },
          { id: 'ufo', name: 'Разведчик НЛО', kind: 'enemy', sprite: 'hd-enemy-ufo-green', w: 38, h: 38, hp: 58, damage: 18, speed: 115, ai: 'flyer', range: 540, fireRate: 1.55, bullet: 'ebullet', bulletSpeed: 235, score: 85, drop: 'upgrade' },
          { id: 'raider', name: 'Эсминец Тьмы', kind: 'enemy', sprite: 'hd-enemy-ship-black', w: 42, h: 38, hp: 92, damage: 22, speed: 110, ai: 'shooter', range: 560, fireRate: 1.3, bullet: 'ebullet', bulletSpeed: 260, score: 130, drop: 'shield' },
          { id: 'boss', name: 'Флагман Дредноут', kind: 'enemy', sprite: 'hd-enemy-ship-red', w: 68, h: 58, hp: 460, damage: 28, speed: 95, ai: 'boss', range: 660, fireRate: 0.9, bullet: 'ebullet', bulletSpeed: 270, spread: 3, score: 650, drop: 'shield' },
          { id: 'upgrade', name: 'Усиление лазера', kind: 'pickup', sprite: 'hd-item-bolt', w: 28, h: 28, weapon: 'hyper_laser', score: 60 },
          { id: 'shield', name: 'Энергощит', kind: 'pickup', sprite: 'hd-item-shield', w: 28, h: 28, heal: 45, score: 30 },
          { id: 'star', name: 'Звёздный энергоблок', kind: 'pickup', sprite: 'hd-item-star', w: 26, h: 26, score: 50 },
          { id: 'red_laser', name: 'Красный лазер', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 6, h: 30, damage: 38, speed: 700, fireRate: 0.14, spread: 1, life: 1.1 },
          { id: 'hyper_laser', name: 'Гиперлазер x2', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 8, h: 38, damage: 68, speed: 820, fireRate: 0.1, spread: 1, life: 1.1 },
          { id: 'ebullet', name: 'Плазма флота', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 12, h: 14, damage: 14, speed: 245, life: 2.5 },
        ],
        ui: storyUi('Бесконечный рейд', 'Уворачивайся от метеоритов и плазмы, бери щиты и бей рекорды!', 'Энергощит (+45)', 45, '#0284C7'),
        variables: [{ name: 'score', initial: 0, hud: true }],
        levels: [
          {
            id: 'sh-endless',
            name: 'Бесконечный космос',
            width: 680,
            height: 460,
            bg: '#090F1D',
            bgStyle: 'stars',
            scrollSpeed: 195,
            instances: [
              { id: 'sp1', type: 'player', x: 320, y: 392 },
              { id: 's1-m1', type: 'meteor', x: 140, y: 40 },
              { id: 's1-m2', type: 'meteor_big', x: 340, y: 20 },
              { id: 's1-m3', type: 'meteor', x: 520, y: 65 },
              { id: 's1-u1', type: 'ufo', x: 240, y: 90 },
              { id: 's1-st', type: 'star', x: 325, y: 170 },
            ],
          },
        ],
        events: [
          ...storyDialogEvents([
            'Тревога! Бесконечный поток метеоритов и флота НЛО — уворачивайся (мышь / WASD / Shift-рывок) и отбивайся!',
          ]),
        ],
      },
    },
  },

  // =========================================================================
  // 4. ТАЙНА СТАРОГО ОСОБНЯКА (по мотивам скриншота 0 — квест-приключение)
  // =========================================================================
  {
    id: 'mansion-mystery',
    title: 'Тайна Старого Особняка',
    shortHook: '4 главы расследования: сад особняка, старый холл, сбор сундуков-артефактов и страж чердака',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'arcade',
    categories: ['all', 'arcade', 'recommended', 'top', 'new'],
    theme: 'robots',
    plays: 1450,
    featured: true,
    authorNick: 'sber_lab',
    version: '1.0',
    rating: 95,
    likes: 286,
    badge: 'Выбор редакции',
    coverTone: '#253226',
    coverInk: '#86EFAC',
    coverMotif: 'map',
    durationSec: 340,
    manifest: {
      schema: 1,
      template: 'arcade',
      title: 'Тайна Старого Особняка',
      theme: 'forest',
      hero: { skin: 'sber-bot', name: 'Анна' },
      limits: { maxNodes: 256, maxPlaySeconds: 340 },
      rules: [],
      arcade: {
        mode: 'topdown',
        gravity: 0,
        jump: 0,
        playerSpeed: 225,
        showTopHud: true,
        controls: {
          left: 'a', right: 'd', up: 'w', down: 's', jump: 'space',
          melee: 'j', shoot: 'k', dash: 'shift',
          doubleJump: false, allowDash: true, mouseAim: true, autoFire: false, meleeDamage: 28, showTouch: true,
        },
        sprites: spList([
          'hd-hero-adventurer', 'hd-tile-brick-brown', 'hd-tile-crate', 'hd-decor-torch',
          'hd-enemy-spider', 'hd-enemy-ghost', 'hd-enemy-croc', 'hd-item-chest',
          'hd-item-key-yellow', 'hd-item-apple', 'hd-item-crown', 'hd-obj-house',
          'hd-obj-door-closed', 'hd-obj-door-open', 'hd-bullet-laser-green', 'hd-bullet-laser-red',
        ]),
        types: [
          { id: 'player', name: 'Детектив', kind: 'player', sprite: 'hd-hero-adventurer', w: 32, h: 40, hp: 135, weapon: 'spark' },
          { id: 'wall', name: 'Камин и стена зала', kind: 'solid', sprite: 'hd-tile-brick-brown', w: 36, h: 36, tile: true },
          { id: 'books', name: 'Книжный шкаф', kind: 'solid', sprite: 'hd-tile-crate', w: 40, h: 40, tile: true },
          { id: 'torch', name: 'Канделябр', kind: 'decor', sprite: 'hd-decor-torch', w: 26, h: 38 },
          { id: 'spider', name: 'Паук-страж', kind: 'enemy', sprite: 'hd-enemy-spider', w: 34, h: 28, hp: 55, damage: 14, speed: 105, ai: 'chase', score: 65, drop: 'apple' },
          { id: 'ghost', name: 'Призрак холла', kind: 'enemy', sprite: 'hd-enemy-ghost', w: 34, h: 36, hp: 75, damage: 18, speed: 95, ai: 'shooter', range: 440, fireRate: 1.6, bullet: 'ebullet', bulletSpeed: 215, score: 90, drop: 'chest' },
          { id: 'boss', name: 'Хранитель особняка', kind: 'enemy', sprite: 'hd-enemy-croc', w: 54, h: 54, hp: 340, damage: 24, speed: 88, ai: 'boss', range: 520, fireRate: 1.35, bullet: 'ebullet', bulletSpeed: 240, score: 500, drop: 'crown' },
          { id: 'chest', name: 'Сундук секретов', kind: 'pickup', sprite: 'hd-item-chest', w: 32, h: 28, score: 120 },
          { id: 'key', name: 'Золотой ключ', kind: 'pickup', sprite: 'hd-item-key-yellow', w: 28, h: 28, givesVar: 'keys', score: 45 },
          { id: 'apple', name: 'Яблоко (+25 HP)', kind: 'pickup', sprite: 'hd-item-apple', w: 24, h: 24, heal: 25, score: 20 },
          { id: 'crown', name: 'Семейная реликвия', kind: 'goal', sprite: 'hd-item-crown', w: 34, h: 30, score: 300 },
          { id: 'door', name: 'Дубовая дверь', kind: 'door', sprite: 'hd-obj-door-closed', w: 36, h: 72, tile: true },
          { id: 'portal', name: 'Арка крыла', kind: 'goal', sprite: 'hd-obj-door-open', w: 42, h: 52 },
          { id: 'spark', name: 'Свет фонаря', kind: 'bullet', sprite: 'hd-bullet-laser-green', w: 18, h: 9, damage: 28, speed: 460, life: 1.5 },
          { id: 'ebullet', name: 'Тень особняка', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 16, h: 9, damage: 14, speed: 220, life: 2.0 },
        ],
        ui: storyUi('Тайна Особняка', 'Детектив: Найди золотой ключ в парадном холле и открой дверь!', 'Восстановить (+30 HP)', 30, '#D97706'),
        variables: [{ name: 'score', initial: 0, hud: true }, { name: 'keys', initial: 0, hud: true }],
        levels: [
          {
            id: 'mn-1', name: 'Глава 1: Парадный холл', width: 1120, height: 460, bg: '#2B1F18', bgStyle: 'mansion',
            instances: [
              { id: 'mp1', type: 'player', x: 64, y: 210 },
              instGrid('m1-bk1', 'books', 290, 64, 40, 120),
              instGrid('m1-bk2', 'books', 290, 280, 40, 120),
              { id: 'm1-t1', type: 'torch', x: 180, y: 42 },
              { id: 'm1-t2', type: 'torch', x: 540, y: 42 },
              { id: 'm1-t3', type: 'torch', x: 840, y: 42 },
              instGrid('m1-w1', 'wall', 920, 32, 36, 150),
              instGrid('m1-w2', 'wall', 920, 270, 36, 166),
              { id: 'm1-d1', type: 'door', x: 920, y: 182, w: 36, h: 88, props: { locked: true } },
              { id: 'm1-sp1', type: 'spider', x: 430, y: 140 },
              { id: 'm1-gh1', type: 'ghost', x: 660, y: 310 },
              { id: 'm1-ch1', type: 'chest', x: 560, y: 80 },
              { id: 'm1-ky1', type: 'key', x: 810, y: 365 },
              { id: 'm1-ap1', type: 'apple', x: 430, y: 360 },
              { id: 'm1-po', type: 'portal', x: 1020, y: 205 },
            ],
          },
          {
            id: 'mn-2', name: 'Глава 2: Галерея портретов', width: 1120, height: 460, bg: '#2B1F18', bgStyle: 'mansion',
            instances: [
              { id: 'mp2', type: 'player', x: 64, y: 210 },
              instGrid('m2-w1', 'books', 330, 120, 40, 220),
              instGrid('m2-w2', 'wall', 680, 32, 36, 145),
              instGrid('m2-w3', 'wall', 680, 285, 36, 150),
              { id: 'm2-t1', type: 'torch', x: 240, y: 42 },
              { id: 'm2-t2', type: 'torch', x: 780, y: 42 },
              { id: 'm2-gh1', type: 'ghost', x: 495, y: 95 },
              { id: 'm2-gh2', type: 'ghost', x: 510, y: 335 },
              { id: 'm2-sp1', type: 'spider', x: 840, y: 215 },
              { id: 'm2-ch1', type: 'chest', x: 495, y: 215 },
              { id: 'm2-ch2', type: 'chest', x: 855, y: 85 },
              { id: 'm2-ap1', type: 'apple', x: 855, y: 365 },
              { id: 'm2-po', type: 'portal', x: 1020, y: 205 },
            ],
          },
          {
            id: 'mn-3', name: 'Глава 3: Библиотека и тайники', width: 1120, height: 460, bg: '#2B1F18', bgStyle: 'mansion',
            instances: [
              { id: 'mp3', type: 'player', x: 64, y: 210 },
              instGrid('m3-w1', 'books', 270, 34, 40, 160),
              instGrid('m3-w2', 'books', 550, 150, 40, 200),
              instGrid('m3-w3', 'wall', 920, 32, 36, 150),
              instGrid('m3-w4', 'wall', 920, 270, 36, 166),
              { id: 'm3-t1', type: 'torch', x: 410, y: 42 },
              { id: 'm3-t2', type: 'torch', x: 750, y: 42 },
              { id: 'm3-d1', type: 'door', x: 920, y: 182, w: 36, h: 88, props: { locked: true } },
              { id: 'm3-gh1', type: 'ghost', x: 420, y: 105 },
              { id: 'm3-gh2', type: 'ghost', x: 750, y: 140 },
              { id: 'm3-sp1', type: 'spider', x: 740, y: 350 },
              { id: 'm3-ky1', type: 'key', x: 820, y: 80 },
              { id: 'm3-ch1', type: 'chest', x: 420, y: 365 },
              { id: 'm3-ap1', type: 'apple', x: 650, y: 235 },
              { id: 'm3-po', type: 'portal', x: 1020, y: 205 },
            ],
          },
          {
            id: 'mn-4', name: 'Глава 4: Сокровищница усадьбы', width: 920, height: 460, bg: '#2B1F18', bgStyle: 'mansion',
            instances: [
              { id: 'mp4', type: 'player', x: 64, y: 210 },
              instGrid('m4-w1', 'books', 275, 120, 40, 210),
              { id: 'm4-t1', type: 'torch', x: 200, y: 42 },
              { id: 'm4-t2', type: 'torch', x: 660, y: 42 },
              { id: 'm4-boss', type: 'boss', x: 675, y: 205 },
              { id: 'm4-ch1', type: 'chest', x: 480, y: 80 },
              { id: 'm4-ap1', type: 'apple', x: 480, y: 365 },
              { id: 'm4-crown', type: 'crown', x: 830, y: 210 },
            ],
          },
        ],
        events: [
          ...storyDialogEvents([
            'Глава 1: Сад заброшен — отыщи старый сундук и ключ от парадных дверей.',
            'Глава 2: Призраки охраняют холл! Отгони их светом фонаря и забери артефакты.',
            'Глава 3: Библиотека хранит ключ от подземного хода к главной тайне.',
            'Финал: Хранитель подвала преградил путь — победи его и верни корону усадьбы!',
          ]),
          { id: 'mn-key', trigger: { kind: 'collide', a: 'player', b: 'key' }, actions: [{ kind: 'unlockDoors' }, { kind: 'text', text: 'Двери особняка открыты!' }] },
        ],
      },
    },
  },

  // =========================================================================
  // 5. УЛИЦЫ КИБЕР-КВАРТАЛА (20 районов 2.5D, город на фоне, ЛКМ удар / ПКМ выстрел, патроны)
  // =========================================================================
  {
    id: 'cyber-brawler',
    title: 'Улицы Кибер-квартала',
    shortHook: '20 районов ночного города: бей мышкой (ЛКМ), стреляй (ПКМ), следи за патронами и одолей 4 боссов',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'arcade',
    categories: ['all', 'arcade', 'recommended', 'top', 'new'],
    theme: 'robots',
    plays: 1450,
    featured: true,
    authorNick: 'antigrav_dev',
    version: '4.0',
    rating: 96,
    likes: 274,
    badge: 'Топ',
    coverTone: '#231B2E',
    coverInk: '#F43F5E',
    coverMotif: 'gears',
    durationSec: 480,
    manifest: {
      schema: 1,
      template: 'arcade',
      title: 'Улицы Кибер-квартала',
      theme: 'robots',
      hero: { skin: 'sber-bot', name: 'Рейнджер' },
      limits: { maxNodes: 256, maxPlaySeconds: 480 },
      rules: [],
      arcade: {
        mode: 'brawler',
        gravity: 900,
        jump: 390,
        playerSpeed: 245,
        showTopHud: true,
        controls: {
          left: 'a', right: 'd', up: 'w', down: 's', jump: 'space',
          melee: 'j', shoot: 'k', dash: 'shift',
          doubleJump: false, allowDash: true, mouseAim: true, autoFire: false, meleeDamage: 42, showTouch: true,
        },
        sprites: spList([
          'hd-hero-soldier', 'hd-enemy-zombie', 'hd-enemy-robot-red', 'hd-enemy-uav-strike',
          'hd-enemy-slime-purple', 'hd-enemy-tank-red', 'hd-enemy-bear',
          'hd-tile-crate', 'hd-item-donut', 'hd-item-bolt', 'hd-item-coin-gold',
          'hd-obj-sign-exit', 'hd-bullet-laser-blue', 'hd-bullet-laser-red',
        ]),
        types: [
          { id: 'player', name: 'Боец-рейнджер', kind: 'player', sprite: 'hd-hero-soldier', w: 34, h: 42, hp: 160, weapon: 'pistol' },
          { id: 'punk', name: 'Уличный громила', kind: 'enemy', sprite: 'hd-enemy-zombie', w: 34, h: 42, hp: 75, damage: 15, speed: 100, ai: 'brawler', score: 75, drop: 'coin' },
          { id: 'robot', name: 'Кибер-стрелок', kind: 'enemy', sprite: 'hd-enemy-robot-red', w: 36, h: 40, hp: 85, damage: 16, speed: 88, ai: 'shooter', range: 500, fireRate: 1.65, bullet: 'ebullet', bulletSpeed: 235, score: 95, drop: 'ammo_box' },
          { id: 'cyber_drone', name: 'Боевой БПЛА', kind: 'enemy', sprite: 'hd-enemy-uav-strike', w: 58, h: 28, hp: 65, damage: 16, speed: 112, ai: 'flyer', range: 500, fireRate: 1.75, bullet: 'ebullet', bulletSpeed: 230, score: 90, drop: 'ammo_box' },
          { id: 'ninja', name: 'Кибер-призрак', kind: 'enemy', sprite: 'hd-enemy-slime-purple', w: 32, h: 28, hp: 60, damage: 18, speed: 128, ai: 'chase', score: 85, drop: 'donut' },
          { id: 'bruiser', name: 'Броневик отряда', kind: 'enemy', sprite: 'hd-enemy-tank-red', w: 46, h: 46, hp: 155, damage: 22, speed: 70, ai: 'shooter', range: 520, fireRate: 1.45, bullet: 'ebullet', bulletSpeed: 245, score: 150, drop: 'ammo_box' },
          { id: 'boss', name: 'Главарь Кибер-квартала', kind: 'enemy', sprite: 'hd-enemy-bear', w: 58, h: 58, hp: 410, damage: 25, speed: 95, ai: 'boss', range: 560, fireRate: 1.25, bullet: 'ebullet', bulletSpeed: 255, score: 550, drop: 'ammo_box' },
          { id: 'crate', name: 'Бетонный блок', kind: 'solid', sprite: 'hd-tile-crate', w: 36, h: 36, tile: true },
          { id: 'donut', name: 'Пончик (+35 HP)', kind: 'pickup', sprite: 'hd-item-donut', w: 26, h: 26, heal: 35, score: 25 },
          { id: 'ammo_box', name: 'Патроны (+10)', kind: 'pickup', sprite: 'hd-item-bolt', w: 26, h: 26, givesVar: 'ammo', score: 20 },
          { id: 'coin', name: 'Жетон', kind: 'pickup', sprite: 'hd-item-coin-gold', w: 24, h: 24, score: 35 },
          { id: 'portal', name: 'В следующий район', kind: 'goal', sprite: 'hd-obj-sign-exit', w: 38, h: 44 },
          { id: 'pistol', name: 'Шоковый пистолет', kind: 'bullet', sprite: 'hd-bullet-laser-blue', w: 18, h: 9, damage: 30, speed: 480, life: 1.1 },
          { id: 'ebullet', name: 'Импульс врага', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 16, h: 9, damage: 14, speed: 235, life: 2.0 },
        ],
        ui: storyUi('Кибер-квартал', 'ЛКМ / J — удар, ПКМ / K — выстрел! Патроны ограничены — подбирай заряды.', 'Пончик (+35 HP)', 35, '#E11D48'),
        variables: [
          { name: 'score', initial: 0, hud: true },
          { name: 'kills', initial: 0, hud: true },
          { name: 'ammo', initial: 16, hud: true },
        ],
        levels: buildCyberBrawlerLevels(),
        events: storyDialogEvents([
          'Район 1: ЛКМ — мощный удар вблизи, ПКМ — выстрел (следи за счётчиком патронов!).',
          'Район 2: На улице появились кибер-стрелки — забирай у них патроны!',
          'Район 3: Боевые БПЛА атакуют с воздуха!',
          'Район 5: Блокпост босса — покажи комбо-удары!',
        ]),
      },
    },
  },

  // =========================================================================
  // 6. ЛАБОРАТОРИЯ ДРОНОВ: 15 УРОВНЕЙ, БПЛА И ГЛАВНЫЙ ЗЛОДЕЙ ДОКТОР ВЕКТОР
  // =========================================================================
  {
    id: 'drone-bunker-lab',
    title: 'Лаборатория дронов: Бункер',
    shortHook: '15 этажей техно-бункера: стаи БПЛА, техно-батуты и битвы с Главным Злодеем Доктором Вектором',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'arcade',
    categories: ['all', 'arcade', 'recommended', 'top', 'new'],
    theme: 'robots',
    plays: 1450,
    featured: true,
    authorNick: 'sber_lab',
    version: '4.0',
    rating: 97,
    likes: 238,
    badge: 'Топ',
    coverTone: '#192329',
    coverInk: '#2DD4BF',
    coverMotif: 'gears',
    durationSec: 420,
    manifest: {
      schema: 1,
      template: 'arcade',
      title: 'Лаборатория дронов: Бункер',
      theme: 'robots',
      hero: { skin: 'sber-bot', name: 'Герой-7' },
      limits: { maxNodes: 256, maxPlaySeconds: 420 },
      rules: [],
      arcade: {
        mode: 'platformer',
        gravity: 960,
        jump: 475,
        playerSpeed: 245,
        showTopHud: true,
        controls: {
          left: 'a', right: 'd', up: 'w', down: 's', jump: 'space',
          melee: 'j', shoot: 'k', dash: 'shift',
          doubleJump: true, allowDash: true, mouseAim: true, autoFire: false, meleeDamage: 32, showTouch: true,
        },
        sprites: spList([
          'hd-hero-robot', 'hd-tile-planet', 'hd-tile-crate-warn', 'hd-obj-saw',
          'hd-enemy-uav-scout', 'hd-enemy-uav-strike', 'hd-enemy-robot-red', 'hd-enemy-villain',
          'hd-item-bolt', 'hd-item-key-red', 'hd-item-pill-green',
          'hd-obj-flag-green', 'hd-obj-door-closed', 'hd-obj-rocket',
          'hd-bullet-laser-blue', 'hd-bullet-laser-red',
        ]),
        types: [
          { id: 'player', name: 'Робот-разведчик', kind: 'player', sprite: 'hd-hero-robot', w: 32, h: 36, hp: 145, weapon: 'laser' },
          { id: 'floor', name: 'Плита бункера', kind: 'solid', sprite: 'hd-tile-planet', w: 36, h: 36, tile: true },
          { id: 'bounce', name: 'Техно-блок (пружина)', kind: 'platform', sprite: 'hd-tile-crate-warn', w: 36, h: 32, bounce: 1.5, tile: true },
          { id: 'saw', name: 'Циркулярная пила', kind: 'hazard', sprite: 'hd-obj-saw', w: 32, h: 32, damage: 26 },
          { id: 'drone', name: 'БПЛА-разведчик', kind: 'enemy', sprite: 'hd-enemy-uav-scout', w: 50, h: 32, hp: 60, damage: 15, speed: 112, ai: 'flyer', range: 480, fireRate: 1.75, bullet: 'ebullet', bulletSpeed: 225, score: 80, drop: 'medkit' },
          { id: 'drone_uav', name: 'Ударный БПЛА-М2', kind: 'enemy', sprite: 'hd-enemy-uav-strike', w: 58, h: 28, hp: 85, damage: 18, speed: 100, ai: 'shooter', range: 520, fireRate: 1.4, bullet: 'ebullet', bulletSpeed: 245, score: 110, drop: 'medkit' },
          { id: 'guard', name: 'Бот охраны', kind: 'enemy', sprite: 'hd-enemy-robot-red', w: 36, h: 40, hp: 85, damage: 18, speed: 85, ai: 'shooter', range: 460, fireRate: 1.55, bullet: 'ebullet', bulletSpeed: 240, score: 95, drop: 'medkit' },
          { id: 'boss', name: 'Злодей: Доктор Вектор', kind: 'enemy', sprite: 'hd-enemy-villain', w: 58, h: 58, hp: 440, damage: 26, speed: 88, ai: 'boss', range: 580, fireRate: 1.15, bullet: 'ebullet', bulletSpeed: 265, spread: 3, score: 650 },
          { id: 'key', name: 'Красный чип', kind: 'pickup', sprite: 'hd-item-key-red', w: 28, h: 28, givesVar: 'keys', score: 35 },
          { id: 'wup', name: 'Тройной импульс', kind: 'pickup', sprite: 'hd-item-bolt', w: 26, h: 26, weapon: 'triple', score: 65 },
          { id: 'medkit', name: 'Рем-капсула', kind: 'pickup', sprite: 'hd-item-pill-green', w: 26, h: 20, heal: 35 },
          { id: 'flag', name: 'Чекпоинт', kind: 'checkpoint', sprite: 'hd-obj-flag-green', w: 30, h: 38 },
          { id: 'door', name: 'Шлюз отсека', kind: 'door', sprite: 'hd-obj-door-closed', w: 36, h: 68, tile: true },
          { id: 'portal', name: 'Лифт-ракета', kind: 'goal', sprite: 'hd-obj-rocket', w: 38, h: 48 },
          { id: 'laser', name: 'Синий луч', kind: 'bullet', sprite: 'hd-bullet-laser-blue', w: 18, h: 9, damage: 28, speed: 470, life: 1.5 },
          { id: 'triple', name: 'Тройной луч', kind: 'bullet', sprite: 'hd-bullet-laser-blue', w: 18, h: 9, damage: 22, speed: 470, spread: 3, life: 1.5 },
          { id: 'ebullet', name: 'Заряд БПЛА', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 16, h: 9, damage: 15, speed: 240, life: 2.0 },
        ],
        ui: storyUi('Бункер-15', 'Сбивай стаи БПЛА, открывай шлюзы чипом и останови Доктора Вектора!', 'Ремонт (+35 HP)', 35, '#0D9488'),
        variables: [{ name: 'score', initial: 0, hud: true }, { name: 'keys', initial: 0, hud: true }],
        levels: buildDroneBunkerLevels(),
        events: [
          ...storyDialogEvents([
            'Этаж 1: В бункере патрулируют БПЛА — забери красный чип наверх с батута!',
            'Этаж 2: Подобрал тройной импульс? Сбивай ударные БПЛА в воздухе!',
            'Этаж 5: Первая встреча с Главным Злодеем Доктором Вектором!',
            'Этаж 15: Финальная битва с Доктором Вектором у главного реактора!',
          ]),
          { id: 'db-key', trigger: { kind: 'collide', a: 'player', b: 'key' }, actions: [{ kind: 'unlockDoors' }, { kind: 'text', text: 'Шлюз отсека открыт!' }] },
        ],
      },
    },
  },

  // =========================================================================
  // 7. КОРОЛЕВСТВО РЫЦАРЕЙ (18 глав фэнтези с Настоящим Рыцарем в доспехах)
  // =========================================================================
  {
    id: 'mage-arena-royale',
    title: 'Королевство Рыцарей',
    shortHook: '18 глав фэнтези-приключения за Отважного Рыцаря: долины, сумеречный лес, осада Замка и 3 босса',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'arcade',
    categories: ['all', 'arcade', 'recommended', 'top', 'new'],
    theme: 'castle',
    plays: 1450,
    featured: true,
    authorNick: 'antigrav_dev',
    version: '4.0',
    rating: 96,
    likes: 261,
    badge: 'Топ',
    coverTone: '#1D2920',
    coverInk: '#FACC15',
    coverMotif: 'ridge',
    durationSec: 460,
    manifest: {
      schema: 1,
      template: 'arcade',
      title: 'Королевство Рыцарей',
      theme: 'castle',
      hero: { skin: 'pixel-knight', name: 'Рыцарь' },
      limits: { maxNodes: 256, maxPlaySeconds: 460 },
      rules: [],
      arcade: {
        mode: 'platformer',
        gravity: 950,
        jump: 475,
        playerSpeed: 240,
        showTopHud: true,
        controls: {
          left: 'a', right: 'd', up: 'w', down: 's', jump: 'space',
          melee: 'j', shoot: 'k', dash: 'shift',
          doubleJump: true, allowDash: true, mouseAim: true, autoFire: false, meleeDamage: 38, showTouch: true,
        },
        sprites: spList([
          'hd-hero-knight', 'hd-tile-grass', 'hd-tile-dirt', 'hd-decor-tree-orange',
          'hd-decor-bush', 'hd-enemy-frog', 'hd-enemy-slime-purple', 'hd-enemy-bee',
          'hd-enemy-croc', 'hd-item-sword-gold', 'hd-item-gem-green', 'hd-item-apple',
          'hd-obj-flag-green', 'hd-decor-castle', 'hd-bullet-cannonball', 'hd-bullet-laser-red',
        ]),
        types: [
          { id: 'player', name: 'Отважный Рыцарь', kind: 'player', sprite: 'hd-hero-knight', w: 34, h: 42, hp: 150, weapon: 'orb' },
          { id: 'grass', name: 'Луг', kind: 'platform', sprite: 'hd-tile-grass', w: 36, h: 36, tile: true },
          { id: 'dirt', name: 'Почва долины', kind: 'solid', sprite: 'hd-tile-dirt', w: 36, h: 36, tile: true },
          { id: 'tree', name: 'Дуб', kind: 'decor', sprite: 'hd-decor-tree-orange', w: 46, h: 52 },
          { id: 'bush', name: 'Куст', kind: 'decor', sprite: 'hd-decor-bush', w: 36, h: 26 },
          { id: 'frog', name: 'Болотный страж', kind: 'enemy', sprite: 'hd-enemy-frog', w: 34, h: 30, hp: 55, damage: 14, speed: 98, ai: 'patrol', score: 55, drop: 'gem' },
          { id: 'slime', name: 'Магический слизень', kind: 'enemy', sprite: 'hd-enemy-slime-purple', w: 34, h: 28, hp: 70, damage: 16, speed: 98, ai: 'chase', score: 70, drop: 'apple' },
          { id: 'wasp', name: 'Страж неба', kind: 'enemy', sprite: 'hd-enemy-bee', w: 32, h: 28, hp: 60, damage: 16, speed: 112, ai: 'flyer', score: 75, drop: 'gem' },
          { id: 'boss', name: 'Владыка Замка', kind: 'enemy', sprite: 'hd-enemy-croc', w: 56, h: 56, hp: 380, damage: 24, speed: 88, ai: 'boss', range: 540, fireRate: 1.25, bullet: 'ebullet', bulletSpeed: 250, score: 550 },
          { id: 'sword', name: 'Золотой меч (x3)', kind: 'pickup', sprite: 'hd-item-sword-gold', w: 28, h: 28, weapon: 'triple_orb', score: 80 },
          { id: 'gem', name: 'Изумруд долины', kind: 'pickup', sprite: 'hd-item-gem-green', w: 26, h: 26, score: 50 },
          { id: 'apple', name: 'Яблоко (+30 HP)', kind: 'pickup', sprite: 'hd-item-apple', w: 24, h: 24, heal: 30 },
          { id: 'flag', name: 'Чекпоинт', kind: 'checkpoint', sprite: 'hd-obj-flag-green', w: 30, h: 38 },
          { id: 'portal', name: 'Ворота Замка', kind: 'goal', sprite: 'hd-decor-castle', w: 56, h: 56 },
          { id: 'orb', name: 'Рыцарский удар', kind: 'bullet', sprite: 'hd-bullet-cannonball', w: 14, h: 14, damage: 28, speed: 450, life: 1.4 },
          { id: 'triple_orb', name: 'Тройной залп меча', kind: 'bullet', sprite: 'hd-bullet-cannonball', w: 14, h: 14, damage: 25, speed: 450, spread: 3, life: 1.4 },
          { id: 'ebullet', name: 'Плазма стража', kind: 'bullet', sprite: 'hd-bullet-laser-red', w: 16, h: 9, damage: 15, speed: 235, life: 2.0 },
        ],
        ui: storyUi('Королевство 18', 'Рыцарь: Пройди 18 глав от долины до Трона Замка! Меч (J) и бросок (K).', 'Яблоко (+30 HP)', 30, '#1E823A'),
        variables: [{ name: 'score', initial: 0, hud: true }],
        levels: buildKnightKingdomLevels(),
        events: storyDialogEvents([
          'Глава 1: Рыцарь в доспехах выступает в поход — возьми Золотой меч на холме!',
          'Глава 6: Первый Владыка охраняет проход к Сумеречному лесу!',
          'Глава 12: Страж леса преградил путь — порази его тройным ударом!',
          'Глава 18: Решающий штурм Тронного Замка!',
        ]),
      },
    },
  },
];
