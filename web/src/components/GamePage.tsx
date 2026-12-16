import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Info,
  Maximize2,
  Mic,
  Minimize2,
  Plus,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import type { AchievementDef, CatalogGame, HeroSkin, UnlockedAchievement, UserRole } from '../types/game';
import { apiClient, type LineageData, type VersionRecord } from '../api/client';
import { canDeleteGame } from '../utils/roles';
import {
  getPlaceAchievements,
  loadAccountAchievements,
  onAchievementsUpdated,
  syncAccountAchievements,
  unlockPlaceAchievement,
} from '../utils/achievements';
import { getGameCoverUrl } from '../utils/coverArt';
import { downloadGameAsHtml } from '../utils/exportHtml';
import { GameCoverArt } from './GameCoverArt';
import { PlayableGameStage } from './PlayableGameStage';
import { SberGamesLogo } from './SberGamesLogo';

interface GamePageProps {
  games: CatalogGame[];
  currentNick: string;
  currentRole?: UserRole;
  activeSkin: HeroSkin;
  coins?: number;
  onOpenCoinsModal?: () => void;
  likedIds: string[];
  onToggleLike: (id: string) => void;
  onRemix: (game: CatalogGame) => void;
  onEdit: (game: CatalogGame) => void;
  onVoiceEdit?: (game: CatalogGame) => void;
  onDelete?: (game: CatalogGame) => void;
  onRollbackGame: (game: CatalogGame) => void;
  onRewardCoins: (amount: number) => void;
  onRecordRecent: (id: string) => void;
  kidsMode?: boolean;
}

const TEMPLATE_LABELS: Record<string, string> = {
  arcade: 'Аркада Pro',
  construct: 'Платформер 2D',
  obby: 'Обби / Паркур',
  quest: 'Квест',
  merge: 'Слияние',
  clicker: 'Кликер',
  runner: 'Раннер',
  match: 'Поиск пар',
  dressup: 'Стилизация',
  builder: 'Стройка',
  clinic: 'Симулятор клиники',
  game3d: '3D Мир (Three.js)',
  custom: 'Скрипт ГигаЧата (JS)',
};

export const GamePage: React.FC<GamePageProps> = ({
  games,
  currentNick,
  currentRole = 'child_senior',
  activeSkin,
  coins = 350,
  onOpenCoinsModal,
  likedIds,
  onToggleLike,
  onRemix,
  onEdit,
  onVoiceEdit,
  onDelete,
  onRollbackGame,
  onRewardCoins,
  onRecordRecent,
  kidsMode = false,
}) => {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const game =
    games.find((g) => g.id === gameId) ??
    (location.state as { game?: CatalogGame } | null)?.game ??
    null;

  const [phase, setPhase] = useState<'splash' | 'loading' | 'playing'>(
    kidsMode ? 'playing' : 'splash'
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [versions, setVersions] = useState<VersionRecord[]>([]);
  const [currentVerId, setCurrentVerId] = useState<number | null>(null);
  const [lineage, setLineage] = useState<LineageData | null>(null);
  const [unlockedForNick, setUnlockedForNick] = useState<UnlockedAchievement[]>(() =>
    loadAccountAchievements(currentNick)
  );

  useEffect(() => {
    setUnlockedForNick(loadAccountAchievements(currentNick));
    syncAccountAchievements(currentNick).then((rows) => {
      setUnlockedForNick(rows);
    });
    return onAchievementsUpdated((nick) => {
      if (!nick || nick === currentNick.replace(/^@/, '')) {
        setUnlockedForNick(loadAccountAchievements(currentNick));
      }
    });
  }, [currentNick]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreen) setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  useEffect(() => {
    setPhase(kidsMode ? 'playing' : 'splash');
    setDetailsOpen(false);
    setShowJson(false);
    setDisliked(false);
    setVersions([]);
    setLineage(null);
    if (!game) return;
    onRecordRecent(game.id);
    if (game.id.startsWith('g-')) {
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
    }
  }, [game?.id, kidsMode]);

  useEffect(() => {
    if (phase !== 'loading') return;
    const t = window.setTimeout(() => setPhase('playing'), 420);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (!game) {
    if (kidsMode) {
      return (
        <div className="min-h-screen bg-[#F5FBF6] text-[#141A16] flex flex-col items-center justify-center p-6 text-center space-y-5">
          <div className="text-[48px]">🎮</div>
          <h1 className="text-[28px] font-extrabold">Ой, игра не найдена!</h1>
          <p className="text-[18px] text-[#3F4E44] max-w-md">
            Вернись в детское меню и выбери другую игру или придумай новую голосом.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-14 px-8 rounded-[18px] bg-[#21A038] hover:bg-[#19872E] text-white text-[20px] font-extrabold cursor-pointer shadow-md"
          >
            В главное меню
          </button>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#0B0E0C] text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <SberGamesLogo variant="dark" />
        <h1 className="heading-tight text-[22px] font-semibold">Игра не найдена</h1>
        <p className="text-[13.5px] text-[#98A89D]">
          Возможно, ссылка устарела или проект ещё не опубликован.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="h-10 px-5 rounded-[12px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[13.5px] font-semibold cursor-pointer"
        >
          Вернуться в каталог
        </button>
      </div>
    );
  }

  const coverUrl = getGameCoverUrl(game.id);
  const isLiked = likedIds.includes(game.id);
  const isAuthor = game.authorNick.replace(/^@/, '') === currentNick.replace(/^@/, '');
  const allowDelete = canDeleteGame(currentRole, game.authorNick, currentNick);
  const placeAchievements = getPlaceAchievements(game);
  const unlockedHereIds = new Set(
    unlockedForNick.filter((a) => a.gameId === game.id).map((a) => a.achievementId)
  );

  const handleUnlockAchievement = async (ach: AchievementDef) => {
    await unlockPlaceAchievement(currentNick, game.id, game.title, ach, (added) => {
      onRewardCoins(added);
    });
    setUnlockedForNick(loadAccountAchievements(currentNick));
  };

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
    <div
      className={
        fullscreen
          ? 'h-screen overflow-hidden bg-[#0A0D0B] text-white flex flex-col'
          : 'min-h-screen bg-[#0A0D0B] text-white flex flex-col'
      }
    >
      {/* Узкий верхний бар экрана игры в стиле Яндекс Игр (или крупная кнопка Назад в детском режиме) */}
      <header
        className={`relative z-50 px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 ${
          kidsMode
            ? 'h-16 bg-[#F2FBF4] border-b-2 border-[#BFE6CB] text-[#141A16]'
            : 'h-11 bg-[#141A16] border-b border-[#222C26]'
        }`}
      >
        {kidsMode ? (
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-11 px-4 sm:px-5 rounded-[14px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[16px] sm:text-[17px] font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>В главное меню</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center cursor-pointer hover:opacity-90"
          >
            <SberGamesLogo variant="dark" />
          </button>
        )}

        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`font-bold truncate ${
              kidsMode
                ? 'text-[18px] sm:text-[20px] text-[#141A16] max-w-[180px] sm:max-w-[420px]'
                : 'text-[13px] font-medium text-white max-w-[160px] sm:max-w-[320px]'
            }`}
          >
            {game.title}
          </span>
          {!kidsMode && (
            <>
              <button
                type="button"
                onClick={() => {
                  onToggleLike(game.id);
                  setDisliked(false);
                }}
                aria-label="Нравится"
                className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  isLiked ? 'bg-[#21A038] text-white' : 'text-[#9FB0A5] hover:bg-white/10'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDisliked((v) => !v)}
                aria-label="Не нравится"
                className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  disliked ? 'bg-white/20 text-white' : 'text-[#9FB0A5] hover:bg-white/10'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!kidsMode && (
            <>
              <button
                type="button"
                onClick={() => onOpenCoinsModal && onOpenCoinsModal()}
                className="flex items-center gap-1 h-7 pl-2 pr-1.5 rounded-full bg-[#1E2722] hover:bg-[#27332C] border border-[#2F3E35] text-[12px] cursor-pointer"
              >
                <img src="/assets/icons/ui-coin.svg" alt="" className="w-3.5 h-3.5 object-contain" />
                <span className="font-mono-num font-bold text-white">{coins}</span>
                <Plus className="w-3 h-3 text-[#64C47E]" />
              </button>

              <button
                type="button"
                onClick={() => setDetailsOpen((v) => !v)}
                title="Подробнее об игре и JSON"
                className="w-7 h-7 rounded-[8px] hover:bg-white/10 flex items-center justify-center text-[#9FB0A5] cursor-pointer"
              >
                <Info className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            title={fullscreen ? 'Свернуть (Esc)' : 'Во весь экран'}
            aria-label={fullscreen ? 'Свернуть из полноэкранного режима' : 'Открыть игру во весь экран'}
            className={`${kidsMode ? 'h-11 px-4 text-[15px] rounded-[14px]' : 'h-7 px-2 rounded-[8px]'} flex items-center gap-1.5 cursor-pointer transition-colors ${
              fullscreen
                ? kidsMode
                  ? 'bg-[#21A038]/25 border border-[#21A038]/55 text-[#14532D] hover:bg-[#21A038]/35'
                  : 'bg-[#21A038]/25 border border-[#21A038]/55 text-[#8AE0A1] hover:bg-[#21A038]/35'
                : kidsMode
                  ? 'bg-white border-2 border-[#BFE6CB] text-[#14532D] hover:bg-[#E7F8EC]'
                  : 'hover:bg-white/10 text-[#9FB0A5]'
            }`}
          >
            {fullscreen ? <Minimize2 className="w-4 h-4 shrink-0" /> : <Maximize2 className="w-4 h-4 shrink-0" />}
            <span className={`hidden sm:inline ${kidsMode ? 'font-bold' : 'font-medium'}`}>
              {fullscreen ? 'Свернуть' : 'Во весь экран'}
            </span>
          </button>

          {kidsMode && isAuthor && (game.template === 'custom' || game.template === 'game3d') && onVoiceEdit && (
            <button
              type="button"
              onClick={() => onVoiceEdit(game)}
              className="h-11 px-4 rounded-[14px] bg-gradient-to-r from-[#22C55E] to-[#0EA5E9] hover:opacity-95 text-white text-[15px] sm:text-[16px] font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <Mic className="w-5 h-5" />
              <span>Доработать голосом</span>
            </button>
          )}

          {!kidsMode && isAuthor && (game.template === 'custom' || game.template === 'game3d') && onVoiceEdit && (
            <button
              type="button"
              onClick={() => onVoiceEdit(game)}
              className="flex h-7 px-2.5 rounded-[8px] bg-[#21A038]/20 hover:bg-[#21A038]/35 border border-[#21A038]/60 text-[12px] font-medium text-[#86EFAC] items-center gap-1 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span className="hidden sm:inline">Редактировать голосом</span>
            </button>
          )}

          {!kidsMode && isAuthor && (
            <button
              type="button"
              onClick={() => onEdit(game)}
              className="hidden sm:flex h-7 px-2.5 rounded-[8px] bg-[#1E2722] hover:bg-[#28362D] border border-[#324339] text-[12px] font-medium items-center cursor-pointer"
            >
              Править
            </button>
          )}

          {!kidsMode && allowDelete && onDelete && (
            <button
              type="button"
              onClick={() => {
                onDelete(game);
                navigate('/');
              }}
              className="h-7 px-2.5 rounded-[8px] bg-[#C62828] hover:bg-[#A61D1D] text-white text-[12px] font-medium flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Удалить
            </button>
          )}

          {!kidsMode && (
            <button
              type="button"
              onClick={() => onRemix(game)}
              className="h-7 px-3 rounded-[8px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[12px] font-semibold cursor-pointer"
            >
              Открыть в студии
            </button>
          )}
        </div>
      </header>

      {/* Центральный экран запуска / игры */}
      <div
        className={
          fullscreen
            ? 'flex-1 min-h-0 flex flex-col items-center justify-center relative p-2 sm:p-3 overflow-hidden'
            : 'flex-1 flex flex-col items-center justify-center relative p-3 sm:p-5'
        }
      >
        {phase === 'splash' && (
          <div className="w-full max-w-[360px] flex flex-col items-center">
            <div className="w-full rounded-[22px] bg-[#1C231F] border border-[#2C3731] p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <SberGamesLogo variant="dark" />
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="text-[13px] font-medium text-[#64C47E] hover:text-[#8AE0A1] cursor-pointer"
                >
                  Отмена
                </button>
              </div>

              <div className="border-t border-white/10 pt-4 flex items-start gap-3.5">
                <div className="w-[82px] h-[82px] rounded-[16px] overflow-hidden border border-white/15 shrink-0 bg-[#121714]">
                  {coverUrl ? (
                    <img src={coverUrl} alt={game.title} className="w-full h-full object-cover" />
                  ) : (
                    <GameCoverArt
                      motif={game.coverMotif}
                      tone={game.coverTone}
                      ink={game.coverInk}
                    />
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h1 className="text-[18px] font-bold leading-snug text-white">
                      {game.title}
                    </h1>
                    <span className="px-1.5 py-0.5 rounded-[6px] bg-[#21A038]/25 text-[#64C47E] border border-[#21A038]/50 font-mono-num text-[11px] font-bold shrink-0">
                      6+
                    </span>
                  </div>
                  <div className="text-[12px] text-[#92A398]">@{game.authorNick}</div>
                  <div className="text-[11.5px] text-[#B8C7BD] flex items-center gap-1.5 pt-0.5">
                    <img src="/assets/icons/ui-gamepad.svg" alt="" className="w-3.5 h-3.5 object-contain" />
                    <span>{TEMPLATE_LABELS[game.template] ?? game.template}</span>
                    <span>·</span>
                    <span className="font-mono-num">{game.version}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1 text-[12px]">
                <span className="px-2 py-0.5 rounded-[6px] bg-[#21A038] text-white font-mono-num font-bold">
                  {game.rating}
                </span>
                <span className="text-[#92A398]">Рейтинг Сбер Игр</span>
                <span className="ml-auto font-mono-num text-[11.5px] text-[#64C47E] font-medium">
                  ★ {unlockedHereIds.size}/{placeAchievements.length} ачив.
                </span>
              </div>

              {placeAchievements.length > 0 && (
                <div className="rounded-[12px] bg-[#141A16] border border-[#28352D] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#92A398]">
                    <span>Достижения (@{currentNick})</span>
                    <span className="font-mono-num text-[#64C47E]">
                      {unlockedHereIds.size} из {placeAchievements.length}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {placeAchievements.slice(0, 3).map((ach) => {
                      const done = unlockedHereIds.has(ach.id);
                      return (
                        <div
                          key={ach.id}
                          className={`flex items-center justify-between gap-2 text-[11.5px] px-2 py-1 rounded-[7px] ${
                            done
                              ? 'bg-[#21A038]/15 border border-[#21A038]/40 text-white'
                              : 'bg-white/[0.03] text-[#98A89D]'
                          }`}
                        >
                          <span className="truncate">
                            {done ? '✓ ' : '○ '}
                            {ach.title}
                          </span>
                          <span className="font-mono-num text-[10.5px] shrink-0 text-[#4ADE80]">
                            +{ach.rewardCoins ?? 15} 🪙
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setPhase('loading')}
                className="w-full h-11 rounded-[12px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[15px] font-semibold cursor-pointer transition-colors"
              >
                Играть
              </button>
            </div>

            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              className="mt-3 w-full h-12 rounded-[16px] bg-[#1C231F] hover:bg-[#232C27] border border-[#2C3731] flex items-center justify-center gap-2 text-[14px] font-medium text-white cursor-pointer transition-colors"
            >
              <Info className="w-4 h-4 text-[#92A398]" />
              <span>Подробнее об игре</span>
            </button>
          </div>
        )}

        {phase === 'loading' && (
          <div className="flex flex-col items-center justify-center gap-3.5">
            <div className="relative flex items-center justify-center">
              <div className="absolute w-32 h-32 rounded-full bg-[#21A038]/20 blur-xl" />
              <div className="relative w-20 h-20 rounded-[18px] overflow-hidden border border-white/15 shadow-2xl">
                {coverUrl ? (
                  <img src={coverUrl} alt={game.title} className="w-full h-full object-cover" />
                ) : (
                  <GameCoverArt
                    motif={game.coverMotif}
                    tone={game.coverTone}
                    ink={game.coverInk}
                  />
                )}
              </div>
            </div>
            <div className="text-[14px] font-medium text-[#D6E2DA]">Загрузка</div>
          </div>
        )}

        {phase === 'playing' && (
          <div
            className={
              fullscreen
                ? 'flex-1 min-h-0 w-full flex flex-col'
                : 'w-full max-w-[1160px] mx-auto'
            }
          >
            <div
              className={
                fullscreen
                  ? 'flex-1 min-h-0 w-full flex flex-col justify-center'
                  : game.template === 'arcade'
                    ? 'w-full'
                    : 'w-full min-h-[480px] sm:min-h-[540px] flex'
              }
            >
              <PlayableGameStage
                game={game}
                activeSkin={activeSkin}
                achievements={placeAchievements}
                onUnlockAchievement={handleUnlockAchievement}
                fullscreen={fullscreen}
                kidsMode={kidsMode}
                onVoiceEdit={isAuthor && (game.template === 'custom' || game.template === 'game3d') && onVoiceEdit ? () => onVoiceEdit(game) : undefined}
                onWin={() => {
                  if (game.id.startsWith('g-')) apiClient.recordPlay(game.id, true);
                  onRewardCoins(25);
                }}
              />
            </div>
          </div>
        )}

        {/* Скрываемое окно деталей, правил, версий и JSON */}
        {!kidsMode && detailsOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
            onClick={() => setDetailsOpen(false)}
          >
            <div
              className="w-full max-w-[680px] bg-[#1C231F] border border-[#2C3731] rounded-[20px] p-5 space-y-3.5 text-[13px] text-white max-h-[85vh] overflow-y-auto dark-scrollbar"
              style={{ colorScheme: 'dark' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="text-[16px] font-bold">Об игре «{game.title}»</h2>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(false)}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-[#C7D4CC]">{game.shortHook}</p>

              {(game.manifest.custom?.mapDescription ||
                game.manifest.custom?.uiDescription ||
                game.manifest.world3d?.mapDescription ||
                game.manifest.world3d?.uiDescription) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(game.manifest.world3d?.mapDescription || game.manifest.custom?.mapDescription) && (
                    <div className="p-3 rounded-[10px] bg-[#141A16] border border-[#28352D] space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#4ADE80]">
                        Описание карты и маршрута
                      </div>
                      <p className="text-[12px] text-[#CBD5E1] leading-relaxed">
                        {game.manifest.world3d?.mapDescription || game.manifest.custom?.mapDescription}
                      </p>
                    </div>
                  )}
                  {(game.manifest.world3d?.uiDescription || game.manifest.custom?.uiDescription) && (
                    <div className="p-3 rounded-[10px] bg-[#141A16] border border-[#28352D] space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
                        Интерфейс HUD и управление
                      </div>
                      <p className="text-[12px] text-[#CBD5E1] leading-relaxed">
                        {game.manifest.world3d?.uiDescription || game.manifest.custom?.uiDescription}
                        {' '}
                        ({game.manifest.world3d?.controlsHint || game.manifest.custom?.controlsHint})
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadGameAsHtml(game)}
                  className="h-8 px-3 rounded-[8px] bg-[#26312B] hover:bg-[#314038] text-[12px] font-medium cursor-pointer"
                >
                  Скачать HTML
                </button>
                <button
                  type="button"
                  onClick={() => setShowJson((v) => !v)}
                  className="h-8 px-3 rounded-[8px] bg-[#26312B] hover:bg-[#314038] text-[12px] font-medium cursor-pointer"
                >
                  {showJson ? 'Скрыть JSON' : 'Показать JSON'}
                </button>
              </div>

              {placeAchievements.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[12px] text-[#98A89D]">
                    <span>Достижения этого плейса (аккаунт @{currentNick})</span>
                    <span className="font-mono-num text-[#64C47E]">
                      {unlockedHereIds.size}/{placeAchievements.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {placeAchievements.map((ach) => {
                      const done = unlockedHereIds.has(ach.id);
                      return (
                        <div
                          key={ach.id}
                          className={`p-2.5 rounded-[10px] border ${
                            done
                              ? 'bg-[#21A038]/15 border-[#21A038]/50'
                              : 'bg-[#141A16] border-[#28352D]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[12.5px] text-white">
                              {done ? '✓ ' : ''}
                              {ach.title}
                            </span>
                            <span className="font-mono-num text-[11px] text-[#4ADE80]">
                              +{ach.rewardCoins ?? 15} 🪙
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#98A89D] mt-0.5">
                            {ach.description}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {game.manifest.rules.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {game.manifest.rules.map((r, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-[10px] bg-[#141A16] border border-[#28352D]"
                    >
                      <div className="font-mono-num text-[11px] text-[#64C47E]">{r.when}</div>
                      <div className="text-[12px] text-white mt-0.5">{r.then}</div>
                    </div>
                  ))}
                </div>
              )}

              {(game.remixedFrom || lineage?.remixed_from || (lineage?.remixes.length ?? 0) > 0) && (
                <div className="text-[12px] text-[#98A89D] flex flex-wrap gap-3">
                  {(lineage?.remixed_from || game.remixedFrom) && (
                    <span>
                      Основа ремикса:{' '}
                      <strong className="text-white">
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
                        className={`px-2.5 py-1 rounded-[6px] font-mono-num text-[11px] border ${
                          isCurrent
                            ? 'bg-[#21A038]/25 text-[#64C47E] border-[#21A038]/50'
                            : 'bg-[#141A16] text-[#98A89D] border-[#2C3731]'
                        }`}
                      >
                        {ver.version}
                      </button>
                    );
                  })}
                </div>
              )}

              {showJson && (
                <pre className="p-3 rounded-[10px] bg-[#0B0E0C] border border-[#222C26] text-[#B8D8C2] font-mono-num text-[11px] overflow-x-auto max-h-60">
                  {JSON.stringify(game.manifest, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
