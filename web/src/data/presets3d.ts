import type { CatalogGame, World3DConfig, World3DGenre } from '../types/game';

export function buildLocalWorld3D(idea: string, genreOverride?: World3DGenre): World3DConfig {
  const low = idea.toLowerCase();
  const genre: World3DGenre =
    genreOverride ??
    (/гон|дрифт|болид|машин|авто|f1|ралли/.test(low)
      ? 'racing3d'
      : /майнкрафт|крафт|шахт|воксел|копа|алмаз/.test(low)
        ? 'craft3d'
        : /раннер|бег|сабвей|полос/.test(low)
          ? 'runner3d'
          : /космолет|космолёт|истребител|астероид|орбит|галакт/.test(low) && !/паркур|обби|шутер/.test(low)
            ? 'space3d'
            : /шутер|стрел|лазертаг|кс|cs|даст|dust|арен|зомб|босс|первого лица|fps/.test(low)
              ? 'shooter3d'
              : 'obby3d');

  const sky = /косм|орбит|галакт|звезд|звёзд/.test(low)
    ? 'space'
    : /зим|снег|лед|лёд/.test(low)
      ? 'winter'
      : /кибер|неон|робот|дрон/.test(low)
        ? 'cyber'
        : /лав|вулкан|огон/.test(low)
          ? 'lava'
          : /даст|пустын|песок/.test(low)
            ? 'sunset'
            : 'day';

  const heroModel = /косм|астронавт/.test(low)
    ? 'm3d-hero-astronaut'
    : /рыцар|замок|меч/.test(low)
      ? 'm3d-hero-knight'
      : /кот/.test(low)
        ? 'm3d-pet-cat'
        : /робот|кибер/.test(low)
          ? 'm3d-hero-robot'
          : 'm3d-hero-platformer';

  if (genre === 'racing3d') {
    return {
      genre: 'racing3d',
      subtitle: '3D гоночный заезд на трассе: обгоняй соперников, жми Пробел для нитро!',
      controlsHint: 'A/D или ◀/▶ — руль, W/S — газ/тормоз, Пробел — нитро',
      cameraMode: 'chase',
      skyPreset: sky === 'day' ? 'sunset' : sky,
      groundTexture: 'tex-asphalt',
      wallTexture: 'tex-race-curb',
      heroModel: /будущ|кибер|неон/.test(low) ? 'm3d-car-future' : 'm3d-car-race',
      enemyModel: 'm3d-car-police',
      bossModel: 'm3d-car-firetruck',
      collectibleModel: 'm3d-coin',
      goalModel: 'm3d-flag-checkers',
      propModels: ['m3d-tree-pine', 'm3d-building-skyscraper', 'm3d-building-city'],
      physics: { gravity: 24, jumpForce: 10, moveSpeed: 22, playerHp: 5 },
      goalType: 'finish_race',
      targetScore: 300,
      targetDistance: 260,
      platforms: [],
      collectibles: [
        { x: -3.5, y: 1, z: -26, kind: 'coin', value: 25, model: 'm3d-coin' },
        { x: 3.5, y: 1, z: -52, kind: 'nitro', value: 40, model: 'm3d-star' },
        { x: 0, y: 1, z: -84, kind: 'coin', value: 25, model: 'm3d-coin' },
        { x: -3.5, y: 1, z: -120, kind: 'nitro', value: 40, model: 'm3d-star' },
        { x: 3.5, y: 1, z: -165, kind: 'coin', value: 30, model: 'm3d-coin' },
        { x: 0, y: 1, z: -210, kind: 'nitro', value: 45, model: 'm3d-star' },
      ],
      enemies: [
        { x: -3.5, y: 0, z: -38, hp: 3, speed: 11, behavior: 'patrol', model: 'm3d-car-taxi', name: 'Такси' },
        { x: 3.5, y: 0, z: -72, hp: 3, speed: 12.5, behavior: 'patrol', model: 'm3d-car-sports', name: 'Спорткар' },
        { x: 0, y: 0, z: -108, hp: 3, speed: 13.5, behavior: 'patrol', model: 'm3d-car-police', name: 'Перехватчик' },
      ],
      obstacles: [
        { x: 0, y: 0, z: -32, w: 1.5, h: 1.4, d: 2.2, kind: 'crate', model: 'm3d-cone' },
        { x: 3.5, y: 0, z: -64, w: 1.8, h: 1.4, d: 2.2, kind: 'crate', model: 'm3d-barrier' },
        { x: -3.5, y: 0, z: -96, w: 1.5, h: 1.4, d: 2.2, kind: 'crate', model: 'm3d-cone' },
        { x: 0, y: 0, z: -145, w: 1.8, h: 1.4, d: 2.2, kind: 'crate', model: 'm3d-barrier' },
        { x: 3.5, y: 0, z: -190, w: 1.5, h: 1.4, d: 2.2, kind: 'crate', model: 'm3d-cone' },
      ],
      dialogues: [
        { trigger: 'start', speaker: 'Штурман GT', text: '3D-трасса открыта! Обгоняй трафик и активируй нитро на Пробел.' },
      ],
    };
  }

  if (genre === 'shooter3d') {
    const isDust = /даст|dust|кс|cs|пустын/.test(low);
    return {
      genre: 'shooter3d',
      subtitle: '3D тактический лазертаг на арене с укрытиями и финальным боссом!',
      controlsHint: 'WASD — бег, мышь — обзор, ЛКМ / Пробел — выстрел, V — вид 1P/3P',
      cameraMode: /первого лица|fps/.test(low) ? 'first_person' : 'third_person',
      skyPreset: isDust ? 'sunset' : sky === 'day' ? 'cyber' : sky,
      groundTexture: isDust ? 'tex-sand' : 'tex-cyber-grid',
      wallTexture: isDust ? 'tex-retro-wall-sand' : 'tex-metal-bunker',
      heroModel,
      enemyModel: 'm3d-enemy-flying',
      bossModel: 'm3d-enemy-orc',
      collectibleModel: 'm3d-star',
      goalModel: 'm3d-flag',
      propModels: ['m3d-crate', 'm3d-barrel', 'm3d-target'],
      physics: { gravity: 24, jumpForce: 10, moveSpeed: 9.5, playerHp: 6 },
      goalType: 'defeat_all',
      targetScore: 350,
      targetDistance: 100,
      platforms: [],
      collectibles: [
        { x: -7, y: 1.2, z: -8, kind: 'medkit', value: 2, model: 'm3d-heart' },
        { x: 7, y: 1.2, z: -8, kind: 'coin', value: 35, model: 'm3d-coin' },
        { x: 0, y: 1.2, z: -15, kind: 'star', value: 45, model: 'm3d-star' },
      ],
      enemies: [
        { x: -9, y: 0, z: -12, hp: 3, speed: 4.2, behavior: 'shooter', model: 'm3d-enemy-flying', name: 'Дрон Альфа' },
        { x: 9, y: 0, z: -12, hp: 3, speed: 4.2, behavior: 'shooter', model: 'm3d-enemy-flying', name: 'Дрон Бета' },
        { x: -5, y: 0, z: -20, hp: 4, speed: 4.6, behavior: 'chase', model: 'm3d-enemy-skeleton', name: 'Штурмовик' },
        { x: 0, y: 0, z: -24, hp: 10, speed: 3.6, behavior: 'shooter', model: 'm3d-enemy-orc', boss: true, name: 'Босс Сектора' },
      ],
      obstacles: [
        { x: -7, y: 0, z: -5, w: 2.4, h: 2.4, d: 2.4, kind: 'crate', model: 'm3d-crate' },
        { x: 7, y: 0, z: -5, w: 2.4, h: 2.4, d: 2.4, kind: 'crate', model: 'm3d-crate' },
        { x: 0, y: 0, z: -2, w: 5.5, h: 2.6, d: 1.6, kind: 'wall', tex: isDust ? 'tex-retro-wall-sand' : 'tex-metal-bunker' },
        { x: -12, y: 0, z: -14, w: 2.2, h: 2.4, d: 2.2, kind: 'crate', model: 'm3d-barrel' },
        { x: 12, y: 0, z: -14, w: 2.2, h: 2.4, d: 2.2, kind: 'crate', model: 'm3d-barrel' },
        { x: -16, y: 0, z: -18, w: 2.6, h: 5.0, d: 2.6, kind: 'building', model: isDust ? 'm3d-cactus' : 'm3d-tower-castle' },
        { x: 16, y: 0, z: -18, w: 2.6, h: 5.0, d: 2.6, kind: 'building', model: isDust ? 'm3d-cactus' : 'm3d-tower-castle' },
      ],
      dialogues: [
        { trigger: 'start', speaker: 'Командир', text: 'Используй ящики как укрытия и стреляй ЛКМ или Пробелом! Клавиша V — вид от 1-го лица.' },
      ],
    };
  }

  if (genre === 'craft3d') {
    const blocks: World3DConfig['obstacles'] = [];
    for (let x = -6; x <= 6; x += 2) {
      for (let z = -6; z <= 6; z += 2) {
        if (Math.abs(x) + Math.abs(z) <= 2) continue;
        if ((x + z) % 4 === 0) {
          blocks.push({ x, y: 0, z, w: 1.9, h: 1.9, d: 1.9, kind: 'crate', tex: 'tex-vx-ore-diamond' });
        } else if ((x * 2 + z) % 6 === 0) {
          blocks.push({ x, y: 0, z, w: 1.9, h: 1.9, d: 1.9, kind: 'crate', tex: 'tex-vx-brick-red' });
        }
      }
    }
    blocks.push(
      { x: -10, y: 0, z: -10, w: 2.2, h: 4.5, d: 2.2, kind: 'tree', model: 'm3d-tree-oak' },
      { x: 10, y: 0, z: -10, w: 2.2, h: 4.5, d: 2.2, kind: 'tree', model: 'm3d-tree-oak' },
      { x: -10, y: 0, z: 10, w: 2.2, h: 4.5, d: 2.2, kind: 'tree', model: 'm3d-tree-pine' },
      { x: 10, y: 0, z: 10, w: 2.2, h: 4.5, d: 2.2, kind: 'tree', model: 'm3d-tree-pine' }
    );
    return {
      genre: 'craft3d',
      subtitle: '3D воксельный мир: добывай алмазную руду, строй блоки и отбивайся от мобов!',
      controlsHint: 'WASD — движение, Пробел — прыжок, ЛКМ / F — сломать блок, ПКМ / B — поставить блок, V — 1P/3P',
      cameraMode: 'third_person',
      skyPreset: sky,
      groundTexture: 'tex-vx-dirt-grass',
      wallTexture: 'tex-vx-oak-log',
      heroModel: 'm3d-hero-robot',
      enemyModel: 'm3d-enemy-zombie',
      bossModel: 'm3d-enemy-skeleton',
      collectibleModel: 'm3d-jewel',
      goalModel: 'm3d-chest',
      propModels: ['m3d-tree-oak', 'm3d-crate'],
      physics: { gravity: 24, jumpForce: 10.5, moveSpeed: 8.5, playerHp: 6 },
      goalType: 'mine_target',
      targetScore: 200,
      targetDistance: 100,
      platforms: [],
      collectibles: [
        { x: -4, y: 1.2, z: -4, kind: 'jewel', value: 40, model: 'm3d-jewel' },
        { x: 4, y: 1.2, z: -4, kind: 'jewel', value: 40, model: 'm3d-jewel' },
        { x: -4, y: 1.2, z: 4, kind: 'jewel', value: 40, model: 'm3d-jewel' },
        { x: 4, y: 1.2, z: 4, kind: 'star', value: 50, model: 'm3d-star' },
      ],
      enemies: [
        { x: -9, y: 0, z: -8, hp: 3, speed: 3.4, behavior: 'chase', model: 'm3d-enemy-zombie', name: 'Зомби' },
        { x: 9, y: 0, z: -8, hp: 3, speed: 3.6, behavior: 'chase', model: 'm3d-enemy-skeleton', name: 'Скелет' },
      ],
      obstacles: blocks,
      dialogues: [
        { trigger: 'start', speaker: 'Мастер Крафта', text: 'Нажимай ЛКМ (или F), чтобы добывать алмазные блоки, и B / ПКМ — чтобы строить!' },
      ],
    };
  }

  if (genre === 'space3d') {
    return {
      genre: 'space3d',
      subtitle: '3D звёздный истребитель: уклоняйся от метеоритов и разгроми флот НЛО!',
      controlsHint: 'WASD — манёвры, Пробел / ЛКМ — лазер, Shift — ускорение',
      cameraMode: 'chase',
      skyPreset: 'space',
      groundTexture: 'tex-space-stars',
      wallTexture: 'tex-cyber-grid',
      heroModel: 'm3d-space-racer',
      enemyModel: 'm3d-enemy-alien',
      bossModel: 'm3d-space-cargo',
      collectibleModel: 'm3d-jewel',
      goalModel: 'm3d-flag',
      propModels: ['m3d-rock-space', 'm3d-rock-crystal'],
      physics: { gravity: 2, jumpForce: 10, moveSpeed: 14, playerHp: 6 },
      goalType: 'defeat_all',
      targetScore: 300,
      targetDistance: 240,
      platforms: [],
      collectibles: [
        { x: -4, y: 4, z: -28, kind: 'jewel', value: 35, model: 'm3d-jewel' },
        { x: 5, y: 6, z: -56, kind: 'star', value: 45, model: 'm3d-star' },
        { x: 0, y: 5, z: -86, kind: 'medkit', value: 2, model: 'm3d-heart' },
      ],
      enemies: [
        { x: -5, y: 4, z: -40, hp: 3, speed: 5, behavior: 'shooter', model: 'm3d-enemy-alien', name: 'НЛО-1' },
        { x: 6, y: 5, z: -65, hp: 4, speed: 5.5, behavior: 'shooter', model: 'm3d-enemy-flying', name: 'Дрон' },
        { x: 0, y: 6, z: -102, hp: 10, speed: 4, behavior: 'shooter', model: 'm3d-space-cargo', boss: true, name: 'Флагман НЛО' },
      ],
      obstacles: [
        { x: -6, y: 3, z: -22, w: 2.2, h: 2.2, d: 2.2, kind: 'rock', model: 'm3d-rock-space' },
        { x: 4, y: 5, z: -45, w: 2.6, h: 2.6, d: 2.6, kind: 'ring', model: 'm3d-star' },
        { x: 6, y: 4, z: -72, w: 2.4, h: 2.4, d: 2.4, kind: 'rock', model: 'm3d-rock-space' },
      ],
      dialogues: [
        { trigger: 'start', speaker: 'Бортовой ИИ', text: 'Лазеры заряжены! Сбей все корабли НЛО и их флагман!' },
      ],
    };
  }

  if (genre === 'runner3d') {
    return {
      genre: 'runner3d',
      subtitle: '3D забег по 3 полосам: прыгай через барьеры и собирай звёзды!',
      controlsHint: 'A/D или ◀/▶ — смена полосы, Пробел — прыжок',
      cameraMode: 'chase',
      skyPreset: sky,
      groundTexture: 'tex-cyber-grid',
      wallTexture: 'tex-metal-bunker',
      heroModel,
      enemyModel: 'm3d-enemy-flying',
      bossModel: 'm3d-enemy-orc',
      collectibleModel: 'm3d-coin',
      goalModel: 'm3d-flag',
      propModels: ['m3d-arcade-machine', 'm3d-tree-pine'],
      physics: { gravity: 28, jumpForce: 11.5, moveSpeed: 15.5, playerHp: 4 },
      goalType: 'finish_race',
      targetScore: 240,
      targetDistance: 210,
      platforms: [],
      collectibles: Array.from({ length: 14 }, (_, i) => ({
        x: ((i % 3) - 1) * 3,
        y: i % 4 === 0 ? 2.4 : 1.0,
        z: -16 - i * 13,
        kind: (i % 5 === 0 ? 'star' : 'coin') as 'star' | 'coin',
        value: 25,
        model: i % 5 === 0 ? 'm3d-star' : 'm3d-coin',
      })),
      enemies: [],
      obstacles: Array.from({ length: 11 }, (_, i) => ({
        x: (((i + 1) % 3) - 1) * 3,
        y: 0,
        z: -24 - i * 16,
        w: 2.0,
        h: 1.3,
        d: 1.4,
        kind: 'hazard' as const,
        model: i % 2 === 0 ? 'm3d-barrier' : 'm3d-spikes',
      })),
      dialogues: [
        { trigger: 'start', speaker: 'Тренер 3D', text: 'Беги по трём полосам, перепрыгивай барьеры на Пробел!' },
      ],
    };
  }

  // obby3d
  const platTex = sky === 'winter' ? 'tex-ice' : sky === 'space' || sky === 'cyber' ? 'tex-cyber-grid' : 'tex-vx-dirt-grass';
  return {
    genre: 'obby3d',
    subtitle: '3D полоса препятствий: движущиеся платформы, батуты, пилы и портал финиша!',
    controlsHint: 'WASD — бег, Пробел (×2) — двойной прыжок, мышь / Q,E — поворот камеры, V — 1P/3P',
    cameraMode: 'third_person',
    skyPreset: sky,
    groundTexture: sky === 'lava' ? 'tex-lava' : sky === 'space' ? 'tex-space-deep-blue' : 'tex-grass',
    wallTexture: 'tex-brick-castle',
    heroModel,
    enemyModel: sky === 'space' ? 'm3d-enemy-alien' : 'm3d-enemy-flying',
    bossModel: 'm3d-enemy-orc',
    collectibleModel: 'm3d-coin',
    goalModel: 'm3d-flag',
    propModels: ['m3d-spring', 'm3d-saw', 'm3d-flag'],
    physics: { gravity: 24, jumpForce: 10.8, moveSpeed: 8.8, playerHp: 5 },
    goalType: 'reach_goal',
    targetScore: 200,
    targetDistance: 60,
    platforms: [
      { x: 0, y: 0, z: 0, w: 7, h: 1.2, d: 7, kind: 'solid', tex: platTex },
      { x: 0, y: 0.9, z: -8, w: 4.5, h: 1, d: 4.5, kind: 'solid', tex: platTex },
      { x: 4.5, y: 1.7, z: -14.5, w: 4.2, h: 1, d: 4.2, kind: 'moving', tex: 'tex-sber-neon', moveAxis: 'x', moveRange: 3, moveSpeed: 1.5 },
      { x: 0, y: 2.5, z: -21.5, w: 5.5, h: 1, d: 5.5, kind: 'checkpoint', tex: 'tex-checker-finish' },
      { x: -4.2, y: 3.1, z: -28.5, w: 4, h: 1, d: 4, kind: 'bounce', tex: 'tex-candy-stripes' },
      { x: -4.2, y: 5.9, z: -35.5, w: 4.8, h: 1, d: 4.8, kind: 'solid', tex: platTex },
      { x: 1, y: 6.7, z: -42.5, w: 4.4, h: 1, d: 4.4, kind: 'moving', tex: 'tex-sber-neon', moveAxis: 'z', moveRange: 2.5, moveSpeed: 1.4 },
      { x: 1, y: 7.5, z: -50.5, w: 7.5, h: 1.2, d: 7.5, kind: 'goal', tex: 'tex-checker-finish' },
    ],
    collectibles: [
      { x: 0, y: 2.2, z: -8, kind: 'coin', value: 25, model: 'm3d-coin' },
      { x: 4.5, y: 3.1, z: -14.5, kind: 'star', value: 35, model: 'm3d-star' },
      { x: 0, y: 3.9, z: -21.5, kind: 'jewel', value: 40, model: 'm3d-jewel' },
      { x: -4.2, y: 7.3, z: -35.5, kind: 'star', value: 45, model: 'm3d-star' },
      { x: 1, y: 8.9, z: -50.5, kind: 'key', value: 50, model: 'm3d-key' },
    ],
    enemies: [
      { x: 1, y: 8.1, z: -49, hp: 3, speed: 2.5, behavior: 'patrol', model: sky === 'space' ? 'm3d-enemy-alien' : 'm3d-enemy-flying', name: 'Страж Финиша' },
    ],
    obstacles: [
      { x: 0, y: 3.1, z: -21.5, w: 1.5, h: 1.5, d: 1.5, kind: 'hazard', model: 'm3d-saw' },
      { x: -4.2, y: 6.5, z: -35.5, w: 1.4, h: 1.4, d: 1.4, kind: 'hazard', model: 'm3d-spikes' },
      { x: -9, y: 0, z: -14, w: 3, h: 5, d: 3, kind: 'tree', model: sky === 'space' ? 'm3d-rock-crystal' : 'm3d-tree-pine' },
      { x: 10, y: 2, z: -32, w: 3, h: 5, d: 3, kind: 'tree', model: sky === 'space' ? 'm3d-rock-space' : 'm3d-tower-castle' },
    ],
    dialogues: [
      { trigger: 'start', speaker: 'Гид 3D', text: 'Прыгай к финишному порталу! Двойной пробел — двойной прыжок, батут подбросит ввысь.' },
    ],
  };
}

export const SHOWCASE_3D_GAMES: CatalogGame[] = [
  {
    id: 'game3d-cosmo-obby',
    title: '3D Космо-Обби: Прыжок на Орбиту',
    authorNick: 'sber_pro',
    version: 'v1.0',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'game3d',
    categories: ['all', 'new', 'recommended', 'top', 'game3d', 'space'],
    theme: 'space',
    rating: 99,
    badge: 'Выбор редакции',
    plays: 940,
    likes: 312,
    durationSec: 120,
    coverTone: '#0B1D17',
    coverInk: '#86EFAC',
    coverMotif: 'world3d',
    shortHook: 'Настоящий 3D-паркур на Three.js: астронавт, батуты, движущиеся платформы и портал финиша!',
    manifest: {
      schema: 1,
      template: 'game3d',
      title: '3D Космо-Обби: Прыжок на Орбиту',
      theme: 'space',
      hero: { skin: 'cosmo-cat', name: 'Астронавт Сбер' },
      world3d: buildLocalWorld3D('3д космический паркур с батутами и чекпоинтами', 'obby3d'),
      achievements: [
        { id: 'obby3d_mid', title: 'Орбитальный прыгун', description: 'Первые звёзды собраны на 3D-трассе', trigger: 'Очки 50+', rewardCoins: 15 },
        { id: 'obby3d_win', title: 'Покоритель 3D Обби', description: 'Финишный портал на орбите достигнут', trigger: 'Финиш', rewardCoins: 30 },
      ],
      rules: [{ when: 'reach:goal', then: 'win' }],
      limits: { maxNodes: 16, maxPlaySeconds: 180 },
    },
  },
  {
    id: 'game3d-neon-racing',
    title: '3D Гонки Сбер GT: Неон-Трасса',
    authorNick: 'kosmokot',
    version: 'v1.0',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'game3d',
    categories: ['all', 'new', 'recommended', 'top', 'game3d'],
    theme: 'robots',
    rating: 98,
    badge: 'Топ',
    plays: 860,
    likes: 274,
    durationSec: 110,
    coverTone: '#111827',
    coverInk: '#38BDF8',
    coverMotif: 'world3d',
    shortHook: 'Трёхмерные гонки на футуристичном болиде: обгоняй соперников, собирай нитро и лети к финишу!',
    manifest: {
      schema: 1,
      template: 'game3d',
      title: '3D Гонки Сбер GT: Неон-Трасса',
      theme: 'robots',
      hero: { skin: 'sber-bot', name: 'Пилот GT' },
      world3d: buildLocalWorld3D('3д ночные гонки на футуристичном болиде с нитро', 'racing3d'),
      achievements: [
        { id: 'race3d_turbo', title: '3D Форсаж', description: 'Уверенная гонка и сбор бонусов на трассе', trigger: 'Очки 50+', rewardCoins: 15 },
        { id: 'race3d_win', title: 'Чемпион Сбер GT 3D', description: 'Победный финиш под клетчатой аркой', trigger: 'Финиш', rewardCoins: 30 },
      ],
      rules: [{ when: 'reach:goal', then: 'win' }],
      limits: { maxNodes: 16, maxPlaySeconds: 180 },
    },
  },
  {
    id: 'game3d-laser-arena',
    title: '3D Лазертаг Арена: Сектор Dust',
    authorNick: 'sber_pro',
    version: 'v1.0',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'game3d',
    categories: ['all', 'new', 'recommended', 'game3d'],
    theme: 'castle',
    rating: 97,
    badge: 'Новое',
    plays: 780,
    likes: 245,
    durationSec: 150,
    coverTone: '#2B1F16',
    coverInk: '#FDBA74',
    coverMotif: 'world3d',
    shortHook: '3D-экшен от 1-го и 3-го лица (клавиша V): укрытия-ящики, радар, дроны и босс в финале!',
    manifest: {
      schema: 1,
      template: 'game3d',
      title: '3D Лазертаг Арена: Сектор Dust',
      theme: 'castle',
      hero: { skin: 'pixel-knight', name: 'Тактик 3D' },
      world3d: buildLocalWorld3D('3д шутер лазертаг на карте даст с укрытиями и боссом', 'shooter3d'),
      achievements: [
        { id: 'fps3d_hit', title: 'Точный прицел', description: 'Первые противники выведены из строя в 3D', trigger: 'Очки 50+', rewardCoins: 15 },
        { id: 'fps3d_win', title: 'Герой 3D Арены', description: 'Все дроны и командир сектора побеждены', trigger: 'Победа', rewardCoins: 30 },
      ],
      rules: [{ when: 'reach:goal', then: 'win' }],
      limits: { maxNodes: 16, maxPlaySeconds: 180 },
    },
  },
  {
    id: 'game3d-voxel-craft',
    title: '3D Крафт-Долина: Алмазная Шахта',
    authorNick: 'sber_pro',
    version: 'v1.0',
    updatedAt: 'сегодня',
    status: 'Опубликовано',
    template: 'game3d',
    categories: ['all', 'new', 'recommended', 'game3d'],
    theme: 'forest',
    rating: 96,
    badge: 'Новое',
    plays: 690,
    likes: 210,
    durationSec: 160,
    coverTone: '#183322',
    coverInk: '#6EE7B7',
    coverMotif: 'world3d',
    shortHook: '3D-воксельный мир: добывай алмазную руду, ставь свои блоки и отбивайся от зомби и скелетов!',
    manifest: {
      schema: 1,
      template: 'game3d',
      title: '3D Крафт-Долина: Алмазная Шахта',
      theme: 'forest',
      hero: { skin: 'sber-bot', name: 'Крафтер' },
      world3d: buildLocalWorld3D('3д майнкрафт добыча алмазов и стройка блоков', 'craft3d'),
      achievements: [
        { id: 'craft3d_ore', title: '3D Шахтёр', description: 'Добыты первые алмазные блоки', trigger: 'Очки 50+', rewardCoins: 15 },
        { id: 'craft3d_win', title: 'Мастер Крафт-Долины', description: 'Собрано достаточно алмазов для победы', trigger: 'Цель добычи', rewardCoins: 30 },
      ],
      rules: [{ when: 'reach:goal', then: 'win' }],
      limits: { maxNodes: 16, maxPlaySeconds: 180 },
    },
  },
];
