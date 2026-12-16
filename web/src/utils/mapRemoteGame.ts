import type { RemoteGameRecord } from '../api/client';
import type { CatalogGame, CoverMotif, GameTemplate } from '../types/game';

const THEME_VISUALS: Record<
  CatalogGame['theme'],
  { tone: string; ink: string; motif: CoverMotif }
> = {
  space: { tone: '#24302B', ink: '#C4DEC9', motif: 'crater' },
  forest: { tone: '#2E4335', ink: '#D4E6D6', motif: 'flask' },
  castle: { tone: '#5A4335', ink: '#EDE0D4', motif: 'gate' },
  winter: { tone: '#39464E', ink: '#DCE6EB', motif: 'express' },
  robots: { tone: '#343A40', ink: '#DDE2E6', motif: 'gears' },
};

const TEMPLATE_MOTIFS: Partial<Record<GameTemplate, CoverMotif>> = {
  obby: 'crater',
  quest: 'map',
  merge: 'flask',
  clicker: 'bakery',
  runner: 'runner',
  match: 'match',
  dressup: 'garage',
  builder: 'farm',
  construct: 'construct',
  clinic: 'clinic',
  arcade: 'gears',
  game3d: 'world3d',
};

export function mapRemoteGameToCatalog(r: RemoteGameRecord): CatalogGame {
  const vis = THEME_VISUALS[r.theme] ?? THEME_VISUALS.space;
  return {
    id: r.id,
    title: r.manifest.title,
    authorNick: r.author_nick,
    version: r.version,
    updatedAt: '11.12',
    status: r.status === 'published' ? 'Опубликовано' : 'На проверке',
    template: r.template,
    categories: [
      'all',
      'recommended',
      'new',
      r.template,
      ...(r.theme === 'space' ? ['space' as const] : []),
    ],
    theme: r.theme,
    rating: r.rating,
    badge: r.version_number > 1 ? 'Ремикс' : 'Новое',
    plays: r.plays,
    likes: r.likes,
    durationSec: 45,
    coverTone: vis.tone,
    coverInk: vis.ink,
    coverMotif: TEMPLATE_MOTIFS[r.template] ?? vis.motif,
    shortHook: `Шаблон: ${r.template.toUpperCase()} · Версия ${r.version}`,
    manifest: r.manifest,
  };
}
