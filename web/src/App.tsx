import { useCallback, useEffect, useMemo, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import type {
  AgeMode,
  CatalogGame,
  CategoryId,
  HeroSkin,
  NavTab,
  UserRole,
} from './types/game';
import { HERO_SKINS, INITIAL_GAMES } from './data/mockGames';
import { apiClient, type CuratedCollectionItem } from './api/client';
import { updateSchemaFromBackend } from './utils/validateManifest';
import { mapRemoteGameToCatalog } from './utils/mapRemoteGame';
import {
  canDeleteGame,
  checkSafeContent,
  isStaffRole,
  requiresParentPin,
} from './utils/roles';
import { Header } from './components/Header';
import { CatalogView } from './components/CatalogView';
import { FeedView } from './components/FeedView';
import { ShopView } from './components/ShopView';
import { GamePage } from './components/GamePage';
import { ProfilePage } from './components/ProfilePage';
import { ParentModal } from './components/ParentModal';
import { CoinsModal } from './components/CoinsModal';
import { TokensModal } from './components/TokensModal';
import { ModerationModal } from './components/ModerationModal';
import { AuthModal } from './components/AuthModal';
import { FooterSheet } from './components/FooterSheet';
import { GigaChatCallModal, type GigaChatCallMode } from './components/GigaChatCallModal';

const STORAGE_AUTH_KEY = 'sber_auth_user_v1';
const STORAGE_DELETED_GAMES_KEY = 'sber_deleted_game_ids_v1';
const STORAGE_HIDDEN_GAMES_KEY = 'sber_hidden_game_ids_v1';
const STORAGE_BANNED_WORDS_KEY = 'sber_banned_words_v1';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const TAB_TO_PATH: Record<NavTab, string> = {
  catalog: '/',
  feed: '/feed',
  studio: '/profile?tab=studio',
  editor: '/profile?tab=create',
  shop: '/shop',
  profile: '/profile',
};

function pathToTab(pathname: string): NavTab {
  if (pathname.startsWith('/feed')) return 'feed';
  if (pathname.startsWith('/studio')) return 'studio';
  if (pathname.startsWith('/editor')) return 'editor';
  if (pathname.startsWith('/profile')) return 'profile';
  if (pathname.startsWith('/shop')) return 'shop';
  return 'catalog';
}

export function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = pathToTab(location.pathname);

  const savedAuth = useMemo(
    () =>
      readJsonStorage<{ nickname: string; role: UserRole }>(STORAGE_AUTH_KEY, {
        nickname: 'kosmokot',
        role: 'child_senior',
      }),
    []
  );

  const [currentNick, setCurrentNick] = useState(savedAuth.nickname);
  const [currentRole, setCurrentRole] = useState<UserRole>(savedAuth.role);
  const [deletedGameIds, setDeletedGameIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(STORAGE_DELETED_GAMES_KEY, [])
  );
  const [hiddenGameIds, setHiddenGameIds] = useState<string[]>(() =>
    readJsonStorage<string[]>(STORAGE_HIDDEN_GAMES_KEY, [])
  );
  const [customBannedWords, setCustomBannedWords] = useState<string[]>(() =>
    readJsonStorage<string[]>(STORAGE_BANNED_WORDS_KEY, [])
  );
  const [games, setGames] = useState<CatalogGame[]>(INITIAL_GAMES);
  const [activeCategory, setActiveCategory] =
    useState<CategoryId>('recommended');
  const [searchQuery, setSearchQuery] = useState('');
  const [likedIds, setLikedIds] = useState<string[]>(['firestone-idle-rpg', 'star-interceptor']);
  const [recentIds, setRecentIds] = useState<string[]>([
    'firestone-idle-rpg',
    'star-interceptor',
    'cyber-brawler',
    'lost-star-map',
    'cat-alchemy-merge',
    'runner-monorail',
  ]);

  const [ageMode, setAgeMode] = useState<AgeMode>(
    savedAuth.role === 'child_junior' ? 'wizard' : 'master'
  );
  const [coins, setCoins] = useState(350);
  const [ownedSkins, setOwnedSkins] = useState<string[]>(['sber-bot']);
  const [activeSkinId, setActiveSkinId] = useState<string>('sber-bot');

  const [aiQuotaMax, setAiQuotaMax] = useState(5);
  const [aiQuotaLeft, setAiQuotaLeft] = useState(4);

  const [remixSource, setRemixSource] = useState<CatalogGame | null>(null);
  const [editSource, setEditSource] = useState<CatalogGame | null>(null);
  const [coinsModalOpen, setCoinsModalOpen] = useState(false);
  const [parentModalOpen, setParentModalOpen] = useState(false);
  const [tokensModalOpen, setTokensModalOpen] = useState(false);
  const [moderationModalOpen, setModerationModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [gigaChatCallMode, setGigaChatCallMode] = useState<GigaChatCallMode | null>(null);
  const [voiceEditingGame, setVoiceEditingGame] = useState<CatalogGame | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [pendingPinPublish, setPendingPinPublish] = useState<CatalogGame | null>(null);
  const [pinCheckInput, setPinCheckInput] = useState('');
  const [pinCheckError, setPinCheckError] = useState<string | null>(null);
  const [safetyAlert, setSafetyAlert] = useState<string | null>(null);
  const [sessionPlayCount, setSessionPlayCount] = useState(0);
  const [breakBannerDismissed, setBreakBannerDismissed] = useState(false);
  const parentPin = '1234';
  const [collections, setCollections] = useState<CuratedCollectionItem[]>([
    {
      id: 'local-space',
      title: 'Космическая неделя',
      theme: 'space',
      description: 'Паркуры, квесты и кликеры про орбиту и роботов',
      game_ids: [],
    },
    {
      id: 'local-clickers',
      title: 'Кликеры и стройка дня',
      theme: 'forest',
      description: 'Игры с накоплением ресурсов и улучшениями',
      game_ids: [],
    },
  ]);

  const handleTabChange = (tab: NavTab) => {
    navigate(TAB_TO_PATH[tab]);
  };

  const syncFromBackend = useCallback(
    async (nick = currentNick) => {
      const health = await apiClient.checkHealth();
      if (!health) return;
      setApiConnected(true);
      const [schema, remoteGames, remoteCols] = await Promise.all([
        apiClient.fetchSchema(),
        apiClient.fetchGames(nick),
        apiClient.fetchCollections(),
      ]);
      if (schema) {
        updateSchemaFromBackend(schema);
      }
      if (remoteCols && remoteCols.length > 0) {
        setCollections(remoteCols);
      }
      if (remoteGames && remoteGames.length > 0) {
        const mapped = remoteGames.map(mapRemoteGameToCatalog);
        const normTitle = (t: string) =>
          t.split(':')[0].split('—')[0].split(' v')[0].trim().toLowerCase();
        setGames((prev) => {
          const seenIds = new Set(prev.map((g) => g.id));
          const seenTitles = new Set(prev.map((g) => normTitle(g.title)));
          const uniqueNew: CatalogGame[] = [];
          for (const m of mapped) {
            const key = normTitle(m.title);
            if (seenIds.has(m.id) || seenTitles.has(key)) continue;
            seenIds.add(m.id);
            seenTitles.add(key);
            uniqueNew.push(m);
          }
          return [...prev, ...uniqueNew];
        });
      }
    },
    [currentNick]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_AUTH_KEY,
        JSON.stringify({ nickname: currentNick, role: currentRole })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [currentNick, currentRole]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_DELETED_GAMES_KEY,
        JSON.stringify(deletedGameIds)
      );
    } catch {
      // ignore
    }
  }, [deletedGameIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_HIDDEN_GAMES_KEY,
        JSON.stringify(hiddenGameIds)
      );
    } catch {
      // ignore
    }
  }, [hiddenGameIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_BANNED_WORDS_KEY,
        JSON.stringify(customBannedWords)
      );
    } catch {
      // ignore
    }
  }, [customBannedWords]);

  useEffect(() => {
    syncFromBackend(currentNick);
  }, [syncFromBackend, currentNick]);

  const activeSkin = useMemo(
    () => HERO_SKINS.find((s) => s.id === activeSkinId) ?? HERO_SKINS[0],
    [activeSkinId]
  );

  const nonDeletedGames = useMemo(
    () => games.filter((g) => !deletedGameIds.includes(g.id)),
    [games, deletedGameIds]
  );

  const visibleGames = useMemo(
    () => nonDeletedGames.filter((g) => !hiddenGameIds.includes(g.id)),
    [nonDeletedGames, hiddenGameIds]
  );

  const recentGames = useMemo(
    () =>
      recentIds
        .map((id) => visibleGames.find((g) => g.id === id))
        .filter((g): g is CatalogGame => Boolean(g)),
    [recentIds, visibleGames]
  );

  const handleAuthenticate = ({
    nickname,
    role,
    coins: nextCoins,
  }: {
    nickname: string;
    role: UserRole;
    coins?: number;
  }) => {
    setCurrentNick(nickname);
    setCurrentRole(role);
    setAgeMode(role === 'child_junior' ? 'wizard' : 'master');
    if (typeof nextCoins === 'number') {
      setCoins(nextCoins);
    }
    void syncFromBackend(nickname);
  };

  const handleSwitchNick = async (nick: string, mode?: AgeMode) => {
    const role: UserRole = mode === 'wizard' ? 'child_junior' : 'child_senior';
    setCurrentNick(nick);
    setCurrentRole(role);
    if (mode) setAgeMode(mode);
    await apiClient.login(nick, role);
    syncFromBackend(nick);
  };

  const handleToggleLike = (id: string) => {
    const adding = !likedIds.includes(id);
    setLikedIds((prev) =>
      adding ? [...prev, id] : prev.filter((x) => x !== id)
    );
    if (adding && apiConnected) {
      apiClient.likeGame(id);
    }
  };

  const handlePlayGame = (game: CatalogGame) => {
    setRecentIds((prev) =>
      [game.id, ...prev.filter((id) => id !== game.id)].slice(0, 10)
    );
    setSessionPlayCount((c) => c + 1);
    navigate(`/game/${encodeURIComponent(game.id)}`, { state: { game } });
  };

  const handleRecordRecent = useCallback((gameId: string) => {
    setRecentIds((prev) =>
      [gameId, ...prev.filter((id) => id !== gameId)].slice(0, 5)
    );
  }, []);

  const handleRemixGame = (game: CatalogGame) => {
    if (game.template === 'arcade') {
      setEditSource(game);
      setRemixSource(null);
      navigate('/profile?tab=create');
      return;
    }
    setEditSource(null);
    setRemixSource(game);
    navigate('/profile?tab=studio');
  };

  const handleEditGame = (game: CatalogGame) => {
    if (game.template === 'arcade') {
      setRemixSource(null);
      setEditSource(game);
      navigate('/profile?tab=create');
      return;
    }
    setRemixSource(null);
    setEditSource(game);
    navigate('/profile?tab=studio');
  };

  const handleConsumeAiQuota = () => {
    if (aiQuotaLeft <= 0) return false;
    setAiQuotaLeft((q) => q - 1);
    return true;
  };

  const commitPublishedGame = (newGame: CatalogGame) => {
    setGames((prev) => (prev.some((g) => g.id === newGame.id) ? prev : [newGame, ...prev]));
    setRecentIds((prev) => [newGame.id, ...prev.filter((id) => id !== newGame.id)].slice(0, 5));
    setSafetyAlert(null);
  };

  const handlePublishGame = (newGame: CatalogGame) => {
    const safeCheck = checkSafeContent(
      `${newGame.title} ${newGame.shortHook}`,
      customBannedWords
    );
    if (!safeCheck.ok) {
      setSafetyAlert(safeCheck.reason ?? 'Текст публикации заблокирован правилами безопасности.');
      return;
    }
    if (requiresParentPin(currentRole)) {
      setPendingPinPublish(newGame);
      setPinCheckInput('');
      setPinCheckError(null);
      return;
    }
    commitPublishedGame(newGame);
  };

  const handleUpdateGame = (updated: CatalogGame) => {
    const safeCheck = checkSafeContent(
      `${updated.title} ${updated.shortHook}`,
      customBannedWords
    );
    if (!safeCheck.ok) {
      setSafetyAlert(safeCheck.reason ?? 'Обновление заблокировано правилами безопасности.');
      return;
    }
    setGames((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    setEditSource(updated);
  };

  const handleDeleteGame = (game: CatalogGame) => {
    if (!canDeleteGame(currentRole, game.authorNick, currentNick)) {
      setSafetyAlert('Удалять игру может администратор, модератор или автор.');
      return;
    }
    setDeletedGameIds((prev) => (prev.includes(game.id) ? prev : [...prev, game.id]));
    setRecentIds((prev) => prev.filter((id) => id !== game.id));
    setLikedIds((prev) => prev.filter((id) => id !== game.id));
    if (apiConnected) {
      void apiClient.deleteGame(game.id, currentNick);
    }
    setSafetyAlert(`Игра «${game.title}» удалена.`);
  };

  const handleToggleHideGame = (gameId: string) => {
    setHiddenGameIds((prev) =>
      prev.includes(gameId) ? prev.filter((x) => x !== gameId) : [...prev, gameId]
    );
  };

  const handleBuySkin = (skin: HeroSkin) => {
    if (coins < skin.price || ownedSkins.includes(skin.id)) return;
    setCoins((c) => c - skin.price);
    setOwnedSkins((prev) => [...prev, skin.id]);
    setActiveSkinId(skin.id);
  };

  const isGameRoute = location.pathname.startsWith('/game/');

  return (
    <div className="min-h-screen flex flex-col">
      {!isGameRoute && (
        <Header
          activeTab={activeTab}
          onTabChange={handleTabChange}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          recentGames={recentGames}
          onPlayGame={handlePlayGame}
          coins={coins}
          onOpenCoinsModal={() => setCoinsModalOpen(true)}
          onOpenParentModal={() => setParentModalOpen(true)}
          aiQuotaLeft={aiQuotaLeft}
          aiQuotaMax={aiQuotaMax}
          ageMode={ageMode}
          onToggleAgeMode={() =>
            setAgeMode((m) => (m === 'wizard' ? 'master' : 'wizard'))
          }
          currentNick={currentNick}
          currentRole={currentRole}
          onSwitchNick={handleSwitchNick}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onOpenModerationModal={() => {
            if (isStaffRole(currentRole)) {
              setModerationModalOpen(true);
            } else {
              setAuthModalOpen(true);
            }
          }}
          activeSkin={activeSkin}
          notificationsCount={2}
          onOpenNotifications={() => setNotifOpen((v) => !v)}
          onOpenGigaChat={(mode) => setGigaChatCallMode(mode)}
        />
      )}

      {notifOpen && (
        <div className="fixed top-16 right-4 z-50 w-80 surface-panel p-3.5 space-y-2.5 border-[var(--border-strong)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <span className="text-[12.5px] font-semibold">Журнал событий</span>
            <button
              type="button"
              onClick={() => setNotifOpen(false)}
              className="w-6 h-6 rounded-[4px] hover:bg-[var(--bg-recessed)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px] space-y-0.5">
            <div className="font-medium text-[var(--accent)]">
              Автотест пройден
            </div>
            <div className="text-[var(--text-secondary)]">
              «Звёздный перехватчик» v3.0 (бесконечные волны) опубликован в каталоге.
            </div>
          </div>
          <div className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px] space-y-0.5">
            <div className="font-medium text-[var(--text-primary)]">
              Статус сервера
            </div>
            <div className="text-[var(--text-secondary)]">
              {apiConnected
                ? 'FastAPI подключён (игры и JSON-схема синхронизированы).'
                : 'Локальный режим прототипа (без запущенного API).'}
            </div>
          </div>
        </div>
      )}

      {safetyAlert && (
        <div className="bg-[#FCE8E6] border-b border-[#F3B9B3] px-4 py-2 text-[12.5px] text-[#A5281B] flex items-center justify-between gap-3">
          <span>{safetyAlert}</span>
          <button
            type="button"
            onClick={() => setSafetyAlert(null)}
            className="text-[11.5px] font-semibold underline cursor-pointer"
          >
            Закрыть
          </button>
        </div>
      )}

      {!isGameRoute && sessionPlayCount >= 4 && !breakBannerDismissed && (
        <div className="bg-[#E9F7EC] border-b border-[#B7E3C0] px-4 py-2 text-[12.5px] text-[#146B24] flex items-center justify-between gap-3">
          <span>
            Вы запустили {sessionPlayCount} игр подряд — сделайте небольшой перерыв для глаз и разминки.
          </span>
          <button
            type="button"
            onClick={() => setBreakBannerDismissed(true)}
            className="text-[11.5px] font-semibold underline cursor-pointer"
          >
            Понятно
          </button>
        </div>
      )}

      <div className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <CatalogView
                games={visibleGames}
                recentGames={recentGames}
                collections={collections}
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
                searchQuery={searchQuery}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
                onDeleteGame={handleDeleteGame}
                currentRole={currentRole}
                currentNick={currentNick}
                onNavigate={handleTabChange}
                onOpenCoinsModal={() => setCoinsModalOpen(true)}
                onOpenGigaChat={(mode) => setGigaChatCallMode(mode)}
              />
            }
          />
          <Route
            path="/feed"
            element={
              <FeedView
                games={visibleGames}
                activeSkin={activeSkin}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onRemix={handleRemixGame}
                onRefreshFeed={() => syncFromBackend(currentNick)}
                onRewardCoins={(amt) => setCoins((c) => c + amt)}
              />
            }
          />
          <Route
            path="/game/:gameId"
            element={
              <GamePage
                games={visibleGames}
                currentNick={currentNick}
                currentRole={currentRole}
                activeSkin={activeSkin}
                coins={coins}
                onOpenCoinsModal={() => setCoinsModalOpen(true)}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onRemix={handleRemixGame}
                onEdit={handleEditGame}
                onVoiceEdit={(g) => {
                  setVoiceEditingGame(g);
                  setGigaChatCallMode('edit');
                }}
                onDelete={handleDeleteGame}
                onRollbackGame={handleUpdateGame}
                onRewardCoins={(amt) => setCoins((c) => c + amt)}
                onRecordRecent={handleRecordRecent}
              />
            }
          />
          <Route
            path="/profile"
            element={
              <ProfilePage
                currentNick={currentNick}
                currentRole={currentRole}
                onSwitchNick={handleSwitchNick}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onOpenModerationModal={() => setModerationModalOpen(true)}
                onOpenParentModal={() => setParentModalOpen(true)}
                ageMode={ageMode}
                onChangeAgeMode={setAgeMode}
                activeSkin={activeSkin}
                coins={coins}
                games={visibleGames}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
                onEditGame={handleEditGame}
                onDeleteGame={handleDeleteGame}
                remixSource={remixSource}
                editSource={editSource}
                aiQuotaLeft={aiQuotaLeft}
                aiQuotaMax={aiQuotaMax}
                onConsumeAiQuota={handleConsumeAiQuota}
                onPublishGame={handlePublishGame}
                onUpdateGame={handleUpdateGame}
                onOpenGigaChat={(mode) => setGigaChatCallMode(mode)}
              />
            }
          />
          <Route
            path="/studio"
            element={
              <ProfilePage
                defaultSubTab="studio"
                currentNick={currentNick}
                currentRole={currentRole}
                onSwitchNick={handleSwitchNick}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onOpenModerationModal={() => setModerationModalOpen(true)}
                onOpenParentModal={() => setParentModalOpen(true)}
                ageMode={ageMode}
                onChangeAgeMode={setAgeMode}
                activeSkin={activeSkin}
                coins={coins}
                games={visibleGames}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
                onEditGame={handleEditGame}
                onDeleteGame={handleDeleteGame}
                remixSource={remixSource}
                editSource={editSource}
                aiQuotaLeft={aiQuotaLeft}
                aiQuotaMax={aiQuotaMax}
                onConsumeAiQuota={handleConsumeAiQuota}
                onPublishGame={handlePublishGame}
                onUpdateGame={handleUpdateGame}
                onOpenGigaChat={(mode) => setGigaChatCallMode(mode)}
              />
            }
          />
          <Route
            path="/editor"
            element={
              <ProfilePage
                defaultSubTab="create"
                currentNick={currentNick}
                currentRole={currentRole}
                onSwitchNick={handleSwitchNick}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onOpenModerationModal={() => setModerationModalOpen(true)}
                onOpenParentModal={() => setParentModalOpen(true)}
                ageMode={ageMode}
                onChangeAgeMode={setAgeMode}
                activeSkin={activeSkin}
                coins={coins}
                games={visibleGames}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
                onEditGame={handleEditGame}
                onDeleteGame={handleDeleteGame}
                remixSource={remixSource}
                editSource={editSource}
                aiQuotaLeft={aiQuotaLeft}
                aiQuotaMax={aiQuotaMax}
                onConsumeAiQuota={handleConsumeAiQuota}
                onPublishGame={handlePublishGame}
                onUpdateGame={handleUpdateGame}
                onOpenGigaChat={(mode) => setGigaChatCallMode(mode)}
              />
            }
          />
          <Route
            path="/shop"
            element={
              <ShopView
                coins={coins}
                ownedSkins={ownedSkins}
                activeSkinId={activeSkinId}
                onBuySkin={handleBuySkin}
                onEquipSkin={setActiveSkinId}
                onOpenParentModal={() => setParentModalOpen(true)}
              />
            }
          />
          <Route
            path="*"
            element={
              <CatalogView
                games={visibleGames}
                recentGames={recentGames}
                collections={collections}
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
                searchQuery={searchQuery}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
                onDeleteGame={handleDeleteGame}
                currentRole={currentRole}
                currentNick={currentNick}
                onNavigate={handleTabChange}
                onOpenCoinsModal={() => setCoinsModalOpen(true)}
                onOpenGigaChat={(mode) => setGigaChatCallMode(mode)}
              />
            }
          />
        </Routes>
      </div>

      {!isGameRoute && (
        <FooterSheet
          onOpenTokens={() => setTokensModalOpen(true)}
          onOpenParentModal={() => setParentModalOpen(true)}
          onOpenModerationModal={() => {
            if (isStaffRole(currentRole)) {
              setModerationModalOpen(true);
            } else {
              setAuthModalOpen(true);
            }
          }}
        />
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentNick={currentNick}
        currentRole={currentRole}
        expectedParentPin={parentPin}
        onAuthenticate={handleAuthenticate}
      />

      {pendingPinPublish && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-[14px] bg-white border border-[var(--border-subtle)] p-5 space-y-3 shadow-xl">
            <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
              Подтверждение публикации (6–9 лет)
            </h3>
            <p className="text-[12.5px] text-[var(--text-secondary)]">
              Для публикации игры «{pendingPinPublish.title}» с детского аккаунта
              введите родительский PIN (демо-код: <span className="font-mono-num font-semibold">1234</span>).
            </p>
            {pinCheckError && (
              <div className="p-2 rounded-[8px] bg-[#FCE8E6] text-[#A5281B] text-[12px]">
                {pinCheckError}
              </div>
            )}
            <input
              type="password"
              value={pinCheckInput}
              onChange={(e) => setPinCheckInput(e.target.value)}
              placeholder="PIN родителя"
              className="w-full h-9 px-3 rounded-[8px] bg-[#F7F9F7] border border-[var(--border-subtle)] text-[13px] font-mono-num"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingPinPublish(null)}
                className="btn-secondary h-8 px-3 text-[12px] cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pinCheckInput.trim() !== parentPin) {
                    setPinCheckError('Неверный PIN. Подсказка: 1234');
                    return;
                  }
                  commitPublishedGame(pendingPinPublish);
                  setPendingPinPublish(null);
                }}
                className="btn-primary h-8 px-4 text-[12px] font-semibold cursor-pointer"
              >
                Опубликовать
              </button>
            </div>
          </div>
        </div>
      )}

      <GigaChatCallModal
        open={gigaChatCallMode !== null}
        initialMode={gigaChatCallMode ?? 'pick'}
        games={games}
        currentNick={currentNick}
        activeSkin={activeSkin}
        editingGame={voiceEditingGame}
        onClose={() => {
          setGigaChatCallMode(null);
          setVoiceEditingGame(null);
        }}
        onPickGame={handlePlayGame}
        onPublishCreatedGame={(created, openInStudio) => {
          handlePublishGame(created);
          if (openInStudio) {
            handleEditGame(created);
          }
        }}
        onApplyEditedGame={(updated) => {
          handleUpdateGame(updated);
          setVoiceEditingGame(updated);
        }}
      />

      <CoinsModal
        open={coinsModalOpen}
        onClose={() => setCoinsModalOpen(false)}
        coins={coins}
        onAddCoins={(amt) => setCoins((c) => c + amt)}
        onOpenParentLimits={() => setParentModalOpen(true)}
      />

      <ParentModal
        open={parentModalOpen}
        onClose={() => setParentModalOpen(false)}
        currentNick={currentNick}
        coins={coins}
        onAddDemoCoins={(amt) => setCoins((c) => c + amt)}
        aiQuotaMax={aiQuotaMax}
        onChangeAiQuotaMax={(nextMax) => {
          setAiQuotaMax(nextMax);
          setAiQuotaLeft((prev) => Math.max(prev, nextMax));
        }}
      />

      <TokensModal
        open={tokensModalOpen}
        onClose={() => setTokensModalOpen(false)}
      />

      <ModerationModal
        open={moderationModalOpen}
        onClose={() => setModerationModalOpen(false)}
        apiConnected={apiConnected}
        currentRole={currentRole}
        currentNick={currentNick}
        catalogGames={nonDeletedGames}
        hiddenGameIds={hiddenGameIds}
        onToggleHideGame={handleToggleHideGame}
        onDeleteGame={handleDeleteGame}
        localBannedWords={customBannedWords}
        onUpdateBannedWords={setCustomBannedWords}
        onCollectionsChanged={() => syncFromBackend(currentNick)}
      />
    </div>
  );
}

export default App;
