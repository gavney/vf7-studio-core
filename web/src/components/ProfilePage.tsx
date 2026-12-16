import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { AgeMode, CatalogGame, HeroSkin, UnlockedAchievement, UserRole } from '../types/game';
import { StudioView } from './StudioView';
import ProArcadeEditor from './ProArcadeEditor';
import { GameCard } from './GameCard';
import {
  loadAccountAchievements,
  onAchievementsUpdated,
  syncAccountAchievements,
} from '../utils/achievements';
import {
  ROLE_META,
  canCreateOrRemix,
  canDeleteGame,
  isStaffRole,
} from '../utils/roles';

export type ProfileSubTab = 'overview' | 'create' | 'studio';

interface ProfilePageProps {
  isAuthenticated?: boolean;
  currentNick: string;
  currentRole: UserRole;
  onSwitchNick: (nick: string, mode?: AgeMode) => void;
  onOpenAuthModal: () => void;
  onOpenRegisterModal?: () => void;
  onLogout?: () => void;
  onOpenModerationModal: () => void;
  onOpenParentModal: () => void;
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
  onDeleteGame: (game: CatalogGame) => void;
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
  isAuthenticated = true,
  currentNick,
  currentRole,
  onSwitchNick,
  onOpenAuthModal,
  onOpenRegisterModal,
  onLogout,
  onOpenModerationModal,
  onOpenParentModal,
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
  onDeleteGame,
  remixSource,
  editSource,
  aiQuotaLeft,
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
  const [accountAchievements, setAccountAchievements] = useState<UnlockedAchievement[]>(() =>
    loadAccountAchievements(currentNick)
  );

  useEffect(() => {
    setAccountAchievements(loadAccountAchievements(currentNick));
    syncAccountAchievements(currentNick).then((rows) => {
      setAccountAchievements(rows);
    });
    return onAchievementsUpdated((nick) => {
      if (!nick || nick === currentNick.replace(/^@/, '')) {
        setAccountAchievements(loadAccountAchievements(currentNick));
      }
    });
  }, [currentNick]);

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
  const allowCreate = canCreateOrRemix(currentRole);
  const roleMeta = ROLE_META[currentRole];
  const staff = isStaffRole(currentRole);

  if (!isAuthenticated) {
    return (
      <div className="w-full min-h-[calc(100vh-56px)] flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-[18px] bg-white border border-[var(--border-subtle)] p-6 sm:p-8 text-center space-y-4 shadow-sm">
          <h1 className="heading-tight text-[20px] font-bold text-[var(--text-primary)]">
            Доступ только для авторизованных пользователей
          </h1>
          <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed">
            Чтобы создавать игры с ИИ, открывать студию, публиковать проекты и управлять профилем, выполните вход по логину и паролю или зарегистрируйтесь (аккаунт ребёнка регистрируется через родителя).
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="h-10 px-5 rounded-[12px] bg-[#21A038] hover:bg-[#19872E] text-white text-[13.5px] font-bold cursor-pointer"
            >
              Войти по паролю
            </button>
            {onOpenRegisterModal && (
              <button
                type="button"
                onClick={onOpenRegisterModal}
                className="h-10 px-5 rounded-[12px] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[#1D4ED8] text-[13.5px] font-bold cursor-pointer"
              >
                Регистрация
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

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
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-[5px]"
                  style={{ backgroundColor: roleMeta.badgeBg, color: roleMeta.badgeText }}
                >
                  {roleMeta.label}
                </span>
                <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                  {coins} сберкоинов
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="btn-secondary h-8 px-3 text-[12px] font-semibold cursor-pointer"
            >
              Сменить аккаунт
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="h-8 px-3 rounded-[6px] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] text-[12px] font-semibold cursor-pointer"
              >
                Выйти
              </button>
            )}
            {staff && (
              <button
                type="button"
                onClick={onOpenModerationModal}
                className="h-8 px-3 rounded-[6px] bg-[#FCE8E6] border border-[#F2C3BE] text-[#A5281B] text-[12px] font-semibold cursor-pointer"
              >
                {currentRole === 'admin' ? 'Админ-панель' : 'Модерация'}
              </button>
            )}
            {currentRole === 'parent' && (
              <button
                type="button"
                onClick={onOpenParentModal}
                className="h-8 px-3 rounded-[6px] bg-[#E8F1FF] border border-[#C6DCF9] text-[#1A5296] text-[12px] font-semibold cursor-pointer"
              >
                Контроль родителя
              </button>
            )}
            {onOpenGigaChat && (
              <button
                type="button"
                onClick={() => onOpenGigaChat('create')}
                className="h-8 px-3.5 rounded-[6px] text-[12.5px] font-semibold bg-[#21A038] hover:bg-[#198B2E] text-white border border-[#21A038] cursor-pointer"
              >
                Создать с ИИ (ГигаЧат)
              </button>
            )}
            {(
              [
                ['overview', `Профиль и мои игры (${myGames.length})`],
                ['create', 'Для продвинутых: конструктор'],
                ['studio', 'Для продвинутых: 3D и блоки'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => switchTab(k)}
                className={`h-8 px-3 rounded-[6px] text-[12px] font-medium border cursor-pointer ${
                  subTab === k
                    ? 'bg-[#141A16] text-white border-[#141A16]'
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
          {!allowCreate ? (
            <div className="max-w-xl mx-auto my-10 p-6 rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] space-y-3 text-center">
              <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                Роль «{roleMeta.label}» не создаёт детские проекты
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                {roleMeta.summary} Переключитесь на игровой аккаунт (@kosmokot или
                @masha_09), чтобы публиковать игры в студии.
              </p>
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="btn-primary h-9 px-4 text-[13px] font-semibold cursor-pointer"
              >
                Выбрать игровой аккаунт
              </button>
            </div>
          ) : (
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
          )}
        </div>
      )}

      {subTab === 'studio' && (
        <div className="flex-1 w-full">
          {!allowCreate ? (
            <div className="max-w-xl mx-auto my-10 p-6 rounded-[12px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] space-y-3 text-center">
              <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                Редактор недоступен для роли «{roleMeta.label}»
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Вы можете запускать любые игры в каталоге, а также управлять правами и
                модерацией.
              </p>
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="btn-primary h-9 px-4 text-[13px] font-semibold cursor-pointer"
              >
                Сменить роль
              </button>
            </div>
          ) : (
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
          )}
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

          {/* Переключение аккаунта и ролей */}
          <section className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-[var(--text-secondary)] mr-1">
                Роль и профиль:
              </span>
              <span
                className="px-2.5 py-1 rounded-[6px] text-[12px] font-semibold"
                style={{ backgroundColor: roleMeta.badgeBg, color: roleMeta.badgeText }}
              >
                {roleMeta.label}
              </span>
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="btn-primary h-8 px-3 text-[12px] font-semibold cursor-pointer"
              >
                Сменить аккаунт / 7 ролей
              </button>
              {allowCreate && (
                <button
                  type="button"
                  onClick={() => onChangeAgeMode(ageMode === 'wizard' ? 'master' : 'wizard')}
                  className="h-8 px-3 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[12px] text-[var(--text-secondary)] cursor-pointer"
                >
                  Редактор: {ageMode === 'wizard' ? 'Волшебник 6–9' : 'Мастер 10–13'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customNick}
                onChange={(e) => setCustomNick(e.target.value)}
                placeholder="Сменить ник..."
                className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] text-[12.5px] w-36"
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
                Ок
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
                    canRemix={allowCreate}
                    canDelete={canDeleteGame(currentRole, g.authorNick, currentNick)}
                    onDelete={onDeleteGame}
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
                    canRemix={allowCreate}
                    canDelete={canDeleteGame(currentRole, g.authorNick, currentNick)}
                    onDelete={onDeleteGame}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Достижения текущего аккаунта */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between border-b border-[var(--border-subtle)] pb-2">
              <h3 className="heading-tight text-[18px] font-semibold text-[var(--text-primary)]">
                Достижения аккаунта (@{currentNick})
              </h3>
              <span className="font-mono-num text-[12px] text-[var(--text-muted)]">
                {accountAchievements.length}
              </span>
            </div>
            {accountAchievements.length === 0 ? (
              <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-5 text-[13px] text-[var(--text-secondary)]">
                У @{currentNick} пока нет открытых достижений. Запустите любой плейс и выполните задание игры!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {accountAchievements.map((ach) => (
                  <div
                    key={`${ach.gameId}:${ach.achievementId}`}
                    className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono-num text-[#1E823A] font-semibold truncate">
                        {ach.gameTitle || ach.gameId}
                      </span>
                      <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#21A038]/15 text-[#1E823A] font-semibold shrink-0">
                        +{ach.rewardCoins} 🪙
                      </span>
                    </div>
                    <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      {ach.title}
                    </div>
                    {ach.description && (
                      <div className="text-[12px] text-[var(--text-secondary)]">
                        {ach.description}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
