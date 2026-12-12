import type { CatalogGame, IdleRpgConfig } from '../types/game';

export function createStarterIdleRpgConfig(): IdleRpgConfig {
  return {
    subtitle: 'кликер idle онлайн RPG',
    version: '9.1.3a',
    showLoadingSplash: true,
    biome: 'forest',
    companion: {
      name: 'Вермилион',
      tapDamage: 42,
      autoIntervalMs: 2200,
      upgradeCost: 12,
      upgradeScale: 1.45,
    },
    heroes: [
      {
        id: 'soleyn',
        name: 'Солейн',
        role: 'Маг льда',
        avatarId: 'mage',
        baseDps: 24,
        upgradeCost: 18,
        unlockedAtStart: true,
        skillName: 'Ледяной кристалл',
        skillDamage: 160,
        skillCooldownSec: 6,
      },
      {
        id: 'balthazar',
        name: 'Бальтазар',
        role: 'Паладин огня',
        avatarId: 'paladin',
        baseDps: 58,
        upgradeCost: 35,
        unlockedAtStart: false,
        skillName: 'Карающий клинок',
        skillDamage: 290,
        skillCooldownSec: 8,
      },
    ],
    stages: [
      {
        stageNumber: 1,
        name: 'Зачарованный лес',
        biome: 'forest',
        waves: [
          { id: 's1-w1', kind: 'mob', enemyName: 'Орк-воин', enemyType: 'orc_axe', hp: 208, goldReward: 11 },
          { id: 's1-w2', kind: 'mob', enemyName: 'Скуф-налётчик', enemyType: 'orc_axe', hp: 245, goldReward: 13 },
          { id: 's1-w3', kind: 'boss', enemyName: 'Лёня: Египетская Сила', enemyType: 'orc_boss', hp: 527, goldReward: 38, timerSec: 25 },
        ],
      },
      {
        stageNumber: 2,
        name: 'Сумрачная чаща',
        biome: 'ruins',
        waves: [
          { id: 's2-w1', kind: 'mob', enemyName: 'Кибер-Орк 67', enemyType: 'orc_assassin', hp: 460, goldReward: 22 },
          { id: 's2-w2', kind: 'miniboss', enemyName: 'Костяной Гарольд', enemyType: 'skeleton', hp: 620, goldReward: 28 },
          { id: 's2-w3', kind: 'boss', enemyName: 'Лорд Могну', enemyType: 'orc_boss', hp: 1150, goldReward: 65, timerSec: 30 },
        ],
      },
      {
        stageNumber: 3,
        name: 'Кальдера пламени',
        biome: 'lava',
        waves: [
          { id: 's3-w1', kind: 'mob', enemyName: 'Страж кальдеры', enemyType: 'skeleton', hp: 920, goldReward: 42 },
          { id: 's3-w2', kind: 'boss', enemyName: 'Король слизи', enemyType: 'slime_king', hp: 1850, goldReward: 110, timerSec: 32 },
        ],
      },
    ],
    quests: [
      { id: 'q1', title: 'Убейте 2 врагов с помощью дракона.', kind: 'kill_dragon', target: 2, rewardGold: 15 },
      { id: 'q2', title: 'Убейте одного босса.', kind: 'kill_boss', target: 1, rewardGold: 30 },
      { id: 'q3', title: 'Прокачайте героя или дракона 2 раза.', kind: 'upgrade_hero', target: 2, rewardGold: 45 },
      { id: 'q4', title: 'Дойдите до этапа 2 и одолейте 3 врагов.', kind: 'kill_any', target: 3, rewardGold: 60 },
    ],
    introCutscene: [
      {
        id: 'c1',
        speaker: 'Богиня Аурелия',
        side: 'right',
        avatarId: 'goddess',
        text: 'Солейн, будь осторожна. Надвигается отряд нежити.',
        highlightWord: 'Солейн',
      },
      {
        id: 'c2',
        speaker: 'Солейн',
        side: 'left',
        avatarId: 'mage',
        text: 'Благодарю за предупреждение, богиня. Я готова к битве!',
      },
    ],
    midCutscenes: [
      {
        id: 'm1',
        afterStage: 1,
        afterBoss: true,
        unlockHeroId: 'balthazar',
        lines: [
          {
            id: 'm1-1',
            speaker: 'Вермилион',
            side: 'left',
            avatarId: 'dragon',
            text: 'Еще один герой в беде! Нужно ему помочь.',
          },
          {
            id: 'm1-2',
            speaker: 'Бальтазар',
            side: 'right',
            avatarId: 'paladin',
            text: 'Спасибо, Солейн и дракон! Мой пылающий клинок с вами.',
          },
        ],
      },
    ],
  };
}

export const FIRESTONE_CATALOG_GAME: CatalogGame = {
  id: 'firestone-idle-rpg',
  title: 'Firestone: Кликер Idle RPG',
  authorNick: 'sber_rpg_studio',
  version: 'v9.1',
  updatedAt: '12.12',
  status: 'Опубликовано',
  template: 'clicker',
  categories: ['all', 'recommended', 'top', 'new', 'clicker'],
  theme: 'forest',
  rating: 98,
  badge: 'Топ',
  plays: 2480,
  likes: 615,
  durationSec: 180,
  coverTone: '#1B2D24',
  coverInk: '#FCE7F3',
  coverMotif: 'firestone',
  shortHook: 'Idle RPG кликер с кат-сценами, драконом Вермилионом, героями, заданиями и боссами волн.',
  featured: true,
  manifest: {
    schema: 1,
    template: 'clicker',
    title: 'Firestone: Кликер Idle RPG',
    theme: 'forest',
    hero: { skin: 'pixel-knight', name: 'Солейн' },
    clicker: {
      resourceName: 'Золото',
      resourceCode: 'GLD',
      targetScore: 500,
      basePerClick: 42,
      upgrades: [
        { id: 'u1', name: 'Огонь Вермилиона', cost: 12, perClick: 25, perSec: 12 },
        { id: 'u2', name: 'Кристалл Солейн', cost: 18, perClick: 10, perSec: 24 },
      ],
    },
    idleRpg: createStarterIdleRpgConfig(),
    rules: [
      { when: 'click:arena', then: 'dragon:fireball' },
      { when: 'kill:boss_1', then: 'cutscene:recruit_paladin' },
      { when: 'quest:complete', then: 'reward:gold' },
    ],
    limits: { maxNodes: 16, maxPlaySeconds: 180 },
  },
};
