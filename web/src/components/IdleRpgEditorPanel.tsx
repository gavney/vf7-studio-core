import React, { useState } from 'react';
import { Maximize2, Play, Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type {
  CatalogGame,
  GameManifest,
  IdleAvatarId,
  IdleBiome,
  IdleCutsceneLine,
  IdleEnemyType,
  IdleHeroDef,
  IdleQuestDef,
  IdleRpgConfig,
} from '../types/game';
import { apiClient } from '../api/client';
import { validateManifest } from '../utils/validateManifest';
import { FirestoneRpgScene } from './games/FirestoneRpgScene';

interface IdleRpgEditorPanelProps {
  currentNick: string;
  initialGame?: CatalogGame | null;
  initialConfig: IdleRpgConfig;
  onSwitchToArcade: () => void;
  onPublishGame: (game: CatalogGame) => void;
  onUpdateGame?: (game: CatalogGame) => void;
}

type RpgTab = 'world' | 'cutscenes' | 'heroes' | 'stages' | 'quests';

const AVATAR_OPTIONS: Array<{ id: IdleAvatarId; label: string }> = [
  { id: 'mage', label: 'Солейн (Маг)' },
  { id: 'goddess', label: 'Богиня Аурелия' },
  { id: 'dragon', label: 'Дракон Вермилион' },
  { id: 'paladin', label: 'Паладин Бальтазар' },
  { id: 'orc', label: 'Орк-чернокнижник' },
];

const ENEMY_OPTIONS: Array<{ id: IdleEnemyType; label: string }> = [
  { id: 'orc_axe', label: 'Орк с топором' },
  { id: 'orc_boss', label: 'Босс Воевода' },
  { id: 'orc_assassin', label: 'Орк-убийца' },
  { id: 'skeleton', label: 'Костяной страж' },
  { id: 'slime_king', label: 'Король слизи' },
];

const BIOME_OPTIONS: Array<{ id: IdleBiome; label: string }> = [
  { id: 'forest', label: 'Зачарованный лес' },
  { id: 'ruins', label: 'Сумрачные руины' },
  { id: 'lava', label: 'Кальдера пламени' },
  { id: 'frost', label: 'Ледяной перевал' },
];

const QUEST_KIND_OPTIONS: Array<{ id: IdleQuestDef['kind']; label: string }> = [
  { id: 'kill_dragon', label: 'Убить врагов драконом' },
  { id: 'kill_boss', label: 'Победить боссов' },
  { id: 'kill_any', label: 'Победить любых врагов' },
  { id: 'upgrade_hero', label: 'Прокачать героев/дракона' },
  { id: 'reach_stage', label: 'Дойти до этапа N' },
];

export const IdleRpgEditorPanel: React.FC<IdleRpgEditorPanelProps> = ({
  currentNick,
  initialGame,
  initialConfig,
  onSwitchToArcade,
  onPublishGame,
  onUpdateGame,
}) => {
  const navigate = useNavigate();
  const [title, setTitle] = useState(
    initialGame ? `${initialGame.title}` : 'Моя Idle RPG (как Firestone)'
  );
  const [shortHook, setShortHook] = useState(
    initialGame?.shortHook ?? 'Idle RPG с кат-сценами, драконом, героями, боссами волн и квестами.'
  );
  const [rpg, setRpg] = useState<IdleRpgConfig>(() => structuredClone(initialConfig));
  const [tab, setTab] = useState<RpgTab>('world');
  const [fullscreenTest, setFullscreenTest] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string; gameId?: string } | null>(
    null
  );

  const handlePublish = async () => {
    const manifest: GameManifest = {
      schema: 1,
      template: 'clicker',
      title: title.trim() || 'Idle RPG',
      theme: rpg.biome === 'forest' ? 'forest' : rpg.biome === 'frost' ? 'winter' : 'castle',
      hero: { skin: 'pixel-knight', name: rpg.heroes[0]?.name ?? 'Солейн' },
      clicker: {
        resourceName: 'Золото',
        resourceCode: 'GLD',
        targetScore: 500,
        basePerClick: rpg.companion.tapDamage,
        upgrades: [
          {
            id: 'u-drag',
            name: rpg.companion.name,
            cost: Math.min(1000, rpg.companion.upgradeCost),
            perClick: 25,
            perSec: 10,
          },
          {
            id: 'u-hero',
            name: rpg.heroes[0]?.name ?? 'Герой',
            cost: Math.min(1000, rpg.heroes[0]?.upgradeCost ?? 18),
            perClick: 5,
            perSec: Math.min(50, rpg.heroes[0]?.baseDps ?? 20),
          },
        ],
      },
      idleRpg: rpg,
      rules: [
        { when: 'click:arena', then: 'dragon:fireball' },
        { when: 'kill:boss', then: 'cutscene:mid' },
        { when: 'quest:complete', then: 'reward:gold' },
      ],
      limits: { maxNodes: 20, maxPlaySeconds: 180 },
    };

    const check = validateManifest(manifest);
    if (!check.valid) {
      setNotice({ kind: 'err', text: `Ошибка схемы: ${check.errors[0] ?? 'проверьте поля'}` });
      return;
    }

    const isUpdateSame =
      initialGame && initialGame.authorNick === currentNick && !initialGame.id.startsWith('firestone');

    let remoteId: string | undefined;
    let remoteVer: string | undefined;
    if (isUpdateSame && initialGame) {
      const res = await apiClient.editGame(initialGame.id, manifest, currentNick);
      if (res) {
        remoteId = res.id;
        remoteVer = res.version;
      }
    } else {
      const res = await apiClient.publishGame(manifest, undefined, currentNick);
      if (res) {
        remoteId = res.id;
        remoteVer = res.version;
      }
    }

    const gameObj: CatalogGame = {
      id: remoteId ?? (isUpdateSame && initialGame ? initialGame.id : `idlerpg-${Date.now()}`),
      title: manifest.title,
      authorNick: isUpdateSame && initialGame ? initialGame.authorNick : currentNick,
      version: remoteVer ?? 'v1.0',
      updatedAt: 'только что',
      status: 'Опубликовано',
      template: 'clicker',
      categories: ['all', 'recommended', 'new', 'clicker'],
      theme: manifest.theme,
      rating: 96,
      badge: 'Новое',
      plays: 1,
      likes: 1,
      durationSec: 180,
      coverTone: '#1B2D24',
      coverInk: '#FCE7F3',
      coverMotif: 'firestone',
      shortHook: shortHook.trim(),
      manifest,
    };

    if (isUpdateSame && onUpdateGame) {
      onUpdateGame(gameObj);
      setNotice({ kind: 'ok', text: 'Idle RPG обновлена в каталоге!', gameId: gameObj.id });
    } else {
      onPublishGame(gameObj);
      setNotice({ kind: 'ok', text: 'Idle RPG опубликована в каталог!', gameId: gameObj.id });
    }
  };

  return (
    <div className="w-full px-4 py-3 flex flex-col gap-3">
      {/* Верхняя панель конструктора Idle RPG */}
      <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[12px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Название Idle RPG..."
            className="h-8 px-2.5 bg-[var(--bg-recessed)] border border-[var(--border-strong)] rounded-[8px] text-[14px] font-semibold text-[var(--text-primary)] w-60"
          />
          <button
            type="button"
            onClick={onSwitchToArcade}
            className="h-8 px-3 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] hover:bg-[var(--border-subtle)] text-[12px] font-medium text-[var(--text-secondary)] cursor-pointer"
          >
            ← В 2D Аркады (Физика)
          </button>
          <span className="px-2.5 py-1 rounded-[8px] bg-[#E9F7EC] text-[#21A038] border border-[#A5E0B1] text-[12px] font-semibold">
            Режим: Idle RPG + Кат-сцены (Firestone)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewNonce((n) => n + 1)}
            className="h-8 px-3 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] hover:bg-[var(--border-subtle)] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#21A038]" />
            Перезапустить тест
          </button>
          <button
            type="button"
            onClick={() => setFullscreenTest(true)}
            className="h-8 px-3 rounded-[8px] bg-[#142119] text-white text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            На весь экран
          </button>
          <button
            type="button"
            onClick={handlePublish}
            className="h-8 px-4 rounded-[8px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[12.5px] font-semibold cursor-pointer"
          >
            Опубликовать игру
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2 rounded-[10px] border text-[12.5px] font-medium flex items-center justify-between gap-2 ${
            notice.kind === 'ok'
              ? 'bg-[#E9F7EC] border-[#A5E0B1] text-[#14532D]'
              : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]'
          }`}
        >
          <span>{notice.text}</span>
          {notice.gameId && (
            <button
              type="button"
              onClick={() => navigate(`/game/${encodeURIComponent(notice.gameId!)}`)}
              className="px-3 py-1 rounded-[6px] bg-[#21A038] text-white text-[12px] font-semibold cursor-pointer"
            >
              Открыть игру →
            </button>
          )}
        </div>
      )}

      {/* Разделённая студия: слева конструктор вкладок, справа живой Firestone движок */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
        <div className="xl:col-span-6 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-[14px] p-3.5 space-y-3">
          <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2.5">
            {(
              [
                ['world', 'Заставка и Дракон'],
                ['cutscenes', `Кат-сцены (${rpg.introCutscene.length + rpg.midCutscenes.length})`],
                ['heroes', `Герои и Скиллы (${rpg.heroes.length})`],
                ['stages', `Этапы и Боссы (${rpg.stages.length})`],
                ['quests', `Задания (${rpg.quests.length})`],
              ] as Array<[RpgTab, string]>
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`h-8 px-3 rounded-[8px] text-[12px] font-medium cursor-pointer border ${
                  tab === k
                    ? 'bg-[#21A038] text-white border-[#21A038]'
                    : 'bg-[var(--bg-recessed)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {tab === 'world' && (
            <div className="space-y-3 text-[12.5px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-[var(--text-muted)]">Подзаголовок заставки</span>
                  <input
                    value={rpg.subtitle}
                    onChange={(e) => setRpg((p) => ({ ...p, subtitle: e.target.value }))}
                    className="h-8 px-2.5 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-[var(--text-muted)]">Стартовый биом арены</span>
                  <select
                    value={rpg.biome}
                    onChange={(e) =>
                      setRpg((p) => ({ ...p, biome: e.target.value as IdleBiome }))
                    }
                    className="h-8 px-2 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)]"
                  >
                    {BIOME_OPTIONS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-[var(--text-muted)]">Описание для каталога</span>
                <input
                  value={shortHook}
                  onChange={(e) => setShortHook(e.target.value)}
                  className="h-8 px-2.5 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)]"
                />
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rpg.showLoadingSplash}
                  onChange={(e) =>
                    setRpg((p) => ({ ...p, showLoadingSplash: e.target.checked }))
                  }
                />
                <span>Показывать экран загрузки с битвой мага и орка</span>
              </label>

              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                <div className="font-semibold text-[var(--text-primary)]">
                  Компаньон (Дракон для кликов и авто-огня)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Имя</span>
                    <input
                      value={rpg.companion.name}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          companion: { ...p.companion, name: e.target.value },
                        }))
                      }
                      className="h-8 px-2 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Урон клика</span>
                    <input
                      type="number"
                      value={rpg.companion.tapDamage}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          companion: { ...p.companion, tapDamage: Math.max(1, Number(e.target.value) || 10) },
                        }))
                      }
                      className="h-8 px-2 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] font-mono-num"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Авто-залп (мс)</span>
                    <input
                      type="number"
                      step={200}
                      value={rpg.companion.autoIntervalMs}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          companion: {
                            ...p.companion,
                            autoIntervalMs: Math.max(400, Number(e.target.value) || 2000),
                          },
                        }))
                      }
                      className="h-8 px-2 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] font-mono-num"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--text-muted)]">Цена апа</span>
                    <input
                      type="number"
                      value={rpg.companion.upgradeCost}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          companion: { ...p.companion, upgradeCost: Math.max(1, Number(e.target.value) || 12) },
                        }))
                      }
                      className="h-8 px-2 rounded-[8px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] font-mono-num"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {tab === 'cutscenes' && (
            <div className="space-y-4 text-[12px] max-h-[520px] overflow-y-auto pr-1">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[13px]">Вводный диалог (разделённый экран)</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next: IdleCutsceneLine = {
                        id: `c-${Date.now()}`,
                        speaker: 'Солейн',
                        side: 'left',
                        avatarId: 'mage',
                        text: 'Вперёд, защитим эти земли!',
                      };
                      setRpg((p) => ({ ...p, introCutscene: [...p.introCutscene, next] }));
                    }}
                    className="h-7 px-2.5 rounded-[6px] bg-[#21A038] text-white font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Реплика
                  </button>
                </div>

                {rpg.introCutscene.map((ln, idx) => (
                  <div
                    key={ln.id}
                    className="p-2.5 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        value={ln.speaker}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            introCutscene: p.introCutscene.map((x, i) =>
                              i === idx ? { ...x, speaker: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="Имя говорящего"
                        className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-medium"
                      />
                      <select
                        value={ln.avatarId}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            introCutscene: p.introCutscene.map((x, i) =>
                              i === idx ? { ...x, avatarId: e.target.value as IdleAvatarId } : x
                            ),
                          }))
                        }
                        className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)]"
                      >
                        {AVATAR_OPTIONS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-1">
                        <select
                          value={ln.side}
                          onChange={(e) =>
                            setRpg((p) => ({
                              ...p,
                              introCutscene: p.introCutscene.map((x, i) =>
                                i === idx ? { ...x, side: e.target.value as 'left' | 'right' } : x
                              ),
                            }))
                          }
                          className="flex-1 h-7 px-1.5 rounded-[6px] bg-white border border-[var(--border-strong)]"
                        >
                          <option value="left">Слева</option>
                          <option value="right">Справа</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setRpg((p) => ({
                              ...p,
                              introCutscene: p.introCutscene.filter((_, i) => i !== idx),
                            }))
                          }
                          className="w-7 h-7 rounded-[6px] bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      value={ln.text}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          introCutscene: p.introCutscene.map((x, i) =>
                            i === idx ? { ...x, text: e.target.value } : x
                          ),
                        }))
                      }
                      className="w-full h-8 px-2.5 rounded-[6px] bg-white border border-[var(--border-strong)]"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[13px]">Сюжетные события после Босса</span>
                  <button
                    type="button"
                    onClick={() =>
                      setRpg((p) => ({
                        ...p,
                        midCutscenes: [
                          ...p.midCutscenes,
                          {
                            id: `mid-${Date.now()}`,
                            afterStage: 1,
                            afterBoss: true,
                            unlockHeroId: p.heroes[1]?.id ?? p.heroes[0]?.id,
                            lines: [
                              {
                                id: `ml-${Date.now()}`,
                                speaker: p.companion.name,
                                side: 'left',
                                avatarId: 'dragon',
                                text: 'Еще один герой в беде! Нужно ему помочь.',
                              },
                            ],
                          },
                        ],
                      }))
                    }
                    className="h-7 px-2.5 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-strong)] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Событие
                  </button>
                </div>

                {rpg.midCutscenes.map((mc, mIdx) => (
                  <div
                    key={mc.id}
                    className="p-2.5 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span>После босса этапа:</span>
                        <input
                          type="number"
                          min={1}
                          value={mc.afterStage}
                          onChange={(e) =>
                            setRpg((p) => ({
                              ...p,
                              midCutscenes: p.midCutscenes.map((x, i) =>
                                i === mIdx ? { ...x, afterStage: Math.max(1, Number(e.target.value) || 1) } : x
                              ),
                            }))
                          }
                          className="w-14 h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-mono-num"
                        />
                        <span>Открыть героя:</span>
                        <select
                          value={mc.unlockHeroId ?? ''}
                          onChange={(e) =>
                            setRpg((p) => ({
                              ...p,
                              midCutscenes: p.midCutscenes.map((x, i) =>
                                i === mIdx ? { ...x, unlockHeroId: e.target.value || undefined } : x
                              ),
                            }))
                          }
                          className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)]"
                        >
                          <option value="">Без разблокировки</option>
                          {rpg.heroes.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRpg((p) => ({
                            ...p,
                            midCutscenes: p.midCutscenes.filter((_, i) => i !== mIdx),
                          }))
                        }
                        className="w-7 h-7 rounded-[6px] bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {mc.lines[0] && (
                      <input
                        value={mc.lines[0].text}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            midCutscenes: p.midCutscenes.map((x, i) =>
                              i === mIdx
                                ? {
                                    ...x,
                                    lines: [{ ...x.lines[0], text: e.target.value }, ...x.lines.slice(1)],
                                  }
                                : x
                            ),
                          }))
                        }
                        className="w-full h-8 px-2.5 rounded-[6px] bg-white border border-[var(--border-strong)]"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'heroes' && (
            <div className="space-y-2.5 text-[12px] max-h-[520px] overflow-y-auto pr-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[13px]">Отряд героев и активные навыки</span>
                <button
                  type="button"
                  onClick={() => {
                    const nh: IdleHeroDef = {
                      id: `hero-${Date.now().toString().slice(-4)}`,
                      name: 'Новый герой',
                      role: 'Воин',
                      avatarId: 'paladin',
                      baseDps: 35,
                      upgradeCost: 25,
                      unlockedAtStart: true,
                      skillName: 'Огненный удар',
                      skillDamage: 200,
                      skillCooldownSec: 7,
                    };
                    setRpg((p) => ({ ...p, heroes: [...p.heroes, nh] }));
                  }}
                  className="h-7 px-2.5 rounded-[6px] bg-[#21A038] text-white font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Герой
                </button>
              </div>

              {rpg.heroes.map((h, idx) => (
                <div
                  key={h.id}
                  className="p-2.5 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2"
                >
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={h.name}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          heroes: p.heroes.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                        }))
                      }
                      className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-semibold"
                    />
                    <select
                      value={h.avatarId}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          heroes: p.heroes.map((x, i) =>
                            i === idx ? { ...x, avatarId: e.target.value as IdleAvatarId } : x
                          ),
                        }))
                      }
                      className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)]"
                    >
                      {AVATAR_OPTIONS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-1.5 text-[11px] justify-between">
                      <span className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={h.unlockedAtStart}
                          onChange={(e) =>
                            setRpg((p) => ({
                              ...p,
                              heroes: p.heroes.map((x, i) =>
                                i === idx ? { ...x, unlockedAtStart: e.target.checked } : x
                              ),
                            }))
                          }
                        />
                        Со старта
                      </span>
                      {rpg.heroes.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRpg((p) => ({ ...p, heroes: p.heroes.filter((_, i) => i !== idx) }))
                          }
                          className="w-7 h-7 rounded-[6px] bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </label>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <label className="flex flex-col gap-0.5 text-[10.5px] text-[var(--text-muted)]">
                      DPS
                      <input
                        type="number"
                        value={h.baseDps}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            heroes: p.heroes.map((x, i) =>
                              i === idx ? { ...x, baseDps: Math.max(0, Number(e.target.value) || 0) } : x
                            ),
                          }))
                        }
                        className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-mono-num text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-[10.5px] text-[var(--text-muted)]">
                      Цена апа
                      <input
                        type="number"
                        value={h.upgradeCost}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            heroes: p.heroes.map((x, i) =>
                              i === idx ? { ...x, upgradeCost: Math.max(1, Number(e.target.value) || 10) } : x
                            ),
                          }))
                        }
                        className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-mono-num text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-[10.5px] text-[var(--text-muted)]">
                      Скилл
                      <input
                        value={h.skillName}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            heroes: p.heroes.map((x, i) =>
                              i === idx ? { ...x, skillName: e.target.value } : x
                            ),
                          }))
                        }
                        className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-[10.5px] text-[var(--text-muted)]">
                      Урон скилла
                      <input
                        type="number"
                        value={h.skillDamage}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            heroes: p.heroes.map((x, i) =>
                              i === idx ? { ...x, skillDamage: Math.max(10, Number(e.target.value) || 100) } : x
                            ),
                          }))
                        }
                        className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-mono-num text-[var(--text-primary)]"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'stages' && (
            <div className="space-y-3 text-[12px] max-h-[520px] overflow-y-auto pr-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[13px]">Этапы, волны врагов и боссы</span>
                <button
                  type="button"
                  onClick={() =>
                    setRpg((p) => ({
                      ...p,
                      stages: [
                        ...p.stages,
                        {
                          stageNumber: p.stages.length + 1,
                          name: `Этап ${p.stages.length + 1}`,
                          biome: 'lava',
                          waves: [
                            {
                              id: `w-${Date.now()}`,
                              kind: 'boss',
                              enemyName: 'Страж этапа',
                              enemyType: 'orc_boss',
                              hp: 900,
                              goldReward: 55,
                              timerSec: 25,
                            },
                          ],
                        },
                      ],
                    }))
                  }
                  className="h-7 px-2.5 rounded-[6px] bg-[#21A038] text-white font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Этап
                </button>
              </div>

              {rpg.stages.map((st, sIdx) => (
                <div
                  key={st.stageNumber}
                  className="p-2.5 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-[5px] bg-[#21A038] text-white font-mono-num font-bold">
                        #{st.stageNumber}
                      </span>
                      <input
                        value={st.name}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === sIdx ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-semibold"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setRpg((p) => ({
                          ...p,
                          stages: p.stages.map((x, i) =>
                            i === sIdx
                              ? {
                                  ...x,
                                  waves: [
                                    ...x.waves,
                                    {
                                      id: `w-${Date.now()}`,
                                      kind: 'mob',
                                      enemyName: 'Новый враг',
                                      enemyType: 'orc_axe',
                                      hp: 300,
                                      goldReward: 15,
                                    },
                                  ],
                                }
                              : x
                          ),
                        }))
                      }
                      className="h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] text-[11px] font-medium cursor-pointer"
                    >
                      + Волна
                    </button>
                  </div>

                  {st.waves.map((w, wIdx) => (
                    <div key={w.id} className="grid grid-cols-12 gap-1.5 items-center bg-white p-1.5 rounded-[8px] border border-[var(--border-subtle)]">
                      <input
                        value={w.enemyName}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === sIdx
                                ? {
                                    ...x,
                                    waves: x.waves.map((wv, wi) =>
                                      wi === wIdx ? { ...wv, enemyName: e.target.value } : wv
                                    ),
                                  }
                                : x
                            ),
                          }))
                        }
                        className="col-span-4 h-7 px-2 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)]"
                      />
                      <select
                        value={w.enemyType}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === sIdx
                                ? {
                                    ...x,
                                    waves: x.waves.map((wv, wi) =>
                                      wi === wIdx
                                        ? {
                                            ...wv,
                                            enemyType: e.target.value as IdleEnemyType,
                                            kind: e.target.value === 'orc_boss' || e.target.value === 'slime_king' ? 'boss' : 'mob',
                                          }
                                        : wv
                                    ),
                                  }
                                : x
                            ),
                          }))
                        }
                        className="col-span-3 h-7 px-1 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)]"
                      >
                        {ENEMY_OPTIONS.map((eo) => (
                          <option key={eo.id} value={eo.id}>
                            {eo.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        title="HP врага"
                        value={w.hp}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === sIdx
                                ? {
                                    ...x,
                                    waves: x.waves.map((wv, wi) =>
                                      wi === wIdx ? { ...wv, hp: Math.max(10, Number(e.target.value) || 100) } : wv
                                    ),
                                  }
                                : x
                            ),
                          }))
                        }
                        className="col-span-2 h-7 px-1.5 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] font-mono-num"
                      />
                      <input
                        type="number"
                        title="Награда золотом"
                        value={w.goldReward}
                        onChange={(e) =>
                          setRpg((p) => ({
                            ...p,
                            stages: p.stages.map((x, i) =>
                              i === sIdx
                                ? {
                                    ...x,
                                    waves: x.waves.map((wv, wi) =>
                                      wi === wIdx
                                        ? { ...wv, goldReward: Math.max(1, Number(e.target.value) || 5) }
                                        : wv
                                    ),
                                  }
                                : x
                            ),
                          }))
                        }
                        className="col-span-2 h-7 px-1.5 rounded-[6px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] font-mono-num"
                      />
                      {st.waves.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRpg((p) => ({
                              ...p,
                              stages: p.stages.map((x, i) =>
                                i === sIdx
                                  ? { ...x, waves: x.waves.filter((_, wi) => wi !== wIdx) }
                                  : x
                              ),
                            }))
                          }
                          className="col-span-1 h-7 rounded-[6px] bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {tab === 'quests' && (
            <div className="space-y-2.5 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[13px]">Правая панель «Задания»</span>
                <button
                  type="button"
                  onClick={() =>
                    setRpg((p) => ({
                      ...p,
                      quests: [
                        ...p.quests,
                        {
                          id: `q-${Date.now()}`,
                          title: 'Победите ещё 3 врагов.',
                          kind: 'kill_any',
                          target: 3,
                          rewardGold: 25,
                        },
                      ],
                    }))
                  }
                  className="h-7 px-2.5 rounded-[6px] bg-[#21A038] text-white font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Задание
                </button>
              </div>

              {rpg.quests.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-2.5 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2"
                >
                  <input
                    value={q.title}
                    onChange={(e) =>
                      setRpg((p) => ({
                        ...p,
                        quests: p.quests.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)),
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded-[6px] bg-white border border-[var(--border-strong)]"
                  />
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={q.kind}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          quests: p.quests.map((x, i) =>
                            i === idx ? { ...x, kind: e.target.value as IdleQuestDef['kind'] } : x
                          ),
                        }))
                      }
                      className="col-span-6 h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)]"
                    >
                      {QUEST_KIND_OPTIONS.map((ko) => (
                        <option key={ko.id} value={ko.id}>
                          {ko.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={q.target}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          quests: p.quests.map((x, i) =>
                            i === idx ? { ...x, target: Math.max(1, Number(e.target.value) || 1) } : x
                          ),
                        }))
                      }
                      className="col-span-2 h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-mono-num"
                      title="Цель"
                    />
                    <input
                      type="number"
                      min={1}
                      value={q.rewardGold}
                      onChange={(e) =>
                        setRpg((p) => ({
                          ...p,
                          quests: p.quests.map((x, i) =>
                            i === idx ? { ...x, rewardGold: Math.max(1, Number(e.target.value) || 10) } : x
                          ),
                        }))
                      }
                      className="col-span-3 h-7 px-2 rounded-[6px] bg-white border border-[var(--border-strong)] font-mono-num"
                      title="Награда"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setRpg((p) => ({ ...p, quests: p.quests.filter((_, i) => i !== idx) }))
                      }
                      className="col-span-1 h-7 rounded-[6px] bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Справа: Живое превью Idle RPG прямо в редакторе */}
        <div className="xl:col-span-6">
          <FirestoneRpgScene
            key={previewNonce}
            title={title}
            config={rpg}
            compact
          />
        </div>
      </div>

      {/* Полноэкранный тест */}
      {fullscreenTest && (
        <div className="fixed inset-0 z-50 bg-[#0A0D0B] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between text-white border-b border-white/10 pb-2">
            <span className="font-semibold">{title} · Тест Idle RPG</span>
            <button
              type="button"
              onClick={() => setFullscreenTest(false)}
              className="h-8 px-3 rounded-[8px] bg-[#1C231F] border border-[#324339] text-[12px] cursor-pointer"
            >
              Закрыть тест
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center max-w-[1200px] w-full mx-auto">
            <FirestoneRpgScene key={`fs-${previewNonce}`} title={title} config={rpg} />
          </div>
        </div>
      )}
    </div>
  );
};
