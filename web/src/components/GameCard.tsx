import React from 'react';
import { Heart, Play } from 'lucide-react';
import type { CatalogGame } from '../types/game';
import { GameCoverArt } from './GameCoverArt';
import { ARCADE_SPRITE_PRESETS, renderSpriteDataUrl } from '../data/arcadeSprites';

interface GameCardProps {
  game: CatalogGame;
  isLiked: boolean;
  onPlay: (game: CatalogGame) => void;
  onToggleLike: (id: string) => void;
  onRemix: (game: CatalogGame) => void;
  wide?: boolean;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  isLiked,
  onPlay,
  onToggleLike,
  onRemix,
  wide = false,
}) => {
  return (
    <article
      className={`surface-card p-2 flex flex-col group ${
        wide ? 'sm:col-span-2' : ''
      }`}
    >
      {/* Превью обложки (пропорции Яндекс Игр, строгие скругления 6px) */}
      <div
        onClick={() => onPlay(game)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPlay(game);
          }
        }}
        className={`relative w-full rounded-[12px] overflow-hidden cursor-pointer border border-[var(--border-subtle)] ${
          wide ? 'aspect-[16/7.6]' : 'aspect-[16/10]'
        }`}
      >
        {game.template === 'arcade' && game.manifest.arcade ? (
          (() => {
            const aw = game.manifest.arcade;
            const lvl = aw.levels[0];
            const findSp = (kind: string) => {
              const t = aw.types.find((x) => x.kind === kind);
              return (
                aw.sprites.find((s) => s.id === t?.sprite) ??
                ARCADE_SPRITE_PRESETS.find((s) => s.id === t?.sprite)
              );
            };
            const pSp = findSp('player') ?? ARCADE_SPRITE_PRESETS[0];
            const eSp = findSp('enemy') ?? ARCADE_SPRITE_PRESETS[4];
            const gSp = findSp('pickup') ?? findSp('goal') ?? ARCADE_SPRITE_PRESETS[15];
            const bulletSp = findSp('bullet');
            return (
              <div
                className="w-full h-full flex flex-col justify-between p-3 select-none relative overflow-hidden"
                style={{
                  backgroundColor: lvl?.bg ?? game.coverTone,
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              >
                <div className="flex items-center justify-end">
                  <span className="font-mono-num text-[9.5px] uppercase px-1.5 py-0.5 rounded-[3px] bg-black/55 text-[#A8B5AD] border border-white/10">
                    {aw.levels.length} ур.
                  </span>
                </div>
                <div className="flex items-center justify-between my-auto px-3 gap-2">
                  <img
                    src={renderSpriteDataUrl(pSp, 0, 4)}
                    alt={pSp.name}
                    className="w-14 h-14 object-contain drop-shadow"
                    style={{ imageRendering: pSp.image ? 'auto' : 'pixelated' }}
                  />
                  <div className="flex items-center gap-1.5">
                    {bulletSp && (
                      <img
                        src={renderSpriteDataUrl(bulletSp, 0, 3)}
                        alt={bulletSp.name}
                        className="w-6 h-6 object-contain"
                        style={{ imageRendering: bulletSp.image ? 'auto' : 'pixelated' }}
                      />
                    )}
                    <img
                      src={renderSpriteDataUrl(gSp, 0, 3)}
                      alt={gSp.name}
                      className="w-7 h-7 object-contain"
                      style={{ imageRendering: gSp.image ? 'auto' : 'pixelated' }}
                    />
                  </div>
                  <img
                    src={renderSpriteDataUrl(eSp, 0, 4)}
                    alt={eSp.name}
                    className="w-14 h-14 object-contain drop-shadow"
                    style={{ imageRendering: eSp.image ? 'auto' : 'pixelated' }}
                  />
                </div>
                <div className="h-2 w-full rounded-[2px] bg-[#1E823A]/60" />
              </div>
            );
          })()
        ) : (
          <GameCoverArt
            motif={game.coverMotif}
            tone={game.coverTone}
            ink={game.coverInk}
            title={game.title}
          />
        )}

        {game.badge && (
          <span
            className={`absolute top-2 left-2 px-1.5 py-0.5 rounded-[4px] text-[10px] font-semibold ${
              game.badge === 'Топ' || game.badge === 'Выбор редакции'
                ? 'bg-[#E5B82A] text-[#141413]'
                : 'bg-[#1B1C1F]/85 text-[#F2F3F5] border border-white/15'
            }`}
          >
            {game.badge === 'Топ' ? 'Топовая' : game.badge}
          </span>
        )}

        {/* Табличный рейтинг в стиле Яндекс Игр в сбер-зелёном акценте */}
        <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-[4px] bg-[var(--accent)] text-[#F9F8F6] font-mono-num text-[11px] font-semibold">
          {game.rating}
        </span>

        {/* Действия по наведению */}
        <div className="absolute inset-0 bg-[#141E18]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
          <span className="px-3.5 py-1.5 rounded-full bg-[var(--bg-panel)] text-[var(--text-primary)] text-[12px] font-semibold flex items-center gap-1.5 shadow-sm">
            <Play className="w-3.5 h-3.5 fill-current text-[var(--accent)]" />
            Играть
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemix(game);
            }}
            className="px-3 py-1.5 rounded-full bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[12px] font-medium shadow-sm cursor-pointer"
          >
            Ред.
          </button>
        </div>

        <button
          type="button"
          title="Отметить"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike(game.id);
          }}
          className={`absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center border transition-opacity cursor-pointer ${
            isLiked
              ? 'bg-[var(--bg-panel)] text-[var(--accent)] border-[var(--accent-border)] opacity-100'
              : 'bg-[#141E18]/55 text-[#FFFFFF] border-white/25 opacity-0 group-hover:opacity-100'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Чистое название на всю ширину карточки */}
      <div className="pt-2 px-1 pb-0.5">
        <button
          type="button"
          onClick={() => onPlay(game)}
          className="w-full text-left text-[13px] font-semibold text-[var(--text-primary)] leading-snug line-clamp-1 hover:text-[var(--accent)] transition-colors cursor-pointer"
          title={game.title}
        >
          {game.title}
        </button>
      </div>
    </article>
  );
};
