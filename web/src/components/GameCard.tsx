import React from 'react';
import { Heart, Play, ThumbsUp, Trash2, Zap } from 'lucide-react';
import type { CatalogGame } from '../types/game';
import { getGameCoverUrl } from '../utils/coverArt';
import { GameCoverArt } from './GameCoverArt';
import { ARCADE_SPRITE_PRESETS, renderSpriteDataUrl } from '../data/arcadeSprites';

interface GameCardProps {
  game: CatalogGame;
  isLiked: boolean;
  onPlay: (game: CatalogGame) => void;
  onToggleLike: (id: string) => void;
  onRemix: (game: CatalogGame) => void;
  canRemix?: boolean;
  canDelete?: boolean;
  onDelete?: (game: CatalogGame) => void;
  wide?: boolean;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  isLiked,
  onPlay,
  onToggleLike,
  onRemix,
  canRemix = true,
  canDelete = false,
  onDelete,
  wide = false,
}) => {
  const coverUrl = getGameCoverUrl(game.id);

  return (
    <article className={`flex flex-col group ${wide ? 'sm:col-span-2' : ''}`}>
      {/* Полноразмерная скруглённая обложка (как в Яндекс Играх) */}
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
        className={`relative w-full rounded-[14px] overflow-hidden cursor-pointer border border-[var(--border-subtle)] group-hover:border-[#21A038] transition-all duration-150 group-hover:-translate-y-0.5 shadow-xs group-hover:shadow-md ${
          wide ? 'aspect-[16/7.6]' : 'aspect-[16/10]'
        }`}
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={game.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : game.template === 'arcade' && game.manifest.arcade ? (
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
            return (
              <div
                className="w-full h-full flex items-center justify-between px-4 select-none relative overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${lvl?.bg ?? game.coverTone} 0%, #102419 100%)`,
                }}
              >
                <img
                  src={renderSpriteDataUrl(pSp, 0, 4)}
                  alt={pSp.name}
                  className="w-14 h-14 object-contain drop-shadow"
                  style={{ imageRendering: pSp.image ? 'auto' : 'pixelated' }}
                />
                <img
                  src={renderSpriteDataUrl(gSp, 0, 3)}
                  alt={gSp.name}
                  className="w-8 h-8 object-contain"
                  style={{ imageRendering: gSp.image ? 'auto' : 'pixelated' }}
                />
                <img
                  src={renderSpriteDataUrl(eSp, 0, 4)}
                  alt={eSp.name}
                  className="w-14 h-14 object-contain drop-shadow"
                  style={{ imageRendering: eSp.image ? 'auto' : 'pixelated' }}
                />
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

        {/* Верхний левый бейдж (Топовая / Новое / быстрый старт) */}
        {game.badge ? (
          <span
            className={`absolute top-2 left-2 px-2 py-0.5 rounded-[7px] text-[10.5px] font-bold shadow-xs ${
              game.badge === 'Топ' || game.badge === 'Выбор редакции'
                ? 'bg-[#F5C431] text-[#142119]'
                : game.badge === 'Ремикс'
                  ? 'bg-[#21A038] text-white'
                  : 'bg-[#262626]/85 text-white'
            }`}
          >
            {game.badge === 'Топ' ? 'Топовая' : game.badge}
          </span>
        ) : (
          <span className="absolute top-2 left-2 w-6 h-6 rounded-[7px] bg-[#18221C]/75 text-[#F5C431] flex items-center justify-center">
            <Zap className="w-3.5 h-3.5 fill-current" />
          </span>
        )}

        {/* Рейтинг в нижнем левом углу — сберовский зелёный */}
        <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-[6px] bg-[#21A038] text-white font-mono-num text-[11px] font-bold shadow-xs">
          {game.rating}
        </span>

        {/* Кнопка удаления для админа / модератора / автора — поверх hover-слоя (z-30) */}
        {canDelete && onDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(game);
            }}
            title="Удалить игру"
            aria-label={`Удалить игру ${game.title}`}
            className="absolute top-2 right-2 z-30 h-7 px-2.5 rounded-[7px] bg-[#C62828] hover:bg-[#A61D1D] text-white text-[11px] font-semibold opacity-95 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center gap-1 shadow-md cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Удалить
          </button>
        )}

        {/* Ховер-действия в духе Яндекс Игр */}
        <div className="absolute inset-0 z-20 bg-[#1A1A1A]/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
          <span className="h-8 px-3.5 rounded-full bg-white text-[#262626] text-[12px] font-semibold flex items-center gap-1.5 shadow">
            <Play className="w-3.5 h-3.5 fill-current text-[#21A038]" />
            Играть
          </span>
          {canRemix && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemix(game);
              }}
              className="h-8 px-2.5 rounded-full bg-[#21A038] hover:bg-[#1B872E] text-white text-[11.5px] font-medium cursor-pointer shadow"
            >
              Ремикс
            </button>
          )}
        </div>

        {/* Быстрый лайк справа при наведении */}
        <div className="absolute right-2 bottom-2 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike(game.id);
            }}
            aria-label="Нравится"
            className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer shadow ${
              isLiked
                ? 'bg-[#21A038] text-white'
                : 'bg-white/95 text-[#595959] hover:text-[#21A038]'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Компактная строка под обложкой (без тяжёлой белой рамки) */}
      <div className="px-1 pt-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onPlay(game)}
          className="text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] truncate text-left cursor-pointer flex-1 min-w-0"
        >
          {game.title}
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          {canDelete && onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(game);
              }}
              title="Удалить игру"
              aria-label={`Удалить игру ${game.title}`}
              className="p-1 rounded hover:bg-[#FCE8E6] text-[#94A3B8] hover:text-[#C62828] cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleLike(game.id)}
            aria-label="В избранное"
            className={`shrink-0 flex items-center gap-1 font-mono-num text-[11px] cursor-pointer ${
              isLiked ? 'text-[#21A038] font-semibold' : 'text-[var(--text-muted)] hover:text-[#21A038]'
            }`}
          >
            <Heart className={`w-3 h-3 ${isLiked ? 'fill-current' : ''}`} />
            <span>{game.likes + (isLiked ? 1 : 0)}</span>
          </button>
        </div>
      </div>
    </article>
  );
};
