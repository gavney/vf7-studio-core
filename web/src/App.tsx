import { useCallback, useEffect, useMemo, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import type {
  AgeMode,
  CatalogGame,
  CategoryId,
  HeroSkin,
  NavTab,
} from './types/game';
import { HERO_SKINS, INITIAL_GAMES } from './data/mockGames';
import { apiClient, type CuratedCollectionItem } from './api/client';
import { updateSchemaFromBackend } from './utils/validateManifest';
import { mapRemoteGameToCatalog } from './utils/mapRemoteGame';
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
import { FooterSheet } from './components/FooterSheet';
import { GigaChatCallModal, type GigaChatCallMode } from './components/GigaChatCallModal';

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

  const [currentNick, setCurrentNick] = useState('kosmokot');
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

  const [ageMode, setAgeMode] = useState<AgeMode>('wizard');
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
  const [gigaChatCallMode, setGigaChatCallMode] = useState<GigaChatCallMode | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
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
    syncFromBackend(currentNick);
  }, [syncFromBackend, currentNick]);

  const activeSkin = useMemo(
    () => HERO_SKINS.find((s) => s.id === activeSkinId) ?? HERO_SKINS[0],
    [activeSkinId]
  );

  const recentGames = useMemo(
    () =>
      recentIds
        .map((id) => games.find((g) => g.id === id))
        .filter((g): g is CatalogGame => Boolean(g)),
    [recentIds, games]
  );

  const handleSwitchNick = async (nick: string, mode?: AgeMode) => {
    setCurrentNick(nick);
    if (mode) setAgeMode(mode);
    const role = mode === 'wizard' ? 'child_junior' : 'child_senior';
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
    navigate(`/game/${encodeURIComponent(game.id)}`);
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

  const handlePublishGame = (newGame: CatalogGame) => {
    setGames((prev) => (prev.some((g) => g.id === newGame.id) ? prev : [newGame, ...prev]));
    setRecentIds((prev) => [newGame.id, ...prev.filter((id) => id !== newGame.id)].slice(0, 5));
  };

  const handleUpdateGame = (updated: CatalogGame) => {
    setGames((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    setEditSource(updated);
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
          onSwitchNick={handleSwitchNick}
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

      <div className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <CatalogView
                games={games}
                recentGames={recentGames}
                collections={collections}
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
                searchQuery={searchQuery}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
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
                games={games}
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
                games={games}
                currentNick={currentNick}
                activeSkin={activeSkin}
                coins={coins}
                onOpenCoinsModal={() => setCoinsModalOpen(true)}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onRemix={handleRemixGame}
                onEdit={handleEditGame}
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
                onSwitchNick={handleSwitchNick}
                ageMode={ageMode}
                onChangeAgeMode={setAgeMode}
                activeSkin={activeSkin}
                coins={coins}
                games={games}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
                onEditGame={handleEditGame}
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
                onSwitchNick={handleSwitchNick}
                ageMode={ageMode}
                onChangeAgeMode={setAgeMode}
                activeSkin={activeSkin}
                coins={coins}
                games={games}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
                onEditGame={handleEditGame}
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
                onSwitchNick={handleSwitchNick}
                ageMode={ageMode}
                onChangeAgeMode={setAgeMode}
                activeSkin={activeSkin}
                coins={coins}
                games={games}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
                onEditGame={handleEditGame}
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
                games={games}
                recentGames={recentGames}
                collections={collections}
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
                searchQuery={searchQuery}
                likedIds={likedIds}
                onToggleLike={handleToggleLike}
                onPlayGame={handlePlayGame}
                onRemixGame={handleRemixGame}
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
          onOpenModerationModal={() => setModerationModalOpen(true)}
        />
      )}

      <GigaChatCallModal
        open={gigaChatCallMode !== null}
        initialMode={gigaChatCallMode ?? 'pick'}
        games={games}
        currentNick={currentNick}
        activeSkin={activeSkin}
        onClose={() => setGigaChatCallMode(null)}
        onPickGame={handlePlayGame}
        onPublishCreatedGame={(created, openInStudio) => {
          handlePublishGame(created);
          if (openInStudio) {
            handleEditGame(created);
          }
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
        onCollectionsChanged={() => syncFromBackend(currentNick)}
      />
    </div>
  );
}

export default App;
