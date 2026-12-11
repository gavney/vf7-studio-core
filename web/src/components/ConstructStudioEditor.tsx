import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  ConstructEventRow,
  ConstructObject,
  ConstructWorld,
  TileTexture,
} from '../types/game';

interface ConstructStudioEditorProps {
  world: ConstructWorld;
  onChange: (next: ConstructWorld) => void;
}

type ToolBrush = ConstructObject['kind'] | 'erase';

const TEXTURE_CSS: Record<
  TileTexture,
  { bg: string; top: string; label: string }
> = {
  grass: { bg: '#5C4734', top: '#2C8A45', label: 'Трава' },
  stone: { bg: '#52565A', top: '#73787D', label: 'Камень' },
  metal: { bg: '#39454E', top: '#627482', label: 'Металл' },
  ice: { bg: '#4B748A', top: '#9BD2E8', label: 'Лёд' },
  clinic: { bg: '#CFDAD3', top: '#1E823A', label: 'Клиника' },
  wood: { bg: '#6E4E31', top: '#946B44', label: 'Дерево' },
};

const OBJECT_PALETTE: Array<{
  kind: ToolBrush;
  label: string;
  code: string;
  color: string;
}> = [
  { kind: 'solid', label: 'Платформа', code: 'PLT', color: '#465349' },
  { kind: 'hero', label: 'Герой', code: 'PLR', color: '#1E823A' },
  { kind: 'coin', label: 'Монета', code: 'C$', color: '#C6972C' },
  { kind: 'bounce', label: 'Батут', code: 'JMP', color: '#2F8F5B' },
  { kind: 'enemy', label: 'Дрон-враг', code: 'ENM', color: '#993D30' },
  { kind: 'hazard', label: 'Шипы', code: 'SPK', color: '#B93829' },
  { kind: 'checkpoint', label: 'Флаг', code: 'CP', color: '#3E6E52' },
  { kind: 'goal', label: 'Финиш', code: 'FIN', color: '#176B2F' },
  { kind: 'erase', label: 'Ластик', code: 'DEL', color: '#575752' },
];

export const ConstructStudioEditor: React.FC<ConstructStudioEditorProps> = ({
  world,
  onChange,
}) => {
  const [brush, setBrush] = useState<ToolBrush>('solid');
  const [subTab, setSubTab] = useState<'scene' | 'events' | 'physics'>('scene');

  const handleCellClick = (x: number, y: number) => {
    let nextObjs = world.objects.filter((o) => !(o.x === x && o.y === y));
    if (brush !== 'erase') {
      if (brush === 'hero') {
        nextObjs = nextObjs.filter((o) => o.kind !== 'hero');
      }
      nextObjs.push({
        id: `obj-${Date.now()}-${x}-${y}`,
        kind: brush,
        x,
        y,
        texture: world.tileTexture,
      });
    }
    if (!nextObjs.some((o) => o.kind === 'hero')) {
      nextObjs.push({
        id: 'hero-fallback',
        kind: 'hero',
        x: 0,
        y: 3,
        texture: world.tileTexture,
      });
    }
    onChange({ ...world, objects: nextObjs });
  };

  const updateEvent = (idx: number, patch: Partial<ConstructEventRow>) => {
    onChange({
      ...world,
      events: world.events.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      ),
    });
  };

  const addEvent = () => {
    onChange({
      ...world,
      events: [
        ...world.events,
        { event: 'collision:hero:coin', condition: 'always', action: 'score:+1' },
      ],
    });
  };

  const removeEvent = (idx: number) => {
    onChange({
      ...world,
      events: world.events.filter((_, i) => i !== idx),
    });
  };

  return (
    <div className="space-y-3">
      {/* Переключатель вкладок Construct 2D: Сцена / Таблица событий / Физика */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex bg-[var(--bg-recessed)] p-0.5 rounded-[6px] border border-[var(--border-subtle)] text-[11.5px]">
          {(
            [
              { id: 'scene', label: 'Сцена и текстуры (18×6)' },
              { id: 'events', label: `Таблица событий (${world.events.length})` },
              { id: 'physics', label: 'Свойства и физика' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-2.5 py-1 rounded-[4px] cursor-pointer ${
                subTab === t.id
                  ? 'bg-[var(--bg-panel)] font-medium text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          value={world.tileTexture}
          onChange={(e) => {
            const nextTex = e.target.value as TileTexture;
            onChange({
              ...world,
              tileTexture: nextTex,
              objects: world.objects.map((o) =>
                o.kind === 'solid' ? { ...o, texture: nextTex } : o
              ),
            });
          }}
          className="h-7 px-2 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11.5px]"
          title="Текстура тайлов сцены"
        >
          {(Object.keys(TEXTURE_CSS) as TileTexture[]).map((k) => (
            <option key={k} value={k}>
              Текстура: {TEXTURE_CSS[k].label}
            </option>
          ))}
        </select>
      </div>

      {subTab === 'scene' && (
        <div className="space-y-2.5">
          {/* Палитра объектов Construct 2D */}
          <div className="flex flex-wrap gap-1">
            {OBJECT_PALETTE.map((item) => (
              <button
                key={item.kind}
                type="button"
                onClick={() => setBrush(item.kind)}
                className={`px-2 py-1 rounded-[4px] text-[11px] font-medium border flex items-center gap-1.5 cursor-pointer ${
                  brush === item.kind
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                    : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Холст 18x6 с текстурами */}
          <div className="p-2 rounded-[6px] bg-[#141413] border border-[#343430]">
            <div
              className="grid gap-0.5"
              style={{
                gridTemplateColumns: `repeat(${world.width}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: world.height }).map((_, y) =>
                Array.from({ length: world.width }).map((__, x) => {
                  const obj = world.objects.find((o) => o.x === x && o.y === y);
                  const tex = TEXTURE_CSS[obj?.texture ?? world.tileTexture];

                  return (
                    <button
                      key={`${y}-${x}`}
                      type="button"
                      onClick={() => handleCellClick(x, y)}
                      className="aspect-square rounded-[2px] relative flex items-center justify-center font-mono-num text-[8px] font-semibold cursor-pointer overflow-hidden border border-[#242421] hover:border-[#64C47E]"
                      style={
                        obj?.kind === 'solid'
                          ? { backgroundColor: tex.bg, color: '#F9F8F6' }
                          : { backgroundColor: '#1B1B18', color: '#F9F8F6' }
                      }
                    >
                      {obj?.kind === 'solid' && (
                        <span
                          className="absolute top-0 left-0 right-0 h-[3px]"
                          style={{ backgroundColor: tex.top }}
                        />
                      )}
                      {obj && obj.kind !== 'solid' && (
                        <span
                          className="w-full h-full flex items-center justify-center"
                          style={{
                            backgroundColor:
                              OBJECT_PALETTE.find((p) => p.kind === obj.kind)
                                ?.color ?? '#1E823A',
                          }}
                        >
                          {
                            OBJECT_PALETTE.find((p) => p.kind === obj.kind)
                              ?.code
                          }
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'events' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] text-[var(--text-secondary)]">
              Event Sheet: событие столкновения → действие в движке Phaser
            </span>
            <button
              type="button"
              onClick={addEvent}
              className="text-[12px] font-medium text-[var(--accent)] flex items-center gap-1 cursor-pointer hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              Добавить строку
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {world.events.map((row, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center gap-1.5 p-2 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11.5px]"
              >
                <select
                  value={row.event}
                  onChange={(e) => updateEvent(idx, { event: e.target.value })}
                  className="h-7 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] font-mono-num"
                >
                  <option value="collision:hero:coin">
                    Герой ↔ Монета
                  </option>
                  <option value="collision:hero:bounce">
                    Герой ↔ Батут
                  </option>
                  <option value="collision:hero:enemy">
                    Герой ↔ Дрон-враг
                  </option>
                  <option value="collision:hero:goal">
                    Герой ↔ Финиш
                  </option>
                </select>
                <span className="text-[var(--text-muted)]">→</span>
                <select
                  value={row.action}
                  onChange={(e) => updateEvent(idx, { action: e.target.value })}
                  className="h-7 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] font-mono-num"
                >
                  <option value="score:+1">+1 к счёту</option>
                  <option value="jump:1.6x">Высокий прыжок ×1.6</option>
                  <option value="respawn">Возврат на чекпоинт</option>
                  <option value="win">Победа (финал)</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeEvent(idx)}
                  className="ml-auto p-1 text-[var(--text-muted)] hover:text-[#B93829] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'physics' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]">
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">
              Гравитация: <b className="font-mono-num">{world.gravity}</b>
            </span>
            <input
              type="range"
              min={200}
              max={900}
              step={40}
              value={world.gravity}
              onChange={(e) =>
                onChange({ ...world, gravity: Number(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">
              Прыжок: <b className="font-mono-num">{world.jumpForce}</b>
            </span>
            <input
              type="range"
              min={180}
              max={420}
              step={15}
              value={world.jumpForce}
              onChange={(e) =>
                onChange({ ...world, jumpForce: Number(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">
              Скорость: <b className="font-mono-num">{world.moveSpeed}</b>
            </span>
            <input
              type="range"
              min={100}
              max={280}
              step={15}
              value={world.moveSpeed}
              onChange={(e) =>
                onChange({ ...world, moveSpeed: Number(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </label>
        </div>
      )}
    </div>
  );
};
