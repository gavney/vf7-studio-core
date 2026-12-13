import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Images,
  Layers,
  Loader2,
  Mic,
  MicOff,
  Play,
  Rocket,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  SquarePen,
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
import {
  ARCADE_CUSTOM_CONFIG,
  BRAWL_CUSTOM_CONFIG,
  FOOTBALL_CUSTOM_CONFIG,
  MINECRAFT_CUSTOM_CONFIG,
  RACING_CUSTOM_CONFIG,
  TACTICAL_CUSTOM_CONFIG,
} from '../data/customScripts';
import { ASSETS_CATALOG } from '../data/assetsCatalog';

export type GigaChatCallMode = 'create' | 'pick' | 'edit';

interface GigaChatCallModalProps {
  open: boolean;
  initialMode: GigaChatCallMode;
  games: CatalogGame[];
  currentNick: string;
  activeSkin: HeroSkin;
  editingGame?: CatalogGame | null;
  onClose: () => void;
  onPickGame: (game: CatalogGame) => void;
  onPublishCreatedGame: (game: CatalogGame, openInStudio?: boolean) => void;
  onApplyEditedGame?: (game: CatalogGame) => void;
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
  if (/врач|клиник|зуб|дантист/.test(s)) return 'clinic';
  if (/одевал|тюнинг авто|сборка машины/.test(s)) return 'dressup';
  // Практически все игры — сюжетные квесты, карты, гонки, шутеры, фермы, RPG, паркур — идут через 2-этапный custom-движок SberScript
  return 'custom';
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
  editingGame = null,
  onClose,
  onPickGame,
  onPublishCreatedGame,
  onApplyEditedGame,
}) => {
  const [mode, setMode] = useState<GigaChatCallMode>(initialMode);
  const [step, setStep] = useState<'ask_idea' | 'clarify_1' | 'clarify_2' | 'building' | 'done'>('ask_idea');
  const [ideaText, setIdeaText] = useState('');
  const [paceAnswer, setPaceAnswer] = useState('');
  const [detailsAnswer, setDetailsAnswer] = useState('');
  const [inputVal, setInputVal] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceReplyOn, setVoiceReplyOn] = useState(true);
  const [orbPulse, setOrbPulse] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('speaking');
  const [assistantSpeech, setAssistantSpeech] = useState('');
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
  const [viewPane, setViewPane] = useState<'call' | 'assets'>('call');
  const [assetQuery, setAssetQuery] = useState('');
  const [assetKindFilter, setAssetKindFilter] = useState<'all' | 'texture' | 'sprite' | 'meme'>('all');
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
    setSessionMessages([]);
    setPickedGames([]);
    setCreatedGame(null);
    setBuildPercent(0);
    setBuildStageIndex(0);
    setBuildSourceLabel('');
    setOrbPulse('speaking');

    const welcome =
      targetMode === 'edit'
        ? `На связи для доработки «${editingGame?.title ?? 'игры'}»! Нажми на зелёный круг и скажи голосом или напиши, какие детали добавить — аптечки, босса, диалоги, новых врагов или скорость.`
        : targetMode === 'create'
          ? 'Привет! Я ГигаЧат. Расскажи голосом или текстом, какую игру придумаем — уточню 1–2 детали и сразу запущу сборку!'
          : 'Привет! Скажи, во что хочется поиграть: мемы, ферма как Hay Day, гонки, клиника или экшен с БПЛА — сразу подберу из каталога!';

    const localSaved = targetMode === 'edit' ? [] : loadStoredHistory(targetMode);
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
      if (targetMode !== 'edit') saveStoredHistory(targetMode, [initialEntry]);
      setAssistantSpeech(welcome);
      speakBrowserVoice(welcome);
    }

    if (localSaved.length === 0 && targetMode !== 'edit') {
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
    setSessionMessages([]);
    setPickedGames([]);
    setCreatedGame(null);
    setBuildPercent(0);
    setBuildStageIndex(0);
    const freshMsg =
      mode === 'edit'
        ? `Опишите голосом или текстом, что добавить или поменять в «${editingGame?.title ?? 'игре'}».`
        : mode === 'create'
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
    if (mode === 'edit' && editingGame) {
      setStep('building');
      setOrbPulse('thinking');
      setBuildStageIndex(0);
      setBuildPercent(25);
      setBuildSourceLabel('Анализ текущих скриптов игры…');
      const editInstruction = `${fullIdea}${details ? `. ${details}` : ''}`.trim();
      const startEditMsg = `Обновляю «${editingGame.title}»: добавляю «${editInstruction}»…`;
      setAssistantSpeech(startEditMsg);
      speakBrowserVoice(startEditMsg);

      setBuildStageIndex(1);
      setBuildPercent(55);
      setBuildSourceLabel('GigaChat-2-Pro обновляет код SberScript и карту…');
      const editRes = await apiClient.editCustomGame(editingGame.manifest, editInstruction, currentNick);
      const nextManifest =
        editRes?.status === 'ok' && editRes.manifest && validateManifest(editRes.manifest).valid
          ? editRes.manifest
          : {
              ...editingGame.manifest,
              custom: editingGame.manifest.custom
                ? {
                    ...editingGame.manifest.custom,
                    description: `${editingGame.manifest.custom.description} · + ${editInstruction.slice(0, 60)}`,
                    code: `// Добавлено пользователем: ${editInstruction}\n${editingGame.manifest.custom.code}`,
                  }
                : undefined,
            };

      setBuildStageIndex(2);
      setBuildPercent(82);
      setBuildSourceLabel('Сохранение новой версии игры…');
      const savedVer = await apiClient.editGame(editingGame.id, nextManifest, currentNick);
      const updatedGame: CatalogGame = {
        ...editingGame,
        version: savedVer?.version || editingGame.version,
        updatedAt: 'только что',
        manifest: nextManifest,
      };
      setBuildStageIndex(3);
      setBuildPercent(100);
      setBuildSourceLabel(editRes?.status === 'ok' ? 'GigaChat SberScript v6' : 'Локальное сохранение');
      soundFx.win();
      setCreatedGame(updatedGame);
      setStep('done');
      setSessionMessages([]);
      setOrbPulse('speaking');
      const doneEditMsg = `Готово (100%)! В игру «${updatedGame.title}» добавлены твои правки (${updatedGame.version}).`;
      setAssistantSpeech(doneEditMsg);
      appendHistory([{ role: 'assistant', content: doneEditMsg }]);
      speakBrowserVoice(doneEditMsg);
      onApplyEditedGame?.(updatedGame);
      return;
    }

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

    const fallbackCustomConfig =
      /гон|машин|дрифт|трек|болид|ралли|f1/.test(lower)
        ? RACING_CUSTOM_CONFIG
        : /футбол|мяч|стадион|вратар/.test(lower)
          ? FOOTBALL_CUSTOM_CONFIG
          : /майнкрафт|шахт|крафт|копа|алмаз|блок/.test(lower)
            ? MINECRAFT_CUSTOM_CONFIG
            : /бравл|brawl|кристалл|арен/.test(lower)
              ? BRAWL_CUSTOM_CONFIG
              : /косм|звёзд|звезд|нло|метеор|перехват|галакт/.test(lower)
                ? ARCADE_CUSTOM_CONFIG
                : TACTICAL_CUSTOM_CONFIG;

    const cleanTitleBase = cleanIdea
      .replace(/^(?:сделай|создай|придумай|напиши|хочу|давай)\s+/i, '')
      .trim()
      .slice(0, 36);
    const titleBase =
      cleanTitleBase.length >= 3 ? cleanTitleBase.charAt(0).toUpperCase() + cleanTitleBase.slice(1) : 'Игра от ГигаЧата';
    const manifestToSave: CatalogGame['manifest'] = finalManifest ?? {
      schema: 1,
      template: detectedTemplate,
      title: titleBase,
      theme: detectedTheme,
      hero: { skin: activeSkin.id, name: activeSkin.name },
      custom: detectedTemplate === 'custom' ? fallbackCustomConfig : undefined,
      construct:
        detectedTemplate === 'construct'
          ? {
              width: 18,
              height: 11,
              gravity: 780,
              moveSpeed: 240,
              jumpForce: 450,
              tileTexture: 'grass',
              objects: [
                { id: 'h-1', kind: 'hero', x: 2, y: 7, texture: 'grass' },
                { id: 's-1', kind: 'solid', x: 2, y: 9, texture: 'grass' },
                { id: 's-2', kind: 'solid', x: 3, y: 9, texture: 'grass' },
                { id: 's-3', kind: 'solid', x: 6, y: 7, texture: 'stone' },
                { id: 'c-1', kind: 'coin', x: 6, y: 5, texture: 'grass' },
                { id: 'g-1', kind: 'goal', x: 14, y: 7, texture: 'stone' },
              ],
              events: [],
            }
          : undefined,
      clinic:
        detectedTemplate === 'clinic'
          ? {
              clinicName: 'Добрая клиника Сбер',
              patients: [
                { name: 'Котёнок Тимоша', symptom: 'Лёгкая простуда', toolId: 'thermo', toolLabel: 'Термометр', remedy: 'Тёплый чай и отдых' },
                { name: 'Робот Бит', symptom: 'Сбился пульс', toolId: 'stetho', toolLabel: 'Стетоскоп', remedy: 'Настройка ритма' },
              ],
              tools: [
                { id: 'thermo', name: 'Термометр', code: 'T°' },
                { id: 'stetho', name: 'Стетоскоп', code: 'ST' },
              ],
            }
          : undefined,
      merge:
        detectedTemplate === 'merge'
          ? {
              targetLevel: 4,
              items: [
                { level: 1, name: 'Росток', code: 'L1', tone: '#4ADE80' },
                { level: 2, name: 'Кристалл', code: 'L2', tone: '#38BDF8' },
                { level: 3, name: 'Батарея', code: 'L3', tone: '#FACC15' },
                { level: 4, name: 'Мега-Ядро', code: 'L4', tone: '#21A038' },
              ],
            }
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

    if (mode === 'edit' && editingGame) {
      setAssistantBusy(false);
      await launchDevelopment(text, '', '', 'custom');
      return;
    }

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

  const filteredAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    return ASSETS_CATALOG.filter((item) => {
      if (assetKindFilter !== 'all' && item.kind !== assetKindFilter) return false;
      if (tokens.length === 0) return true;
      const hay = `${item.id} ${item.name} ${item.category} ${item.tags.join(' ')}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    }).slice(0, 48);
  }, [assetQuery, assetKindFilter]);

  const recentUserItems = useMemo(
    () => chatHistory.filter((c) => c.role === 'user').slice(-8).reverse(),
    [chatHistory]
  );

  if (!open) return null;

  const compactOrb = chatHistory.length > 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Голосовой ассистент ГигаЧат"
      className="fixed inset-0 z-50 bg-[#080B09] text-white flex overflow-hidden select-none"
    >
      {/* Левая боковая панель в стиле ChatGPT с цветами Сбера */}
      <aside className="hidden md:flex w-[256px] shrink-0 bg-[#0D110E] border-r border-white/10 flex-col justify-between p-3">
        <div className="space-y-4 overflow-y-auto pr-1">
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-2">
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center shadow"
                style={{
                  background: 'radial-gradient(circle at 35% 30%, #86EFAC 0%, #21A038 60%, #0D9488 100%)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5 text-white" />
              </span>
              <span className="text-[13.5px] font-bold tracking-tight">ГигаЧат Студия</span>
            </div>
          </div>

          <nav className="space-y-1 text-[13px]">
            <button
              type="button"
              onClick={() => {
                setViewPane('call');
                void handleResetChat();
              }}
              className="w-full h-9 px-2.5 rounded-[10px] hover:bg-white/8 flex items-center gap-2.5 text-[#F1F5F9] cursor-pointer text-left"
            >
              <SquarePen className="w-4 h-4 text-[#4ADE80]" />
              <span>Новый чат</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewPane('assets');
                setAssetKindFilter('all');
              }}
              className={`w-full h-9 px-2.5 rounded-[10px] flex items-center justify-between cursor-pointer text-left ${
                viewPane === 'assets' && assetKindFilter !== 'texture'
                  ? 'bg-[#21A038]/20 text-[#86EFAC]'
                  : 'hover:bg-white/8 text-[#D1D5DB]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Images className="w-4 h-4 text-[#4ADE80]" />
                <span>Библиотека ассетов</span>
              </span>
              <span className="font-mono-num text-[11px] opacity-75">
                {ASSETS_CATALOG.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewPane('assets');
                setAssetKindFilter('texture');
              }}
              className={`w-full h-9 px-2.5 rounded-[10px] flex items-center justify-between cursor-pointer text-left ${
                viewPane === 'assets' && assetKindFilter === 'texture'
                  ? 'bg-[#21A038]/20 text-[#86EFAC]'
                  : 'hover:bg-white/8 text-[#D1D5DB]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers className="w-4 h-4 text-[#34D399]" />
                <span>Текстуры для игр</span>
              </span>
              <span className="font-mono-num text-[11px] opacity-75">
                {ASSETS_CATALOG.filter((a) => a.kind === 'texture').length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewPane('call');
                switchMode('create');
              }}
              className={`w-full h-9 px-2.5 rounded-[10px] flex items-center gap-2.5 cursor-pointer text-left ${
                viewPane === 'call' && mode === 'create'
                  ? 'bg-white/10 text-white font-semibold'
                  : 'hover:bg-white/8 text-[#D1D5DB]'
              }`}
            >
              <Mic className="w-4 h-4 text-[#4ADE80]" />
              <span>Создать игру (звонок)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewPane('call');
                switchMode('pick');
              }}
              className={`w-full h-9 px-2.5 rounded-[10px] flex items-center gap-2.5 cursor-pointer text-left ${
                viewPane === 'call' && mode === 'pick'
                  ? 'bg-white/10 text-white font-semibold'
                  : 'hover:bg-white/8 text-[#D1D5DB]'
              }`}
            >
              <Search className="w-4 h-4 text-[#60A5FA]" />
              <span>Подобрать игру</span>
            </button>
          </nav>

          <div className="pt-2 border-t border-white/8 space-y-1.5">
            <div className="px-2.5 text-[11px] font-medium text-[#64748B]">
              Недавние запросы
            </div>
            {recentUserItems.length === 0 ? (
              <div className="px-2.5 text-[12px] text-[#475569]">
                История появится после первого запроса
              </div>
            ) : (
              recentUserItems.map((entry) => (
                <button
                  key={`nav-${entry.id}`}
                  type="button"
                  onClick={() => {
                    setViewPane('call');
                    setInputVal(entry.content);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-[8px] hover:bg-white/6 text-left text-[12px] text-[#CBD5E1] truncate cursor-pointer"
                  title={entry.content}
                >
                  {entry.content}
                </button>
              ))
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#21A038] text-white font-mono-num text-[11px] font-bold flex items-center justify-center shrink-0">
              {currentNick.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-white truncate">
                @{currentNick}
              </div>
              <div className="text-[10.5px] text-[#64748B]">GigaChat SDK</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-2.5 rounded-full bg-white/8 hover:bg-white/15 text-[11.5px] text-[#CBD5E1] cursor-pointer"
          >
            Выход
          </button>
        </div>
      </aside>

      {/* Основная правая зона */}
      <div className="flex-1 min-h-0 min-w-0 flex flex-col justify-between p-3 sm:p-5 overflow-y-auto">
        {/* Верхняя панель статуса и мобильные вкладки */}
        <div className="w-full max-w-[920px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-1 rounded-full bg-[#131915] border border-white/10">
            <button
              type="button"
              onClick={() => {
                setViewPane('call');
                switchMode('create');
              }}
              className={`px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                viewPane === 'call' && mode === 'create'
                  ? 'bg-[#21A038] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Создать игру (звонок)
            </button>
            <button
              type="button"
              onClick={() => {
                setViewPane('call');
                switchMode('pick');
              }}
              className={`px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                viewPane === 'call' && mode === 'pick'
                  ? 'bg-[#0D9488] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Подобрать
            </button>
            {editingGame && (
              <button
                type="button"
                onClick={() => {
                  setViewPane('call');
                  switchMode('edit');
                }}
                className={`px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                  viewPane === 'call' && mode === 'edit'
                    ? 'bg-[#21A038] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Доработка: {editingGame.title.slice(0, 22)}
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewPane((v) => (v === 'assets' ? 'call' : 'assets'))}
              className={`md:hidden px-3 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                viewPane === 'assets' ? 'bg-[#21A038] text-white' : 'text-[#94A3B8]'
              }`}
            >
              Ассеты ({ASSETS_CATALOG.length})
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
              <span className="hidden sm:inline">{voiceReplyOn ? 'Озвучка вкл' : 'Без звука'}</span>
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

            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть звонок"
              className="w-8 h-8 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-[#CBD5E1] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Центральный контент: или поиск по Библиотеке ассетов, или Звонок со Сбер-кругом */}
        {viewPane === 'assets' ? (
          <div className="flex-1 w-full max-w-[920px] mx-auto py-4 space-y-3 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-bold text-white">
                  Библиотека ассетов и текстур с метаданными ({ASSETS_CATALOG.length})
                </h3>
                <p className="text-[12px] text-[#94A3B8]">
                  ГигаЧат автоматически ищет отсюда подходящие спрайты, текстуры и мемы по описанию вашей игры.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewPane('call')}
                className="h-8 px-3.5 rounded-full bg-[#21A038] text-white text-[12px] font-semibold cursor-pointer"
              >
                Вернуться к звонку
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={assetQuery}
                  onChange={(e) => setAssetQuery(e.target.value)}
                  placeholder="Поиск по тегам: асфальт, гонки, футбол, лава, бпла, леня..."
                  className="w-full h-9 pl-9 pr-3 rounded-full bg-[#131915] border border-white/15 text-[13px] text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#21A038]"
                />
              </div>
              {(
                [
                  ['all', 'Все'],
                  ['texture', 'Текстуры (20)'],
                  ['sprite', 'Спрайты'],
                  ['meme', 'Мемы'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAssetKindFilter(k)}
                  className={`h-9 px-3 rounded-full text-[12px] font-semibold cursor-pointer border ${
                    assetKindFilter === k
                      ? 'bg-[#21A038] text-white border-[#21A038]'
                      : 'bg-[#131915] text-[#CBD5E1] border-white/12'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 max-h-[54vh] overflow-y-auto pr-1">
              {filteredAssets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const prefix = item.kind === 'texture' ? `с текстурой ${item.id}` : `с ассетом ${item.id}`;
                    setInputVal((prev) => (prev ? `${prev}, ${prefix}` : `Сделай игру ${prefix} (${item.name})`));
                    setViewPane('call');
                  }}
                  className="p-2 rounded-[12px] bg-[#121714] hover:bg-[#19231D] border border-white/10 hover:border-[#21A038] text-left flex flex-col gap-1.5 cursor-pointer transition-colors"
                >
                  <div className="h-16 rounded-[8px] bg-[#0B0F0C] overflow-hidden flex items-center justify-center">
                    <img
                      src={item.url}
                      alt={item.name}
                      className={item.kind === 'texture' ? 'w-full h-full object-cover' : 'w-12 h-12 object-contain'}
                    />
                  </div>
                  <div className="text-[11.5px] font-semibold text-white truncate">{item.name}</div>
                  <div className="font-mono-num text-[10px] text-[#4ADE80] truncate">{item.id}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 py-2 flex flex-col items-center gap-3 max-w-[980px] mx-auto w-full">
            {/* БОЛЬШОЙ интерактивный кружочек цвета Сбера — нажатие активирует микрофон! */}
            <div className={`relative shrink-0 flex flex-col items-center justify-center gap-2 transition-transform ${compactOrb ? 'scale-[0.55] origin-top -mb-24' : ''}`}>
              <div className="relative flex items-center justify-center">
                <div
                  className={`absolute rounded-full transition-all duration-700 pointer-events-none ${
                    listening
                      ? 'w-56 h-56 bg-[#21A038]/30 animate-ping'
                      : orbPulse === 'thinking'
                        ? 'w-56 h-56 bg-[#10B981]/25 animate-pulse'
                        : 'w-52 h-52 bg-[#21A038]/15 animate-pulse'
                  }`}
                />
                <button
                  type="button"
                  onClick={toggleMic}
                  aria-label="Нажмите на сферу, чтобы активировать микрофон"
                  title={listening ? 'Нажмите, чтобы остановить запись голоса' : 'Нажмите на сферу Сбера, чтобы включить микрофон'}
                  className={`relative w-40 h-40 sm:w-48 sm:h-48 rounded-full overflow-hidden flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-transform duration-300 border-2 ${
                    listening
                      ? 'scale-105 border-[#86EFAC] shadow-[0_0_70px_rgba(33,160,56,0.65)]'
                      : 'border-[#4ADE80]/40 hover:scale-[1.03] shadow-[0_0_55px_rgba(33,160,56,0.42)]'
                  }`}
                  style={{
                    background: listening
                      ? 'radial-gradient(circle at 35% 28%, #BBF7D0 0%, #21A038 45%, #0D9488 85%, #064E3B 100%)'
                      : 'radial-gradient(circle at 35% 30%, #86EFAC 0%, #21A038 48%, #0E9F6E 82%, #065F46 100%)',
                  }}
                >
                  {/* Мягкое внутреннее облако в цветах Сбера */}
                  <div
                    className="absolute -bottom-7 -left-5 w-48 h-28 rounded-full blur-md opacity-85 pointer-events-none"
                    style={{
                      background: 'radial-gradient(circle, rgba(236,253,245,0.92) 0%, rgba(110,231,183,0.45) 55%, transparent 80%)',
                    }}
                  />
                  <div
                    className="relative z-10 w-12 h-12 rounded-full bg-black/25 backdrop-blur-xs border border-white/25 flex items-center justify-center text-white"
                  >
                    {listening ? (
                      <AudioLines className="w-6 h-6 animate-pulse text-[#BBF7D0]" />
                    ) : (
                      <Mic className="w-6 h-6 text-white" />
                    )}
                  </div>
                  <span className="relative z-10 text-[11.5px] font-semibold text-white drop-shadow px-3 text-center">
                    {listening ? 'Слушаю голос…' : 'Нажми и говори'}
                  </span>
                </button>
              </div>
            </div>

            {/* Реплика ГигаЧата */}
            <div className={`${chatHistory.length > 0 ? 'hidden ' : ''}text-center space-y-1.5 max-w-[660px]`}>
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

            {/* История чата с ГигаЧатом */}
            {chatHistory.length > 0 && (
              <div className="w-full flex-1 min-h-[220px] rounded-[14px] bg-[#101411]/95 border border-white/10 p-4 overflow-y-auto space-y-3 text-left">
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
                      className={`max-w-[80%] px-4 py-2.5 rounded-[14px] text-[14.5px] leading-relaxed whitespace-pre-wrap ${
                        item.role === 'user'
                          ? 'bg-[#1E3A5F] border border-[#3B82F6]/35 text-[#F8FAFC]'
                          : 'bg-[#171F1A] border border-white/10 text-[#E2E8F0]'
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
              <div className="w-full max-w-[560px] rounded-[16px] bg-[#101814] border border-[#21A038]/60 p-4 space-y-3">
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

            {/* Кнопка мгновенного старта сборки */}
            {step !== 'building' && step !== 'done' && (
              <div className="flex flex-wrap items-center justify-center gap-2 max-w-[700px] shrink-0">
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

            {/* Подобранные игры из каталога */}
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
                      className="rounded-[14px] bg-[#121714] hover:bg-[#19221C] border border-white/12 hover:border-[#21A038] p-2.5 text-left flex flex-col gap-2 cursor-pointer transition-all group"
                    >
                      <div className="relative h-28 rounded-[10px] overflow-hidden bg-[#0A0E0C]">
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

            {/* Готовая созданная / обновлённая игра */}
            {step === 'done' && createdGame && (
              <div className="w-full max-w-[460px] rounded-[16px] bg-[#131A15] border border-[#21A038] p-4 text-center space-y-3">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#21A038]/20 text-[#4ADE80] text-[12px] font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {mode === 'edit' ? 'Изменения применены к игре!' : 'Игра создана и добавлена в каталог!'}
                  </span>
                </div>
                <div className="text-[16px] font-bold text-white">{createdGame.title}</div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (mode !== 'edit') onPickGame(createdGame);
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
        )}

        {/* Нижняя панель ввода в стиле ChatGPT (+ | Спросить ГигаЧат | Ассеты | Mic | Отправить) */}
        <div className="w-full max-w-[820px] mx-auto relative pt-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitPrompt();
            }}
            className="w-full h-[54px] rounded-full bg-[#151B17] border border-white/12 focus-within:border-[#21A038] px-2.5 flex items-center gap-2 shadow-2xl"
          >
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Спросить ГигаЧат о новой игре..."
              className="flex-1 bg-transparent text-[14.5px] text-white placeholder:text-[#9CA3AF] focus:outline-none px-1"
            />

            <button
              type="button"
              onClick={() => setViewPane((v) => (v === 'assets' ? 'call' : 'assets'))}
              className="hidden sm:inline-flex h-8 px-2.5 rounded-full bg-white/6 hover:bg-white/12 border border-white/10 text-[12px] text-[#CBD5E1] items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Images className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span>Ассеты</span>
            </button>

            <button
              type="button"
              onClick={toggleMic}
              title={listening ? 'Остановить голос' : 'Надиктовать голосом'}
              aria-label="Голосовой ввод"
              className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                listening
                  ? 'bg-[#EF4444] text-white animate-pulse'
                  : 'bg-[#202923] hover:bg-[#2A372E] text-[#CBD5E1]'
              }`}
            >
              {listening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>

            {inputVal.trim() ? (
              <button
                type="submit"
                aria-label="Отправить"
                className="w-9 h-9 rounded-full bg-[#21A038] hover:bg-[#198B2E] flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleMic}
                aria-label="Голосовой старт"
                className="w-9 h-9 rounded-full bg-[#21A038] hover:bg-[#198B2E] flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <AudioLines className="w-4 h-4" />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
