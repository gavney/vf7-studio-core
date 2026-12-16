import type { ArcadeSprite } from '../types/game';
import { EXTRA_SPRITE_PRESETS } from './arcadeAssetPack';
import { KENNEY_HD_SPRITES } from './kenneyAssets';
export {
  SPRITE_CATEGORIES,
  ASSET_META,
  getAssetCategory,
  createEntityTypeFromSprite,
  type SpriteCategory,
} from './arcadeAssetPack';
export { KENNEY_HD_SPRITES, KENNEY_ASSET_META } from './kenneyAssets';

/**
 * Reusable 12x12 pixel-art sprites for Arcade games and the Pro Level Editor.
 * Each frame is an array of equal-length strings where '.' is transparent.
 */
const BASE_SPRITE_PRESETS: ArcadeSprite[] = [
  {
    id: 'hero-shooter',
    name: 'Стрелок-оператор',
    fps: 6,
    palette: {
      H: '#2A4D3E',
      G: '#1E823A',
      S: '#F1C69B',
      E: '#141413',
      B: '#334155',
      M: '#CBD5E1',
      L: '#2DD4BF',
    },
    frames: [
      [
        '....HHHH....',
        '...HHHHHH...',
        '...SSSSSS...',
        '...SEESSS...',
        '...SSSSSS...',
        '..BBBBBBBB..',
        '.BGGGGGGGGM.',
        '.BGGGLGGGMM.',
        '..BBBBBBBB..',
        '...BB..BB...',
        '...HH..HH...',
        '..EEE..EEE..',
      ],
      [
        '....HHHH....',
        '...HHHHHH...',
        '...SSSSSS...',
        '...SEESSS...',
        '...SSSSSS...',
        '..BBBBBBBB..',
        '.BGGGGGGGGMM',
        '.BGGGLGGGB..',
        '..BBBBBBBB..',
        '..BB....BB..',
        '..HH....HH..',
        '.EEE....EEE.',
      ],
    ],
  },
  {
    id: 'hero-brawler',
    name: 'Кибер-боец',
    fps: 7,
    palette: {
      R: '#D94B38',
      S: '#F2C197',
      H: '#1E1E1C',
      E: '#141413',
      J: '#2B5B84',
      G: '#1E823A',
      W: '#F4F4F2',
    },
    frames: [
      [
        '...RRRRRR...',
        '..RRRRRRRR..',
        '...SSSSSS...',
        '...SEESSS...',
        '...SSSSSS...',
        '..JJJJJJJJ..',
        '.SSJGGGGJSS.',
        '.RRJJJJJJRR.',
        '..JJJJJJJJ..',
        '...JJ..JJ...',
        '...WW..WW...',
        '..HHH..HHH..',
      ],
      [
        '...RRRRRR...',
        '..RRRRRRRR..',
        '...SSSSSS...',
        '...SEESSS...',
        '...SSSSSS...',
        '..JJJJJJJJ..',
        '..SJGGGGJSSR',
        '..RJJJJJJSS.',
        '..JJJJJJJJ..',
        '..JJ....JJ..',
        '..WW....WW..',
        '.HHH....HHH.',
      ],
    ],
  },
  {
    id: 'hero-knight',
    name: 'Рыцарь огня',
    fps: 6,
    palette: {
      M: '#94A3B8',
      W: '#E2E8F0',
      D: '#475569',
      G: '#E89328',
      R: '#DC4B3E',
      E: '#141413',
    },
    frames: [
      [
        '....RRRR....',
        '...MMMMMM...',
        '..MWWWWWWM..',
        '..MDDEEEDM..',
        '..MMMMMMMM..',
        '.DMMMMMMMMD.',
        '.DMMGGGGMMD.',
        '.DMMMMMMMMW.',
        '..DDDDDDDD..',
        '...DD..DD...',
        '...MM..MM...',
        '..DDD..DDD..',
      ],
      [
        '....RRRR....',
        '...MMMMMM...',
        '..MWWWWWWM..',
        '..MDDEEEDM..',
        '..MMMMMMMM..',
        '.DMMMMMMMMW.',
        '.DMMGGGGMMW.',
        '.DMMMMMMMMD.',
        '..DDDDDDDD..',
        '..DD....DD..',
        '..MM....MM..',
        '.DDD....DDD.',
      ],
    ],
  },
  {
    id: 'hero-ship',
    name: 'Перехватчик S-7',
    fps: 8,
    palette: {
      W: '#E5E7EB',
      M: '#9CA3AF',
      G: '#1E823A',
      C: '#38BDF8',
      F: '#F59E0B',
      R: '#EF4444',
    },
    frames: [
      [
        '.....WW.....',
        '....WWWW....',
        '....WCCW....',
        '...WWCCWW...',
        '..WWGGGGWW..',
        '.WWGGGGGGWW.',
        'MMWGGGGGGWMM',
        'MMWWWWWWWWMM',
        '.M..WWWW..M.',
        '....F..F....',
        '....R..R....',
        '............',
      ],
      [
        '.....WW.....',
        '....WWWW....',
        '....WCCW....',
        '...WWCCWW...',
        '..WWGGGGWW..',
        '.WWGGGGGGWW.',
        'MMWGGGGGGWMM',
        'MMWWWWWWWWMM',
        '.M..WWWW..M.',
        '....R..R....',
        '....F..F....',
        '.....FF.....',
      ],
    ],
  },
  {
    id: 'enemy-drone',
    name: 'Летающий сканер',
    fps: 6,
    palette: {
      D: '#334155',
      M: '#64748B',
      R: '#EF4444',
      O: '#F97316',
      W: '#E2E8F0',
    },
    frames: [
      [
        '..MM....MM..',
        '.DDDDDDDDDD.',
        'DDMMMMMMMMDD',
        'DMWRRRRRRWMD',
        'DMWROOOORWMD',
        'DDMMMMMMMMDD',
        '.DDDDDDDDDD.',
        '..D..DD..D..',
        '.DD......DD.',
        '.D........D.',
        '............',
        '............',
      ],
      [
        '.MM......MM.',
        '.DDDDDDDDDD.',
        'DDMMMMMMMMDD',
        'DMWROOOORWMD',
        'DMWRRRRRRWMD',
        'DDMMMMMMMMDD',
        '.DDDDDDDDDD.',
        '..D..DD..D..',
        '..DD....DD..',
        '..D......D..',
        '............',
        '............',
      ],
    ],
  },
  {
    id: 'enemy-brawler',
    name: 'Уличный панк',
    fps: 6,
    palette: {
      P: '#A855F7',
      S: '#E5B28A',
      E: '#141413',
      D: '#27272A',
      R: '#DC2626',
      M: '#A1A1AA',
    },
    frames: [
      [
        '...PPPPPP...',
        '..PPPPPPPP..',
        '...SSSSSS...',
        '...SEESEE...',
        '...SSSSSS...',
        '..DDDDDDDD..',
        '.SSDRRRRDSS.',
        '.MMDDDDDDMM.',
        '..DDDDDDDD..',
        '...DD..DD...',
        '...DD..DD...',
        '..EEE..EEE..',
      ],
      [
        '...PPPPPP...',
        '..PPPPPPPP..',
        '...SSSSSS...',
        '...SEESEE...',
        '...SSSSSS...',
        '..DDDDDDDD..',
        '..SDRRRRDSSM',
        '..MDDDDDDSS.',
        '..DDDDDDDD..',
        '..DD....DD..',
        '..DD....DD..',
        '.EEE....EEE.',
      ],
    ],
  },
  {
    id: 'enemy-turret',
    name: 'Авто-турель',
    fps: 4,
    palette: {
      D: '#262626',
      M: '#737373',
      W: '#D4D4D4',
      R: '#EF4444',
      Y: '#F59E0B',
    },
    frames: [
      [
        '....DDDD....',
        '...DMMMMD...',
        '..DMWWWWMD..',
        '..DMDRRDMD..',
        'MMMMDDDDMMMM',
        'DDDDDDDDDDDD',
        '...DMMMMD...',
        '..DDDDDDDD..',
        '..DMMYYMMD..',
        '.DDDDDDDDDD.',
        '.DDDDDDDDDD.',
        '............',
      ],
      [
        '....DDDD....',
        '...DMMMMD...',
        '..DMWWWWMD..',
        '..DMDYYDMD..',
        'MMMMDDDDMMMM',
        'DDDDDDDDDDDD',
        '...DMMMMD...',
        '..DDDDDDDD..',
        '..DMMRRMMD..',
        '.DDDDDDDDDD.',
        '.DDDDDDDDDD.',
        '............',
      ],
    ],
  },
  {
    id: 'enemy-slime',
    name: 'Огненный слизень',
    fps: 5,
    palette: {
      R: '#DC2626',
      O: '#F97316',
      Y: '#FACC15',
      E: '#141413',
      W: '#FFFBEB',
    },
    frames: [
      [
        '............',
        '....RRRR....',
        '...ROOOOR...',
        '..ROOYYOOR..',
        '..ROEEROER..',
        '.ROOOWWOOOR.',
        '.ROOOOOOOOR.',
        '.RRRRRRRRRR.',
        '..RRRRRRRR..',
        '............',
        '............',
        '............',
      ],
      [
        '............',
        '............',
        '....RRRR....',
        '...ROOOOR...',
        '..ROEYYOER..',
        '.ROOOYYOOOR.',
        '.ROOOWWOOOR.',
        'RRRRRRRRRRRR',
        '.RRRRRRRRRR.',
        '............',
        '............',
        '............',
      ],
    ],
  },
  {
    id: 'enemy-flyer',
    name: 'Крылатый страж',
    fps: 8,
    palette: {
      V: '#4C1D95',
      P: '#7C3AED',
      R: '#EF4444',
      W: '#F8FAFC',
    },
    frames: [
      [
        'VV........VV',
        'VPV..PP..VPV',
        'VPPVPPPPVPPV',
        '.VPPPPPPPPV.',
        '..PPRRRPPR..',
        '...PPPPPP...',
        '...PPWWPP...',
        '....PPPP....',
        '....P..P....',
        '............',
        '............',
        '............',
      ],
      [
        '............',
        '....PPPP....',
        '...PPPPPP...',
        '..PPRRRPPR..',
        '.VPPPPPPPPV.',
        'VPPVPPPPVPPV',
        'VPV.PWWP.VPV',
        'VV..PPPP..VV',
        '....P..P....',
        '............',
        '............',
        '............',
      ],
    ],
  },
  {
    id: 'enemy-asteroid',
    name: 'Астероид',
    fps: 2,
    palette: {
      D: '#44403C',
      M: '#78716C',
      L: '#A8A29E',
    },
    frames: [
      [
        '...MMMMMM...',
        '..MMLLLLMM..',
        '.MLLMMMMMDM.',
        'MLLMDDDDDMMM',
        'MMMMDDMMMLLM',
        'MMMMDMMMMMMM',
        'MDMMMMMMMMDM',
        '.MMDDMMMDDM.',
        '..MMMMMMMM..',
        '...DDDDDD...',
        '............',
        '............',
      ],
    ],
  },
  {
    id: 'boss-mech',
    name: 'Босс-Мех ТИТАН',
    fps: 4,
    palette: {
      D: '#1F2937',
      M: '#4B5563',
      L: '#9CA3AF',
      R: '#DC2626',
      O: '#F59E0B',
      W: '#F3F4F6',
    },
    frames: [
      [
        '..DDDDDDDD..',
        '.DMMMMMMMMD.',
        'DMLLRRRRLLMD',
        'DMLROOOORLMD',
        'DDDDDDDDDDDD',
        'MMDDDDDDDDMM',
        'MMDDRRRRDDMM',
        'MMDDDDDDDDMM',
        '.DDDDDDDDDD.',
        '..DDD..DDD..',
        '..MMM..MMM..',
        '.DDDD..DDDD.',
      ],
      [
        '..DDDDDDDD..',
        '.DMMMMMMMMD.',
        'DMLLOOOORLMD',
        'DMLRRRRRRLMD',
        'DDDDDDDDDDDD',
        'MMDDDDDDDDMM',
        'MMDDRWWWRDMM',
        'MMDDDDDDDDMM',
        '.DDDDDDDDDD.',
        '.DDD....DDD.',
        '.MMM....MMM.',
        'DDDD....DDDD',
      ],
    ],
  },
  {
    id: 'tile-brick',
    name: 'Стена / Блок',
    fps: 1,
    palette: {
      D: '#3F3F46',
      M: '#52525B',
      L: '#71717A',
    },
    frames: [
      [
        'LLLLLLLLLLLL',
        'LMMMMMDMMMMM',
        'LMMMMMDMMMMM',
        'DDDDDDDDDDDD',
        'MMMDMMMMMDMM',
        'MMMDMMMMMDMM',
        'DDDDDDDDDDDD',
        'LMMMMMDMMMMM',
        'LMMMMMDMMMMM',
        'DDDDDDDDDDDD',
        'MMMDMMMMMDMM',
        'DDDDDDDDDDDD',
      ],
    ],
  },
  {
    id: 'tile-grass',
    name: 'Платформа / Земля',
    fps: 1,
    palette: {
      G: '#1E823A',
      L: '#4ADE80',
      B: '#785032',
      D: '#573620',
    },
    frames: [
      [
        'LLLLLLLLLLLL',
        'GGGGGGGGGGGG',
        'GGGBGGGGGBGG',
        'BBBBBBBBBBBB',
        'BBDBBBBBDBBB',
        'BBBBDBBBBBBB',
        'BBBBBDBBBBDB',
        'DDDDDDDDDDDD',
        'BBBBBBBBBBBB',
        'DBBBBBDBBBBB',
        'BBBBBBBBBBBB',
        'DDDDDDDDDDDD',
      ],
    ],
  },
  {
    id: 'tile-crate',
    name: 'Тех-контейнер',
    fps: 1,
    palette: {
      D: '#78350F',
      B: '#B45309',
      L: '#F59E0B',
    },
    frames: [
      [
        'DDDDDDDDDDDD',
        'DLLLLLLLLLLD',
        'DLBBBBBBBBLD',
        'DLBBLBBBBLBD',
        'DLBBBLBBLBBD',
        'DLBBBLLBBBBD',
        'DLBBBLLBBBBD',
        'DLBBBLBBLBBD',
        'DLBBLBBBBLBD',
        'DLBBBBBBBBLD',
        'DLLLLLLLLLLD',
        'DDDDDDDDDDDD',
      ],
    ],
  },
  {
    id: 'hazard-spike',
    name: 'Шипы',
    fps: 2,
    palette: {
      M: '#94A3B8',
      W: '#F8FAFC',
      R: '#EF4444',
    },
    frames: [
      [
        '............',
        '............',
        '............',
        '..R......R..',
        '..W......W..',
        '.MWM....MWM.',
        '.MWM.RR.MWM.',
        'MMWMMWWMMWMM',
        'MMMMMMMMMMMM',
        'MMMMMMMMMMMM',
        'MMMMMMMMMMMM',
        '............',
      ],
    ],
  },
  {
    id: 'item-coin',
    name: 'Энерго-жетон',
    fps: 6,
    palette: {
      O: '#D97706',
      Y: '#FACC15',
      W: '#FEF9C3',
    },
    frames: [
      [
        '....OOOO....',
        '..OOYYYYOO..',
        '.OYWWYYYYYO.',
        '.OYWYYYYYYO.',
        'OYWYYOOYYYYO',
        'OYWYYOOYYYYO',
        'OYWYYOOYYYYO',
        '.OYYYOOYYYO.',
        '.OYYYYYYYYO.',
        '..OOYYYYOO..',
        '....OOOO....',
        '............',
      ],
      [
        '.....OO.....',
        '....OYYO....',
        '...OWYYYO...',
        '...OWYYYO...',
        '...OWOYOO...',
        '...OWOYOO...',
        '...OWOYOO...',
        '...OWYYYO...',
        '...OYYYYO...',
        '....OYYO....',
        '.....OO.....',
        '............',
      ],
    ],
  },
  {
    id: 'item-medkit',
    name: 'Аптечка',
    fps: 1,
    palette: {
      D: '#CBD5E1',
      W: '#FFFFFF',
      G: '#1E823A',
    },
    frames: [
      [
        '....DDDD....',
        '...D....D...',
        '.WWWWWWWWWW.',
        'WWWWGGGGWWWW',
        'WWWWGGGGWWWW',
        'WWGGGGGGGGWW',
        'WWGGGGGGGGWW',
        'WWWWGGGGWWWW',
        'WWWWGGGGWWWW',
        'WWWWWWWWWWWW',
        '.DDDDDDDDDD.',
        '............',
      ],
    ],
  },
  {
    id: 'item-key',
    name: 'Ключ-карта',
    fps: 4,
    palette: {
      B: '#0284C7',
      C: '#38BDF8',
      W: '#E0F2FE',
      Y: '#FACC15',
    },
    frames: [
      [
        '............',
        '..CCCCCCCC..',
        '.CWWWWWWWWC.',
        '.CWYYCCCCWC.',
        '.CWYYCCCCWC.',
        '.CWWWWWWWWC.',
        '.CBBBBBBBBC.',
        '.CBBWWWWBBC.',
        '..BBBBBBBB..',
        '............',
        '............',
        '............',
      ],
    ],
  },
  {
    id: 'item-weapon',
    name: 'Энерго-усилитель',
    fps: 5,
    palette: {
      D: '#1E293B',
      M: '#64748B',
      C: '#22D3EE',
      W: '#F8FAFC',
    },
    frames: [
      [
        '............',
        '....DDDD....',
        '..DDMMMMDD..',
        '.DMCCCCCCMD.',
        '.DMWWWWWCMD.',
        '.DMCCCCCCMD.',
        '..DDMMMMDD..',
        '....DDDD....',
        '............',
        '............',
        '............',
        '............',
      ],
    ],
  },
  {
    id: 'obj-door',
    name: 'Шлюз / Дверь',
    fps: 2,
    palette: {
      D: '#334155',
      M: '#64748B',
      O: '#F59E0B',
      R: '#EF4444',
    },
    frames: [
      [
        'DDDDDDDDDDDD',
        'DMMMMMMMMMMD',
        'DMMDDDDDDMMD',
        'DMDROOOORDMD',
        'DMDRDDDDDRMD',
        'DMDROOOORDMD',
        'DMMDDDDDDMMD',
        'DMMMMMMMMMMD',
        'DMMDDDDDDMMD',
        'DMMMMMMMMMMD',
        'DMMMMMMMMMMD',
        'DDDDDDDDDDDD',
      ],
    ],
  },
  {
    id: 'obj-portal',
    name: 'Портал выхода',
    fps: 6,
    palette: {
      G: '#1E823A',
      L: '#4ADE80',
      W: '#ECFDF5',
      D: '#14532D',
    },
    frames: [
      [
        '...DDDDDD...',
        '..DGGGGGGD..',
        '.DGLLLLLLGD.',
        '.DGLWWWWLGD.',
        'DGLWWGGWWLGD',
        'DGLWGWWGWLGD',
        'DGLWGWWGWLGD',
        'DGLWWGGWWLGD',
        '.DGLWWWWLGD.',
        '.DGLLLLLLGD.',
        '..DGGGGGGD..',
        '...DDDDDD...',
      ],
      [
        '...DDDDDD...',
        '..DLLLLLLD..',
        '.DLGGGGGGDL.',
        '.DLGWWWWGDL.',
        'DLGWLLLLWGDL',
        'DLGLWGGWLWDL',
        'DLGLWGGWLWDL',
        'DLGWLLLLWGDL',
        '.DLGWWWWGDL.',
        '.DLGGGGGGDL.',
        '..DLLLLLLD..',
        '...DDDDDD...',
      ],
    ],
  },
  {
    id: 'bullet-laser',
    name: 'Лазерный заряд',
    fps: 6,
    palette: {
      C: '#22D3EE',
      W: '#F0FDFA',
      G: '#1E823A',
    },
    frames: [
      [
        '............',
        '............',
        '............',
        '....CCCC....',
        '..CCWWWWCC..',
        '..GGWWWWGG..',
        '....CCCC....',
        '............',
        '............',
        '............',
        '............',
        '............',
      ],
    ],
  },
  {
    id: 'bullet-fire',
    name: 'Огненный шар',
    fps: 6,
    palette: {
      R: '#DC2626',
      O: '#F97316',
      Y: '#FACC15',
      W: '#FFFBEB',
    },
    frames: [
      [
        '............',
        '............',
        '....RRRR....',
        '...ROOOOR...',
        '..ROYYYYOR..',
        '..ROYWWYOR..',
        '..ROYYYYOR..',
        '...ROOOOR...',
        '....RRRR....',
        '............',
        '............',
        '............',
      ],
    ],
  },
  {
    id: 'bullet-enemy',
    name: 'Вражеский плазмоид',
    fps: 6,
    palette: {
      R: '#EF4444',
      O: '#FB923C',
      W: '#FEF2F2',
    },
    frames: [
      [
        '............',
        '............',
        '....RRRR....',
        '...ROOOOR...',
        '..ROWWWWR...',
        '..ROWWWWR...',
        '...ROOOOR...',
        '....RRRR....',
        '............',
        '............',
        '............',
        '............',
      ],
    ],
  },
];

export const ARCADE_SPRITE_PRESETS: ArcadeSprite[] = [
  ...KENNEY_HD_SPRITES,
  ...BASE_SPRITE_PRESETS,
  ...EXTRA_SPRITE_PRESETS,
];

const spriteCache = new Map<string, HTMLCanvasElement>();
const dataUrlCache = new Map<string, string>();
const loadedImageCache = new Map<string, HTMLImageElement>();

export function getLoadedSpriteImage(src: string): HTMLImageElement | null {
  const cached = loadedImageCache.get(src);
  if (cached) {
    return cached.complete && cached.naturalWidth > 0 ? cached : null;
  }
  const img = new Image();
  img.src = src;
  loadedImageCache.set(src, img);
  return null;
}

export async function fileToSpriteImageDataUrl(file: File, size = 64): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Неверный формат изображения'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, size, size);
          const scale = Math.min(size / img.width, size / img.height);
          const dw = Math.max(1, Math.round(img.width * scale));
          const dh = Math.max(1, Math.round(img.height * scale));
          ctx.drawImage(
            img,
            Math.round((size - dw) / 2),
            Math.round((size - dh) / 2),
            dw,
            dh,
          );
        }
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function buildSpriteKey(sprite: ArcadeSprite, frameIdx: number, tile = false): string {
  const rows = sprite.frames[frameIdx % Math.max(1, sprite.frames.length)] ?? [];
  const pal = Object.entries(sprite.palette)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
  return `${sprite.id}|${frameIdx}|${tile ? 1 : 0}|${pal}|${rows.join('/')}`;
}

export function renderSpriteToCanvas(
  sprite: ArcadeSprite,
  frameIdx = 0,
): HTMLCanvasElement {
  const safeFrame = frameIdx % Math.max(1, sprite.frames.length);
  const key = buildSpriteKey(sprite, safeFrame);
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const rows = sprite.frames[safeFrame] ?? ['............'];
  const h = rows.length || 12;
  const w = Math.max(1, ...rows.map((r) => r.length));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const color = sprite.palette[ch];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  if (spriteCache.size > 500) spriteCache.clear();
  spriteCache.set(key, canvas);
  return canvas;
}

export function renderSpriteDataUrl(
  sprite: ArcadeSprite,
  frameIdx = 0,
  scale = 4,
): string {
  if (sprite.image) return sprite.image;
  const safeFrame = frameIdx % Math.max(1, sprite.frames.length);
  const key = `${buildSpriteKey(sprite, safeFrame)}@${scale}`;
  const existing = dataUrlCache.get(key);
  if (existing) return existing;

  const src = renderSpriteToCanvas(sprite, safeFrame);
  const out = document.createElement('canvas');
  out.width = src.width * scale;
  out.height = src.height * scale;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, out.width, out.height);
  }
  const url = out.toDataURL();
  if (dataUrlCache.size > 400) dataUrlCache.clear();
  dataUrlCache.set(key, url);
  return url;
}

export function findPresetSprite(id: string): ArcadeSprite | undefined {
  return ARCADE_SPRITE_PRESETS.find((s) => s.id === id);
}

export function cloneSpritePreset(id: string): ArcadeSprite {
  const found = findPresetSprite(id) ?? ARCADE_SPRITE_PRESETS[0];
  return {
    id: found.id,
    name: found.name,
    fps: found.fps,
    palette: { ...found.palette },
    frames: found.frames.map((f) => [...f]),
    ...(found.image ? { image: found.image } : {}),
  };
}
