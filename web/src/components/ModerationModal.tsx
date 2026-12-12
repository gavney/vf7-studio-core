import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Plus, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import {
  apiClient,
  type AdminOverviewData,
  type CuratedCollectionItem,
  type ModerationGameItem,
  type ModerationQueueItem,
  type ModerationReportItem,
} from '../api/client';
import type { CatalogGame, UserRole } from '../types/game';
import { DEFAULT_BANNED_WORDS, ROLE_META } from '../utils/roles';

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
  const [adminUsers, setAdminUsers] = useState<
    Array<{ nickname: string; role: UserRole; coins: number }>
  >([]);
  const [failureRate, setFailureRate] = useState(0);
  const [aiLimit, setAiLimit] = useState(5);
  const [note, setNote] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadAll = async () => {
    const [q, b, c, a, users] = await Promise.all([
      apiClient.fetchModerationQueue(currentNick || 'mod_demo'),
      apiClient.fetchBannedWords(),
      apiClient.fetchCollections(),
      apiClient.fetchAdminOverview(),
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
    }
    if (users) {
      setAdminUsers(users);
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
                Панель модерации и администрирования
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
            <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
              Проверка публикаций, удаление нарушающих игр, стоп-лист и управление правами
              {!apiConnected ? ' · Локальный режим каталога' : ' · Синхронизация с API'}
            </p>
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
              { id: 'moderator', label: 'Модератор (Удаление / Скрытие)' },
              { id: 'senior', label: 'Ст. модератор (Стоп-лист)' },
              { id: 'curator', label: 'Куратор (Подборки)' },
              { id: 'admin', label: 'Администратор' },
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <div className="text-[11px] text-[var(--text-muted)]">Активных игр</div>
                <div className="font-mono-num text-[16px] font-semibold">
                  {adminData?.metrics?.total_games ?? catalogGames.length}
                </div>
              </div>
              <div className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <div className="text-[11px] text-[var(--text-muted)]">Скрыто модератором</div>
                <div className="font-mono-num text-[16px] font-semibold">
                  {hiddenGameIds.length}
                </div>
              </div>
              <div className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <div className="text-[11px] text-[var(--text-muted)]">Запусков</div>
                <div className="font-mono-num text-[16px] font-semibold">
                  {adminData?.metrics?.total_plays ??
                    catalogGames.reduce((acc, g) => acc + g.plays, 0)}
                </div>
              </div>
              <div className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <div className="text-[11px] text-[var(--text-muted)]">Слов в стоп-листе</div>
                <div className="font-mono-num text-[16px] font-semibold text-[var(--accent)]">
                  {displayedBannedWords.length}
                </div>
              </div>
            </div>

            {renderGameModerationList(false)}

            {apiConnected && adminUsers.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Пользователи и роли ({adminUsers.length})
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {adminUsers.map((u) => (
                    <div
                      key={u.nickname}
                      className="p-2 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="font-mono-num font-semibold">@{u.nickname}</span>
                      <select
                        value={u.role}
                        onChange={async (e) => {
                          const nextRole = e.target.value as UserRole;
                          const ok = await apiClient.updateUserRoleByAdmin(
                            u.nickname,
                            nextRole,
                            currentNick
                          );
                          if (ok) {
                            setAdminUsers((prev) =>
                              prev.map((x) =>
                                x.nickname === u.nickname ? { ...x, role: nextRole } : x
                              )
                            );
                            setNote(`Роль @${u.nickname} обновлена на ${nextRole}.`);
                          }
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

            {adminData && (
              <>
                <div className="p-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-3">
                  <div className="text-[12px] font-medium">
                    Провайдеры ИИ:{' '}
                    <span className="font-mono-num text-[var(--accent)]">
                      {Object.entries(adminData.providers)
                        .map(([k, v]) => `${k}=${v}`)
                        .join(' · ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
                    <label className="space-y-1">
                      <span>Имитация сбоев (MOCK_FAILURE_RATE): {failureRate}</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.25}
                        value={failureRate}
                        onChange={(e) => setFailureRate(Number(e.target.value))}
                        className="w-full accent-[var(--accent)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Дневной лимит ИИ: {aiLimit}</span>
                      <input
                        type="range"
                        min={1}
                        max={20}
                        value={aiLimit}
                        onChange={(e) => setAiLimit(Number(e.target.value))}
                        className="w-full accent-[var(--accent)]"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.updateAdminSettings(failureRate, aiLimit);
                      setNote('Параметры платформы обновлены.');
                    }}
                    className="btn-primary h-8 px-3 text-[12px] cursor-pointer"
                  >
                    Применить настройки
                  </button>
                </div>

                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Журнал проверок (без ПДн)
                  </div>
                  {adminData.logs.map((l) => (
                    <div
                      key={l.id}
                      className="p-2 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between text-[11.5px]"
                    >
                      <span>
                        [{l.target_type}] {l.reason}
                      </span>
                      <span className="font-mono-num text-[var(--text-muted)]">
                        {l.verdict}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
