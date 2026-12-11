import React, { useEffect, useState } from 'react';
import { ArrowLeft, Heart } from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';
import type { CatalogGame, HeroSkin } from '../types/game';
import { apiClient, type LineageData, type VersionRecord } from '../api/client';
import { downloadGameAsHtml } from '../utils/exportHtml';
import { PlayableGameStage } from './PlayableGameStage';

interface GamePageProps {
  games: CatalogGame[];
  currentNick: string;
  activeSkin: HeroSkin;
  likedIds: string[];
  onToggleLike: (id: string) => void;
  onRemix: (game: CatalogGame) => void;
  onEdit: (game: CatalogGame) => void;
  onRollbackGame: (game: CatalogGame) => void;
  onRewardCoins: (amount: number) => void;
  onRecordRecent: (id: string) => void;
}

export const GamePage: React.FC<GamePageProps> = ({
  games,
  currentNick,
  activeSkin,
  likedIds,
  onToggleLike,
  onRemix,
  onEdit,
  onRollbackGame,
  onRewardCoins,
  onRecordRecent,
}) => {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();

  const game = games.find((g) => g.id === gameId) ?? null;

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [versions, setVersions] = useState<VersionRecord[]>([]);
  const [currentVerId, setCurrentVerId] = useState<number | null>(null);
  const [lineage, setLineage] = useState<LineageData | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreen) setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  useEffect(() => {
    setDetailsOpen(false);
    setShowJson(false);
    setVersions([]);
    setLineage(null);
    if (!game) return;
    onRecordRecent(game.id);
    apiClient.recordPlay(game.id, false);
    apiClient.fetchVersions(game.id).then((res) => {
      if (res) {
        setVersions(res.versions);
        setCurrentVerId(res.current_version_id);
      }
    });
    apiClient.fetchLineage(game.id).then((lin) => {
      if (lin) setLineage(lin);
    });
  }, [game?.id]);

  if (!game) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="heading-tight text-[22px] font-semibold text-[var(--text-primary)]">
          Игра не найдена
        </h1>
        <p className="text-[13.5px] text-[var(--text-muted)]">
          Возможно, ссылка устарела или проект ещё не опубликован.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="btn-primary h-9 px-4 text-[13px] font-medium cursor-pointer"
        >
          Вернуться в каталог
        </button>
      </div>
    );
  }

  const isLiked = likedIds.includes(game.id);
  const isAuthor = game.authorNick === currentNick;

  const handleRollback = async (ver: VersionRecord) => {
    const res = await apiClient.rollbackVersion(game.id, ver.id, currentNick);
    if (res) {
      setCurrentVerId(ver.id);
      onRollbackGame({
        ...game,
        title: res.manifest.title,
        version: res.version,
        manifest: res.manifest,
      });
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-2.5 sm:px-6 py-3 sm:py-4 flex flex-col gap-3 sm:gap-4">
      {/* Компактная верхняя панель страницы игры */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] px-3 sm:px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] hover:bg-[var(--border-subtle)] text-[12.5px] font-medium text-[var(--text-primary)] flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Каталог
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="heading-tight font-semibold text-[18px] text-[var(--text-primary)] truncate">
                {game.title}
              </h1>
              <span className="font-mono-num px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-recessed)] text-[var(--text-secondary)] text-[11px]">
                {game.version}
              </span>
              <span className="text-[12px] text-[var(--text-muted)] hidden sm:inline">
                @{game.authorNick}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleLike(game.id)}
            className={`h-8 px-3 rounded-[6px] text-[12.5px] font-medium flex items-center gap-1.5 border cursor-pointer ${
              isLiked
                ? 'bg-[var(--accent-soft)] text-[#1E823A] border-[var(--accent-border)]'
                : 'bg-[var(--bg-recessed)] text-[var(--text-secondary)] border-[var(--border-strong)] hover:border-[#A8A8A0]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
            <span className="font-mono-num">{game.likes + (isLiked ? 1 : 0)}</span>
          </button>

          {isAuthor && (
            <button
              type="button"
              onClick={() => onEdit(game)}
              className="h-8 px-3 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] hover:bg-[var(--border-subtle)] text-[12.5px] font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Редактировать
            </button>
          )}

          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="h-8 px-3 rounded-[6px] bg-[#141413] hover:bg-[#2A2A27] text-[#F4F4F2] text-[12.5px] font-medium cursor-pointer"
          >
            На весь экран
          </button>

          <button
            type="button"
            onClick={() => onRemix(game)}
            className="h-8 px-3 rounded-[6px] bg-[#1E823A] hover:bg-[#166B2F] text-[var(--text-inverse)] text-[12.5px] font-medium cursor-pointer"
          >
            Открыть / Ремикс
          </button>

          <button
            type="button"
            onClick={() => setDetailsOpen((v) => !v)}
            className="h-8 px-3 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] hover:bg-[var(--border-subtle)] text-[12.5px] text-[var(--text-secondary)] cursor-pointer"
          >
            {detailsOpen ? 'Скрыть детали' : 'Правила и JSON'}
          </button>
        </div>
      </div>

      {/* Единая игровая сцена (в окне страницы или на весь экран) */}
      <div
        className={
          fullscreen
            ? 'fixed inset-0 z-50 bg-[#141413] text-[#F4F4F2] p-3 sm:p-5 flex flex-col gap-3'
            : 'w-full max-w-[1160px] mx-auto'
        }
      >
        {fullscreen && (
          <div className="flex items-center justify-between gap-3 border-b border-[#2C2C29] pb-2">
            <div className="flex items-center gap-3">
              <span className="text-[15px] font-semibold">{game.title}</span>
              <span className="font-mono-num text-[11px] text-[#9E9E98]">
                @{game.authorNick} · Esc для выхода
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="h-8 px-3 rounded-[6px] bg-[#242422] border border-[#444440] text-[12px] text-[#F4F4F2] cursor-pointer"
            >
              Свернуть (Esc)
            </button>
          </div>
        )}
        <div
          className={
            fullscreen
              ? 'flex-1 min-h-0 flex flex-col justify-center max-w-[1320px] w-full mx-auto'
              : game.template === 'arcade'
                ? 'w-full'
                : 'w-full min-h-[480px] sm:min-h-[540px] flex'
          }
        >
          <PlayableGameStage
            game={game}
            activeSkin={activeSkin}
            fullscreen={fullscreen}
            onWin={() => {
              apiClient.recordPlay(game.id, true);
              onRewardCoins(25);
            }}
          />
        </div>
      </div>

      {/* Скрываемая панель деталей, правил, экспорта и версий */}
      {detailsOpen && (
        <div className="w-full max-w-[1080px] mx-auto bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 space-y-3 text-[12.5px]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
            <p className="text-[var(--text-secondary)]">{game.shortHook}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadGameAsHtml(game)}
                className="h-7 px-2.5 rounded-[4px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[11.5px] font-medium cursor-pointer"
              >
                Скачать HTML
              </button>
              <button
                type="button"
                onClick={() => setShowJson((v) => !v)}
                className="h-7 px-2.5 rounded-[4px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[11.5px] font-medium cursor-pointer"
              >
                {showJson ? 'Скрыть JSON' : 'Показать JSON'}
              </button>
            </div>
          </div>

          {game.manifest.rules.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {game.manifest.rules.map((r, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)]"
                >
                  <div className="font-mono-num text-[11px] text-[#1E823A]">{r.when}</div>
                  <div className="text-[12px] text-[var(--text-primary)] mt-0.5">{r.then}</div>
                </div>
              ))}
            </div>
          )}

          {(game.remixedFrom || lineage?.remixed_from || (lineage?.remixes.length ?? 0) > 0) && (
            <div className="text-[12px] text-[var(--text-secondary)] flex flex-wrap gap-3">
              {(lineage?.remixed_from || game.remixedFrom) && (
                <span>
                  Основа ремикса:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {lineage?.remixed_from?.title ?? game.remixedFrom}
                  </strong>
                </span>
              )}
              {lineage && lineage.remixes.length > 0 && (
                <span>Дочерних ремиксов: {lineage.remixes.length}</span>
              )}
            </div>
          )}

          {versions.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {versions.map((ver) => {
                const isCurrent = ver.id === currentVerId;
                return (
                  <button
                    key={ver.id}
                    type="button"
                    disabled={isCurrent || !isAuthor}
                    onClick={() => handleRollback(ver)}
                    className={`px-2 py-1 rounded-[4px] font-mono-num text-[11px] border ${
                      isCurrent
                        ? 'bg-[var(--accent-soft)] text-[#1E823A] border-[var(--accent-border)]'
                        : 'bg-[var(--bg-recessed)] text-[var(--text-secondary)] border-[var(--border-strong)]'
                    }`}
                  >
                    {ver.version}
                  </button>
                );
              })}
            </div>
          )}

          {showJson && (
            <pre className="p-3 rounded-[6px] bg-[#141413] text-[#D7E6DA] font-mono-num text-[11px] overflow-x-auto max-h-60">
              {JSON.stringify(game.manifest, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
