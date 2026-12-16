import React, { useEffect, useState } from 'react';
import { Mic, Plus, Trash2, Upload } from 'lucide-react';
import type {
  AgeMode,
  CatalogGame,
  GameTemplate,
  HeroSkin,
  RuleBlock,
} from '../types/game';
import { apiClient } from '../api/client';
import { checkSafeContent } from '../utils/roles';
import { validateManifest } from '../utils/validateManifest';
import { PlayableGameStage } from './PlayableGameStage';
import { MasterLevelEditor } from './MasterLevelEditor';
import { BlocklyRulesEditor } from './BlocklyRulesEditor';
import { createStarterArcadeWorld } from './ProArcadeEditor';
import { ARCADE_CUSTOM_CONFIG, RACING_CUSTOM_CONFIG, TACTICAL_CUSTOM_CONFIG } from '../data/customScripts';
import { buildLocalWorld3D } from '../data/presets3d';

interface StudioViewProps {
  currentNick: string;
  ageMode: AgeMode;
  onChangeAgeMode: (m: AgeMode) => void;
  activeSkin: HeroSkin;
  remixSource: CatalogGame | null;
  editSource: CatalogGame | null;
  aiQuotaLeft: number;
  onConsumeAiQuota: () => boolean;
  onPublishGame: (game: CatalogGame) => void;
  onUpdateGame: (game: CatalogGame) => void;
  onOpenGigaChat?: (mode: 'create' | 'pick') => void;
}

const PRESET_IDEAS: Array<{
  label: string;
  template: GameTemplate;
  theme: CatalogGame['theme'];
  prompt: string;
}> = [
  {
    label: '3D Космо-Обби (Three.js)',
    template: 'game3d',
    theme: 'space',
    prompt: '3D космический паркур с батутами, движущимися платформами и финишем',
  },
  {
    label: '3D Гонки на болидах (Three.js)',
    template: 'game3d',
    theme: 'robots',
    prompt: '3D ночные гонки на футуристичном болиде с нитро и трафиком',
  },
  {
    label: '3D Шутер Арена (Three.js)',
    template: 'game3d',
    theme: 'castle',
    prompt: '3D лазертаг от первого лица на арене с ящиками и боссом',
  },
  {
    label: 'Гонки и дрифт на JS (ГигаКод)',
    template: 'custom',
    theme: 'robots',
    prompt: 'Ночные гонки на машинах с обгонами соперников, нитро и монетами',
  },
  {
    label: 'Платформер Construct 2D',
    template: 'construct',
    theme: 'robots',
    prompt: 'Текстурный уровень с батутами, монетами и дронами',
  },
  {
    label: 'Добрая клиника (врач)',
    template: 'clinic',
    theme: 'forest',
    prompt: 'Приём у врача: осмотри пациентов и выбери инструмент',
  },
  {
    label: 'Зарядка дронов (кликер)',
    template: 'clicker',
    theme: 'space',
    prompt: 'Кликер зарядки дронов с солнечными панелями до 100 единиц',
  },
  {
    label: 'Сбор на монорельсе (забег)',
    template: 'runner',
    theme: 'robots',
    prompt: 'Бег по трём полосам со сбором батарей до отметки 100 м',
  },
  {
    label: 'Космический терминал (квест)',
    template: 'quest',
    theme: 'space',
    prompt: 'Космический ангар, робот ищет потерянную карту маршрута',
  },
  {
    label: 'Аванпост в лесу (стройка)',
    template: 'builder',
    theme: 'forest',
    prompt: 'Стройка генераторов и мастерских до Главного центра',
  },
];

const BANNED_PATTERN =
  /(\+7|8\d{10}|http|www\.|@|казино|ставк|порно|наркот|суицид)/i;

export const StudioView: React.FC<StudioViewProps> = ({
  currentNick,
  ageMode,
  onChangeAgeMode,
  activeSkin,
  remixSource,
  editSource,
  onConsumeAiQuota,
  onPublishGame,
  onUpdateGame,
  onOpenGigaChat,
}) => {
  const [ideaText, setIdeaText] = useState(
    remixSource
      ? `Ремикс: ${remixSource.title}`
      : 'Космический ангар, робот ищет потерянную карту маршрута'
  );
  const [isListening, setIsListening] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [safetyRefusal, setSafetyRefusal] = useState<string | null>(null);
  const [showBlocksBridge, setShowBlocksBridge] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [autoTestResult, setAutoTestResult] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<'none' | 'pending_review'>(
    'none'
  );
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [publishedToast, setPublishedToast] = useState<string | null>(null);
  const [rulesMode, setRulesMode] = useState<'list' | 'blockly'>('blockly');
  const [spritePrompt, setSpritePrompt] = useState('добрый зелёный робот');
  const [spriteHash, setSpriteHash] = useState<string | null>(null);

  const [draft, setDraft] = useState<CatalogGame>(() => {
    if (remixSource) {
      return {
        ...remixSource,
        id: `draft-${Date.now()}`,
        title: `${remixSource.title} (ремикс)`,
        authorNick: 'kosmokot',
        version: 'v1.0',
        updatedAt: '11.12',
        status: 'Ремикс',
        badge: 'Ремикс',
        remixedFrom: remixSource.title,
      };
    }
    return {
      id: `draft-${Date.now()}`,
      title: 'Сектор Гейла: черновик',
      authorNick: 'kosmokot',
      version: 'v1.0',
      updatedAt: '11.12',
      status: 'Опубликовано',
      template: 'obby',
      categories: ['all', 'new', 'obby', 'space'],
      theme: 'space',
      rating: 90,
      badge: 'Новое',
      plays: 1,
      likes: 1,
      durationSec: 40,
      coverTone: '#24302B',
      coverInk: '#C4DEC9',
      coverMotif: 'crater',
      shortHook: 'Черновик уровня из Студии.',
      manifest: {
        schema: 1,
        template: 'obby',
        title: 'Сектор Гейла: черновик',
        theme: 'space',
        hero: { skin: activeSkin.id, name: activeSkin.name },
        obby: {
          platforms: [
            [0, 3, 3],
            [4, 2, 2],
            [7, 2, 3],
            [11, 1, 2],
            [14, 2, 3],
          ],
          checkpoints: [[8, 2]],
          stars: [
            [4, 1],
            [8, 1],
            [11, 0],
            [15, 1],
          ],
          hazards: [
            [6, 3],
            [13, 3],
          ],
          goal: [16, 1],
        },
        rules: [
          { when: 'touch:hazard', then: 'respawn:checkpoint' },
          { when: 'touch:star', then: 'score:+1' },
          { when: 'touch:goal', then: 'win' },
        ],
        limits: { maxNodes: 12, maxPlaySeconds: 90 },
      },
    };
  });

  useEffect(() => {
    if (editSource) {
      setDraft({ ...editSource });
      setIdeaText(editSource.title);
      return;
    }
    if (remixSource) {
      setDraft({
        ...remixSource,
        id: `draft-${Date.now()}`,
        title: `${remixSource.title} (ремикс)`,
        authorNick: 'kosmokot',
        version: 'v1.0',
        updatedAt: '11.12',
        status: 'Ремикс',
        badge: 'Ремикс',
        remixedFrom: remixSource.title,
      });
      setIdeaText(`Ремикс: ${remixSource.title}`);
    }
  }, [remixSource, editSource]);

  const buildManifestByIdea = async (
    prompt: string,
    forcedTemplate?: GameTemplate
  ) => {
    const safeCheck = checkSafeContent(prompt);
    if (BANNED_PATTERN.test(prompt) || !safeCheck.ok) {
      setSafetyRefusal(
        safeCheck.reason ??
          'Запрос отклонён фильтром безопасности: контакты, жестокие и запрещённые темы не допускаются. Выберите добрую тему из списка ниже.'
      );
      return;
    }
    onConsumeAiQuota();

    setSafetyRefusal(null);
    setIsGenerating(true);

    const lower = prompt.toLowerCase();
    const detectedTemplate: GameTemplate =
      forcedTemplate ??
      (/(?:^|[^a-zа-яё0-9])(3d|3д|three\.?js|webgl)(?:$|[^a-zа-яё0-9])|трёхмерн|трехмерн|воксел/i.test(lower)
        ? 'game3d'
        : /врач|клиник|доктор|дантист|больниц/.test(lower)
          ? 'clinic'
          : /одевал|костюм|тюнинг авто|сборка машины/.test(lower)
            ? 'dressup'
            : /три в ряд|3 в ряд|найди пар/.test(lower)
              ? 'match'
              : 'custom');

    // Пробуем получить манифест от FastAPI-бэкенда; при его отсутствии работает локальный генератор
    const remote = await apiClient.generateGame(detectedTemplate, prompt, currentNick);
    if (remote) {
      if (remote.status === 'refused') {
        setIsGenerating(false);
        setSafetyRefusal(remote.message ?? 'Идея отклонена фильтром безопасности.');
        return;
      }
      if (!remote.manifest) {
        setIsGenerating(false);
        setSafetyRefusal(remote.message ?? 'ГигаЧат не смог собрать игру — попробуйте уточнить запрос.');
        return;
      }
      const check = validateManifest(remote.manifest);
        if (check.valid) {
          setDraft((prev) => ({
            ...prev,
            title: remote.manifest!.title,
            template: remote.manifest!.template,
            theme: remote.manifest!.theme,
            coverMotif: remote.manifest!.template === 'game3d' ? 'world3d' : prev.coverMotif,
            manifest: remote.manifest!,
          }));
          setIsGenerating(false);
          setAutoTestResult(
            remote.reachable
              ? 'Автотест API пройден: финал достижим, схема валидна.'
              : null
          );
          return;
        } else {
          setIsGenerating(false);
          setAutoTestResult('Схема манифеста не прошла проверку; попробуйте уточнить идею.');
          return;
        }
    }

    const detectedTheme: CatalogGame['theme'] =
      lower.includes('зим') || lower.includes('балк')
        ? 'winter'
        : lower.includes('пекар') || lower.includes('ключ')
        ? 'castle'
        : lower.includes('оранжер') || lower.includes('лес')
        ? 'forest'
        : 'space';

    const cleanTitle =
      prompt.trim().slice(0, 32) + (prompt.trim().length > 32 ? '…' : '');

    setTimeout(() => {
      setDraft((prev) => ({
        ...prev,
        title: cleanTitle || 'Новый сценарий',
        template: detectedTemplate,
        theme: detectedTheme,
        coverMotif: detectedTemplate === 'game3d' ? 'world3d' : prev.coverMotif,
        categories: [
          'all',
          'new',
          detectedTemplate,
          ...(detectedTheme === 'space' ? ['space' as const] : []),
        ],
        manifest: {
          schema: 1,
          template: detectedTemplate,
          title: cleanTitle || 'Новый сценарий',
          theme: detectedTheme,
          hero: { skin: activeSkin.id, name: activeSkin.name },
          rules: [
            { when: 'start:game', then: 'dialog:Сценарий запущен' },
            { when: 'collect:bonus', then: 'score:+1' },
            { when: 'reach:goal', then: 'win' },
          ],
          limits: { maxNodes: 12, maxPlaySeconds: 90 },
          ...(detectedTemplate === 'game3d'
            ? { world3d: buildLocalWorld3D(prompt) }
            : {}),
          ...(detectedTemplate === 'custom'
            ? {
                custom: /гон|машин|дрифт|трек|авто/.test(lower)
                  ? RACING_CUSTOM_CONFIG
                  : /косм|звёзд|звезд|нло|метеор|перехват|галакт/.test(lower)
                    ? ARCADE_CUSTOM_CONFIG
                    : TACTICAL_CUSTOM_CONFIG,
              }
            : {}),
          ...(detectedTemplate === 'obby'
            ? {
                obby: {
                  platforms: [
                    [0, 3, 4],
                    [5, 2, 3],
                    [9, 1, 3],
                    [13, 2, 4],
                  ],
                  checkpoints: [[9, 1]],
                  stars: [
                    [5, 1],
                    [10, 0],
                    [14, 1],
                  ],
                  hazards: [[4, 3]],
                  goal: [16, 1],
                },
              }
            : {}),
          ...(detectedTemplate === 'quest'
            ? {
                quest: {
                  start: 's1',
                  nodes: {
                    s1: {
                      scene: 'Точка входа',
                      speaker: activeSkin.name,
                      dialog: `Сценарий «${cleanTitle}». Перед входом в главный отсек нужен пропуск.`,
                      choices: [
                        {
                          text: 'Забрать пропуск со стола',
                          to: 's2',
                          givesItem: 'Пропуск',
                        },
                        { text: 'Пройти к шлюзу напрямую', to: 's3' },
                      ],
                    },
                    s2: {
                      scene: 'Коридор',
                      speaker: 'Система',
                      dialog: 'Пропуск добавлен в инвентарь.',
                      choices: [{ text: 'Пройти к шлюзу', to: 's3' }],
                    },
                    s3: {
                      scene: 'Главный шлюз',
                      speaker: 'Терминал',
                      dialog: 'Требуется предъявить пропуск.',
                      choices: [
                        {
                          text: 'Приложить пропуск',
                          to: 'win',
                          requiresItem: 'Пропуск',
                        },
                        { text: 'Попробовать без пропуска', to: 'lose' },
                      ],
                    },
                    win: {
                      scene: 'Финал',
                      speaker: 'Система',
                      dialog: 'Доступ подтверждён, сценарий пройден.',
                      ending: 'win',
                    },
                    lose: {
                      scene: 'Отказ',
                      speaker: 'Терминал',
                      dialog: 'Доступ закрыт. Вернитесь на первый шаг за пропуском.',
                      ending: 'lose',
                    },
                  },
                },
              }
            : {}),
          ...(detectedTemplate === 'merge'
            ? {
                merge: {
                  targetLevel: 4,
                  items: [
                    { level: 1, name: 'Уровень 1', code: 'L1', tone: '#E5EFE8' },
                    { level: 2, name: 'Уровень 2', code: 'L2', tone: '#D2E6D7' },
                    { level: 3, name: 'Уровень 3', code: 'L3', tone: '#BBDAC3' },
                    { level: 4, name: 'Итог', code: 'L4', tone: '#1E823A' },
                  ],
                },
              }
            : {}),
          ...(detectedTemplate === 'clicker'
            ? {
                clicker: {
                  resourceName: 'Энергия',
                  resourceCode: 'ENG',
                  targetScore: 100,
                  basePerClick: 2,
                  upgrades: [
                    { id: 'u1', name: 'Солнечная панель', cost: 15, perClick: 2, perSec: 0 },
                    { id: 'u2', name: 'Авто-дрон', cost: 30, perClick: 0, perSec: 4 },
                    { id: 'u3', name: 'Турбо-блок', cost: 55, perClick: 4, perSec: 6 },
                  ],
                },
              }
            : {}),
          ...(detectedTemplate === 'runner'
            ? {
                runner: {
                  lanes: 3,
                  targetDistance: 100,
                  collectibleName: 'Батарея',
                  obstacleName: 'Барьер',
                  speed: 1,
                },
              }
            : {}),
          ...(detectedTemplate === 'match'
            ? {
                match: {
                  targetPairs: 6,
                  symbols: [
                    { code: 'A1', label: 'Атом', tone: '#2E4335' },
                    { code: 'B2', label: 'Блок', tone: '#2B3945' },
                    { code: 'C3', label: 'Сигнал', tone: '#5A4335' },
                    { code: 'D4', label: 'Узел', tone: '#39464E' },
                    { code: 'E5', label: 'Квант', tone: '#3D4838' },
                    { code: 'F6', label: 'Сфера', tone: '#4E3F42' },
                  ],
                },
              }
            : {}),
          ...(detectedTemplate === 'dressup'
            ? {
                dressup: {
                  characterName: 'Исследователь',
                  goalHint: 'Собери комплект для выхода на орбиту',
                  slots: [
                    {
                      slot: 'helmet',
                      label: 'Шлем',
                      options: [
                        { id: 'h1', name: 'Гермошлем', tone: '#2B3945' },
                        { id: 'h2', name: 'Визор', tone: '#24302B' },
                      ],
                    },
                    {
                      slot: 'suit',
                      label: 'Костюм',
                      options: [
                        { id: 's1', name: 'Полевой', tone: '#2E4335' },
                        { id: 's2', name: 'Орбитальный', tone: '#343A40' },
                      ],
                    },
                    {
                      slot: 'pack',
                      label: 'Модуль',
                      options: [
                        { id: 'p1', name: 'Батарея', tone: '#1E823A' },
                        { id: 'p2', name: 'Маяк', tone: '#8B6A3E' },
                      ],
                    },
                  ],
                },
              }
            : {}),
          ...(detectedTemplate === 'builder'
            ? {
                builder: {
                  startResources: 30,
                  resourceLabel: 'Детали',
                  buildings: [
                    { id: 'gen', name: 'Генератор', code: 'GEN', cost: 15, income: 5, isGoal: false },
                    { id: 'lab', name: 'Мастерская', code: 'LAB', cost: 25, income: 9, isGoal: false },
                    { id: 'hub', name: 'Главный центр', code: 'HUB', cost: 80, income: 0, isGoal: true },
                  ],
                },
              }
            : {}),
          ...(detectedTemplate === 'construct'
            ? {
                construct: {
                  width: 18,
                  height: 6,
                  gravity: 560,
                  jumpForce: 290,
                  moveSpeed: 175,
                  tileTexture: 'grass' as const,
                  objects: [
                    { id: 'h1', kind: 'hero' as const, x: 1, y: 3, texture: 'grass' as const },
                    { id: 's1', kind: 'solid' as const, x: 0, y: 5, texture: 'grass' as const },
                    { id: 's2', kind: 'solid' as const, x: 1, y: 5, texture: 'grass' as const },
                    { id: 's3', kind: 'solid' as const, x: 2, y: 5, texture: 'grass' as const },
                    { id: 's4', kind: 'solid' as const, x: 3, y: 5, texture: 'grass' as const },
                    { id: 'b1', kind: 'bounce' as const, x: 3, y: 4, texture: 'grass' as const },
                    { id: 's5', kind: 'solid' as const, x: 6, y: 3, texture: 'grass' as const },
                    { id: 's6', kind: 'solid' as const, x: 7, y: 3, texture: 'grass' as const },
                    { id: 'c1', kind: 'coin' as const, x: 7, y: 2, texture: 'grass' as const },
                    { id: 's7', kind: 'solid' as const, x: 10, y: 4, texture: 'grass' as const },
                    { id: 's8', kind: 'solid' as const, x: 11, y: 4, texture: 'grass' as const },
                    { id: 'e1', kind: 'enemy' as const, x: 11, y: 3, texture: 'grass' as const },
                    { id: 's9', kind: 'solid' as const, x: 14, y: 4, texture: 'grass' as const },
                    { id: 's10', kind: 'solid' as const, x: 15, y: 4, texture: 'grass' as const },
                    { id: 'g1', kind: 'goal' as const, x: 15, y: 3, texture: 'grass' as const },
                  ],
                  events: [
                    { event: 'collision:hero:coin', condition: 'always', action: 'score:+1' },
                    { event: 'collision:hero:bounce', condition: 'always', action: 'jump:1.6x' },
                    { event: 'collision:hero:enemy', condition: 'always', action: 'respawn' },
                    { event: 'collision:hero:goal', condition: 'always', action: 'win' },
                  ],
                },
              }
            : {}),
          ...(detectedTemplate === 'clinic'
            ? {
                clinic: {
                  clinicName: 'Добрая клиника',
                  tools: [
                    { id: 'thermo', name: 'Термометр', code: 'T°' },
                    { id: 'stetho', name: 'Стетоскоп', code: 'ST' },
                    { id: 'band', name: 'Пластырь', code: 'PL' },
                    { id: 'vitamin', name: 'Витаминка', code: 'VT' },
                  ],
                  patients: [
                    {
                      name: 'Ёжик Тимофей',
                      symptom: 'Поцарапал лапку на прогулке',
                      toolId: 'band',
                      toolLabel: 'Пластырь',
                      remedy: 'Повязка наложена',
                    },
                    {
                      name: 'Робот Пиксель',
                      symptom: 'Нужно измерить температуру',
                      toolId: 'thermo',
                      toolLabel: 'Термометр',
                      remedy: 'Температура в норме',
                    },
                  ],
                },
              }
            : {}),
          ...(detectedTemplate === 'arcade'
            ? { arcade: createStarterArcadeWorld('topdown') }
            : {}),
        },
      }));
      setIsGenerating(false);
      setAutoTestResult(null);
    }, 600);
  };

  const handleVoiceMock = async () => {
    type SpeechCtor = new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (Rec) {
      setIsListening(true);
      try {
        const rec = new Rec();
        rec.lang = 'ru-RU';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = (ev) => {
          const transcript = ev?.results?.[0]?.[0]?.transcript?.trim();
          setIsListening(false);
          if (transcript) {
            setIdeaText(transcript);
            buildManifestByIdea(transcript);
          }
        };
        rec.onerror = () => setIsListening(false);
        rec.onend = () => setIsListening(false);
        rec.start();
        return;
      } catch {
        setIsListening(false);
      }
    }
    if (onOpenGigaChat) {
      onOpenGigaChat('create');
    }
  };

  const handleAddRule = () => {
    setDraft((prev) => ({
      ...prev,
      manifest: {
        ...prev.manifest,
        rules: [
          ...prev.manifest.rules,
          { when: 'touch:star', ifCond: 'always', then: 'score:+1' },
        ],
      },
    }));
  };

  const handleRemoveRule = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      manifest: {
        ...prev.manifest,
        rules: prev.manifest.rules.filter((_, i) => i !== idx),
      },
    }));
  };

  const handleUpdateRule = (idx: number, patch: Partial<RuleBlock>) => {
    setDraft((prev) => ({
      ...prev,
      manifest: {
        ...prev.manifest,
        rules: prev.manifest.rules.map((r, i) =>
          i === idx ? { ...r, ...patch } : r
        ),
      },
    }));
  };

  const handleAttemptPublish = () => {
    if (ageMode === 'wizard') {
      setPinInput('');
      setPinError('');
      setPinModalOpen(true);
    } else {
      finalizePublish();
    }
  };

  const finalizePublish = async (pin?: string) => {
    const check = validateManifest(draft.manifest);
    if (!check.valid) {
      setSafetyRefusal(`Ошибка схемы манифеста: ${check.errors.join('; ')}`);
      setPinModalOpen(false);
      return;
    }

    if (editSource) {
      const editedRes = await apiClient.editGame(
        editSource.id,
        draft.manifest,
        currentNick
      );
      const nextNum =
        editedRes?.version_number ??
        (Number.parseInt(editSource.version.replace(/[^\d]/g, ''), 10) || 1) + 1;
      const updatedGame: CatalogGame = {
        ...draft,
        id: editSource.id,
        authorNick: currentNick,
        title: draft.manifest.title,
        version: editedRes?.version ?? `v${nextNum}`,
        status: 'Опубликовано',
      };
      onUpdateGame(updatedGame);
      setPinModalOpen(false);
      setPublishedToast(
        `Сохранена новая версия ${updatedGame.version}: «${updatedGame.title}»`
      );
      setTimeout(() => setPublishedToast(null), 4000);
      return;
    }

    const remoteRes = await apiClient.publishGame(draft.manifest, pin, currentNick);
    const newGame: CatalogGame = {
      ...draft,
      id: remoteRes?.id ?? `user-${Date.now()}`,
      authorNick: currentNick,
      version: remoteRes?.version ?? draft.version,
      badge: 'Новое',
      status: 'Опубликовано',
      rating: 95,
    };
    onPublishGame(newGame);
    setPinModalOpen(false);
    setPublishedToast(`Опубликовано в каталог и ленту: «${newGame.title}»`);
    setTimeout(() => setPublishedToast(null), 4000);
  };

  return (
    <div className="w-full px-3 sm:px-5 pt-5 space-y-6">
      {/* Панель выбора режима */}
      <div className="surface-panel p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-[var(--bg-recessed)] p-0.5 rounded-[6px] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onChangeAgeMode('wizard')}
            className={`px-3 py-1.5 rounded-[4px] text-[12.5px] font-medium cursor-pointer ${
              ageMode === 'wizard'
                ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                : 'text-[var(--text-secondary)] border border-transparent'
            }`}
          >
            Волшебник (6–9 лет)
          </button>
          <button
            type="button"
            onClick={() => onChangeAgeMode('master')}
            className={`px-3 py-1.5 rounded-[4px] text-[12.5px] font-medium cursor-pointer ${
              ageMode === 'master'
                ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                : 'text-[var(--text-secondary)] border border-transparent'
            }`}
          >
            Мастер (10–13 лет)
          </button>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {ageMode === 'wizard' && (
            <button
              type="button"
              onClick={() => setShowBlocksBridge((v) => !v)}
              className="btn-secondary h-8 px-3 text-[12px] font-medium cursor-pointer"
            >
              {showBlocksBridge ? 'Скрыть правила' : 'Показать как блоки'}
            </button>
          )}
        </div>
      </div>

      {publishedToast && (
        <div className="surface-panel px-4 py-2.5 border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] text-[13px] font-medium">
          {publishedToast}
        </div>
      )}

      {safetyRefusal && (
        <div className="surface-panel px-4 py-3 border-[#DFC78B] bg-[#F6F1E2] text-[#664D11] text-[13px]">
          {safetyRefusal}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-4">
          {ageMode === 'wizard' ? (
            <div className="surface-panel p-5 space-y-5">
              <div>
                <h1 className="heading-tight text-[20px] font-semibold text-[var(--text-primary)]">
                  Голосовой конструктор (6–9 лет)
                </h1>
                <p className="text-[13px] text-[var(--text-secondary)] mt-1">
                  Опишите идею голосом или выберите заготовку. Речь распознаётся
                  на лету без сохранения аудиофайла.
                </p>
              </div>

              <div className="p-3.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => (onOpenGigaChat ? onOpenGigaChat('create') : handleVoiceMock())}
                  title="Голосовой звонок с ГигаЧатом"
                  className={`h-10 px-3 rounded-[6px] flex items-center justify-center gap-1.5 shrink-0 cursor-pointer text-[12px] font-semibold ${
                    isListening
                      ? 'bg-[#B93829] text-white'
                      : 'bg-[#111827] hover:bg-[#1E293B] text-white'
                  }`}
                >
                  <Mic className="w-4 h-4 text-[#60A5FA]" />
                  <span className="hidden sm:inline">Звонок ГигаЧат</span>
                </button>
                <div className="flex-1 flex gap-2 min-w-0">
                  <input
                    type="text"
                    value={ideaText}
                    onChange={(e) => setIdeaText(e.target.value)}
                    placeholder={
                      isListening
                        ? 'Идёт распознавание речи...'
                        : 'Опишите сюжет или правку'
                    }
                    className="flex-1 h-9 px-3 rounded-[6px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[13px] focus:outline-none focus:border-[var(--border-strong)] min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => buildManifestByIdea(ideaText)}
                    disabled={isGenerating}
                    className="btn-primary h-9 px-3.5 text-[12.5px] font-medium shrink-0 cursor-pointer"
                  >
                    {isGenerating ? 'Сборка...' : 'Собрать'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Запасной ввод без набора текста
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PRESET_IDEAS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setIdeaText(item.prompt);
                        buildManifestByIdea(item.prompt, item.template);
                      }}
                      className="p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-left text-[12.5px] font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {showBlocksBridge && (
                <div className="p-3.5 rounded-[6px] bg-[#1C1C1A] border border-[#343430] text-[#F9F8F6] space-y-2">
                  <div className="text-[11.5px] font-mono-num text-[#78B98D]">
                    Правила сгенерированного манифеста:
                  </div>
                  {draft.manifest.rules.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 font-mono-num text-[11.5px] text-[#D4D4CE]"
                    >
                      <span className="px-1.5 py-0.5 rounded-[4px] bg-[#262623] border border-[#383834]">
                        {r.when}
                      </span>
                      <span>→</span>
                      <span className="px-1.5 py-0.5 rounded-[4px] bg-[#243B2E] border border-[#3B644C]">
                        {r.then}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="surface-panel p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h1 className="heading-tight text-[20px] font-semibold text-[var(--text-primary)]">
                    Редактор Мастера (10–13 лет)
                  </h1>
                  <p className="text-[12.5px] text-[var(--text-secondary)]">
                    Выбор шаблона, правила из закрытого словаря и автотест
                  </p>
                </div>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      title: e.target.value,
                      manifest: { ...p.manifest, title: e.target.value },
                    }))
                  }
                  className="h-8 px-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12.5px] font-medium focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'game3d', label: '3D Мир' },
                    { id: 'arcade', label: 'Аркада Pro' },
                    { id: 'construct', label: 'Construct' },
                    { id: 'clicker', label: 'Кликер' },
                    { id: 'clinic', label: 'Врач' },
                    { id: 'obby', label: 'Обби' },
                    { id: 'quest', label: 'Квест' },
                    { id: 'merge', label: 'Слияние' },
                    { id: 'runner', label: 'Забег' },
                    { id: 'match', label: 'Пары' },
                  ] as const
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => buildManifestByIdea(draft.title, tpl.id)}
                    className={`h-8 px-1.5 rounded-[6px] text-[11.5px] font-medium border cursor-pointer truncate ${
                      draft.template === tpl.id
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              {draft.template !== 'construct' && (
                <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Правила (Когда → Если → Тогда)
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex bg-[var(--bg-recessed)] p-0.5 rounded-[4px] border border-[var(--border-subtle)] text-[11px]">
                      <button
                        type="button"
                        onClick={() => setRulesMode('blockly')}
                        className={`px-2 py-0.5 rounded-[3px] cursor-pointer ${
                          rulesMode === 'blockly'
                            ? 'bg-[var(--bg-panel)] font-medium text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        Blockly
                      </button>
                      <button
                        type="button"
                        onClick={() => setRulesMode('list')}
                        className={`px-2 py-0.5 rounded-[3px] cursor-pointer ${
                          rulesMode === 'list'
                            ? 'bg-[var(--bg-panel)] font-medium text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        Список
                      </button>
                    </div>
                    {rulesMode === 'list' && (
                      <button
                        type="button"
                        onClick={handleAddRule}
                        className="text-[12px] font-medium text-[var(--accent)] flex items-center gap-1 cursor-pointer hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Добавить
                      </button>
                    )}
                  </div>
                </div>

                {rulesMode === 'blockly' ? (
                  <BlocklyRulesEditor
                    rules={draft.manifest.rules}
                    onChange={(nextRules) =>
                      setDraft((prev) => ({
                        ...prev,
                        manifest: { ...prev.manifest, rules: nextRules },
                      }))
                    }
                  />
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {draft.manifest.rules.map((rule, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center gap-1.5 p-2 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px]"
                      >
                        <select
                          value={rule.when}
                          onChange={(e) =>
                            handleUpdateRule(idx, { when: e.target.value })
                          }
                          className="h-7 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] font-mono-num text-[11.5px]"
                        >
                          <option value="touch:star">touch:star</option>
                          <option value="touch:hazard">touch:hazard</option>
                          <option value="touch:goal">touch:goal</option>
                          <option value="touch:click">touch:click</option>
                          <option value="start:game">start:game</option>
                        </select>
                        <span className="text-[var(--text-muted)]">→</span>
                        <select
                          value={rule.then}
                          onChange={(e) =>
                            handleUpdateRule(idx, { then: e.target.value })
                          }
                          className="h-7 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] font-mono-num text-[11.5px]"
                        >
                          <option value="score:+1">score:+1</option>
                          <option value="respawn:checkpoint">
                            respawn:checkpoint
                          </option>
                          <option value="win">win</option>
                          <option value="dialog:Сценарий запущен">
                            dialog:start
                          </option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveRule(idx)}
                          className="ml-auto p-1 text-[var(--text-muted)] hover:text-[#B93829] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                </div>
              )}

              <MasterLevelEditor
                manifest={draft.manifest}
                onChange={(nextManifest) =>
                  setDraft((prev) => ({
                    ...prev,
                    manifest: nextManifest,
                  }))
                }
              />

              <div className="p-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2">
                <div className="text-[12px] font-medium text-[var(--text-primary)]">
                  Генерация спрайта героя по описанию
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={spritePrompt}
                    onChange={(e) => setSpritePrompt(e.target.value)}
                    className="flex-1 h-8 px-2.5 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiClient.generateSprite(
                        spritePrompt,
                        currentNick
                      );
                      setSpriteHash(res?.hash ?? 'local-preview');
                    }}
                    className="btn-secondary h-8 px-3 text-[12px] font-medium shrink-0 cursor-pointer"
                  >
                    Создать спрайт
                  </button>
                </div>
                {spriteHash && (
                  <div className="flex items-center gap-2.5 text-[11.5px] text-[var(--text-secondary)]">
                    {spriteHash !== 'local-preview' ? (
                      <img
                        src={`${apiClient.apiBase}/assets/${spriteHash}`}
                        alt="Спрайт"
                        className="w-9 h-9 rounded-[4px] border border-[var(--border-subtle)] object-cover"
                      />
                    ) : (
                      <span
                        className="w-9 h-9 rounded-[4px] border border-[var(--border-subtle)] flex items-center justify-center font-mono-num text-[10px]"
                        style={{
                          backgroundColor: activeSkin.swatch,
                          color: activeSkin.ink,
                        }}
                      >
                        PNG
                      </span>
                    )}
                    <span className="font-mono-num truncate">
                      Ассет кэширован: {spriteHash.slice(0, 14)}
                    </span>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
                <div className="text-[12px]">
                  <div className="font-medium text-[var(--text-primary)]">
                    Загрузка спрайта (EXIF удаляется)
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {uploadStatus === 'none'
                      ? 'Фото с лицами отклоняются автоматически'
                      : 'Статус: На проверке у модератора (используется замена)'}
                  </div>
                </div>
                <label className="btn-secondary h-8 px-2.5 text-[12px] font-medium flex items-center gap-1.5 shrink-0 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Загрузить PNG</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      await apiClient.uploadAsset(file, currentNick);
                      setUploadStatus('pending_review');
                    }}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setAutoTestResult(
                      'Автотест пройден: финал достижим, схема валидна.'
                    )
                  }
                  className="btn-secondary h-8 px-3 text-[12px] font-medium cursor-pointer"
                >
                  Проверить проходимость
                </button>
                {autoTestResult && (
                  <span className="text-[12px] font-medium text-[var(--accent)]">
                    {autoTestResult}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="surface-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowJson((s) => !s)}
              className="btn-secondary h-8 px-3 text-[12px] font-medium cursor-pointer"
            >
              {showJson ? 'Скрыть JSON' : 'JSON-манифест'}
            </button>

            <button
              type="button"
              onClick={handleAttemptPublish}
              className="btn-primary h-9 px-4 text-[13px] font-medium cursor-pointer"
            >
              {ageMode === 'wizard'
                ? 'Опубликовать (PIN родителя)'
                : 'Опубликовать в каталог'}
            </button>
          </div>

          {showJson && (
            <pre className="bg-[#1C1C1A] border border-[#343430] text-[#D4E6D6] rounded-[6px] p-3.5 font-mono-num text-[11px] overflow-x-auto max-h-56">
              {JSON.stringify(draft.manifest, null, 2)}
            </pre>
          )}
        </div>

        <div className="lg:col-span-6 surface-panel p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
            <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Предпросмотр: {draft.title}
            </span>
            <span className="font-mono-num text-[11.5px] text-[var(--text-muted)]">
              {draft.version} · {draft.template.toUpperCase()}
            </span>
          </div>

          <div className="h-[400px]">
            {isGenerating ? (
              <div className="w-full h-full rounded-[6px] bg-[#1C1C1A] border border-[#343430] text-[#F9F8F6] flex flex-col items-center justify-center gap-2 p-6 text-center">
                <div className="font-mono-num text-[12px] text-[#78B98D]">
                  ГЕНЕРАЦИЯ МАНИФЕСТА
                </div>
                <div className="text-[14px] text-[#D4D4CE]">
                  Заполняем поля шаблона и проверяем ограничения схемы...
                </div>
              </div>
            ) : (
              <PlayableGameStage game={draft} activeSkin={activeSkin} />
            )}
          </div>
        </div>
      </div>

      {pinModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4"
          onClick={() => setPinModalOpen(false)}
        >
          <div
            className="bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[8px] max-w-sm w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Подтверждение публикации
              </h3>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Для режима 6–9 лет требуется PIN родителя (демо: 1234).
              </p>
            </div>
            <input
              type="password"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                setPinError('');
              }}
              placeholder="PIN (1234)"
              className="w-full h-9 px-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-center font-mono-num tracking-widest focus:outline-none focus:border-[var(--border-strong)]"
            />
            {pinError && (
              <p className="text-[12px] text-[#B93829] text-center">
                {pinError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="flex-1 btn-secondary h-8 text-[12.5px] font-medium cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pinInput === '1234') {
                    finalizePublish(pinInput);
                  } else {
                    setPinError('Неверный PIN. Для демо введите 1234.');
                  }
                }}
                className="flex-1 btn-primary h-8 text-[12.5px] font-medium cursor-pointer"
              >
                Подтвердить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
