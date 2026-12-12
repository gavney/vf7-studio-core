import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Mic,
  MicOff,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CatalogGame, GameTemplate, HeroSkin } from '../types/game';
import { apiClient } from '../api/client';
import { validateManifest } from '../utils/validateManifest';
import { getGameCoverUrl } from '../utils/coverArt';
import { GameCoverArt } from './GameCoverArt';
import { soundFx } from '../utils/soundFx';
import { ARCADE_CUSTOM_CONFIG, RACING_CUSTOM_CONFIG } from '../data/customScripts';

export type GigaChatCallMode = 'create' | 'pick';

interface GigaChatCallModalProps {
  open: boolean;
  initialMode: GigaChatCallMode;
  games: CatalogGame[];
  currentNick: string;
  activeSkin: HeroSkin;
  onClose: () => void;
  onPickGame: (game: CatalogGame) => void;
  onPublishCreatedGame: (game: CatalogGame, openInStudio?: boolean) => void;
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const QUICK_IDEAS_CREATE = [
  'Напиши гонки по ночному городу с дрифтом и нитро (JS)',
  'Аркада про БПЛА и кибер-боссов',
  'Ферма с урожаем и мемами как Hay Day',
  'Своя игра: космический шутер со спрайтами и мемом 67 (JS)',
];

const QUICK_IDEAS_PICK = [
  'Посоветуй ферму как Hay Day с сохранением',
  'Хочу гонки и сборку машин',
  'Найди игры про врачей или дантиста',
  'Где больше всего мемов и переписок?',
];

function matchGamesFromCatalog(query: string, games: CatalogGame[]): CatalogGame[] {
  const q = query.toLowerCase();
  const scored = games.map((g) => {
    let score = 0;
    const hay = `${g.title} ${g.shortHook} ${g.template} ${g.theme} ${g.categories.join(' ')}`.toLowerCase();

    if (/ферм|hay|урожа|огур|гряд|амбар/.test(q) && g.id === 'builder-mini-farm') score += 50;
    if (/гон|машин|болид|тачк|авто|гараж|трек/.test(q) && g.id === 'dressup-garage') score += 50;
    if (/врач|доктор|больн|леч|клиник/.test(q) && g.id === 'clinic-doctor-1') score += 45;
    if (/зуб|дантист|стомат/.test(q) && g.id === 'clinic-dentist-zoo') score += 50;
    if (/бпла|дрон|бункер|робот/.test(q) && g.id === 'drone-bunker-lab') score += 48;
    if (/чат|перепис|смс|бывш|подруг|сюжет/.test(q) && g.id === 'chatsim-messenger') score += 48;
    if (/мем|могну|67|воронин|альтуш|скуф|смеш/.test(q)) {
      if (['chatsim-messenger', 'clinic-doctor-1', 'builder-mini-farm', 'clicker-bakery', 'dressup-garage'].includes(g.id)) {
        score += 30;
      }
    }
    if (/пекар|булоч|кликер|тап/.test(q) && (g.template === 'clicker' || g.id === 'clicker-bakery')) score += 42;
    if (/три в ряд|3 в ряд|кристал|слиян/.test(q) && g.template === 'merge') score += 45;
    if (/монорельс|сабвей|бег|раннер/.test(q) && g.template === 'runner') score += 45;
    if (/косм|звёзд|нло|перехват/.test(q) && (g.theme === 'space' || g.id === 'star-interceptor')) score += 38;
    if (/рыцар|замок|огон|храм|приключ|драк|босс/.test(q) && g.template === 'arcade') score += 32;

    for (const token of q.split(/\s+/)) {
      if (token.length >= 3 && hay.includes(token)) score += 10;
    }
    return { game: g, score: score + (g.rating ?? 80) * 0.05 };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((x) => x.game);
}

function detectTemplateFromAnswers(idea: string, pace: string): GameTemplate {
  const s = `${idea} ${pace}`.toLowerCase();
  if (/кастом|скрипт|js|с нуля|гон|машин|болид|дрифт|трек|ралли|футбол|змейк|арканоид|тамагоч|башн/.test(s)) return 'custom';
  if (/тюнинг|одевал|образ|стиль/.test(s)) return 'dressup';
  if (/ферм|hay|строй|гряд|город/.test(s)) return 'builder';
  if (/врач|клиник|зуб|дантист/.test(s)) return 'clinic';
  if (/кликер|тап|пекар|кофей|бул/.test(s)) return 'clicker';
  if (/бег|раннер|монорельс|поезд/.test(s)) return 'runner';
  if (/3 в ряд|три в ряд|кристал|слиян/.test(s)) return 'merge';
  if (/квест|загад|шифр|истор|перепис/.test(s)) return 'quest';
  if (/шутер|босс|дрон|бпла|драк|аркад|динамич|экшен/.test(s)) return 'arcade';
  return 'construct';
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

const STORAGE_GIGACHAT_HISTORY = 'sber_gigachat_history_v1';

const BUILD_STAGES = [
  'Анализ идеи, жанра и проверка безопасности',
  'Запрос к ГигаЧату: генерация JSON-плейса и подбор ассетов',
  'Сборка уровней, объектов, физики и управления',
  'Публикация игры в каталог Сбер Игр',
];

function nowTimeStr(): string {
  try {
    return new Date().toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function loadStoredHistory(mode: GigaChatCallMode): ChatEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_GIGACHAT_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<Record<GigaChatCallMode, ChatEntry[]>>;
    return Array.isArray(parsed[mode]) ? parsed[mode]! : [];
  } catch {
    return [];
  }
}

function saveStoredHistory(mode: GigaChatCallMode, items: ChatEntry[]) {
  try {
    const raw = window.localStorage.getItem(STORAGE_GIGACHAT_HISTORY);
    const parsed = raw
      ? (JSON.parse(raw) as Partial<Record<GigaChatCallMode, ChatEntry[]>>)
      : {};
    parsed[mode] = items.slice(-40);
    window.localStorage.setItem(STORAGE_GIGACHAT_HISTORY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

export const GigaChatCallModal: React.FC<GigaChatCallModalProps> = ({
  open,
  initialMode,
  games,
  currentNick,
  activeSkin,
  onClose,
  onPickGame,
  onPublishCreatedGame,
}) => {
  const [mode, setMode] = useState<GigaChatCallMode>(initialMode);
  const [step, setStep] = useState<'ask_idea' | 'clarify_1' | 'clarify_2' | 'building' | 'done'>('ask_idea');
  const [ideaText, setIdeaText] = useState('');
  const [paceAnswer, setPaceAnswer] = useState('');
  const [detailsAnswer, setDetailsAnswer] = useState('');
  const [inputVal, setInputVal] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceReplyOn, setVoiceReplyOn] = useState(true);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [orbPulse, setOrbPulse] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('speaking');
  const [assistantSpeech, setAssistantSpeech] = useState('');
  const [dynamicChips, setDynamicChips] = useState<string[] | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([]);
  const [sessionMessages, setSessionMessages] = useState<
    Array<{ role: 'user' | 'assistant'; content: string }>
  >([]);
  const [pickedGames, setPickedGames] = useState<CatalogGame[]>([]);
  const [createdGame, setCreatedGame] = useState<CatalogGame | null>(null);
  const [buildPercent, setBuildPercent] = useState(0);
  const [buildStageIndex, setBuildStageIndex] = useState(0);
  const [buildSourceLabel, setBuildSourceLabel] = useState<string>('');
  const [assistantBusy, setAssistantBusy] = useState(false);
  const recognitionRef = useRef<SpeechRecLike | null>(null);
  const historyEndRef = useRef<HTMLDivElement | null>(null);

  const speakBrowserVoice = (text: string) => {
    if (!voiceReplyOn || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ru-RU';
      utter.rate = 1.05;
      utter.pitch = 1.02;
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const ruVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ru'));
      if (ruVoice) utter.voice = ruVoice;
      utter.onstart = () => setOrbPulse('speaking');
      utter.onend = () => setOrbPulse('idle');
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech synthesis restrictions
    }
  };

  const appendHistory = (entries: Array<{ role: 'user' | 'assistant'; content: string }>) => {
    setChatHistory((prev) => {
      const next = [
        ...prev,
        ...entries.map((e, i) => ({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          role: e.role,
          content: e.content,
          timestamp: nowTimeStr(),
        })),
      ];
      saveStoredHistory(mode, next);
      return next;
    });
  };

  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, step, buildStageIndex]);

  const initSession = async (targetMode: GigaChatCallMode) => {
    setMode(targetMode);
    setStep('ask_idea');
    setIdeaText('');
    setPaceAnswer('');
    setDetailsAnswer('');
    setInputVal('');
    setPlusMenuOpen(false);
    setDynamicChips(null);
    setSessionMessages([]);
    setPickedGames([]);
    setCreatedGame(null);
    setBuildPercent(0);
    setBuildStageIndex(0);
    setBuildSourceLabel('');
    setOrbPulse('speaking');

    const welcome =
      targetMode === 'create'
        ? 'Привет! Я ГигаЧат. Расскажи голосом или текстом, какую игру придумаем — уточню 1–2 детали и сразу запущу сборку!'
        : 'Привет! Скажи, во что хочется поиграть: мемы, ферма как Hay Day, гонки, клиника или экшен с БПЛА — сразу подберу из каталога!';

    const localSaved = loadStoredHistory(targetMode);
    if (localSaved.length > 0) {
      setChatHistory(localSaved);
      const lastAssistant = [...localSaved].reverse().find((m) => m.role === 'assistant');
      setAssistantSpeech(lastAssistant?.content || welcome);
    } else {
      const initialEntry: ChatEntry = {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        content: welcome,
        timestamp: nowTimeStr(),
      };
      setChatHistory([initialEntry]);
      saveStoredHistory(targetMode, [initialEntry]);
      setAssistantSpeech(welcome);
      speakBrowserVoice(welcome);
    }

    if (localSaved.length === 0) {
      const remoteHist = await apiClient.fetchAssistantHistory(targetMode, currentNick);
      if (remoteHist && remoteHist.length > 0) {
        const mapped: ChatEntry[] = remoteHist.map((h) => ({
          id: `srv-${h.id}`,
          role: h.role,
          content: h.content,
          timestamp: h.created_at ? h.created_at.slice(11, 16) : '',
        }));
        setChatHistory(mapped);
        saveStoredHistory(targetMode, mapped);
        const lastAsst = [...mapped].reverse().find((m) => m.role === 'assistant');
        if (lastAsst) setAssistantSpeech(lastAsst.content);
      }
    }
  };

  useEffect(() => {
    if (!open) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      return;
    }
    void initSession(initialMode);
  }, [open, initialMode]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleResetChat = async () => {
    soundFx.click();
    saveStoredHistory(mode, []);
    await apiClient.clearAssistantHistory(mode, currentNick);
    setStep('ask_idea');
    setIdeaText('');
    setPaceAnswer('');
    setDetailsAnswer('');
    setDynamicChips(null);
    setSessionMessages([]);
    setPickedGames([]);
    setCreatedGame(null);
    setBuildPercent(0);
    setBuildStageIndex(0);
    const freshMsg =
      mode === 'create'
        ? 'Начинаем новый чат! Назови идею игры, и я быстро соберу проект.'
        : 'История очищена! Напиши, какую игру подобрать из каталога.';
    const entry: ChatEntry = {
      id: `fresh-${Date.now()}`,
      role: 'assistant',
      content: freshMsg,
      timestamp: nowTimeStr(),
    };
    setChatHistory([entry]);
    saveStoredHistory(mode, [entry]);
    setAssistantSpeech(freshMsg);
    speakBrowserVoice(freshMsg);
  };

  const switchMode = (nextMode: GigaChatCallMode) => {
    soundFx.click();
    void initSession(nextMode);
  };

  const toggleMic = () => {
    soundFx.click();
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      setOrbPulse('idle');
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecLike; webkitSpeechRecognition?: new () => SpeechRecLike })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecLike }).webkitSpeechRecognition;

    if (!SpeechCtor) {
      setListening(true);
      setOrbPulse('listening');
      setAssistantSpeech('Микрофон активен (демо-режим без WebSpeech API) — выбери подсказку кнопкой `+` или введи сообщение ниже.');
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = 'ru-RU';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          handleSubmitPrompt(transcript);
        }
      };
      rec.onerror = () => {
        setListening(false);
        setOrbPulse('idle');
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
      setOrbPulse('listening');
    } catch {
      setListening(true);
      setOrbPulse('listening');
    }
  };

  const launchDevelopment = async (
    fullIdea: string,
    pace: string,
    details: string,
    templateHint?: GameTemplate
  ) => {
    setStep('building');
    setOrbPulse('thinking');
    setBuildStageIndex(0);
    setBuildPercent(18);
    setBuildSourceLabel('Анализ требований…');
    const cleanIdea = fullIdea.trim() || 'Космический шутер про БПЛА';
    const startingMsg = `Стартую разработку «${cleanIdea}»! Собираю уровни и ассеты…`;
    setAssistantSpeech(startingMsg);
    speakBrowserVoice(startingMsg);

    await new Promise((r) => window.setTimeout(r, 260));
    setBuildStageIndex(1);
    setBuildPercent(45);
    setBuildSourceLabel('Запрос JSON-плейса в ГигаЧат API…');

    const detectedTemplate = templateHint ?? detectTemplateFromAnswers(cleanIdea, pace);
    const combinedPrompt = `${cleanIdea}${pace ? `. Темп: ${pace}` : ''}${details ? `. Детали: ${details}` : ''}`;
    const lower = combinedPrompt.toLowerCase();
    const detectedTheme: CatalogGame['theme'] =
      /косм|звёзд|нло/.test(lower)
        ? 'space'
        : /зим|лед|снег/.test(lower)
          ? 'winter'
          : /замок|рыцар|пекар/.test(lower)
            ? 'castle'
            : /лес|ферм|оранж/.test(lower)
              ? 'forest'
              : 'robots';

    const remote = await apiClient.generateGame(detectedTemplate, combinedPrompt, currentNick);
    let finalManifest = remote?.status === 'ok' && remote.manifest ? remote.manifest : null;
    if (finalManifest && !validateManifest(finalManifest).valid) {
      finalManifest = null;
    }

    setBuildStageIndex(2);
    setBuildPercent(76);
    setBuildSourceLabel(
      finalManifest ? 'ГигаЧат вернул JSON · проверка уровней…' : 'Локальный движок · сборка сцены…'
    );
    await new Promise((r) => window.setTimeout(r, 280));

    const titleBase = cleanIdea.slice(0, 34) + (cleanIdea.length > 34 ? '…' : '');
    const manifestToSave: CatalogGame['manifest'] = finalManifest ?? {
      schema: 1,
      template: detectedTemplate,
      title: titleBase || 'Игра от ГигаЧата',
      theme: detectedTheme,
      hero: { skin: activeSkin.id, name: activeSkin.name },
      custom:
        detectedTemplate === 'custom'
          ? /гон|машин|дрифт|трек|болид|ралли/.test(lower)
            ? RACING_CUSTOM_CONFIG
            : ARCADE_CUSTOM_CONFIG
          : undefined,
      clicker:
        detectedTemplate === 'clicker'
          ? {
              resourceName: 'Очки',
              resourceCode: 'PTS',
              targetScore: 150,
              basePerClick: 3,
              upgrades: [
                { id: 'g1', name: 'Бустер ГигаЧата', cost: 15, perClick: 3, perSec: 0 },
                { id: 'g2', name: 'Авто-ферма', cost: 35, perClick: 0, perSec: 5 },
              ],
            }
          : undefined,
      builder:
        detectedTemplate === 'builder'
          ? {
              startResources: 40,
              resourceLabel: 'Урожай',
              buildings: [
                { id: 'bed', name: 'Грядка', code: 'GRD', cost: 15, income: 6 },
                { id: 'gh', name: 'Теплица', code: 'TEP', cost: 28, income: 12 },
                { id: 'barn', name: 'Большой амбар', code: 'BRN', cost: 90, income: 0, isGoal: true },
              ],
            }
          : undefined,
      dressup:
        detectedTemplate === 'dressup'
          ? {
              characterName: 'Болид ГигаЧат GT',
              goalHint: 'Собери машину и выиграй заезд',
              slots: [
                {
                  slot: 'body',
                  label: 'Кузов',
                  options: [
                    { id: 'b1', name: 'Аэро-1', tone: '#21A038' },
                    { id: 'b2', name: 'Спринт', tone: '#2563EB' },
                    { id: 'b3', name: 'Ракета', tone: '#D97706' },
                  ],
                },
                {
                  slot: 'wheels',
                  label: 'Шины',
                  options: [
                    { id: 'w1', name: 'Трек', tone: '#262623' },
                    { id: 'w2', name: 'Зима', tone: '#38BDF8' },
                  ],
                },
                {
                  slot: 'battery',
                  label: 'Двигатель',
                  options: [
                    { id: 'bt1', name: 'Эко-100', tone: '#16A34A' },
                    { id: 'bt2', name: 'Турбо', tone: '#F59E0B' },
                  ],
                },
              ],
            }
          : undefined,
      runner:
        detectedTemplate === 'runner'
          ? { lanes: 3, targetDistance: 120, collectibleName: 'Энергия', obstacleName: 'Препятствие', speed: 1 }
          : undefined,
      quest:
        detectedTemplate === 'quest'
          ? {
              start: 'start',
              nodes: {
                start: {
                  scene: 'Стартовый узел',
                  speaker: 'ГигаЧат ИИ',
                  dialog: `${cleanIdea}. Выбери правильный путь к победе!`,
                  choices: [
                    { text: 'Проверить главный шлюз (+бонус)', to: 'win', givesItem: 'Ключ' },
                    { text: 'Обойти через центр управления', to: 'mid' },
                  ],
                },
                mid: {
                  scene: 'Центр управления',
                  speaker: 'Навигатор',
                  dialog: 'Путь открыт — финишная кнопка прямо перед тобой!',
                  choices: [{ text: 'Активировать запуск!', to: 'win' }],
                },
                win: {
                  scene: 'Финал миссии',
                  speaker: 'ГигаЧат',
                  dialog: 'Отличная работа! Сценарий пройден.',
                  ending: 'win',
                },
              },
            }
          : undefined,
      obby:
        detectedTemplate === 'obby'
          ? {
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
              hazards: [[7, 3]],
              goal: [16, 1],
            }
          : undefined,
      rules: [{ when: 'reach:goal', then: 'win' }],
      limits: { maxNodes: 16, maxPlaySeconds: 120 },
    };

    const publishedOnServer = await apiClient.publishGame(manifestToSave, '1234', currentNick);
    const newGame: CatalogGame = {
      id: publishedOnServer?.id || `giga-${Date.now()}`,
      title: manifestToSave.title,
      authorNick: currentNick,
      version: publishedOnServer?.version || 'v1.0',
      updatedAt: 'сейчас',
      status: 'Опубликовано',
      template: manifestToSave.template,
      categories: ['all', 'new', manifestToSave.template],
      theme: manifestToSave.theme,
      rating: 94,
      badge: 'Новое',
      plays: 1,
      likes: 1,
      durationSec: 120,
      coverTone: '#1D3326',
      coverInk: '#D8F3DC',
      coverMotif: 'ridge',
      shortHook: `Создано ГигаЧатом: ${cleanIdea}`,
      manifest: manifestToSave,
    };

    setBuildStageIndex(3);
    setBuildPercent(100);
    setBuildSourceLabel(finalManifest ? 'GigaChat JSON AI' : 'Локальный движок');
    await new Promise((r) => window.setTimeout(r, 260));

    soundFx.win();
    setCreatedGame(newGame);
    setStep('done');
    setSessionMessages([]);
    setOrbPulse('speaking');
    const doneMsg = `Готово (100%)! Игра «${newGame.title}» собрана и опубликована в каталоге.`;
    setAssistantSpeech(doneMsg);
    appendHistory([{ role: 'assistant', content: doneMsg }]);
    speakBrowserVoice(doneMsg);
    onPublishCreatedGame(newGame, false);
  };

  const handleSubmitPrompt = async (rawText?: string) => {
    const text = (rawText ?? inputVal).trim();
    if (!text || assistantBusy || step === 'building') return;
    soundFx.click();
    setInputVal('');
    setPlusMenuOpen(false);
    setListening(false);
    setOrbPulse('thinking');
    setAssistantBusy(true);

    const apiMessages = [
      ...sessionMessages.slice(-6),
      { role: 'user' as const, content: text },
    ];
    setSessionMessages(apiMessages);
    appendHistory([{ role: 'user', content: text }]);

    const currentIdea = step === 'ask_idea' ? text : ideaText || text;
    if (step === 'ask_idea') setIdeaText(text);
    else if (step === 'clarify_1') setPaceAnswer(text);
    else if (step === 'clarify_2') setDetailsAnswer(text);

    // Если пользователь прямо просит сразу запускать или отвечает на 2-й уточняющий вопрос — стартуем сборку!
    const forceBuildNow =
      mode === 'create' &&
      (step === 'clarify_2' ||
        (step !== 'ask_idea' &&
          /(старту|запуска|создавай|поехали|генерир|достаточно|хватит|давай делай|собирай)/i.test(text)));

    if (forceBuildNow) {
      setAssistantBusy(false);
      await launchDevelopment(
        currentIdea,
        paceAnswer || text,
        step === 'clarify_2' ? text : detailsAnswer
      );
      return;
    }

    const catalogSummary = games.slice(0, 20).map((g) => ({
      id: g.id,
      title: g.title,
      template: g.template,
      shortHook: g.shortHook,
    }));

    const remoteReply = await apiClient.callAssistant(
      mode,
      apiMessages,
      catalogSummary,
      currentNick
    );
    setAssistantBusy(false);

    if (remoteReply) {
      setSessionMessages((prev) => [
        ...prev,
        { role: 'assistant', content: remoteReply.reply },
      ]);
      appendHistory([{ role: 'assistant', content: remoteReply.reply }]);
      setDynamicChips(
        remoteReply.quick_replies && remoteReply.quick_replies.length > 0
          ? remoteReply.quick_replies
          : null
      );

      if (mode === 'pick') {
        const recGames = (remoteReply.recommended_ids ?? [])
          .map((id) => games.find((g) => g.id === id))
          .filter((g): g is CatalogGame => Boolean(g));
        const matches =
          recGames.length > 0 ? recGames : matchGamesFromCatalog(text, games);
        setPickedGames(matches);
        setStep('clarify_1');
        setOrbPulse('speaking');
        setAssistantSpeech(remoteReply.reply);
        speakBrowserVoice(remoteReply.reply);
        return;
      }

      if (remoteReply.ready_to_build || step === 'clarify_2') {
        setAssistantSpeech(remoteReply.reply);
        speakBrowserVoice(remoteReply.reply);
        await launchDevelopment(
          currentIdea,
          paceAnswer,
          step === 'clarify_2' ? text : detailsAnswer,
          remoteReply.template_hint
        );
        return;
      }

      setStep(step === 'ask_idea' ? 'clarify_1' : 'clarify_2');
      setOrbPulse('speaking');
      setAssistantSpeech(remoteReply.reply);
      speakBrowserVoice(remoteReply.reply);
      return;
    }

    // Локальный запасной сценарий звонка (если API не запущен)
    if (mode === 'pick') {
      const combined = step === 'ask_idea' ? text : `${ideaText} ${text}`;
      setIdeaText(combined);
      const matches = matchGamesFromCatalog(combined, games);
      setPickedGames(matches);
      setStep('clarify_1');
      setOrbPulse('speaking');
      const replyText =
        step === 'ask_idea'
          ? `По запросу «${text}» подобрал ${matches.length} игры из каталога! Жми «Играть» или уточни настроение.`
          : 'Уточнил подборку под тебя — вот лучшие варианты из Сбер Игр:';
      setAssistantSpeech(replyText);
      appendHistory([{ role: 'assistant', content: replyText }]);
      speakBrowserVoice(replyText);
      return;
    }

    if (step === 'ask_idea' || step === 'done') {
      setIdeaText(text);
      setStep('clarify_1');
      setOrbPulse('speaking');
      const q1 = `Классная идея: «${text}»! Уточню перед стартом: какой темп делаем — динамичный экшен с боссами, гонку на время или уютную ферму?`;
      setAssistantSpeech(q1);
      appendHistory([{ role: 'assistant', content: q1 }]);
      speakBrowserVoice(q1);
      return;
    }

    if (step === 'clarify_1') {
      setPaceAnswer(text);
      setStep('clarify_2');
      setOrbPulse('speaking');
      const q2 =
        'Принял! И последний вопрос: добавить внутрь популярные мемы (Лёня, 67, Могну, Чиназес) и кнопки управления для телефона?';
      setAssistantSpeech(q2);
      appendHistory([{ role: 'assistant', content: q2 }]);
      speakBrowserVoice(q2);
      return;
    }

    await launchDevelopment(currentIdea, paceAnswer, text);
  };

  const quickChips = useMemo(() => {
    if (dynamicChips && dynamicChips.length > 0) return dynamicChips;
    if (mode === 'pick') {
      return step === 'ask_idea'
        ? QUICK_IDEAS_PICK
        : ['Хочу побольше мемов', 'Больше экшена и стрельбы', 'Спокойная игра с сохранением'];
    }
    if (step === 'ask_idea') return QUICK_IDEAS_CREATE;
    if (step === 'clarify_1') {
      return ['Динамичный экшен с боссами', 'Спокойная ферма или кликер', 'Гонки и тюнинг машин'];
    }
    if (step === 'clarify_2') {
      return ['Да, с мемами и управлением под телефон!', 'Без мемов, классический стиль', 'Максимум уровней и прокачки'];
    }
    return [];
  }, [dynamicChips, mode, step]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Голосовой ассистент ГигаЧат"
      className="fixed inset-0 z-50 bg-[#050507] text-white flex flex-col justify-between p-4 sm:p-6 select-none overflow-y-auto"
    >
      {/* Верхняя строка переключения режима звонка */}
      <div className="w-full max-w-[920px] mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center p-1 rounded-full bg-[#16161A] border border-white/10">
          <button
            type="button"
            onClick={() => switchMode('create')}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
              mode === 'create' ? 'bg-[#21A038] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Создать игру (звонок)
          </button>
          <button
            type="button"
            onClick={() => switchMode('pick')}
            className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
              mode === 'pick' ? 'bg-[#2563EB] text-white' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Подобрать из существующих
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleResetChat()}
            title="Начать новый чат и очистить историю"
            className="h-8 px-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[12px] text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Новый чат</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !voiceReplyOn;
              setVoiceReplyOn(next);
              if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                try {
                  window.speechSynthesis.cancel();
                } catch {
                  // ignore
                }
              }
            }}
            title={voiceReplyOn ? 'Выключить озвучку ГигаЧата' : 'Включить озвучку ГигаЧата'}
            className="h-8 px-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-[12px] text-[#E2E8F0] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {voiceReplyOn ? (
              <Volume2 className="w-3.5 h-3.5 text-[#4ADE80]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[#94A3B8]" />
            )}
            <span>{voiceReplyOn ? 'Озвучка вкл' : 'Без звука'}</span>
          </button>

          <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11.5px] font-mono-num text-[#94A3B8]">
            {step === 'building'
              ? `Сборка · ${buildPercent}%`
              : step === 'done'
                ? 'Готово · 100%'
                : listening
                  ? 'Слушаю микрофон...'
                  : assistantBusy
                    ? 'ГигаЧат думает...'
                    : mode === 'create'
                      ? `Создание · Шаг ${step === 'ask_idea' ? 1 : step === 'clarify_1' ? 2 : 3}/3`
                      : `Подбор · ${chatHistory.length} сообщ.`}
          </span>
        </div>
      </div>

      {/* Центральная сфера в стиле ChatGPT Voice Call */}
      <div className="my-auto py-4 flex flex-col items-center justify-center gap-6 max-w-[820px] mx-auto w-full">
        <div className="relative flex items-center justify-center">
          {/* Внешнее дыхание при прослушивании / генерации */}
          <div
            className={`absolute rounded-full transition-all duration-700 ${
              orbPulse === 'listening'
                ? 'w-56 h-56 bg-[#3B82F6]/20 animate-ping'
                : orbPulse === 'thinking'
                  ? 'w-56 h-56 bg-[#21A038]/25 animate-pulse'
                  : 'w-48 h-48 bg-[#3B82F6]/12 animate-pulse'
            }`}
          />
          {/* Сфера в стиле приложенного скрина (синее небо + мягкие облака внутри) */}
          <div
            className={`relative w-40 h-40 sm:w-44 sm:h-44 rounded-full overflow-hidden shadow-[0_0_60px_rgba(59,130,246,0.35)] transition-transform duration-500 ${
              orbPulse === 'listening' ? 'scale-105' : orbPulse === 'thinking' ? 'scale-95 rotate-12' : 'scale-100'
            }`}
            style={{
              background:
                step === 'building' || step === 'done'
                  ? 'radial-gradient(circle at 38% 32%, #93C5FD 0%, #2563EB 45%, #21A038 100%)'
                  : 'radial-gradient(circle at 35% 28%, #60A5FA 0%, #2563EB 52%, #1D4ED8 100%)',
            }}
          >
            {/* Светящееся облако снизу сферы (как на референсе ChatGPT Call) */}
            <div
              className="absolute -bottom-6 -left-4 w-44 h-28 rounded-full blur-md opacity-90"
              style={{
                background: 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(191,219,254,0.45) 55%, transparent 80%)',
              }}
            />
            <div
              className="absolute -bottom-8 right-0 w-36 h-24 rounded-full blur-lg opacity-85"
              style={{
                background: 'radial-gradient(circle, rgba(255,255,255,0.85) 0%, rgba(147,197,253,0.35) 60%, transparent 85%)',
              }}
            />
          </div>
        </div>

        {/* Реплика ГигаЧата */}
        <div className="text-center space-y-2 max-w-[660px]">
          <p className="text-[15px] sm:text-[17px] font-medium text-[#F1F5F9] leading-relaxed">
            {assistantSpeech}
          </p>
          {ideaText && step !== 'ask_idea' && mode === 'create' && (
            <div className="text-[12px] text-[#94A3B8] font-mono-num">
              Запрос: «{ideaText}»
              {paceAnswer ? ` · ${paceAnswer}` : ''}
              {detailsAnswer ? ` · ${detailsAnswer}` : ''}
            </div>
          )}
        </div>

        {/* История чата с ГигаЧатом (сохраняется между сессиями) */}
        {chatHistory.length > 0 && (
          <div className="w-full max-w-[680px] rounded-[14px] bg-[#101116]/90 border border-white/10 p-3 max-h-40 overflow-y-auto space-y-2 text-left">
            <div className="flex items-center justify-between text-[10.5px] font-mono-num uppercase tracking-wider text-[#64748B]">
              <span>История диалога ({chatHistory.length})</span>
              <span>{mode === 'create' ? 'Создание плейса' : 'Подбор игр'}</span>
            </div>
            {chatHistory.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col ${
                  item.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] px-3 py-1.5 rounded-[11px] text-[12.5px] leading-snug ${
                    item.role === 'user'
                      ? 'bg-[#21A038]/25 border border-[#21A038]/40 text-[#ECFDF5]'
                      : 'bg-white/6 border border-white/10 text-[#E2E8F0]'
                  }`}
                >
                  <span className="font-mono-num text-[10px] opacity-60 mr-1.5">
                    {item.role === 'user' ? 'Вы' : 'ГигаЧат'}
                    {item.timestamp ? ` ${item.timestamp}` : ''}:
                  </span>
                  <span>{item.content}</span>
                </div>
              </div>
            ))}
            <div ref={historyEndRef} />
          </div>
        )}

        {/* Живой прогресс реальной разработки игры */}
        {step === 'building' && (
          <div className="w-full max-w-[540px] rounded-[16px] bg-[#101814] border border-[#21A038]/60 p-4 space-y-3">
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="font-semibold text-white flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-[#4ADE80] animate-spin" />
                {buildSourceLabel || 'Разработка проекта…'}
              </span>
              <span className="font-mono-num font-bold text-[#4ADE80]">
                {buildPercent}%
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${buildPercent}%`,
                  background: 'linear-gradient(90deg, #21A038 0%, #34D399 100%)',
                }}
              />
            </div>
            <div className="space-y-1.5 pt-1">
              {BUILD_STAGES.map((label, idx) => {
                const done = idx < buildStageIndex;
                const active = idx === buildStageIndex;
                return (
                  <div
                    key={label}
                    className={`flex items-center gap-2 text-[12px] ${
                      done
                        ? 'text-[#4ADE80]'
                        : active
                          ? 'text-white font-semibold'
                          : 'text-[#64748B]'
                    }`}
                  >
                    {done ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : active ? (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[#4ADE80]" />
                    ) : (
                      <span className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0 inline-block" />
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Быстрые варианты ответа + кнопка мгновенного старта сборки */}
        {step !== 'building' && step !== 'done' && (
          <div className="flex flex-wrap items-center justify-center gap-2 max-w-[700px]">
            {quickChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void handleSubmitPrompt(chip)}
                className="px-3.5 py-1.5 rounded-full bg-[#18181B] hover:bg-[#27272A] border border-white/15 hover:border-[#3B82F6] text-[12.5px] text-[#E2E8F0] transition-colors cursor-pointer"
              >
                {chip}
              </button>
            ))}
            {mode === 'create' && (ideaText || inputVal.trim()) && (
              <button
                type="button"
                onClick={() =>
                  void launchDevelopment(
                    ideaText || inputVal.trim(),
                    paceAnswer,
                    detailsAnswer
                  )
                }
                className="px-4 py-1.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer shadow"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>Стартовать разработку сейчас</span>
              </button>
            )}
          </div>
        )}

        {/* Подобранные игры из каталога (режим "Подобрать") */}
        {mode === 'pick' && pickedGames.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-[780px]">
            {pickedGames.map((g) => {
              const cover = getGameCoverUrl(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onPickGame(g);
                  }}
                  className="rounded-[14px] bg-[#141417] hover:bg-[#1D1D22] border border-white/12 hover:border-[#21A038] p-2.5 text-left flex flex-col gap-2 cursor-pointer transition-all group"
                >
                  <div className="relative h-28 rounded-[10px] overflow-hidden bg-[#0E0E11]">
                    {cover ? (
                      <img src={cover} alt={g.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    ) : (
                      <GameCoverArt motif={g.coverMotif} tone={g.coverTone} ink={g.coverInk} title={g.title} />
                    )}
                    <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-[#21A038] text-white text-[10.5px] font-bold flex items-center gap-1">
                      <Play className="w-3 h-3 fill-current" /> Играть
                    </span>
                  </div>
                  <div className="text-[13px] font-bold text-white truncate">{g.title}</div>
                  <div className="text-[11px] text-[#94A3B8] line-clamp-2 leading-snug">{g.shortHook}</div>
                </button>
              );
            })}
          </div>
        )}

        {/* Готовая созданная игра (режим "Создать") */}
        {step === 'done' && createdGame && (
          <div className="w-full max-w-[460px] rounded-[16px] bg-[#131A15] border border-[#21A038] p-4 text-center space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#21A038]/20 text-[#4ADE80] text-[12px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Игра создана и добавлена в каталог!</span>
            </div>
            <div className="text-[16px] font-bold text-white">{createdGame.title}</div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPickGame(createdGame);
                }}
                className="px-4 py-2 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" /> Запустить игру
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPublishCreatedGame(createdGame, true);
                }}
                className="px-4 py-2 rounded-full bg-[#1F2421] border border-white/15 text-[#E2E8F0] text-[13px] font-medium cursor-pointer"
              >
                Открыть в Студии
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Нижняя панель звонка как на скриншоте (+ | Введите сообщение | Mic | Blue X) */}
      <div className="w-full max-w-[820px] mx-auto relative">
        {plusMenuOpen && (
          <div className="absolute bottom-16 left-2 w-72 rounded-[16px] bg-[#18181C] border border-white/15 p-2 shadow-2xl space-y-1 z-20">
            <div className="px-2.5 py-1 text-[10.5px] font-mono-num uppercase text-[#94A3B8]">
              Быстрые подсказки
            </div>
            {(mode === 'create' ? QUICK_IDEAS_CREATE : QUICK_IDEAS_PICK).map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => handleSubmitPrompt(idea)}
                className="w-full px-3 py-2 rounded-[10px] hover:bg-white/10 text-left text-[12.5px] text-[#E2E8F0] cursor-pointer"
              >
                {idea}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmitPrompt();
          }}
          className="w-full h-[54px] rounded-full bg-[#1C1C1F] border border-white/10 px-2.5 flex items-center gap-2 shadow-2xl"
        >
          <button
            type="button"
            title="Быстрые идеи"
            onClick={() => setPlusMenuOpen((v) => !v)}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-[#CBD5E1] cursor-pointer shrink-0"
          >
            <Plus className="w-5 h-5" />
          </button>

          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="Введите сообщение..."
            className="flex-1 bg-transparent text-[14.5px] text-white placeholder:text-[#9CA3AF] focus:outline-none px-1"
          />

          {inputVal.trim() && (
            <button
              type="submit"
              aria-label="Отправить"
              className="w-9 h-9 rounded-full bg-[#21A038] hover:bg-[#198B2E] flex items-center justify-center text-white cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleMic}
            title={listening ? 'Остановить голос' : 'Надиктовать голосом'}
            aria-label="Голосовой ввод"
            className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
              listening
                ? 'bg-[#EF4444] text-white animate-pulse'
                : 'bg-[#2A2A2E] hover:bg-[#3A3A40] text-[#CBD5E1]'
            }`}
          >
            {listening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Завершить звонок"
            aria-label="Закрыть звонок"
            className="w-9 h-9 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] flex items-center justify-center text-white cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
