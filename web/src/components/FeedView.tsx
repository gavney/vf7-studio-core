import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronUp, ChevronDown, Heart, RefreshCw } from 'lucide-react';
import type { CatalogGame, HeroSkin } from '../types/game';
import { apiClient } from '../api/client';
import { PlayableGameStage } from './PlayableGameStage';

interface FeedViewProps {
  games: CatalogGame[];
  activeSkin: HeroSkin;
  likedIds: string[];
  onToggleLike: (id: string) => void;
  onRemix: (game: CatalogGame) => void;
  onRefreshFeed: () => void;
  onRewardCoins: (amount: number) => void;
}

export const FeedView: React.FC<FeedViewProps> = ({
  games,
  activeSkin,
  likedIds,
  onToggleLike,
  onRemix,
  onRefreshFeed,
  onRewardCoins,
}) => {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [swipesCount, setSwipesCount] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const [dismissedBreak, setDismissedBreak] = useState(false);

  const current = games[index] ?? games[0];
  const nextGame = games[(index + 1) % games.length];
  const isLiked = likedIds.includes(current.id);

  const go = (delta: number) => {
    setIndex((prev) => (prev + delta + games.length) % games.length);
    setSwipesCount((c) => c + 1);
    setReportOpen(false);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-2 sm:px-6 pt-2 sm:pt-4 pb-6 space-y-3 sm:space-y-4">
      {swipesCount >= 4 && !dismissedBreak && (
        <div className="surface-panel px-3 sm:px-4 py-2 flex items-center justify-between gap-3 text-[12.5px]">
          <span className="text-[var(--text-secondary)]">
            Просмотрено{' '}
            <span className="font-mono-num font-semibold text-[var(--text-primary)]">
              {swipesCount}
            </span>{' '}
            игр подряд. Сделайте короткий перерыв.
          </span>
          <button
            type="button"
            onClick={() => setDismissedBreak(true)}
            className="text-[12px] font-medium text-[var(--accent)] cursor-pointer shrink-0"
          >
            Скрыть
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">
        {/* Главная сцена игры: максимальная ширина на десктопе и телефоне */}
        <div className="lg:col-span-9 xl:col-span-10 order-1 min-w-0">
          <div
            className={`surface-panel p-2 sm:p-4 flex flex-col gap-2 sm:gap-3 ${
              current.template === 'arcade'
                ? 'min-h-[420px] lg:min-h-[calc(100vh-112px)]'
                : 'h-[500px] sm:h-[620px] lg:h-[calc(100vh-112px)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-[4px] bg-[var(--bg-recessed)] text-[var(--text-primary)] shrink-0">
                  {String(index + 1).padStart(2, '0')}/
                  {String(games.length).padStart(2, '0')}
                </span>
                <span className="text-[13px] sm:text-[14px] font-semibold text-[var(--text-primary)] truncate">
                  {current.title}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline font-mono-num text-[11.5px] text-[var(--text-muted)]">
                  {current.authorNick} · {current.version}
                </span>
                <button
                  type="button"
                  onClick={() => navigate(`/game/${encodeURIComponent(current.id)}`)}
                  className="lg:hidden h-7 px-2.5 rounded-[4px] bg-[var(--accent)] text-white text-[11.5px] font-medium cursor-pointer"
                >
                  Открыть
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col">
              <PlayableGameStage
                game={current}
                activeSkin={activeSkin}
                onWin={() => onRewardCoins(25)}
              />
            </div>

            <div className="text-[11.5px] sm:text-[12px] text-[var(--text-secondary)] px-1 flex items-center justify-between gap-2">
              <span className="truncate">{current.shortHook}</span>
              <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">
                0:{current.durationSec}
              </span>
            </div>
          </div>
        </div>

        {/* Компактная панель управления, действий и очереди */}
        <div className="lg:col-span-3 xl:col-span-2 flex flex-col gap-2.5 order-2">
          <div className="surface-panel p-1.5 grid grid-cols-2 lg:grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => go(-1)}
              className="h-10 sm:h-9 px-3 rounded-[6px] bg-[var(--bg-recessed)] lg:bg-transparent hover:bg-[var(--bg-recessed)] text-[var(--text-primary)] text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
              <span>Назад</span>
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="h-10 sm:h-9 px-3 rounded-[6px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12.5px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
              <span>Далее</span>
            </button>
          </div>

          <div className="surface-panel p-2 grid grid-cols-2 lg:grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => onToggleLike(current.id)}
              className={`h-9 px-3 rounded-[6px] text-[12.5px] font-medium flex items-center justify-between gap-2 border cursor-pointer ${
                isLiked
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Heart
                  className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`}
                />
                Нравится
              </span>
              <span className="font-mono-num text-[11px]">
                {current.likes + (isLiked ? 1 : 0)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate(`/game/${encodeURIComponent(current.id)}`)}
              className="btn-primary h-9 px-3 text-[12.5px] font-medium cursor-pointer text-center lg:text-left"
            >
              На весь экран →
            </button>

            <button
              type="button"
              onClick={() => onRemix(current)}
              className="btn-secondary h-9 px-3 text-[12.5px] font-medium cursor-pointer text-center lg:text-left"
            >
              Сделать ремикс
            </button>

            <button
              type="button"
              onClick={onRefreshFeed}
              className="btn-secondary h-9 px-3 text-[12px] font-medium flex items-center justify-center lg:justify-start gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Обновить</span>
            </button>

            <button
              type="button"
              onClick={() => setReportOpen((v) => !v)}
              className="col-span-2 lg:col-span-1 h-8 px-3 rounded-[6px] text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-recessed)] cursor-pointer text-center lg:text-left"
            >
              Сообщить о проблеме
            </button>
          </div>

          <div className="surface-panel p-2.5 space-y-2">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-1.5">
              <span className="text-[11.5px] font-semibold text-[var(--text-primary)]">
                Следующая игра
              </span>
              <span className="font-mono-num text-[10.5px] text-[var(--accent)]">
                ~2 КБ
              </span>
            </div>
            <button
              type="button"
              onClick={() => go(1)}
              className="w-full p-2 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-left flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-[var(--text-primary)] truncate">
                  {nextGame.title}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {nextGame.authorNick} · {nextGame.version}
                </div>
              </div>
              <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[var(--accent)] text-white shrink-0">
                {nextGame.rating}
              </span>
            </button>
          </div>
        </div>
      </div>

      {reportOpen && (
        <div className="surface-panel p-4 max-w-lg mx-auto space-y-2.5">
          {reportedIds.includes(current.id) ? (
            <div className="text-[13px] font-medium text-[var(--accent)]">
              Обращение отправлено в очередь модератора.
            </div>
          ) : (
            <>
              <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                Укажите причину обращения по игре «{current.title}»
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  'Непроходимый уровень',
                  'Неподходящее изображение',
                  'Некорректный текст',
                ].map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      apiClient.reportGame(current.id, reason);
                      setReportedIds((prev) => [...prev, current.id]);
                    }}
                    className="btn-secondary px-3 py-1.5 text-[12px] cursor-pointer"
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
