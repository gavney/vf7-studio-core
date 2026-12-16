import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Plus, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import {
  apiClient,
  type AdminOverviewData,
  type AdminUserRecord,
  type CuratedCollectionItem,
  type ModerationGameItem,
  type ModerationQueueItem,
  type ModerationReportItem,
} from '../api/client';
import type { CatalogGame, UserRole } from '../types/game';
import { DEFAULT_BANNED_WORDS, DEMO_ACCOUNTS, ROLE_META } from '../utils/roles';

interface ModerationModalProps {
  open: boolean;
  onClose: () => void;
  apiConnected: boolean;
  currentRole: UserRole;
  currentNick: string;
  catalogGames: CatalogGame[];
  hiddenGameIds: string[];
  onToggleHideGame: (gameId: string) => void;
  onDeleteGame: (game: CatalogGame) => void;
  localBannedWords: string[];
  onUpdateBannedWords: (words: string[]) => void;
  onCollectionsChanged?: () => void;
}

type RoleTab = 'moderator' | 'senior' | 'curator' | 'admin';
type AdminSubTab = 'tokens' | 'users' | 'games';

function defaultTabForRole(role: UserRole): RoleTab {
  if (role === 'admin') return 'admin';
  if (role === 'curator') return 'curator';
  if (role === 'senior_moderator') return 'senior';
  return 'moderator';
}

export const ModerationModal: React.FC<ModerationModalProps> = ({
  open,
  onClose,
  apiConnected,
  currentRole,
  currentNick,
  catalogGames,
  hiddenGameIds,
  onToggleHideGame,
  onDeleteGame,
  localBannedWords,
  onUpdateBannedWords,
  onCollectionsChanged,
}) => {
  const [tab, setTab] = useState<RoleTab>(defaultTabForRole(currentRole));
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('tokens');
  const [userSearch, setUserSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [assets, setAssets] = useState<ModerationQueueItem[]>([]);
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [apiGames, setApiGames] = useState<ModerationGameItem[]>([]);
  const [bannedWords, setBannedWords] = useState<
    Array<{ word: string; added_by: string }>
  >([]);
  const [newWord, setNewWord] = useState('');
  const [collections, setCollections] = useState<CuratedCollectionItem[]>([]);
  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colTheme, setColTheme] = useState('space');
  const [adminData, setAdminData] = useState<AdminOverviewData | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [tokenDrafts, setTokenDrafts] = useState<Record<string, number>>({});
  const [aiLimitDrafts, setAiLimitDrafts] = useState<Record<string, number>>({});
  const [failureRate, setFailureRate] = useState(0);
  const [aiLimit, setAiLimit] = useState(5);
  const [defaultTokenLimit, setDefaultTokenLimit] = useState(25000);
  const [maxTokensPerReq, setMaxTokensPerReq] = useState(6000);
  const [applyTokenToAll, setApplyTokenToAll] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadAll = async () => {
    const [q, b, c, a, users] = await Promise.all([
      apiClient.fetchModerationQueue(currentNick || 'mod_demo'),
      apiClient.fetchBannedWords(),
      apiClient.fetchCollections(),
      currentRole === 'admin' ? apiClient.fetchAdminOverview(currentNick) : Promise.resolve(null),
      currentRole === 'admin' ? apiClient.fetchAdminUsers(currentNick) : Promise.resolve(null),
    ]);
    if (q) {
      setAssets(q.assets);
      setReports(q.reports);
      setApiGames(q.games);
    }
    if (b) setBannedWords(b);
    if (c) setCollections(c);
    if (a) {
      setAdminData(a);
      setFailureRate(a.mock_failure_rate);
      setAiLimit(a.daily_ai_limit);
      setDefaultTokenLimit(a.default_daily_token_limit ?? 25000);
      setMaxTokensPerReq(a.max_tokens_per_request ?? 6000);
    }
    if (users) {
      setAdminUsers(users);
      setTokenDrafts(
        Object.fromEntries(users.map((u) => [u.nickname, u.daily_token_limit]))
      );
      setAiLimitDrafts(
        Object.fromEntries(users.map((u) => [u.nickname, u.daily_ai_limit]))
      );
    }
  };

  useEffect(() => {
    if (!open) return;
    setTab(defaultTabForRole(currentRole));
    setNote(null);
    setConfirmDeleteId(null);
    if (apiConnected) {
      void loadAll();
    } else {
      const merged = Array.from(new Set([...DEFAULT_BANNED_WORDS, ...localBannedWords]));
      setBannedWords(merged.map((w) => ({ word: w, added_by: 'system' })));
      if (currentRole === 'admin') {
        const localDemoUsers: AdminUserRecord[] = DEMO_ACCOUNTS.map((acc) => ({
          nickname: acc.nickname,
          role: acc.role,
          coins: acc.coins,
          daily_ai_used: 0,
          daily_ai_limit: 20,
          daily_token_used: 0,
          daily_token_limit: 25000,
          uploads_allowed: true,
        }));
        setAdminUsers(localDemoUsers);
        setTokenDrafts(
          Object.fromEntries(localDemoUsers.map((u) => [u.nickname, u.daily_token_limit]))
        );
        setAiLimitDrafts(
          Object.fromEntries(localDemoUsers.map((u) => [u.nickname, u.daily_ai_limit]))
        );
      }
    }
  }, [open, apiConnected, currentRole]);

  if (!open) return null;

  const filteredCatalog = catalogGames.filter((g) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      g.title.toLowerCase().includes(q) ||
      g.id.toLowerCase().includes(q) ||
      g.template.toLowerCase().includes(q)
    );
  });

  const displayedBannedWords =
    apiConnected && bannedWords.length > 0
      ? bannedWords
      : Array.from(new Set([...DEFAULT_BANNED_WORDS, ...localBannedWords])).map((w) => ({
          word: w,
          added_by: DEFAULT_BANNED_WORDS.includes(w) ? 'system' : currentNick,
        }));

  const handleDeleteGameAction = async (game: CatalogGame) => {
    if (apiConnected) {
      await apiClient.deleteGame(game.id, currentNick);
      setApiGames((prev) => prev.filter((item) => item.id !== game.id));
    }
    onDeleteGame(game);
    setConfirmDeleteId(null);
    setNote(`Игра «${game.title}» удалена с платформы.`);
  };

  const renderGameModerationList = (anonymizeAuthor: boolean) => (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Игры в каталоге ({filteredCatalog.length})
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск игры по названию..."
            className="w-full h-8 pl-8 pr-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
          />
        </div>
      </div>

      <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
        {filteredCatalog.map((g) => {
          const isHidden = hiddenGameIds.includes(g.id);
          const apiStatus = apiGames.find((x) => x.id === g.id)?.status;
          const confirming = confirmDeleteId === g.id;
          return (
            <div
              key={g.id}
              className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[12px]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    {g.title}
                  </span>
                  <span
                    className={`font-mono-num text-[10.5px] px-1.5 py-0.5 rounded-[4px] ${
                      isHidden || apiStatus === 'hidden'
                        ? 'bg-[#FFF4E2] text-[#8A5300]'
                        : 'bg-[#E7F6EC] text-[#146B24]'
                    }`}
                  >
                    {isHidden || apiStatus === 'hidden' ? 'скрыта' : 'опубликована'}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
                  id: {g.id} · {g.template} ·{' '}
                  {anonymizeAuthor ? 'автор скрыт (без ПДн)' : `@${g.authorNick}`}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    if (apiConnected) {
                      const nextDecision = isHidden ? 'approved' : 'rejected';
                      await apiClient.decideModeration(
                        g.id,
                        nextDecision,
                        nextDecision === 'rejected'
                          ? 'Скрыто модератором'
                          : 'Восстановлено модератором',
                        currentNick || 'mod_demo',
                        'game'
                      );
                    }
                    onToggleHideGame(g.id);
                    setNote(
                      isHidden
                        ? `Игра «${g.title}» возвращена в каталог.`
                        : `Игра «${g.title}» скрыта из каталога.`
                    );
                  }}
                  className="btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  {isHidden ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Вернуть
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Скрыть
                    </>
                  )}
                </button>

                {confirming ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleDeleteGameAction(g)}
                      className="h-7 px-2.5 rounded-[6px] bg-[#C62828] hover:bg-[#A61D1D] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Подтвердить удаление
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="btn-secondary h-7 px-2 text-[11px] cursor-pointer"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(g.id)}
                    className="h-7 px-2.5 rounded-[6px] bg-[#FCE8E6] hover:bg-[#F8D2CE] text-[#A5281B] border border-[#F3B9B3] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Удалить
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[14px] max-w-4xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Панель управления
              </h2>
              <span
                className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold"
                style={{
                  backgroundColor: ROLE_META[currentRole].badgeBg,
                  color: ROLE_META[currentRole].badgeText,
                }}
              >
                {ROLE_META[currentRole].shortLabel} · @{currentNick}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[8px] border border-[var(--border-subtle)] hover:bg-[var(--bg-recessed)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1 bg-[var(--bg-recessed)] p-1 rounded-[8px] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'moderator', label: 'Модерация' },
              { id: 'senior', label: 'Стоп-лист' },
              { id: 'curator', label: 'Подборки' },
              { id: 'admin', label: 'Админ' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setNote(null);
              }}
              className={`px-3 py-1.5 rounded-[6px] text-[12px] font-semibold cursor-pointer ${
                tab === t.id
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {note && (
          <div className="p-2.5 rounded-[8px] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[12px] text-[var(--accent)] font-medium">
            {note}
          </div>
        )}

        {tab === 'moderator' ? (
          <div className="space-y-4">
            <div className="p-2.5 rounded-[8px] bg-[#FFF9ED] border border-[#F3DFB8] text-[12px] text-[#7D4E00] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              Очередь модератора анонимизирована: персональные данные авторов скрыты.
            </div>

            {apiConnected && (
              <>
                <div className="space-y-2">
                  <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Загруженные картинки ({assets.length})
                  </div>
                  {assets.length === 0 ? (
                    <div className="p-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)]">
                      Нет файлов в очереди.
                    </div>
                  ) : (
                    assets.map((item) => (
                      <div
                        key={item.hash}
                        className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                      >
                        <div className="font-mono-num text-[12px] truncate">
                          {item.hash.slice(0, 18)}… ({item.kind})
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiClient.decideModeration(
                                item.hash,
                                'rejected',
                                'Отклонено модератором',
                                currentNick || 'mod_demo',
                                'asset'
                              );
                              setAssets((p) => p.filter((x) => x.hash !== item.hash));
                              setNote('Изображение отклонено.');
                            }}
                            className="btn-secondary h-7 px-2.5 text-[11.5px] cursor-pointer"
                          >
                            Отклонить
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiClient.decideModeration(
                                item.hash,
                                'approved',
                                'Одобрено модератором',
                                currentNick || 'mod_demo',
                                'asset'
                              );
                              setAssets((p) => p.filter((x) => x.hash !== item.hash));
                              setNote('Изображение одобрено и доступно игрокам.');
                            }}
                            className="btn-primary h-7 px-2.5 text-[11.5px] cursor-pointer"
                          >
                            Одобрить
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Жалобы игроков ({reports.length})
                  </div>
                  {reports.length === 0 ? (
                    <div className="p-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)]">
                      Новых жалоб нет.
                    </div>
                  ) : (
                    reports.slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between text-[12px]"
                      >
                        <span>
                          Игра <span className="font-mono-num">{r.target_id}</span>:{' '}
                          {r.reason}
                        </span>
                        <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                          {r.verdict}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {renderGameModerationList(true)}
          </div>
        ) : tab === 'senior' ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Новое запрещённое слово для стоп-листа"
                className="flex-1 h-9 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12.5px]"
              />
              <button
                type="button"
                onClick={async () => {
                  const clean = newWord.trim().toLowerCase();
                  if (!clean) return;
                  if (apiConnected) {
                    await apiClient.addBannedWord(clean);
                  }
                  const nextLocal = Array.from(new Set([...localBannedWords, clean]));
                  onUpdateBannedWords(nextLocal);
                  setBannedWords((p) =>
                    p.some((x) => x.word === clean)
                      ? p
                      : [...p, { word: clean, added_by: currentNick }]
                  );
                  setNewWord('');
                  setNote(`Слово «${clean}» добавлено в стоп-лист.`);
                }}
                className="btn-primary h-9 px-3.5 text-[12px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {displayedBannedWords.map((w) => (
                <span
                  key={w.word}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
                >
                  <span>{w.word}</span>
                  {!DEFAULT_BANNED_WORDS.includes(w.word) && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (apiConnected) {
                          await apiClient.deleteBannedWord(w.word);
                        }
                        onUpdateBannedWords(localBannedWords.filter((x) => x !== w.word));
                        setBannedWords((p) => p.filter((x) => x.word !== w.word));
                      }}
                      className="text-[var(--text-muted)] hover:text-[#B93829] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        ) : tab === 'curator' ? (
          <div className="space-y-4">
            {!apiConnected && (
              <div className="p-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-secondary)]">
                Подборки недели сохраняются в базе сервера при запуске FastAPI (`uvicorn`).
              </div>
            )}
            <div className="p-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2.5">
              <div className="text-[12px] font-medium">
                Новая тематическая подборка
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={colTitle}
                  onChange={(e) => setColTitle(e.target.value)}
                  placeholder="Название (напр. Зимние гонки)"
                  className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
                />
                <select
                  value={colTheme}
                  onChange={(e) => setColTheme(e.target.value)}
                  className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
                >
                  <option value="space">Космос</option>
                  <option value="forest">Лес</option>
                  <option value="winter">Зима</option>
                  <option value="castle">Замок</option>
                </select>
                <input
                  type="text"
                  value={colDesc}
                  onChange={(e) => setColDesc(e.target.value)}
                  placeholder="Короткое описание"
                  className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!colTitle.trim() || !colDesc.trim()) return;
                  if (apiConnected && (await apiClient.createCollection(colTitle, colTheme, colDesc))) {
                    setColTitle('');
                    setColDesc('');
                    const next = await apiClient.fetchCollections();
                    if (next) setCollections(next);
                    onCollectionsChanged?.();
                    setNote('Подборка сохранена куратором.');
                  } else {
                    setCollections((prev) => [
                      {
                        id: `local-${Date.now()}`,
                        title: colTitle.trim(),
                        theme: colTheme,
                        description: colDesc.trim(),
                        game_ids: [],
                      },
                      ...prev,
                    ]);
                    setColTitle('');
                    setColDesc('');
                    setNote('Локальная подборка добавлена для предпросмотра.');
                  }
                }}
                className="btn-primary h-8 px-3 text-[12px] cursor-pointer"
              >
                Опубликовать подборку
              </button>
            </div>

            <div className="space-y-2">
              {collections.map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between text-[12.5px]"
                >
                  <div>
                    <div className="font-medium">{c.title}</div>
                    <div className="text-[11.5px] text-[var(--text-secondary)]">
                      {c.description}
                    </div>
                  </div>
                  <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-[4px] bg-[var(--bg-recessed)]">
                    {c.theme}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Компактная сводка + 3 простые вкладки админки */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'tokens', label: 'Токены' },
                    { id: 'users', label: `Роли (${adminUsers.length})` },
                    { id: 'games', label: `Игры (${catalogGames.length})` },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setAdminSubTab(sub.id)}
                    className={`h-8 px-3 rounded-[8px] text-[12px] font-semibold border cursor-pointer transition-colors ${
                      adminSubTab === sub.id
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-recessed)]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 font-mono-num text-[11.5px] text-[var(--text-secondary)]">
                <span>Игр: {adminData?.metrics?.total_games ?? catalogGames.length}</span>
                <span>
                  Токенов: {(adminData?.metrics?.total_tokens_used ?? 0).toLocaleString('ru-RU')}
                </span>
              </div>
            </div>

            {adminSubTab === 'tokens' && (
              <div className="space-y-3">
                {/* Глобальный лимит в 1 простую строку */}
                <div className="p-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex flex-wrap items-end gap-2.5">
                  <label className="space-y-1 text-[12px]">
                    <span className="font-semibold text-[var(--text-primary)] block">
                      Лимит токенов/день
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      step={500}
                      value={defaultTokenLimit}
                      onChange={(e) => setDefaultTokenLimit(Math.max(0, Number(e.target.value) || 0))}
                      className="w-32 h-8 px-2.5 rounded-[7px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] font-mono-num text-[12.5px]"
                    />
                  </label>

                  <label className="space-y-1 text-[12px]">
                    <span className="font-semibold text-[var(--text-primary)] block">
                      Макс. на 1 запрос
                    </span>
                    <input
                      type="number"
                      min={200}
                      max={20000}
                      step={200}
                      value={maxTokensPerReq}
                      onChange={(e) => setMaxTokensPerReq(Math.max(200, Number(e.target.value) || 200))}
                      className="w-28 h-8 px-2.5 rounded-[7px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] font-mono-num text-[12.5px]"
                    />
                  </label>

                  <label className="flex items-center gap-1.5 h-8 text-[12px] text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyTokenToAll}
                      onChange={(e) => setApplyTokenToAll(e.target.checked)}
                      className="w-4 h-4 accent-[var(--accent)]"
                    />
                    <span>Для всех</span>
                  </label>

                  <button
                    type="button"
                    onClick={async () => {
                      if (apiConnected) {
                        await apiClient.updateAdminSettings(
                          failureRate,
                          aiLimit,
                          {
                            default_daily_token_limit: defaultTokenLimit,
                            max_tokens_per_request: maxTokensPerReq,
                            apply_token_limit_to_all: applyTokenToAll,
                          },
                          currentNick
                        );
                        if (applyTokenToAll) {
                          const refreshed = await apiClient.fetchAdminUsers(currentNick);
                          if (refreshed) {
                            setAdminUsers(refreshed);
                            setTokenDrafts(
                              Object.fromEntries(refreshed.map((u) => [u.nickname, u.daily_token_limit]))
                            );
                          }
                        }
                      } else if (applyTokenToAll) {
                        setAdminUsers((prev) =>
                          prev.map((u) => ({ ...u, daily_token_limit: defaultTokenLimit }))
                        );
                        setTokenDrafts((prev) => {
                          const next = { ...prev };
                          for (const k of Object.keys(next)) next[k] = defaultTokenLimit;
                          return next;
                        });
                      }
                      setNote('Лимиты токенов сохранены.');
                    }}
                    className="h-8 px-3.5 rounded-[7px] bg-[#21A038] hover:bg-[#19872E] text-white text-[12px] font-semibold cursor-pointer ml-auto"
                  >
                    Применить
                  </button>
                </div>

                {/* Список пользователей с лимитами */}
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                  {adminUsers.map((u) => {
                    const draftTok = tokenDrafts[u.nickname] ?? u.daily_token_limit;
                    const draftAi = aiLimitDrafts[u.nickname] ?? u.daily_ai_limit;
                    return (
                      <div
                        key={u.nickname}
                        className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-[165px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                              @{u.nickname}
                            </span>
                            <span className="px-1.5 py-px rounded bg-[#E7F6EC] text-[#146B24] text-[10px] font-bold uppercase">
                              {u.subscription_tier ?? 'free'}
                            </span>
                          </div>
                          <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                            {u.daily_token_used} / {u.daily_token_limit}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={1000000}
                            step={500}
                            value={draftTok}
                            onChange={(e) =>
                              setTokenDrafts((prev) => ({
                                ...prev,
                                [u.nickname]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            aria-label={`Лимит токенов для ${u.nickname}`}
                            className="w-24 h-7 px-2 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] font-mono-num text-[12px]"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (apiConnected) {
                                const upd = await apiClient.updateUserLimitsByAdmin(
                                  {
                                    nickname: u.nickname,
                                    daily_token_limit: draftTok,
                                    daily_ai_limit: draftAi,
                                  },
                                  currentNick
                                );
                                if (!upd) return;
                              }
                              setAdminUsers((prev) =>
                                prev.map((x) =>
                                  x.nickname === u.nickname
                                    ? { ...x, daily_token_limit: draftTok }
                                    : x
                                )
                              );
                              setNote(`@${u.nickname}: лимит ${draftTok} ток/день.`);
                            }}
                            className="h-7 px-2.5 rounded-[6px] bg-[#21A038] hover:bg-[#19872E] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Сохранить
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (apiConnected) {
                                const upd = await apiClient.updateUserLimitsByAdmin(
                                  {
                                    nickname: u.nickname,
                                    daily_token_limit: draftTok,
                                    daily_ai_limit: draftAi,
                                    reset_usage: true,
                                  },
                                  currentNick
                                );
                                if (!upd) return;
                              }
                              setAdminUsers((prev) =>
                                prev.map((x) =>
                                  x.nickname === u.nickname
                                    ? { ...x, daily_token_used: 0, daily_token_limit: draftTok }
                                    : x
                                )
                              );
                              setNote(`Расход @${u.nickname} сброшен.`);
                            }}
                            className="h-7 px-2 rounded-[6px] bg-[var(--bg-panel)] hover:bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[11px] cursor-pointer"
                          >
                            Сбросить
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {adminSubTab === 'users' && (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Найти пользователя по логину..."
                  className="w-full h-8 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
                />
                <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                  {adminUsers
                    .filter(
                      (u) =>
                        !userSearch.trim() ||
                        u.nickname.toLowerCase().includes(userSearch.trim().toLowerCase())
                    )
                    .map((u) => (
                      <div
                        key={u.nickname}
                        className="p-2 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[12px]"
                      >
                        <span className="font-mono-num font-semibold">@{u.nickname}</span>
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            const nextRole = e.target.value as UserRole;
                            if (apiConnected) {
                              const ok = await apiClient.updateUserRoleByAdmin(
                                u.nickname,
                                nextRole,
                                currentNick
                              );
                              if (!ok) return;
                            }
                            setAdminUsers((prev) =>
                              prev.map((x) =>
                                x.nickname === u.nickname ? { ...x, role: nextRole } : x
                              )
                            );
                            setNote(`Роль @${u.nickname}: ${ROLE_META[nextRole].shortLabel}.`);
                          }}
                          className="h-7 px-2 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[11.5px]"
                        >
                          {(Object.keys(ROLE_META) as UserRole[]).map((rk) => (
                            <option key={rk} value={rk}>
                              {ROLE_META[rk].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {adminSubTab === 'games' && (
              <div className="space-y-3">
                {renderGameModerationList(false)}
                {adminData && adminData.logs.length > 0 && (
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Журнал
                    </div>
                    {adminData.logs.slice(0, 10).map((l) => (
                      <div
                        key={l.id}
                        className="p-1.5 rounded-[5px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between text-[11px]"
                      >
                        <span className="truncate">[{l.target_type}] {l.reason}</span>
                        <span className="font-mono-num text-[var(--text-muted)] ml-2 shrink-0">
                          {l.verdict}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
