import React, { useState } from 'react';
import type { GameManifest } from '../types/game';
import { ConstructStudioEditor } from './ConstructStudioEditor';

interface MasterLevelEditorProps {
  manifest: GameManifest;
  onChange: (next: GameManifest) => void;
}

type ObbyBrush = 'platform' | 'star' | 'hazard' | 'checkpoint' | 'goal' | 'erase';

export const MasterLevelEditor: React.FC<MasterLevelEditorProps> = ({
  manifest,
  onChange,
}) => {
  const [brush, setBrush] = useState<ObbyBrush>('platform');

  // ---------------- CONSTRUCT 2D WORKBENCH ----------------
  if (manifest.template === 'construct' && manifest.construct) {
    return (
      <ConstructStudioEditor
        world={manifest.construct}
        onChange={(nextWorld) => onChange({ ...manifest, construct: nextWorld })}
      />
    );
  }

  // ---------------- CLINIC EDITOR ----------------
  if (manifest.template === 'clinic' && manifest.clinic) {
    const clinic = manifest.clinic;
    return (
      <div className="space-y-2">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Пациенты и симптомы клиники
        </div>
        <div className="space-y-2">
          {clinic.patients.map((p, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
            >
              <input
                type="text"
                value={p.name}
                onChange={(e) => {
                  const next = clinic.patients.map((pt, i) =>
                    i === idx ? { ...pt, name: e.target.value } : pt
                  );
                  onChange({ ...manifest, clinic: { ...clinic, patients: next } });
                }}
                className="h-7 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
              />
              <input
                type="text"
                value={p.symptom}
                onChange={(e) => {
                  const next = clinic.patients.map((pt, i) =>
                    i === idx ? { ...pt, symptom: e.target.value } : pt
                  );
                  onChange({ ...manifest, clinic: { ...clinic, patients: next } });
                }}
                className="h-7 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- OBBY 18x4 GRID EDITOR ----------------
  if (manifest.template === 'obby' && manifest.obby) {
    const obby = manifest.obby;

    const hasPlatformAt = (col: number, row: number) =>
      obby.platforms.some(([px, py, pw]) => py === row && col >= px && col < px + pw);

    const handleCellClick = (col: number, row: number) => {
      // Копируем и обновляем координаты сетки
      let nextPlatforms = [...obby.platforms];
      let nextStars = obby.stars.filter(([x, y]) => !(x === col && y === row));
      let nextHazards = obby.hazards.filter(([x, y]) => !(x === col && y === row));
      let nextCheckpoints = obby.checkpoints.filter(
        ([x, y]) => !(x === col && y === row)
      );
      let nextGoal = obby.goal;

      if (brush === 'erase') {
        nextPlatforms = nextPlatforms.filter(
          ([px, py, pw]) => !(py === row && col >= px && col < px + pw)
        );
      } else if (brush === 'platform') {
        if (!hasPlatformAt(col, row)) {
          nextPlatforms.push([col, row, 1]);
        }
      } else if (brush === 'star') {
        nextStars.push([col, row]);
      } else if (brush === 'hazard') {
        nextHazards.push([col, row]);
      } else if (brush === 'checkpoint') {
        nextCheckpoints.push([col, row]);
      } else if (brush === 'goal') {
        nextGoal = [col, row];
      }

      if (nextPlatforms.length === 0) {
        nextPlatforms = [[0, 3, 2]];
      }

      onChange({
        ...manifest,
        obby: {
          platforms: nextPlatforms,
          stars: nextStars,
          hazards: nextHazards,
          checkpoints: nextCheckpoints,
          goal: nextGoal,
        },
      });
    };

    const brushes: Array<{ id: ObbyBrush; label: string; badge: string }> = [
      { id: 'platform', label: 'Опора', badge: 'PLT' },
      { id: 'star', label: 'Точка', badge: '+1' },
      { id: 'checkpoint', label: 'Чекпоинт', badge: 'CP' },
      { id: 'hazard', label: 'Препятствие', badge: '×' },
      { id: 'goal', label: 'Финиш', badge: 'FIN' },
      { id: 'erase', label: 'Ластик', badge: 'DEL' },
    ];

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Сетка уровня обби (18×4)
          </span>
          <div className="flex flex-wrap gap-1">
            {brushes.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBrush(b.id)}
                className={`px-2 py-1 rounded-[4px] text-[11px] font-medium border cursor-pointer ${
                  brush === b.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                    : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                <span className="font-mono-num mr-1">{b.badge}</span>
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-2 rounded-[6px] bg-[#1C1C1A] border border-[#343430]">
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: 'repeat(18, minmax(0, 1fr))' }}
          >
            {Array.from({ length: 4 }).map((_, row) =>
              Array.from({ length: 18 }).map((__, col) => {
                const isPlat = hasPlatformAt(col, row);
                const isGoal = obby.goal[0] === col && obby.goal[1] === row;
                const isStar = obby.stars.some(([x, y]) => x === col && y === row);
                const isHazard = obby.hazards.some(
                  ([x, y]) => x === col && y === row
                );
                const isCp = obby.checkpoints.some(
                  ([x, y]) => x === col && y === row
                );

                return (
                  <button
                    key={`${row}-${col}`}
                    type="button"
                    onClick={() => handleCellClick(col, row)}
                    className={`aspect-square rounded-[3px] flex items-center justify-center font-mono-num text-[9px] font-semibold cursor-pointer transition-colors ${
                      isPlat
                        ? 'bg-[#465349] text-[#F9F8F6]'
                        : 'bg-[#141413] hover:bg-[#262623] text-[#8E8E87]'
                    }`}
                  >
                    {isGoal ? (
                      <span className="text-[#D4A73C]">FIN</span>
                    ) : isStar ? (
                      <span className="text-[#E3B84F]">+1</span>
                    ) : isHazard ? (
                      <span className="text-[#D46A5E]">×</span>
                    ) : isCp ? (
                      <span className="text-[#78B98D]">CP</span>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------- QUEST SCENE DIALOG EDITOR ----------------
  if (manifest.template === 'quest' && manifest.quest) {
    const nodes = Object.entries(manifest.quest.nodes).slice(0, 3);
    const updateNodeDialog = (nodeId: string, dialog: string) => {
      if (!manifest.quest) return;
      onChange({
        ...manifest,
        quest: {
          ...manifest.quest,
          nodes: {
            ...manifest.quest.nodes,
            [nodeId]: {
              ...manifest.quest.nodes[nodeId],
              dialog,
            },
          },
        },
      });
    };

    return (
      <div className="space-y-2">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Редактор реплик (3 сцены квеста)
        </div>
        <div className="space-y-2">
          {nodes.map(([id, node]) => (
            <div
              key={id}
              className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[var(--text-primary)]">
                  {node.scene} · {node.speaker}
                </span>
                <span className="font-mono-num text-[var(--text-muted)]">
                  node:{id}
                </span>
              </div>
              <input
                type="text"
                value={node.dialog}
                onChange={(e) => updateNodeDialog(id, e.target.value)}
                className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12.5px] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- CLICKER PARAMETERS EDITOR ----------------
  if (manifest.template === 'clicker' && manifest.clicker) {
    const clicker = manifest.clicker;
    return (
      <div className="space-y-2.5">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Параметры кликера
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="space-y-1 text-[11.5px]">
            <span className="text-[var(--text-secondary)]">Ресурс</span>
            <input
              type="text"
              value={clicker.resourceName}
              onChange={(e) =>
                onChange({
                  ...manifest,
                  clicker: { ...clicker, resourceName: e.target.value },
                })
              }
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
            />
          </label>
          <label className="space-y-1 text-[11.5px]">
            <span className="text-[var(--text-secondary)]">Цель (очки)</span>
            <input
              type="number"
              min={20}
              max={1000}
              value={clicker.targetScore}
              onChange={(e) =>
                onChange({
                  ...manifest,
                  clicker: {
                    ...clicker,
                    targetScore: Math.max(20, Number(e.target.value) || 100),
                  },
                })
              }
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono-num text-[12px]"
            />
          </label>
          <label className="space-y-1 text-[11.5px]">
            <span className="text-[var(--text-secondary)]">За клик</span>
            <input
              type="number"
              min={1}
              max={20}
              value={clicker.basePerClick}
              onChange={(e) =>
                onChange({
                  ...manifest,
                  clicker: {
                    ...clicker,
                    basePerClick: Math.max(1, Number(e.target.value) || 1),
                  },
                })
              }
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono-num text-[12px]"
            />
          </label>
        </div>
      </div>
    );
  }

  // ---------------- RUNNER PARAMETERS EDITOR ----------------
  if (manifest.template === 'runner' && manifest.runner) {
    const runner = manifest.runner;
    return (
      <div className="space-y-2.5">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Параметры забега
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="space-y-1 text-[11.5px]">
            <span className="text-[var(--text-secondary)]">Дистанция (м)</span>
            <input
              type="number"
              min={40}
              max={400}
              value={runner.targetDistance}
              onChange={(e) =>
                onChange({
                  ...manifest,
                  runner: {
                    ...runner,
                    targetDistance: Math.max(40, Number(e.target.value) || 100),
                  },
                })
              }
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono-num text-[12px]"
            />
          </label>
          <label className="space-y-1 text-[11.5px]">
            <span className="text-[var(--text-secondary)]">Скорость (1–2)</span>
            <select
              value={runner.speed}
              onChange={(e) =>
                onChange({
                  ...manifest,
                  runner: { ...runner, speed: Number(e.target.value) },
                })
              }
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono-num text-[12px]"
            >
              <option value={1}>1 (спокойная)</option>
              <option value={2}>2 (быстрая)</option>
            </select>
          </label>
        </div>
      </div>
    );
  }

  // ---------------- MERGE ITEMS EDITOR ----------------
  if (manifest.template === 'merge' && manifest.merge) {
    const merge = manifest.merge;
    return (
      <div className="space-y-2">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Цепочка слияния (4 уровня)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {merge.items.map((item, idx) => (
            <input
              key={item.level}
              type="text"
              value={item.name}
              onChange={(e) => {
                const nextItems = merge.items.map((it, i) =>
                  i === idx ? { ...it, name: e.target.value } : it
                );
                onChange({ ...manifest, merge: { ...merge, items: nextItems } });
              }}
              className="h-8 px-2 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
            />
          ))}
        </div>
      </div>
    );
  }

  // ---------------- MATCH EDITOR ----------------
  if (manifest.template === 'match' && manifest.match) {
    const match = manifest.match;
    return (
      <div className="space-y-2">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Параметры поиска пар
        </div>
        <label className="block space-y-1 text-[11.5px] max-w-xs">
          <span className="text-[var(--text-secondary)]">Количество пар (4–6)</span>
          <input
            type="number"
            min={4}
            max={6}
            value={match.targetPairs}
            onChange={(e) =>
              onChange({
                ...manifest,
                match: {
                  ...match,
                  targetPairs: Math.min(6, Math.max(4, Number(e.target.value) || 6)),
                },
              })
            }
            className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono-num text-[12px]"
          />
        </label>
      </div>
    );
  }

  // ---------------- DRESSUP EDITOR ----------------
  if (manifest.template === 'dressup' && manifest.dressup) {
    const dressup = manifest.dressup;
    return (
      <div className="space-y-2">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Задание стилизации
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={dressup.characterName}
            onChange={(e) =>
              onChange({
                ...manifest,
                dressup: { ...dressup, characterName: e.target.value },
              })
            }
            placeholder="Имя персонажа"
            className="h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
          />
          <input
            type="text"
            value={dressup.goalHint}
            onChange={(e) =>
              onChange({
                ...manifest,
                dressup: { ...dressup, goalHint: e.target.value },
              })
            }
            placeholder="Подсказка цели"
            className="h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
          />
        </div>
      </div>
    );
  }

  // ---------------- BUILDER EDITOR ----------------
  if (manifest.template === 'builder' && manifest.builder) {
    const builder = manifest.builder;
    return (
      <div className="space-y-2">
        <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Экономика стройки
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11.5px]">
            <span className="text-[var(--text-secondary)]">Стартовые ресурсы</span>
            <input
              type="number"
              min={15}
              max={150}
              value={builder.startResources}
              onChange={(e) =>
                onChange({
                  ...manifest,
                  builder: {
                    ...builder,
                    startResources: Math.max(15, Number(e.target.value) || 30),
                  },
                })
              }
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono-num text-[12px]"
            />
          </label>
          <label className="space-y-1 text-[11.5px]">
            <span className="text-[var(--text-secondary)]">Название ресурса</span>
            <input
              type="text"
              value={builder.resourceLabel}
              onChange={(e) =>
                onChange({
                  ...manifest,
                  builder: { ...builder, resourceLabel: e.target.value },
                })
              }
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
            />
          </label>
        </div>
      </div>
    );
  }

  return null;
};
