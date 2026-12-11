import React, { useMemo, useState } from 'react';
import type { ArcadeSprite } from '../types/game';
import {
  ARCADE_SPRITE_PRESETS,
  SPRITE_CATEGORIES,
  getAssetCategory,
  renderSpriteDataUrl,
  type SpriteCategory,
} from '../data/arcadeSprites';

interface AssetLibraryPanelProps {
  onAddSprite: (presetId: string) => void;
  onCreateObjectFromPreset: (presetId: string) => void;
}

export const AssetLibraryPanel: React.FC<AssetLibraryPanelProps> = ({
  onAddSprite,
  onCreateObjectFromPreset,
}) => {
  const [category, setCategory] = useState<SpriteCategory | 'all'>('all');
  const [styleFilter, setStyleFilter] = useState<'all' | 'hd' | 'pixel'>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: 0, hd: 0, pixel: 0 };
    for (const cat of SPRITE_CATEGORIES) map[cat.id] = 0;
    for (const sp of ARCADE_SPRITE_PRESETS) {
      if (sp.image) map.hd += 1;
      else map.pixel += 1;
      if (styleFilter === 'hd' && !sp.image) continue;
      if (styleFilter === 'pixel' && sp.image) continue;
      map.all += 1;
      const c = getAssetCategory(sp.id);
      map[c] = (map[c] ?? 0) + 1;
    }
    return map;
  }, [styleFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ARCADE_SPRITE_PRESETS.filter((sp: ArcadeSprite) => {
      if (styleFilter === 'hd' && !sp.image) return false;
      if (styleFilter === 'pixel' && sp.image) return false;
      if (category !== 'all' && getAssetCategory(sp.id) !== category) return false;
      if (q && !sp.name.toLowerCase().includes(q) && !sp.id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [category, styleFilter, query]);

  return (
    <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            Стандартная библиотека ассетов ({ARCADE_SPRITE_PRESETS.length})
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            HD-спрайты Kenney CC0 + пиксель-арт: добавьте спрайт или сразу создайте игровой объект
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] p-0.5 text-[11px]">
            {(
              [
                ['all', `Все (${ARCADE_SPRITE_PRESETS.length})`],
                ['hd', `HD PNG (${counts.hd})`],
                ['pixel', `Пиксель (${counts.pixel})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStyleFilter(k)}
                className={`h-6 px-2 rounded-[4px] cursor-pointer ${
                  styleFilter === k
                    ? 'bg-[var(--accent)] text-white font-medium'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск ассета..."
            className="h-7 px-2.5 w-44 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] text-[12px] text-[var(--text-primary)]"
          />
        </div>
      </div>

      {/* Фильтры по категориям */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={`h-7 px-2.5 rounded-[5px] text-[11.5px] font-medium border cursor-pointer ${
            category === 'all'
              ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
              : 'bg-[var(--bg-recessed)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
          }`}
        >
          Все <span className="font-mono opacity-80">{counts.all}</span>
        </button>
        {SPRITE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`h-7 px-2.5 rounded-[5px] text-[11.5px] font-medium border cursor-pointer ${
              category === cat.id
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-[var(--bg-recessed)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            {cat.label} <span className="font-mono opacity-80">{counts[cat.id] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Сетка ассетов */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8 gap-2 max-h-[380px] overflow-y-auto pr-1">
        {filtered.map((sp) => (
          <div
            key={sp.id}
            className="bg-[var(--bg-recessed)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[6px] p-2 flex flex-col items-center gap-1.5"
          >
            <div className="w-12 h-12 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center">
              <img
                src={renderSpriteDataUrl(sp, 0, 3)}
                alt={sp.name}
                className="w-10 h-10 object-contain"
                style={{ imageRendering: sp.image ? 'auto' : 'pixelated' }}
              />
            </div>
            <div className="w-full text-center text-[11px] font-medium text-[var(--text-primary)] truncate" title={sp.name}>
              {sp.name}
            </div>
            <div className="w-full grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onAddSprite(sp.id)}
                title="Добавить только спрайт в проект"
                className="h-6 px-1 bg-[var(--bg-panel)] hover:bg-[var(--border-subtle)] border border-[var(--border-strong)] rounded-[4px] text-[10px] text-[var(--text-secondary)] cursor-pointer truncate"
              >
                + Спрайт
              </button>
              <button
                type="button"
                onClick={() => onCreateObjectFromPreset(sp.id)}
                title="Создать игровой объект и поставить на сцену"
                className="h-6 px-1 bg-[#1E823A] hover:bg-[#166B2F] text-white rounded-[4px] text-[10px] font-medium cursor-pointer truncate"
              >
                + Объект
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
