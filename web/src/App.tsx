import { useCallback, useEffect, useMemo, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Check, Loader2, Maximize2, Play, X } from 'lucide-react';
import type {
  AgeMode,
  BackgroundGenJob,
  CatalogGame,
  CategoryId,
  GameTemplate,
  HeroSkin,
  NavTab,
  SubscriptionTier,
  UiMode,
  UserRole,
} from './types/game';
import type {
  Course,
  CourseProgress,
  CourseStep,
  StepSubmissionRecord,
} from './types/course';
import { executeCreateGameJob, executeEditGameJob } from './utils/backgroundGameBuilder';
import { soundFx } from './utils/soundFx';
import { HERO_SKINS, INITIAL_GAMES } from './data/mockGames';
import { INITIAL_COURSES, getCourseProgressPercent } from './data/mockCourses';
import { apiClient, setStoredAuthToken, type CuratedCollectionItem } from './api/client';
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
import { CoursesSection } from './components/courses/CoursesSection';
import { KidsModeView } from './components/KidsModeView';
import { KidsVoiceModal } from './components/KidsVoiceModal';

const STORAGE_AUTH_KEY = 'sber_auth_user_v1';
const STORAGE_UI_MODE_KEY = 'sber_ui_mode_v1';
const STORAGE_DELETED_GAMES_KEY = 'sber_deleted_game_ids_v1';
const STORAGE_HIDDEN_GAMES_KEY = 'sber_hidden_game_ids_v1';
const STORAGE_BANNED_WORDS_KEY = 'sber_banned_words_v1';
const STORAGE_COURSES_KEY = 'sber_courses_v1';
const STORAGE_COURSE_PROGRESS_PREFIX = 'sber_course_progress_v1_';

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
  courses: '/courses',
  studio: '/profile?tab=studio',
  editor: '/profile?tab=create',
  shop: '/shop',
  profile: '/profile',
};

function pathToTab(pathname: string): NavTab {
  if (pathname.startsWith('/feed')) return 'feed';
  if (pathname.startsWith('/courses')) return 'courses';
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
      readJsonStorage<{ authenticated?: boolean; nickname: string; role: UserRole }>(
        STORAGE_AUTH_KEY,
        {
          authenticated: false,
          nickname: 'guest',
          role: 'child_senior',
        }
      ),
    []
  );

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(
    Boolean(savedAuth.authenticated)
  );
  const [currentNick, setCurrentNick] = useState(
    savedAuth.authenticated ? savedAuth.nickname : 'guest'
  );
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
  const [courses, setCourses] = useState<Course[]>(() => {
    const saved = readJsonStorage<Course[]>(STORAGE_COURSES_KEY, []);
    if (!saved || saved.length === 0) return INITIAL_COURSES;
    const savedIds = new Set(saved.map((c) => c.id));
    const missingInitial = INITIAL_COURSES.filter((c) => !savedIds.has(c.id));
    return [...saved, ...missingInitial];
  });
  const [courseProgressMap, setCourseProgressMap] = useState<Record<string, CourseProgress>>(() =>
    readJsonStorage<Record<string, CourseProgress>>(
      `${STORAGE_COURSE_PROGRESS_PREFIX}${savedAuth.nickname}`,
      {}
    )
  );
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
  const [uiMode, setUiMode] = useState<UiMode>(() => {
    const saved = readJsonStorage<UiMode | null>(STORAGE_UI_MODE_KEY, null);
    if (saved === 'kids' || saved === 'standard') return saved;
    return savedAuth.role === 'child_junior' ? 'kids' : 'standard';
  });
  const [coins, setCoins] = useState(350);
  const [subscriptionTier, setSubscriptionTier] = useState<SubscriptionTier>('free');
  const [dailyTokenUsed, setDailyTokenUsed] = useState(0);
  const [dailyTokenLimit, setDailyTokenLimit] = useState(25000);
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
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register' | 'presets'>('login');
  const openAuthModal = (tab: 'login' | 'register' | 'presets' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };
  const [gigaChatCallMode, setGigaChatCallMode] = useState<GigaChatCallMode | null>(null);
  const [voiceEditingGame, setVoiceEditingGame] = useState<CatalogGame | null>(null);
  const [kidsVoiceState, setKidsVoiceState] = useState<{
    mode: 'create' | 'edit';
    editingGame?: CatalogGame | null;
    initialPrompt?: string | null;
  } | null>(null);
  const [bgJobs, setBgJobs] = useState<BackgroundGenJob[]>([]);
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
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

  const openGigaChatGuarded = (mode: GigaChatCallMode) => {
    if (mode !== 'pick' && !isAuthenticated) {
      openAuthModal('login');
      return;
    }
    setGigaChatCallMode(mode);
  };

  const handleTabChange = (tab: NavTab) => {
    if (tab === 'editor') {
      if (!isAuthenticated) {
        openAuthModal('login');
        return;
      }
      setVoiceEditingGame(null);
      setGigaChatCallMode('create');
      return;
    }
    if ((tab === 'studio' || tab === 'profile') && !isAuthenticated) {
      openAuthModal('login');
      return;
    }
    navigate(TAB_TO_PATH[tab]);
  };

  const syncFromBackend = useCallback(
    async (nick = currentNick) => {
      const health = await apiClient.checkHealth();
      if (!health) return;
      setApiConnected(true);
      const [schema, remoteGames, remoteCols, me] = await Promise.all([
        apiClient.fetchSchema(),
        apiClient.fetchGames(nick),
        apiClient.fetchCollections(),
        isAuthenticated && nick !== 'guest' ? apiClient.fetchAuthMe(nick) : Promise.resolve(null),
      ]);
      if (me) {
        setCoins(me.coins);
        if (me.subscription_tier) setSubscriptionTier(me.subscription_tier);
        if (typeof me.daily_token_used === 'number') setDailyTokenUsed(me.daily_token_used);
        if (typeof me.daily_token_limit === 'number') setDailyTokenLimit(me.daily_token_limit);
      }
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
    [currentNick, isAuthenticated]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_UI_MODE_KEY, JSON.stringify(uiMode));
    } catch {
      // ignore storage quota errors
    }
  }, [uiMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_AUTH_KEY,
        JSON.stringify({
          authenticated: isAuthenticated,
          nickname: currentNick,
          role: currentRole,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [isAuthenticated, currentNick, currentRole]);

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
    try {
      window.localStorage.setItem(STORAGE_COURSES_KEY, JSON.stringify(courses));
    } catch {
      // ignore
    }
  }, [courses]);

  useEffect(() => {
    setCourseProgressMap(
      readJsonStorage<Record<string, CourseProgress>>(
        `${STORAGE_COURSE_PROGRESS_PREFIX}${currentNick}`,
        {}
      )
    );
  }, [currentNick]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        `${STORAGE_COURSE_PROGRESS_PREFIX}${currentNick}`,
        JSON.stringify(courseProgressMap)
      );
    } catch {
      // ignore
    }
  }, [courseProgressMap, currentNick]);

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
    subscriptionTier: nextTier,
    dailyTokenUsed: nextTokUsed,
    dailyTokenLimit: nextTokLimit,
  }: {
    nickname: string;
    role: UserRole;
    coins?: number;
    subscriptionTier?: SubscriptionTier;
    dailyTokenUsed?: number;
    dailyTokenLimit?: number;
  }) => {
    setIsAuthenticated(true);
    setCurrentNick(nickname);
    setCurrentRole(role);
    setAgeMode(role === 'child_junior' ? 'wizard' : 'master');
    if (role === 'child_junior') {
      setUiMode('kids');
      setGigaChatCallMode(null);
      setModerationModalOpen(false);
      setParentModalOpen(false);
      if (!location.pathname.startsWith('/game/')) {
        navigate('/');
      }
    }
    if (typeof nextCoins === 'number') {
      setCoins(nextCoins);
    }
    setSubscriptionTier(nextTier ?? 'free');
    setDailyTokenUsed(nextTokUsed ?? 0);
    setDailyTokenLimit(nextTokLimit ?? 25000);
    void syncFromBackend(nickname);
  };

  const handleLogout = () => {
    setStoredAuthToken(null);
    setIsAuthenticated(false);
    setCurrentNick('guest');
    setCurrentRole('child_senior');
    setAgeMode('master');
    setCoins(0);
    setSubscriptionTier('free');
    setDailyTokenUsed(0);
    setDailyTokenLimit(25000);
    setGigaChatCallMode(null);
    setVoiceEditingGame(null);
    setKidsVoiceState(null);
    setEditSource(null);
    setRemixSource(null);
    setBgJobs([]);
    setModerationModalOpen(false);
    setParentModalOpen(false);
    setCoinsModalOpen(false);
    if (
      location.pathname.startsWith('/profile') ||
      location.pathname.startsWith('/studio') ||
      location.pathname.startsWith('/editor')
    ) {
      navigate('/');
    }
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
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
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
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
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

  const handleConsumeAiQuota = () => isAuthenticated;

  const commitPublishedGame = (newGame: CatalogGame) => {
    setGames((prev) => (prev.some((g) => g.id === newGame.id) ? prev : [newGame, ...prev]));
    setRecentIds((prev) => [newGame.id, ...prev.filter((id) => id !== newGame.id)].slice(0, 5));
    setSafetyAlert(null);
  };

  const handlePublishGame = (newGame: CatalogGame) => {
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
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
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    if (coins < skin.price || ownedSkins.includes(skin.id)) return;
    setCoins((c) => c - skin.price);
    setOwnedSkins((prev) => [...prev, skin.id]);
    setActiveSkinId(skin.id);
  };

  const handleSaveCourse = (saved: Course) => {
    setCourses((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
    });
  };

  const handleDeleteCourse = (courseId: string) => {
    setCourses((prev) => prev.filter((c) => c.id !== courseId));
    setSafetyAlert('Курс удалён.');
  };

  const handleCompleteCourseStep = (
    course: Course,
    step: CourseStep,
    lessonId: string,
    submission?: StepSubmissionRecord
  ): { coinsEarned: number; courseJustCompleted: boolean } => {
    const existing: CourseProgress = courseProgressMap[course.id] ?? {
      completedStepIds: [],
      submissions: {},
      earnedXp: 0,
      enrolledAt: new Date().toISOString(),
    };

    const alreadyDone = existing.completedStepIds.includes(step.id);
    const nextCompleted = alreadyDone
      ? existing.completedStepIds
      : [...existing.completedStepIds, step.id];

    let coinsEarned = alreadyDone ? 0 : step.coinsReward ?? 0;
    const nextXp = alreadyDone ? existing.earnedXp : existing.earnedXp + (step.xp || 10);

    const nextProgress: CourseProgress = {
      ...existing,
      completedStepIds: nextCompleted,
      submissions: submission
        ? { ...existing.submissions, [step.id]: submission }
        : existing.submissions,
      earnedXp: nextXp,
      lastLessonId: lessonId,
      lastStepId: step.id,
    };

    const pct = getCourseProgressPercent(course, nextProgress);
    const courseJustCompleted = pct >= 100 && !existing.completionRewardClaimed;
    if (courseJustCompleted) {
      coinsEarned += course.rewardCoins || 50;
      nextProgress.completionRewardClaimed = true;
      nextProgress.completedAt = new Date().toISOString();
    }

    setCourseProgressMap((prev) => ({
      ...prev,
      [course.id]: nextProgress,
    }));

    if (coinsEarned > 0) {
      setCoins((c) => c + coinsEarned);
    }

    return { coinsEarned, courseJustCompleted };
  };

  const isGameRoute = location.pathname.startsWith('/game/');

  if (uiMode === 'kids') {
    return (
      <>
        {isGameRoute ? (
          <Routes>
            <Route
              path="/game/:gameId"
              element={
                <GamePage
                  games={visibleGames}
                  currentNick={currentNick}
                  currentRole={currentRole}
                  activeSkin={activeSkin}
                  coins={coins}
                  likedIds={likedIds}
                  onToggleLike={handleToggleLike}
                  onRemix={() => navigate('/')}
                  onEdit={() => navigate('/')}
                  onVoiceEdit={(g) => {
                    if (!isAuthenticated) {
                      openAuthModal('login');
                      return;
                    }
                    setKidsVoiceState({
                      mode: 'edit',
                      editingGame: g,
                      initialPrompt: null,
                    });
                  }}
                  onDelete={handleDeleteGame}
                  onRollbackGame={handleUpdateGame}
                  onRewardCoins={(amt) => setCoins((c) => c + amt)}
                  onRecordRecent={handleRecordRecent}
                  kidsMode={true}
                />
              }
            />
          </Routes>
        ) : (
          <KidsModeView
            games={visibleGames}
            isAuthenticated={isAuthenticated}
            currentNick={currentNick}
            currentRole={currentRole}
            expectedParentPin={parentPin}
            activeSkin={activeSkin}
            extraBannedWords={customBannedWords}
            onPlayGame={handlePlayGame}
            onOpenVoiceCreate={(initialPrompt) => {
              if (!isAuthenticated) {
                openAuthModal('login');
                return;
              }
              setKidsVoiceState({
                mode: 'create',
                editingGame: null,
                initialPrompt: initialPrompt ?? null,
              });
            }}
            onSwitchToStandard={() => setUiMode('standard')}
            onOpenAuthModal={() => openAuthModal('login')}
            onOpenRegisterModal={() => openAuthModal('register')}
            onLogout={handleLogout}
          />
        )}

        <KidsVoiceModal
          open={kidsVoiceState !== null}
          mode={kidsVoiceState?.mode ?? 'create'}
          editingGame={kidsVoiceState?.editingGame ?? null}
          initialPrompt={kidsVoiceState?.initialPrompt ?? null}
          isAuthenticated={isAuthenticated}
          currentNick={currentNick}
          activeSkin={activeSkin}
          extraBannedWords={customBannedWords}
          onClose={() => setKidsVoiceState(null)}
          onRequireAuth={() => {
            setKidsVoiceState(null);
            openAuthModal('login');
          }}
          onPublishCreatedGame={(created) => {
            commitPublishedGame(created);
          }}
          onApplyEditedGame={(updated) => {
            handleUpdateGame(updated);
            setKidsVoiceState((prev) =>
              prev ? { ...prev, editingGame: updated } : null
            );
          }}
          onPlayGame={handlePlayGame}
        />

        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          isAuthenticated={isAuthenticated}
          currentNick={currentNick}
          currentRole={currentRole}
          expectedParentPin={parentPin}
          kidsMode={true}
          initialTab={authModalTab}
          onAuthenticate={handleAuthenticate}
          onLogout={handleLogout}
        />
      </>
    );
  }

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
          onOpenCoinsModal={() => (isAuthenticated ? setCoinsModalOpen(true) : openAuthModal('login'))}
          onOpenParentModal={() => (isAuthenticated ? setParentModalOpen(true) : openAuthModal('login'))}
          aiQuotaLeft={aiQuotaLeft}
          aiQuotaMax={aiQuotaMax}
          ageMode={ageMode}
          onToggleAgeMode={() =>
            setAgeMode((m) => (m === 'wizard' ? 'master' : 'wizard'))
          }
          isAuthenticated={isAuthenticated}
          currentNick={currentNick}
          currentRole={currentRole}
          onSwitchNick={handleSwitchNick}
          onOpenAuthModal={() => openAuthModal('login')}
          onOpenRegisterModal={() => openAuthModal('register')}
          onLogout={handleLogout}
          onOpenModerationModal={() => {
            if (isAuthenticated && isStaffRole(currentRole)) {
              setModerationModalOpen(true);
            } else {
              openAuthModal('login');
            }
          }}
          activeSkin={activeSkin}
          notificationsCount={2}
          onOpenNotifications={() => setNotifOpen((v) => !v)}
          onOpenGigaChat={openGigaChatGuarded}
          onOpenManualEditor={() =>
            isAuthenticated ? navigate('/editor') : openAuthModal('login')
          }
          onSwitchToKidsMode={() => {
            setUiMode('kids');
            navigate('/');
          }}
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
                onOpenManualEditor={() =>
                  isAuthenticated ? navigate('/editor') : openAuthModal('login')
                }
                onOpenCoinsModal={() =>
                  isAuthenticated ? setCoinsModalOpen(true) : openAuthModal('login')
                }
                onOpenGigaChat={openGigaChatGuarded}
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
            path="/courses/*"
            element={
              <CoursesSection
                courses={courses}
                progressMap={courseProgressMap}
                currentNick={currentNick}
                currentRole={currentRole}
                extraBannedWords={customBannedWords}
                games={visibleGames}
                onSaveCourse={handleSaveCourse}
                onDeleteCourse={handleDeleteCourse}
                onCompleteStep={handleCompleteCourseStep}
                onPlaySampleGame={handlePlayGame}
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
                  if (!isAuthenticated) {
                    openAuthModal('login');
                    return;
                  }
                  setVoiceEditingGame(g);
                  setGigaChatCallMode('edit');
                }}
                onDelete={handleDeleteGame}
                onRollbackGame={handleUpdateGame}
                onRewardCoins={(amt) => setCoins((c) => c + amt)}
                onRecordRecent={handleRecordRecent}
                kidsMode={false}
              />
            }
          />
          <Route
            path="/profile"
            element={
              <ProfilePage
                isAuthenticated={isAuthenticated}
                currentNick={currentNick}
                currentRole={currentRole}
                onSwitchNick={handleSwitchNick}
                onOpenAuthModal={() => openAuthModal('login')}
                onOpenRegisterModal={() => openAuthModal('register')}
                onLogout={handleLogout}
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
                onOpenGigaChat={openGigaChatGuarded}
              />
            }
          />
          <Route
            path="/studio"
            element={
              <ProfilePage
                defaultSubTab="studio"
                isAuthenticated={isAuthenticated}
                currentNick={currentNick}
                currentRole={currentRole}
                onSwitchNick={handleSwitchNick}
                onOpenAuthModal={() => openAuthModal('login')}
                onOpenRegisterModal={() => openAuthModal('register')}
                onLogout={handleLogout}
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
                onOpenGigaChat={openGigaChatGuarded}
              />
            }
          />
          <Route
            path="/editor"
            element={
              <ProfilePage
                defaultSubTab="create"
                isAuthenticated={isAuthenticated}
                currentNick={currentNick}
                currentRole={currentRole}
                onSwitchNick={handleSwitchNick}
                onOpenAuthModal={() => openAuthModal('login')}
                onOpenRegisterModal={() => openAuthModal('register')}
                onLogout={handleLogout}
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
                onOpenGigaChat={openGigaChatGuarded}
              />
            }
          />
          <Route
            path="/shop"
            element={
              <ShopView
                isAuthenticated={isAuthenticated}
                currentNick={currentNick}
                currentRole={currentRole}
                coins={coins}
                subscriptionTier={subscriptionTier}
                dailyTokenUsed={dailyTokenUsed}
                dailyTokenLimit={dailyTokenLimit}
                ownedSkins={ownedSkins}
                activeSkinId={activeSkinId}
                onBuySkin={handleBuySkin}
                onEquipSkin={setActiveSkinId}
                onOpenParentModal={() =>
                  isAuthenticated ? setParentModalOpen(true) : openAuthModal('login')
                }
                onRequireAuth={() => openAuthModal('login')}
                onSubscriptionUpdated={({ tier, dailyTokenLimit: nextLim, dailyAiLimit, coins: nextCoins }) => {
                  setSubscriptionTier(tier);
                  setDailyTokenLimit(nextLim);
                  setAiQuotaMax(dailyAiLimit);
                  setCoins(nextCoins);
                }}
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
                onOpenManualEditor={() =>
                  isAuthenticated ? navigate('/editor') : openAuthModal('login')
                }
                onOpenCoinsModal={() =>
                  isAuthenticated ? setCoinsModalOpen(true) : openAuthModal('login')
                }
                onOpenGigaChat={openGigaChatGuarded}
              />
            }
          />
        </Routes>
      </div>

      {!isGameRoute && (
        <FooterSheet
          onOpenTokens={() => setTokensModalOpen(true)}
          onOpenParentModal={() =>
            isAuthenticated ? setParentModalOpen(true) : openAuthModal('login')
          }
          onOpenModerationModal={() => {
            if (isAuthenticated && isStaffRole(currentRole)) {
              setModerationModalOpen(true);
            } else {
              openAuthModal('login');
            }
          }}
        />
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        isAuthenticated={isAuthenticated}
        currentNick={currentNick}
        currentRole={currentRole}
        expectedParentPin={parentPin}
        kidsMode={false}
        initialTab={authModalTab}
        onAuthenticate={handleAuthenticate}
        onLogout={handleLogout}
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
        isAuthenticated={isAuthenticated}
        currentNick={currentNick}
        activeSkin={activeSkin}
        editingGame={voiceEditingGame}
        bgJobs={bgJobs}
        openThreadId={openThreadId}
        onClearOpenThreadId={() => setOpenThreadId(null)}
        onRequireAuth={() => {
          setGigaChatCallMode(null);
          openAuthModal('login');
        }}
        onStartBackgroundJob={(params) => {
          const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const newJob: BackgroundGenJob = {
            id: jobId,
            idea: params.idea,
            mode: params.mode,
            title: params.title,
            percent: 18,
            stageIndex: 0,
            statusLabel:
              params.mode === 'edit'
                ? 'Анализ текущей игры и доработка…'
                : 'Проектирование механики и карты…',
            status: 'running',
            threadId: params.threadId,
          };
          setBgJobs((prev) => [newJob, ...prev.slice(0, 3)]);

          const ticker = window.setInterval(() => {
            setBgJobs((prev) =>
              prev.map((j) => {
                if (j.id !== jobId || j.status !== 'running') return j;
                const nextPct = Math.min(92, j.percent + (j.percent < 50 ? 6 : j.percent < 78 ? 3 : 1));
                const nextStage = nextPct >= 74 ? 2 : nextPct >= 38 ? 1 : 0;
                return {
                  ...j,
                  percent: nextPct,
                  stageIndex: Math.max(j.stageIndex, nextStage),
                };
              })
            );
          }, 1200);

          const updateProgress = (stageIndex: number, percent: number, statusLabel: string) => {
            setBgJobs((prev) =>
              prev.map((j) =>
                j.id === jobId && j.status === 'running'
                  ? {
                      ...j,
                      stageIndex: Math.max(j.stageIndex, stageIndex),
                      percent: Math.max(j.percent, percent),
                      statusLabel,
                    }
                  : j
              )
            );
          };

          if (params.mode === 'edit' && params.editingGame) {
            void executeEditGameJob({
              editingGame: params.editingGame,
              editInstruction: params.combinedPrompt,
              currentNick,
              onProgress: updateProgress,
            })
              .then((res) => {
                window.clearInterval(ticker);
                if (res.status === 'ok' && res.game) {
                  soundFx.win();
                  handleUpdateGame(res.game);
                  setVoiceEditingGame((cur) => (cur?.id === res.game!.id ? res.game! : cur));
                  setBgJobs((prev) =>
                    prev.map((j) =>
                      j.id === jobId
                        ? {
                            ...j,
                            status: 'done',
                            stageIndex: 3,
                            percent: 100,
                            statusLabel: 'Обновление игры завершено!',
                            resultGame: res.game,
                          }
                        : j
                    )
                  );
                } else {
                  setBgJobs((prev) =>
                    prev.map((j) =>
                      j.id === jobId
                        ? {
                            ...j,
                            status: res.status === 'refused' ? 'refused' : 'error',
                            percent: 0,
                            statusLabel: res.message || 'Не удалось обновить игру',
                            errorMessage: res.message,
                          }
                        : j
                    )
                  );
                }
              })
              .catch(() => {
                window.clearInterval(ticker);
                setBgJobs((prev) =>
                  prev.map((j) =>
                    j.id === jobId
                      ? { ...j, status: 'error', percent: 0, statusLabel: 'Ошибка обновления' }
                      : j
                  )
                );
              });
          } else {
            void executeCreateGameJob({
              cleanIdea: params.idea,
              detectedTemplate: params.template as GameTemplate,
              combinedPrompt: params.combinedPrompt,
              currentNick,
              activeSkin,
              onProgress: updateProgress,
            })
              .then((res) => {
                window.clearInterval(ticker);
                if (res.status === 'ok' && res.game) {
                  soundFx.win();
                  handlePublishGame(res.game);
                  setBgJobs((prev) =>
                    prev.map((j) =>
                      j.id === jobId
                        ? {
                            ...j,
                            status: 'done',
                            stageIndex: 3,
                            percent: 100,
                            statusLabel: 'Игра собрана и опубликована!',
                            resultGame: res.game,
                          }
                        : j
                    )
                  );
                } else {
                  setBgJobs((prev) =>
                    prev.map((j) =>
                      j.id === jobId
                        ? {
                            ...j,
                            status: res.status === 'refused' ? 'refused' : 'error',
                            percent: 0,
                            statusLabel: res.message || 'Не удалось создать игру',
                            errorMessage: res.message,
                          }
                        : j
                    )
                  );
                }
              })
              .catch(() => {
                window.clearInterval(ticker);
                setBgJobs((prev) =>
                  prev.map((j) =>
                    j.id === jobId
                      ? { ...j, status: 'error', percent: 0, statusLabel: 'Ошибка генерации' }
                      : j
                  )
                );
              });
          }
          return jobId;
        }}
        onClose={() => {
          setGigaChatCallMode(null);
          setVoiceEditingGame(null);
          setOpenThreadId(null);
        }}
        onOpenManualEditor={() => {
          setGigaChatCallMode(null);
          setVoiceEditingGame(null);
          setOpenThreadId(null);
          navigate('/editor');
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

      {/* Виджет фоновой генерации игр в основном интерфейсе */}
      {gigaChatCallMode === null && bgJobs.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-40 w-[348px] max-w-[calc(100vw-2rem)] space-y-2"
        >
          {bgJobs.slice(0, 2).map((job) => (
            <div
              key={job.id}
              className="rounded-[18px] bg-[#101814]/95 backdrop-blur-md border border-[#21A038]/60 text-white shadow-2xl p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {job.status === 'running' ? (
                    <Loader2 className="w-4 h-4 text-[#4ADE80] animate-spin shrink-0" />
                  ) : job.status === 'done' ? (
                    <span className="w-5 h-5 rounded-full bg-[#21A038] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-white" />
                    </span>
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold truncate">
                      {job.status === 'running'
                        ? `Генерация: ${job.title}`
                        : job.status === 'done' && job.resultGame
                          ? `Готово: «${job.resultGame.title}»`
                          : job.title}
                    </div>
                    <div className="text-[11px] text-[#A7B8AE] truncate">
                      {job.statusLabel}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {job.status === 'running' && (
                    <span className="font-mono-num text-[11.5px] font-bold text-[#4ADE80]">
                      {job.percent}%
                    </span>
                  )}
                  {job.status !== 'running' && (
                    <button
                      type="button"
                      onClick={() => setBgJobs((prev) => prev.filter((x) => x.id !== job.id))}
                      aria-label="Скрыть уведомление"
                      className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#CBD5E1] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {job.status === 'running' && (
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${job.percent}%`,
                      background: 'linear-gradient(90deg, #21A038 0%, #34D399 100%)',
                    }}
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                {job.status === 'done' && job.resultGame && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = job.resultGame!;
                      setBgJobs((prev) => prev.filter((x) => x.id !== job.id));
                      handlePlayGame(target);
                    }}
                    className="flex-1 h-8 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Играть</span>
                  </button>
                )}
                {job.threadId && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenThreadId(job.threadId!);
                      setGigaChatCallMode(job.mode);
                    }}
                    className="h-8 px-3 rounded-full bg-white/10 hover:bg-white/18 text-[11.5px] font-medium text-[#D1FAE5] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>Открыть диалог</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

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
