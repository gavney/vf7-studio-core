import React, { useState } from 'react';
import type { ArcadeUiKind, ArcadeUiWidget, ArcadeWorld } from '../types/game';

interface UiHudEditorTabProps {
  world: ArcadeWorld;
  onChangeWorld: (updater: (prev: ArcadeWorld) => ArcadeWorld) => void;
}

const UI_KIND_LABELS: Record<ArcadeUiKind, string> = {
  label: 'Текст / счётчик',
  badge: 'Бейдж с рамкой',
  bar: 'Шкала (Progress Bar)',
  panel: 'Инфо-панель',
  dialog: 'Окно диалога',
  button: 'Кнопка (клик)',
};

const PLACEHOLDERS = [
  { token: '{score}', label: 'Очки' },
  { token: '{hp}', label: 'HP' },
  { token: '{maxHp}', label: 'Макс HP' },
  { token: '{level}', label: 'Уровень' },
  { token: '{enemies}', label: 'Враги' },
  { token: '{time}', label: 'Время (с)' },
];

export const UiHudEditorTab: React.FC<UiHudEditorTabProps> = ({
  world,
  onChangeWorld,
}) => {
  const widgets = world.ui ?? [];
  const [selectedId, setSelectedId] = useState<string>(widgets[0]?.id ?? '');
  const selected = widgets.find((w) => w.id === selectedId) ?? widgets[0] ?? null;

  const updateWidgets = (fn: (list: ArcadeUiWidget[]) => ArcadeUiWidget[]) => {
    onChangeWorld((prev) => ({ ...prev, ui: fn(prev.ui ?? []) }));
  };

  const addPresetWidget = (kind: ArcadeUiKind) => {
    const id = `ui_${kind}_${Date.now().toString().slice(-3)}`;
    const base: ArcadeUiWidget =
      kind === 'bar'
        ? {
            id,
            kind: 'bar',
            x: 16,
            y: 16,
            w: 180,
            h: 22,
            text: 'Здоровье: {hp}/{maxHp}',
            varName: 'hp',
            maxValue: 100,
            color: '#1E823A',
            bg: '#141413',
            visible: true,
          }
        : kind === 'badge'
          ? {
              id,
              kind: 'badge',
              x: 520,
              y: 14,
              h: 26,
              text: 'Очки: {score} · Враги: {enemies}',
              color: '#1E823A',
              bg: '#141413',
              visible: true,
            }
          : kind === 'dialog'
            ? {
                id,
                kind: 'dialog',
                x: 140,
                y: 318,
                w: 440,
                h: 82,
                text: 'Задание уровня {level}: найди все награды и доберись до выхода!',
                color: '#1E823A',
                bg: '#141413',
                visible: true,
              }
            : kind === 'panel'
              ? {
                  id,
                  kind: 'panel',
                  x: 16,
                  y: 48,
                  w: 190,
                  h: 58,
                  text: 'Таймер: {time} с\nУровень {level}/{totalLevels}',
                  color: '#3B82F6',
                  bg: '#141413',
                  visible: true,
                }
              : kind === 'button'
                ? {
                    id,
                    kind: 'button',
                    x: 560,
                    y: 374,
                    w: 142,
                    h: 32,
                    text: 'Аптечка (+25 HP)',
                    color: '#1E823A',
                    actionKind: 'healPlayer',
                    actionValue: 25,
                    visible: true,
                  }
                : {
                    id,
                    kind: 'label',
                    x: 18,
                    y: 26,
                    text: 'Счёт: {score}',
                    color: '#F4F4F2',
                    visible: true,
                  };

    updateWidgets((list) => [...list, base]);
    setSelectedId(id);
  };

  const updateSelected = (patch: Partial<ArcadeUiWidget>) => {
    if (!selected) return;
    updateWidgets((list) =>
      list.map((w) => (w.id === selected.id ? { ...w, ...patch } : w)),
    );
  };

  const formatPreview = (raw: string) =>
    raw
      .replace(/\{score\}/g, '150')
      .replace(/\{hp\}/g, '85')
      .replace(/\{maxHp\}/g, '100')
      .replace(/\{level\}/g, '1')
      .replace(/\{totalLevels\}/g, String(world.levels.length))
      .replace(/\{enemies\}/g, '4')
      .replace(/\{time\}/g, '28')
      .replace(/\{([a-zA-Z0-9_а-яА-ЯёЁ]+)\}/g, '0');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Левая колонка: шаблоны и список элементов UI */}
      <div className="lg:col-span-4 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
            Элементы интерфейса ({widgets.length})
          </span>
        </div>

        <label className="p-2.5 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-[6px] flex items-center gap-2 text-[12px] text-[var(--text-primary)] cursor-pointer">
          <input
            type="checkbox"
            checked={world.showTopHud !== false}
            onChange={(e) =>
              onChangeWorld((p) => ({ ...p, showTopHud: e.target.checked }))
            }
          />
          Стандартная верхняя панель (HP, уровень, очки)
        </label>

        <div className="space-y-1.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
            Добавить на экран (720×420)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['label', '+ Текст / счётчик'],
                ['badge', '+ Бейдж'],
                ['bar', '+ Шкала / Bar'],
                ['dialog', '+ Диалог'],
                ['panel', '+ Панель'],
                ['button', '+ Кнопка действия'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => addPresetWidget(k)}
                className="h-8 px-2 bg-[var(--bg-recessed)] hover:border-[var(--accent)] border border-[var(--border-strong)] rounded-[6px] text-[11.5px] font-medium text-[var(--text-primary)] text-left cursor-pointer"
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1 max-h-[300px] overflow-y-auto">
          {widgets.length === 0 ? (
            <p className="text-[11.5px] text-[var(--text-muted)] py-3 text-center border border-dashed border-[var(--border-subtle)] rounded-[6px]">
              Пока нет своих UI-элементов. Добавьте счётчик, шкалу, диалог или кнопку выше.
            </p>
          ) : (
            widgets.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedId(w.id)}
                className={`w-full p-2 rounded-[6px] border text-left flex items-center justify-between gap-2 cursor-pointer ${
                  selected?.id === w.id
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-recessed)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[12px] font-medium truncate">
                    {w.text || w.id}
                  </div>
                  <div className="text-[10.5px] font-mono opacity-80">
                    {UI_KIND_LABELS[w.kind]} · {Math.round(w.x)},{Math.round(w.y)}
                  </div>
                </div>
                <span className="text-[10px] font-mono opacity-75 shrink-0">
                  {w.visible === false ? 'скрыт' : 'виден'}
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Правая колонка: превью экрана + инспектор виджета */}
      <div className="lg:col-span-8 space-y-4">
        <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-3 space-y-2">
          <div className="flex items-center justify-between text-[11.5px] text-[var(--text-muted)]">
            <span>Предпросмотр интерфейса на экране игры (720×420)</span>
            <span>Кликните по виджету для редактирования</span>
          </div>
          <div
            className="relative w-full aspect-[720/420] rounded-[6px] border border-[var(--border-strong)] overflow-hidden select-none"
            style={{ backgroundColor: world.levels[0]?.bg || '#16181F' }}
          >
            {widgets.map((w) => {
              const leftPct = `${(w.x / 720) * 100}%`;
              const topPct = `${(w.y / 420) * 100}%`;
              const isSel = selected?.id === w.id;
              const txt = formatPreview(w.text || '');
              return (
                <div
                  key={w.id}
                  onClick={() => setSelectedId(w.id)}
                  style={{
                    left: leftPct,
                    top: topPct,
                    width: w.w ? `${(w.w / 720) * 100}%` : undefined,
                    minHeight: w.h ? `${(w.h / 420) * 100}%` : undefined,
                    backgroundColor:
                      w.kind === 'label'
                        ? 'transparent'
                        : w.bg || (w.kind === 'button' ? w.color || '#1E823A' : 'rgba(20,20,19,0.88)'),
                    borderColor: isSel ? '#FACC15' : w.color || '#40403C',
                    opacity: w.visible === false ? 0.45 : 1,
                  }}
                  className={`absolute px-2 py-1 text-[11px] font-mono cursor-pointer whitespace-pre-wrap ${
                    w.kind === 'label'
                      ? 'font-bold text-[#F4F4F2]'
                      : 'border rounded-[3px] text-[#F4F4F2]'
                  }`}
                >
                  {w.kind === 'bar' && (
                    <div
                      className="h-1.5 rounded-[2px] mb-0.5"
                      style={{ width: '75%', backgroundColor: w.color || '#1E823A' }}
                    />
                  )}
                  {txt}
                </div>
              );
            })}
          </div>
        </div>

        {selected && (
          <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[8px] p-4 space-y-3 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
              <span className="text-[13px] font-semibold">
                Настройка UI: <code className="font-mono text-[var(--accent)]">{selected.id}</code>
              </span>
              <button
                type="button"
                onClick={() => {
                  const rest = widgets.filter((w) => w.id !== selected.id);
                  updateWidgets(() => rest);
                  setSelectedId(rest[0]?.id ?? '');
                }}
                className="h-7 px-2.5 bg-[#FEE2E2] hover:bg-[#FECACA] border border-[#FCA5A5] text-[#B91C1C] rounded-[4px] text-[11px] cursor-pointer"
              >
                Удалить элемент
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex flex-col gap-1">
                ID (для скриптов showUi/hideUi)
                <input
                  value={selected.id}
                  onChange={(e) => {
                    const nextId = e.target.value.replace(/\s+/g, '_');
                    if (!nextId) return;
                    updateWidgets((list) =>
                      list.map((w) => (w.id === selected.id ? { ...w, id: nextId } : w)),
                    );
                    setSelectedId(nextId);
                  }}
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                Тип виджета
                <select
                  value={selected.kind}
                  onChange={(e) =>
                    updateSelected({ kind: e.target.value as ArcadeUiKind })
                  }
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                >
                  {Object.entries(UI_KIND_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selected.visible !== false}
                  onChange={(e) => updateSelected({ visible: e.target.checked })}
                />
                Виден при старте уровня
              </label>

              <label className="sm:col-span-3 flex flex-col gap-1">
                Текст (поддерживает подстановку переменных в {'{...}'})
                <input
                  value={selected.text}
                  onChange={(e) => updateSelected({ text: e.target.value })}
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {PLACEHOLDERS.map((p) => (
                    <button
                      key={p.token}
                      type="button"
                      onClick={() => updateSelected({ text: `${selected.text} ${p.token}`.trim() })}
                      className="px-1.5 py-0.5 bg-[var(--bg-recessed)] hover:border-[var(--accent)] border border-[var(--border-subtle)] rounded-[4px] text-[10.5px] font-mono cursor-pointer"
                    >
                      {p.token} ({p.label})
                    </button>
                  ))}
                </div>
              </label>

              <label className="flex flex-col gap-1">
                X (0..720)
                <input
                  type="number"
                  value={Math.round(selected.x)}
                  onChange={(e) => updateSelected({ x: Number(e.target.value) || 0 })}
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                Y (0..420)
                <input
                  type="number"
                  value={Math.round(selected.y)}
                  onChange={(e) => updateSelected({ y: Number(e.target.value) || 0 })}
                  className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-1">
                  Ширина
                  <input
                    type="number"
                    value={selected.w ?? 160}
                    onChange={(e) => updateSelected({ w: Number(e.target.value) || 120 })}
                    className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  Высота
                  <input
                    type="number"
                    value={selected.h ?? 28}
                    onChange={(e) => updateSelected({ h: Number(e.target.value) || 24 })}
                    className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                Акцентный цвет
                <input
                  type="color"
                  value={selected.color || '#1E823A'}
                  onChange={(e) => updateSelected({ color: e.target.value })}
                  className="h-8 w-full bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                />
              </label>

              {selected.kind === 'bar' && (
                <>
                  <label className="flex flex-col gap-1">
                    Переменная шкалы
                    <input
                      value={selected.varName ?? 'hp'}
                      onChange={(e) => updateSelected({ varName: e.target.value })}
                      className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    Максимум шкалы
                    <input
                      type="number"
                      value={selected.maxValue ?? 100}
                      onChange={(e) =>
                        updateSelected({ maxValue: Math.max(1, Number(e.target.value) || 100) })
                      }
                      className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                    />
                  </label>
                </>
              )}

              {selected.kind === 'button' && (
                <>
                  <label className="flex flex-col gap-1">
                    Действие при клике
                    <select
                      value={selected.actionKind ?? 'addVar'}
                      onChange={(e) =>
                        updateSelected({
                          actionKind: e.target.value as ArcadeUiWidget['actionKind'],
                        })
                      }
                      className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                    >
                      <option value="addVar">Прибавить переменную</option>
                      <option value="setVar">Задать переменную</option>
                      <option value="healPlayer">Вылечить игрока</option>
                      <option value="nextLevel">Следующий уровень</option>
                      <option value="text">Показать баннер</option>
                      <option value="triggerKey">Вызвать триггер key</option>
                    </select>
                  </label>
                  {(selected.actionKind === 'addVar' || selected.actionKind === 'setVar') && (
                    <label className="flex flex-col gap-1">
                      Имя переменной
                      <input
                        value={selected.actionVar ?? 'score'}
                        onChange={(e) => updateSelected({ actionVar: e.target.value })}
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    </label>
                  )}
                  <label className="flex flex-col gap-1">
                    {selected.actionKind === 'text' || selected.actionKind === 'triggerKey'
                      ? 'Текст / ключ триггера'
                      : 'Значение (число)'}
                    {selected.actionKind === 'text' || selected.actionKind === 'triggerKey' ? (
                      <input
                        value={selected.actionText ?? ''}
                        onChange={(e) => updateSelected({ actionText: e.target.value })}
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px]"
                      />
                    ) : (
                      <input
                        type="number"
                        value={selected.actionValue ?? 10}
                        onChange={(e) =>
                          updateSelected({ actionValue: Number(e.target.value) || 0 })
                        }
                        className="h-8 px-2 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[6px] font-mono"
                      />
                    )}
                  </label>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
