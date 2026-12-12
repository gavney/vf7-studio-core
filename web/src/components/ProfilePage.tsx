import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { AgeMode, CatalogGame, HeroSkin } from '../types/game';
import { StudioView } from './StudioView';
import ProArcadeEditor from './ProArcadeEditor';
import { GameCard } from './GameCard';

export type ProfileSubTab = 'overview' | 'create' | 'studio';

interface ProfilePageProps {
  currentNick: string;
  onSwitchNick: (nick: string, mode?: AgeMode) => void;
  ageMode: AgeMode;
  onChangeAgeMode: (m: AgeMode) => void;
  activeSkin: HeroSkin;
  coins: number;
  games: CatalogGame[];
  likedIds: string[];
  onToggleLike: (id: string) => void;
  onPlayGame: (game: CatalogGame) => void;
  onRemixGame: (game: CatalogGame) => void;
  onEditGame: (game: CatalogGame) => void;
  remixSource: CatalogGame | null;
  editSource: CatalogGame | null;
  aiQuotaLeft: number;
  aiQuotaMax: number;
  onConsumeAiQuota: () => boolean;
  onPublishGame: (game: CatalogGame) => void;
  onUpdateGame: (game: CatalogGame) => void;
  onOpenGigaChat?: (mode: 'create' | 'pick') => void;
  defaultSubTab?: ProfileSubTab;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  currentNick,
  onSwitchNick,
  ageMode,
  onChangeAgeMode,
  activeSkin,
  coins,
  games,
  likedIds,
  onToggleLike,
  onPlayGame,
  onRemixGame,
  onEditGame,
  remixSource,
  editSource,
  aiQuotaLeft,
  aiQuotaMax,
  onConsumeAiQuota,
  onPublishGame,
  onUpdateGame,
  onOpenGigaChat,
  defaultSubTab = 'overview',
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab') as ProfileSubTab | null;
  const [subTab, setSubTab] = useState<ProfileSubTab>(paramTab ?? defaultSubTab);
  const [customNick, setCustomNick] = useState('');

  useEffect(() => {
    if (paramTab && (paramTab === 'overview' || paramTab === 'create' || paramTab === 'studio')) {
      setSubTab(paramTab);
    } else {
      setSubTab(defaultSubTab);
    }
  }, [paramTab, defaultSubTab]);

  useEffect(() => {
    if (
      editSource?.template === 'arcade' ||
      editSource?.manifest.idleRpg ||
      remixSource?.manifest.idleRpg
    ) {
      setSubTab('create');
    } else if (editSource || remixSource) {
      setSubTab('studio');
    }
  }, [editSource, remixSource]);

  const switchTab = (next: ProfileSubTab) => {
    setSubTab(next);
    setSearchParams(next === 'overview' ? {} : { tab: next });
  };

  const myGames = games.filter((g) => g.authorNick === currentNick);
  const likedGames = games.filter((g) => likedIds.includes(g.id));

  return (
    <div className="w-full min-h-[calc(100vh-56px)] flex flex-col">
      {/* Компактная полоса профиля и переключения редакторов */}
      <div className="bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] px-2.5 sm:px-5 py-2.5">
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="w-8 h-8 rounded-[6px] font-mono-num text-[11px] font-semibold flex items-center justify-center shrink-0"
              style={{ backgroundColor: activeSkin.swatch, color: activeSkin.ink }}
            >
              {activeSkin.code}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                  @{currentNick}
                </span>
                <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-recessed)] text-[var(--text-secondary)]">
                  {ageMode === 'wizard' ? '6–9 лет' : '10–13 лет'}
                </span>
                <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                  {coins} мон · ИИ {aiQuotaLeft}/{aiQuotaMax}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['overview', `Профиль и мои игры (${myGames.length})`],
                ['create', 'Создать игру'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => switchTab(k)}
                className={`h-8 px-3.5 rounded-[6px] text-[12.5px] font-medium border cursor-pointer ${
                  subTab === k
                    ? k === 'create'
                      ? 'bg-[#1E823A] text-[var(--text-inverse)] border-[#1E823A]'
                      : 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-recessed)] text-[var(--text-secondary)] border-[var(--border-strong)] hover:bg-[var(--border-subtle)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Содержимое выбранного раздела */}
      {subTab === 'create' && (
        <div className="flex-1 w-full">
          <ProArcadeEditor
            currentNick={currentNick}
            activeSkin={activeSkin}
            editSource={
              editSource?.template === 'arcade' || editSource?.manifest.idleRpg
                ? editSource
                : remixSource?.manifest.idleRpg
                  ? remixSource
                  : null
            }
            presets={games}
            aiQuotaLeft={aiQuotaLeft}
            onConsumeAiQuota={onConsumeAiQuota}
            onPublishGame={(g) => {
              onPublishGame(g);
            }}
            onUpdateGame={onUpdateGame}
          />
        </div>
      )}

      {subTab === 'studio' && (
        <div className="flex-1 w-full">
          <StudioView
            currentNick={currentNick}
            ageMode={ageMode}
            onChangeAgeMode={onChangeAgeMode}
            activeSkin={activeSkin}
            remixSource={remixSource}
            editSource={editSource}
            aiQuotaLeft={aiQuotaLeft}
            onConsumeAiQuota={onConsumeAiQuota}
            onPublishGame={onPublishGame}
            onUpdateGame={onUpdateGame}
            onOpenGigaChat={onOpenGigaChat}
          />
        </div>
      )}

      {subTab === 'overview' && (
        <div className="w-full px-2.5 sm:px-5 py-4 sm:py-6 space-y-6 sm:space-y-8">
          <section className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] px-3.5 sm:px-5 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
            <h2 className="heading-tight text-[18px] font-semibold text-[var(--text-primary)]">
              Конструктор игр
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => switchTab('create')}
                className="btn-primary h-9 px-4 text-[13px] font-semibold cursor-pointer"
              >
                Создать игру
              </button>
              <button
                type="button"
                onClick={() => switchTab('studio')}
                className="btn-secondary h-9 px-3 text-[12.5px] font-medium cursor-pointer"
              >
                Шаблоны
              </button>
            </div>
          </section>

          {/* Переключение аккаунта и возрастного режима */}
          <section className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-[var(--text-secondary)] mr-1">Профиль (без ПДн):</span>
              {[
                { nick: 'kosmokot', label: '@kosmokot (Мастер)', mode: 'master' as AgeMode },
                { nick: 'masha_09', label: '@masha_09 (Волшебник)', mode: 'wizard' as AgeMode },
              ].map((acc) => (
                <button
                  key={acc.nick}
                  type="button"
                  onClick={() => onSwitchNick(acc.nick, acc.mode)}
                  className={`h-8 px-3 rounded-[6px] text-[12px] border cursor-pointer ${
                    currentNick === acc.nick
                      ? 'bg-[var(--accent-soft)] text-[#1E823A] border-[var(--accent-border)] font-medium'
                      : 'bg-[var(--bg-recessed)] text-[var(--text-primary)] border-[var(--border-strong)]'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onChangeAgeMode(ageMode === 'wizard' ? 'master' : 'wizard')}
                className="h-8 px-3 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[12px] text-[var(--text-secondary)] cursor-pointer"
              >
                Режим: {ageMode === 'wizard' ? 'Волшебник 6–9' : 'Мастер 10–13'}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customNick}
                onChange={(e) => setCustomNick(e.target.value)}
                placeholder="Свой никнейм..."
                className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[12.5px] w-40"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = customNick.trim().replace(/^@/, '');
                  if (!clean) return;
                  onSwitchNick(clean);
                  setCustomNick('');
                }}
                className="btn-secondary h-8 px-3 text-[12px] cursor-pointer"
              >
                Сменить
              </button>
            </div>
          </section>

          {/* Мои опубликованные игры */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between border-b border-[var(--border-subtle)] pb-2">
              <h3 className="heading-tight text-[18px] font-semibold text-[var(--text-primary)]">
                Мои игры (@{currentNick})
              </h3>
              <span className="font-mono-num text-[12px] text-[var(--text-muted)]">
                {myGames.length}
              </span>
            </div>
            {myGames.length === 0 ? (
              <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-6 text-[13px] text-[var(--text-secondary)]">
                У @{currentNick} пока нет своих публикаций. Нажмите «Открыть Pro-редактор» выше или сделайте ремикс любой игры из каталога.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {myGames.map((g) => (
                  <GameCard
                    key={g.id}
                    game={g}
                    isLiked={likedIds.includes(g.id)}
                    onPlay={onPlayGame}
                    onToggleLike={onToggleLike}
                    onRemix={onEditGame}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Отмеченные игры */}
          {likedGames.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-[var(--border-subtle)] pb-2">
                <h3 className="heading-tight text-[18px] font-semibold text-[var(--text-primary)]">
                  Отмеченные игры
                </h3>
                <span className="font-mono-num text-[12px] text-[var(--text-muted)]">
                  {likedGames.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {likedGames.map((g) => (
                  <GameCard
                    key={`liked-${g.id}`}
                    game={g}
                    isLiked
                    onPlay={onPlayGame}
                    onToggleLike={onToggleLike}
                    onRemix={onRemixGame}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
