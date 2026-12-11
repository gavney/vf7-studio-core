import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import {
  apiClient,
  type AdminOverviewData,
  type CuratedCollectionItem,
  type ModerationGameItem,
  type ModerationQueueItem,
  type ModerationReportItem,
} from '../api/client';

interface ModerationModalProps {
  open: boolean;
  onClose: () => void;
  apiConnected: boolean;
  onCollectionsChanged?: () => void;
}

type RoleTab = 'moderator' | 'senior' | 'curator' | 'admin';

export const ModerationModal: React.FC<ModerationModalProps> = ({
  open,
  onClose,
  apiConnected,
  onCollectionsChanged,
}) => {
  const [tab, setTab] = useState<RoleTab>('moderator');
  const [assets, setAssets] = useState<ModerationQueueItem[]>([]);
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [games, setGames] = useState<ModerationGameItem[]>([]);
  const [bannedWords, setBannedWords] = useState<
    Array<{ word: string; added_by: string }>
  >([]);
  const [newWord, setNewWord] = useState('');
  const [collections, setCollections] = useState<CuratedCollectionItem[]>([]);
  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colTheme, setColTheme] = useState('space');
  const [adminData, setAdminData] = useState<AdminOverviewData | null>(null);
  const [failureRate, setFailureRate] = useState(0);
  const [aiLimit, setAiLimit] = useState(5);
  const [note, setNote] = useState<string | null>(null);

  const loadAll = async () => {
    const [q, b, c, a] = await Promise.all([
      apiClient.fetchModerationQueue('mod_demo'),
      apiClient.fetchBannedWords(),
      apiClient.fetchCollections(),
      apiClient.fetchAdminOverview(),
    ]);
    if (q) {
      setAssets(q.assets);
      setReports(q.reports);
      setGames(q.games);
    }
    if (b) setBannedWords(b);
    if (c) setCollections(c);
    if (a) {
      setAdminData(a);
      setFailureRate(a.mock_failure_rate);
      setAiLimit(a.daily_ai_limit);
    }
  };

  useEffect(() => {
    if (open && apiConnected) {
      loadAll();
    }
  }, [open, apiConnected]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[8px] max-w-3xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Центр ролей: модерация, кураторство и настройки
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Разделение прав на сервере · просмотр без персональных данных
              авторов
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-[6px] border border-[var(--border-subtle)] hover:bg-[var(--bg-recessed)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Переключатель ролей */}
        <div className="flex flex-wrap gap-1 bg-[var(--bg-recessed)] p-1 rounded-[6px] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'moderator', label: 'Модератор' },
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
              className={`px-3 py-1 rounded-[4px] text-[12px] font-medium cursor-pointer ${
                tab === t.id
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-secondary)] border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {note && (
          <div className="p-2.5 rounded-[6px] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[12px] text-[var(--accent)] font-medium">
            {note}
          </div>
        )}

        {!apiConnected ? (
          <div className="p-4 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12.5px] text-[var(--text-secondary)]">
            Бэкенд не подключён. Запустите FastAPI на порту 8000 для работы с
            очередью модерации, стоп-листом и подборками куратора.
          </div>
        ) : tab === 'moderator' ? (
          <div className="space-y-4">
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
                            'mod_demo',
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
                            'mod_demo',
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

            <div className="space-y-2">
              <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Статус игр в каталоге ({games.length})
              </div>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {games.map((g) => (
                  <div
                    key={g.id}
                    className="p-2 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[12px]"
                  >
                    <div className="truncate">
                      <span className="font-medium">{g.title}</span>{' '}
                      <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                        [{g.status}]
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextDecision =
                          g.status === 'published' ? 'rejected' : 'approved';
                        const res = await apiClient.decideModeration(
                          g.id,
                          nextDecision,
                          nextDecision === 'rejected'
                            ? 'Скрыто модератором'
                            : 'Восстановлено модератором',
                          'mod_demo',
                          'game'
                        );
                        if (res) {
                          setGames((prev) =>
                            prev.map((x) =>
                              x.id === g.id ? { ...x, status: res.status } : x
                            )
                          );
                          setNote(`Статус игры «${g.title}»: ${res.status}`);
                          onCollectionsChanged?.();
                        }
                      }}
                      className="btn-secondary h-7 px-2.5 text-[11px] shrink-0 cursor-pointer"
                    >
                      {g.status === 'published' ? 'Скрыть' : 'Вернуть'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : tab === 'senior' ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Новое запрещённое слово"
                className="flex-1 h-8 px-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12.5px]"
              />
              <button
                type="button"
                onClick={async () => {
                  const clean = newWord.trim().toLowerCase();
                  if (!clean) return;
                  if (await apiClient.addBannedWord(clean)) {
                    setBannedWords((p) =>
                      p.some((x) => x.word === clean)
                        ? p
                        : [...p, { word: clean, added_by: 'senior_mod' }]
                    );
                    setNewWord('');
                    setNote(`Слово «${clean}» добавлено в стоп-лист.`);
                  }
                }}
                className="btn-primary h-8 px-3 text-[12px] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {bannedWords.map((w) => (
                <span
                  key={w.word}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
                >
                  <span>{w.word}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.deleteBannedWord(w.word);
                      setBannedWords((p) => p.filter((x) => x.word !== w.word));
                    }}
                    className="text-[var(--text-muted)] hover:text-[#B93829] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        ) : tab === 'curator' ? (
          <div className="space-y-4">
            <div className="p-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2.5">
              <div className="text-[12px] font-medium">
                Новая тематическая подборка
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={colTitle}
                  onChange={(e) => setColTitle(e.target.value)}
                  placeholder="Название (напр. Зимние гонки)"
                  className="h-8 px-2.5 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
                />
                <select
                  value={colTheme}
                  onChange={(e) => setColTheme(e.target.value)}
                  className="h-8 px-2.5 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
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
                  className="h-8 px-2.5 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!colTitle.trim() || !colDesc.trim()) return;
                  if (
                    await apiClient.createCollection(colTitle, colTheme, colDesc)
                  ) {
                    setColTitle('');
                    setColDesc('');
                    const next = await apiClient.fetchCollections();
                    if (next) setCollections(next);
                    onCollectionsChanged?.();
                    setNote('Подборка сохранена куратором.');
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
                  className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between text-[12.5px]"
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
            {adminData && (
              <>
                {adminData.metrics && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                      <div className="text-[11px] text-[var(--text-muted)]">Игр в БД</div>
                      <div className="font-mono-num text-[16px] font-semibold">
                        {adminData.metrics.total_games}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                      <div className="text-[11px] text-[var(--text-muted)]">Запусков</div>
                      <div className="font-mono-num text-[16px] font-semibold">
                        {adminData.metrics.total_plays}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                      <div className="text-[11px] text-[var(--text-muted)]">Прохождений</div>
                      <div className="font-mono-num text-[16px] font-semibold">
                        {adminData.metrics.total_completions}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                      <div className="text-[11px] text-[var(--text-muted)]">Себестоимость</div>
                      <div className="font-mono-num text-[16px] font-semibold text-[var(--accent)]">
                        ~{adminData.metrics.estimated_cost_per_game_rub} ₽
                      </div>
                    </div>
                  </div>
                )}
                <div className="p-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-3">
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

                <div className="space-y-1.5 max-h-44 overflow-y-auto">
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
