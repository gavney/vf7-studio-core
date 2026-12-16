import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Images,
  Layers,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  Play,
  Rocket,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { BackgroundGenJob, CatalogGame, GameTemplate, HeroSkin } from '../types/game';
import { apiClient } from '../api/client';
import { getGameCoverUrl } from '../utils/coverArt';
import { GameCoverArt } from './GameCoverArt';
import { soundFx } from '../utils/soundFx';
import { checkSafeContent } from '../utils/roles';
import { ASSETS_CATALOG } from '../data/assetsCatalog';
import { MODELS_3D_CATALOG } from '../data/models3dCatalog';

export type GigaChatCallMode = 'create' | 'pick' | 'edit';

interface StartBackgroundJobParams {
  idea: string;
  title: string;
  template: GameTemplate;
  combinedPrompt: string;
  mode: 'create' | 'edit';
  threadId: string;
  editingGame?: CatalogGame | null;
}

interface GigaChatCallModalProps {
  open: boolean;
  initialMode: GigaChatCallMode;
  games: CatalogGame[];
  isAuthenticated?: boolean;
  currentNick: string;
  activeSkin: HeroSkin;
  editingGame?: CatalogGame | null;
  bgJobs?: BackgroundGenJob[];
  openThreadId?: string | null;
  onClearOpenThreadId?: () => void;
  onStartBackgroundJob?: (params: StartBackgroundJobParams) => string;
  onRequireAuth?: () => void;
  onClose: () => void;
  onPickGame: (game: CatalogGame) => void;
  onPublishCreatedGame: (game: CatalogGame, openInStudio?: boolean) => void;
  onApplyEditedGame?: (game: CatalogGame) => void;
  onOpenManualEditor?: () => void;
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
    if (/робот|лаборатор|башн|кибер|вектор/.test(q) && g.id === 'drone-bunker-lab') score += 48;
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
  if (/(?:^|[^a-zа-яё0-9])(3d|3д|three\.?js|webgl)(?:$|[^a-zа-яё0-9])|трёхмерн|трехмерн|воксел/i.test(s)) {
    return 'game3d';
  }
  // Все 2D игры от нейросети генерируются строго через полноценный код SberScript v6 (без жёстких шаблонов)
  return 'custom';
}

interface ChatEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface DialogThread {
  id: string;
  title: string;
  mode: GigaChatCallMode;
  updatedAt: string;
  step: 'ask_idea' | 'clarify_1' | 'clarify_2' | 'building' | 'done';
  ideaText: string;
  paceAnswer: string;
  detailsAnswer: string;
  chatHistory: ChatEntry[];
  sessionMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  createdGameId?: string;
  jobId?: string;
}

const STORAGE_GIGACHAT_THREADS = 'sber_gigachat_threads_v2';

const BUILD_STAGES = [
  'ГигаЧат (Шаг 1): проектирование GDD, карты и механик',
  'ГигаЧат (Шаг 2): построение мира, локаций и подбор ассетов',
  'ГигаЧат (Шаг 3): генерация полного 2D/3D кода под запрос',
  'ГигаЧат (Шаг 4–5): QA-полировка, проверка и публикация',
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

function makeWelcomeText(targetMode: GigaChatCallMode, editTitle?: string): string {
  if (targetMode === 'edit') {
    return `На связи для доработки «${editTitle ?? 'игры'}»! Нажми на зелёный круг и скажи голосом или напиши, какие детали добавить — аптечки, босса, диалоги, новых врагов или скорость.`;
  }
  if (targetMode === 'create') {
    return 'Привет! Я ГигаЧат. Расскажи голосом или текстом, какую 2D или 3D игру придумаем — уточню 1–2 детали и сразу запущу сборку!';
  }
  return 'Привет! Скажи, во что хочется поиграть: мемы, ферма как Hay Day, гонки, клиника или космическое приключение — сразу подберу из каталога!';
}

function loadStoredThreads(): DialogThread[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_GIGACHAT_THREADS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DialogThread[]) : [];
  } catch {
    return [];
  }
}

function saveStoredThreads(threads: DialogThread[]) {
  try {
    window.localStorage.setItem(STORAGE_GIGACHAT_THREADS, JSON.stringify(threads.slice(0, 20)));
  } catch {
    // ignore storage errors
  }
}

export const GigaChatCallModal: React.FC<GigaChatCallModalProps> = ({
  open,
  initialMode,
  games,
  isAuthenticated = true,
  currentNick,
  editingGame = null,
  bgJobs = [],
  openThreadId = null,
  onClearOpenThreadId,
  onStartBackgroundJob,
  onRequireAuth,
  onClose,
  onPickGame,
  onPublishCreatedGame,
  onOpenManualEditor,
}) => {
  const [threads, setThreads] = useState<DialogThread[]>(() => loadStoredThreads());
  const threadsRef = useRef<DialogThread[]>(threads);
  const [activeThreadId, setActiveThreadId] = useState<string>('');
  const activeThreadIdRef = useRef<string>('');
  const setActiveThreadSync = (nextId: string) => {
    activeThreadIdRef.current = nextId;
    setActiveThreadId(nextId);
  };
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
  const [assetKindFilter, setAssetKindFilter] = useState<'all' | 'texture' | 'sprite' | 'animation' | 'meme' | 'model3d'>('all');
  const recognitionRef = useRef<SpeechRecLike | null>(null);
  const historyEndRef = useRef<HTMLDivElement | null>(null);
  const handledJobsRef = useRef<Set<string>>(new Set());

  const updateThreads = (updater: (prev: DialogThread[]) => DialogThread[]) => {
    setThreads((prev) => {
      const next = updater(prev).slice(0, 20);
      threadsRef.current = next;
      saveStoredThreads(next);
      return next;
    });
  };

  const patchActiveThread = (threadId: string, patch: Partial<DialogThread>) => {
    if (!threadId) return;
    updateThreads((prev) =>
      prev.map((t) =>
        t.id === threadId ? { ...t, ...patch, updatedAt: nowTimeStr() || t.updatedAt } : t
      )
    );
  };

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

  const appendHistory = (entries: Array<{ role: 'user' | 'assistant'; content: string }>, targetThreadId?: string) => {
    const tid = targetThreadId || activeThreadIdRef.current;
    const mappedEntries: ChatEntry[] = entries.map((e, i) => ({
      id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      role: e.role,
      content: e.content,
      timestamp: nowTimeStr(),
    }));
    if (tid) {
      updateThreads((prev) =>
        prev.map((t) => {
          if (t.id !== tid) return t;
          const nextHistory = [...t.chatHistory, ...mappedEntries].slice(-40);
          const firstUser = nextHistory.find((m) => m.role === 'user')?.content;
          return {
            ...t,
            chatHistory: nextHistory,
            ...(firstUser && t.mode !== 'edit' ? { title: firstUser.slice(0, 38) } : {}),
            updatedAt: nowTimeStr() || t.updatedAt,
          };
        })
      );
    }
    if (!tid || tid === activeThreadIdRef.current) {
      setChatHistory((prev) => [...prev, ...mappedEntries].slice(-40));
    }
  };

  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, step, buildStageIndex]);

  const applyThreadToUi = (thread: DialogThread) => {
    setActiveThreadSync(thread.id);
    setMode(thread.mode);
    setStep(thread.step);
    setIdeaText(thread.ideaText);
    setPaceAnswer(thread.paceAnswer);
    setDetailsAnswer(thread.detailsAnswer);
    setChatHistory(thread.chatHistory);
    setSessionMessages(thread.sessionMessages);
    setAssistantBusy(false);
    setPickedGames([]);
    const linkedGame = thread.createdGameId
      ? games.find((g) => g.id === thread.createdGameId) ?? null
      : null;
    setCreatedGame(linkedGame);
    const lastAssistant = [...thread.chatHistory].reverse().find((m) => m.role === 'assistant');
    setAssistantSpeech(lastAssistant?.content || makeWelcomeText(thread.mode, editingGame?.title));
    setOrbPulse('idle');
    setViewPane('call');
  };

  const createFreshThread = (targetMode: GigaChatCallMode, speak = true): DialogThread => {
    const welcome = makeWelcomeText(targetMode, editingGame?.title);
    const initialEntry: ChatEntry = {
      id: `welcome-${Date.now()}`,
      role: 'assistant',
      content: welcome,
      timestamp: nowTimeStr(),
    };
    const newThread: DialogThread = {
      id: `dlg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title:
        targetMode === 'edit'
          ? `Правка: ${editingGame?.title ?? 'игры'}`.slice(0, 38)
          : targetMode === 'create'
            ? 'Новый диалог создания'
            : 'Новый подбор игры',
      mode: targetMode,
      updatedAt: nowTimeStr(),
      step: 'ask_idea',
      ideaText: '',
      paceAnswer: '',
      detailsAnswer: '',
      chatHistory: [initialEntry],
      sessionMessages: [],
    };
    updateThreads((prev) => [newThread, ...prev]);
    setActiveThreadSync(newThread.id);
    setMode(targetMode);
    setStep('ask_idea');
    setIdeaText('');
    setPaceAnswer('');
    setDetailsAnswer('');
    setInputVal('');
    setSessionMessages([]);
    setAssistantBusy(false);
    setPickedGames([]);
    setCreatedGame(null);
    setBuildPercent(0);
    setBuildStageIndex(0);
    setBuildSourceLabel('');
    setChatHistory([initialEntry]);
    setAssistantSpeech(welcome);
    setOrbPulse('speaking');
    if (speak) speakBrowserVoice(welcome);
    return newThread;
  };

  // Синхронизация фоновых задач с активным диалогом и историей диалогов
  useEffect(() => {
    for (const job of bgJobs) {
      if (job.status === 'running') {
        if (job.threadId === activeThreadId) {
          setStep('building');
          setBuildPercent(job.percent);
          setBuildStageIndex(job.stageIndex);
          setBuildSourceLabel(job.statusLabel);
        }
        continue;
      }
      if (handledJobsRef.current.has(job.id)) continue;
      handledJobsRef.current.add(job.id);

      if (job.status === 'done' && job.resultGame) {
        const resGame = job.resultGame;
        const doneMsg =
          job.mode === 'edit'
            ? `Готово (100%)! В игру «${resGame.title}» добавлены твои правки (${resGame.version}).`
            : `Готово (100%)! Игра «${resGame.title}» собрана и опубликована в каталоге.`;
        const doneEntry: ChatEntry = {
          id: `done-${Date.now()}`,
          role: 'assistant',
          content: doneMsg,
          timestamp: nowTimeStr(),
        };
        if (job.threadId) {
          updateThreads((prev) =>
            prev.map((t) =>
              t.id === job.threadId
                ? {
                    ...t,
                    title: resGame.title.slice(0, 38),
                    step: 'done',
                    createdGameId: resGame.id,
                    updatedAt: nowTimeStr(),
                    chatHistory: [...t.chatHistory, doneEntry].slice(-40),
                  }
                : t
            )
          );
          if (job.threadId === activeThreadId) {
            setCreatedGame(resGame);
            setStep('done');
            setBuildPercent(100);
            setBuildStageIndex(3);
            setBuildSourceLabel('Готово!');
            setChatHistory((prev) => [...prev, doneEntry].slice(-40));
            setAssistantSpeech(doneMsg);
            setOrbPulse('speaking');
            if (open) speakBrowserVoice(doneMsg);
          }
        }
      } else if (job.status === 'refused' || job.status === 'error') {
        const errMsg = job.errorMessage || job.statusLabel || 'Не удалось выполнить сборку.';
        const errEntry: ChatEntry = {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: errMsg,
          timestamp: nowTimeStr(),
        };
        if (job.threadId) {
          updateThreads((prev) =>
            prev.map((t) =>
              t.id === job.threadId
                ? {
                    ...t,
                    step: 'ask_idea',
                    updatedAt: nowTimeStr(),
                    chatHistory: [...t.chatHistory, errEntry].slice(-40),
                  }
                : t
            )
          );
          if (job.threadId === activeThreadId) {
            setStep('ask_idea');
            setChatHistory((prev) => [...prev, errEntry].slice(-40));
            setAssistantSpeech(errMsg);
            setOrbPulse('idle');
          }
        }
      }
    }
  }, [bgJobs, activeThreadId, open]);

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

    if (openThreadId) {
      const target = threads.find((t) => t.id === openThreadId);
      onClearOpenThreadId?.();
      if (target) {
        applyThreadToUi(target);
        const linkedJob = bgJobs.find((j) => j.id === target.jobId);
        if (linkedJob?.status === 'running') {
          setStep('building');
          setBuildPercent(linkedJob.percent);
          setBuildStageIndex(linkedJob.stageIndex);
          setBuildSourceLabel(linkedJob.statusLabel);
        }
        return;
      }
    }

    if (initialMode === 'edit') {
      createFreshThread('edit', true);
      return;
    }

    const runningForMode = bgJobs.find((j) => j.status === 'running' && j.mode === initialMode);
    if (runningForMode?.threadId) {
      const target = threads.find((t) => t.id === runningForMode.threadId);
      if (target) {
        applyThreadToUi(target);
        setStep('building');
        setBuildPercent(runningForMode.percent);
        setBuildStageIndex(runningForMode.stageIndex);
        setBuildSourceLabel(runningForMode.statusLabel);
        return;
      }
    }

    const latestForMode = threads.find((t) => t.mode === initialMode && t.chatHistory.length > 0);
    if (latestForMode && activeThreadId === latestForMode.id) {
      applyThreadToUi(latestForMode);
      return;
    }
    createFreshThread(initialMode, true);
  }, [open, initialMode, openThreadId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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

  const handleResetChat = () => {
    soundFx.click();
    const prevMode = mode;
    createFreshThread(prevMode, true);
    void apiClient.clearAssistantHistory(prevMode, currentNick);
  };

  const switchMode = (nextMode: GigaChatCallMode) => {
    soundFx.click();
    const existing = nextMode === 'edit' ? undefined : threads.find((t) => t.mode === nextMode && t.chatHistory.length > 1);
    if (existing) {
      applyThreadToUi(existing);
    } else {
      createFreshThread(nextMode, true);
    }
  };

  const toggleMic = () => {
    if (!isAuthenticated && mode !== 'pick') {
      onRequireAuth?.();
      return;
    }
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
      setAssistantSpeech('WebSpeech API недоступен в этом браузере — выбери подсказку кнопкой `+` или введи запрос ниже.');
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
    if (!isAuthenticated) {
      onRequireAuth?.();
      return;
    }
    const cleanIdea = fullIdea.trim() || 'Космический паркур со звёздами';
    const targetMode: 'create' | 'edit' = mode === 'edit' && editingGame ? 'edit' : 'create';
    const tid = activeThreadIdRef.current;

    if (targetMode === 'edit' && editingGame) {
      const editInstruction = `${fullIdea}${details ? `. ${details}` : ''}`.trim();
      const startEditMsg = `Обновляю «${editingGame.title}»: добавляю «${editInstruction}»… Сборка идёт в фоне — можешь свернуть окно или переключиться на другой диалог.`;
      setStep('building');
      setOrbPulse('thinking');
      setBuildStageIndex(0);
      setBuildPercent(18);
      setBuildSourceLabel('Анализ текущих скриптов игры…');
      setAssistantSpeech(startEditMsg);
      speakBrowserVoice(startEditMsg);

      const jobId = onStartBackgroundJob?.({
        idea: editInstruction,
        title: editingGame.title,
        template: editingGame.template,
        combinedPrompt: editInstruction,
        mode: 'edit',
        threadId: tid,
        editingGame,
      });
      if (jobId && tid) {
        patchActiveThread(tid, {
          step: 'building',
          jobId,
          ideaText: editInstruction,
          title: `Правка: ${editingGame.title}`.slice(0, 38),
        });
      }
      return;
    }

    const detectedTemplate = templateHint ?? detectTemplateFromAnswers(cleanIdea, pace);
    const combinedPrompt = `${cleanIdea}${pace ? `. Темп: ${pace}` : ''}${details ? `. Детали: ${details}` : ''}`;
    const cleanTitleBase = cleanIdea
      .replace(/^(?:сделай|создай|придумай|напиши|хочу|давай)\s+/i, '')
      .trim()
      .slice(0, 36);
    const titleBase =
      cleanTitleBase.length >= 3 ? cleanTitleBase.charAt(0).toUpperCase() + cleanTitleBase.slice(1) : 'Игра от ГигаЧата';

    const startingMsg = `Стартую разработку «${titleBase}»! Сборка уже идёт в фоне — можно свернуть это окно или начать ещё один диалог.`;
    setStep('building');
    setOrbPulse('thinking');
    setBuildStageIndex(0);
    setBuildPercent(15);
    setBuildSourceLabel('Анализ требований и жанра…');
    setAssistantSpeech(startingMsg);
    speakBrowserVoice(startingMsg);

    const jobId = onStartBackgroundJob?.({
      idea: cleanIdea,
      title: titleBase,
      template: detectedTemplate,
      combinedPrompt,
      mode: 'create',
      threadId: tid,
    });
    if (jobId && tid) {
      patchActiveThread(tid, {
        step: 'building',
        jobId,
        ideaText: cleanIdea,
        paceAnswer: pace,
        detailsAnswer: details,
        title: titleBase,
      });
    }
  };

  const handleSubmitPrompt = async (rawText?: string) => {
    const text = (rawText ?? inputVal).trim();
    if (!text || assistantBusy || step === 'building') return;
    if (!isAuthenticated && mode !== 'pick') {
      const authWarn = 'Чтобы создавать и редактировать игры, нужно войти в аккаунт или зарегистрироваться.';
      setAssistantSpeech(authWarn);
      onRequireAuth?.();
      return;
    }
    const reqThreadId = activeThreadIdRef.current;
    const reqMode = mode;
    const reqStep = step;
    soundFx.click();
    setInputVal('');
    setListening(false);

    const safeCheck = checkSafeContent(text);
    if (!safeCheck.ok) {
      const refusalText =
        safeCheck.reason ??
        'Эту тему нельзя использовать в детских играх. Придумай добрую игру — например, про космос, гонки или животных!';
      appendHistory(
        [
          { role: 'user', content: text },
          { role: 'assistant', content: refusalText },
        ],
        reqThreadId
      );
      setOrbPulse('speaking');
      setAssistantSpeech(refusalText);
      speakBrowserVoice(refusalText);
      return;
    }

    setOrbPulse('thinking');
    setAssistantBusy(true);

    const apiMessages = [
      ...sessionMessages.slice(-6),
      { role: 'user' as const, content: text },
    ];
    setSessionMessages(apiMessages);
    appendHistory([{ role: 'user', content: text }], reqThreadId);

    const currentIdea = reqStep === 'ask_idea' || reqStep === 'done' ? text : ideaText || text;
    const nextPace = reqStep === 'clarify_1' ? text : paceAnswer;
    const nextDetails = reqStep === 'clarify_2' ? text : detailsAnswer;
    if (reqStep === 'ask_idea' || reqStep === 'done') setIdeaText(text);
    else if (reqStep === 'clarify_1') setPaceAnswer(text);
    else if (reqStep === 'clarify_2') setDetailsAnswer(text);

    patchActiveThread(reqThreadId, {
      sessionMessages: apiMessages,
      ideaText: currentIdea,
      paceAnswer: nextPace,
      detailsAnswer: nextDetails,
    });

    if (reqMode === 'edit' && editingGame) {
      setAssistantBusy(false);
      await launchDevelopment(text, '', '', editingGame.template);
      return;
    }

    // Если пользователь прямо просит сразу запускать или отвечает на 2-й уточняющий вопрос — стартуем сборку!
    const forceBuildNow =
      reqMode === 'create' &&
      (reqStep === 'clarify_2' ||
        (reqStep !== 'ask_idea' &&
          /(старту|запуска|создавай|поехали|генерир|достаточно|хватит|давай делай|собирай)/i.test(text)));

    if (forceBuildNow) {
      setAssistantBusy(false);
      await launchDevelopment(
        currentIdea,
        nextPace || text,
        nextDetails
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
      reqMode,
      apiMessages,
      catalogSummary,
      currentNick
    );
    const stillOnSameThread = activeThreadIdRef.current === reqThreadId;
    const threadNow = threadsRef.current.find((t) => t.id === reqThreadId);
    const alreadyBuilding = threadNow?.step === 'building';
    if (stillOnSameThread) {
      setAssistantBusy(false);
    }

    if (remoteReply) {
      if (alreadyBuilding) {
        patchActiveThread(reqThreadId, {
          sessionMessages: [...apiMessages, { role: 'assistant', content: remoteReply.reply }],
        });
        return;
      }

      const nextSess = [...apiMessages, { role: 'assistant' as const, content: remoteReply.reply }];
      appendHistory([{ role: 'assistant', content: remoteReply.reply }], reqThreadId);

      if (reqMode === 'pick') {
        const recGames = (remoteReply.recommended_ids ?? [])
          .map((id) => games.find((g) => g.id === id))
          .filter((g): g is CatalogGame => Boolean(g));
        const matches =
          recGames.length > 0 ? recGames : matchGamesFromCatalog(text, games);
        patchActiveThread(reqThreadId, {
          step: 'clarify_1',
          sessionMessages: nextSess,
        });
        if (stillOnSameThread) {
          setSessionMessages(nextSess);
          setPickedGames(matches);
          setStep('clarify_1');
          setOrbPulse('speaking');
          setAssistantSpeech(remoteReply.reply);
          speakBrowserVoice(remoteReply.reply);
        }
        return;
      }

      if ((remoteReply.ready_to_build || reqStep === 'clarify_2') && stillOnSameThread) {
        setSessionMessages(nextSess);
        setAssistantSpeech(remoteReply.reply);
        speakBrowserVoice(remoteReply.reply);
        await launchDevelopment(
          currentIdea,
          nextPace,
          nextDetails,
          remoteReply.template_hint
        );
        return;
      }

      const nextStepState = reqStep === 'ask_idea' || reqStep === 'done' ? 'clarify_1' : 'clarify_2';
      patchActiveThread(reqThreadId, {
        step: nextStepState,
        sessionMessages: nextSess,
      });
      if (stillOnSameThread) {
        setSessionMessages(nextSess);
        setStep(nextStepState);
        setOrbPulse('speaking');
        setAssistantSpeech(remoteReply.reply);
        speakBrowserVoice(remoteReply.reply);
      }
      return;
    }

    if (alreadyBuilding) return;

    // Если API-сервер недоступен — НЕ подсовываем фальшивый шаблонный диалог! Честно предупреждаем и даём повторить.
    if (reqMode === 'pick') {
      const combined = reqStep === 'ask_idea' ? text : `${ideaText} ${text}`;
      const matches = matchGamesFromCatalog(combined, games);
      const replyText =
        'Связь с ассистентом ГигаЧат сейчас недоступна, но я поискал по локальному каталогу Сбер Игр:';
      patchActiveThread(reqThreadId, { step: 'clarify_1', ideaText: combined });
      appendHistory([{ role: 'assistant', content: replyText }], reqThreadId);
      if (stillOnSameThread) {
        setIdeaText(combined);
        setPickedGames(matches);
        setStep('clarify_1');
        setOrbPulse('speaking');
        setAssistantSpeech(replyText);
        speakBrowserVoice(replyText);
      }
      return;
    }

    const offlineErr =
      'Не удалось связаться с нейросетью ГигаЧат (проверьте API-сервер). Можешь нажать «Стартовать разработку сейчас» повторно или перейти в ручной конструктор.';
    patchActiveThread(reqThreadId, { step: 'ask_idea', ideaText: currentIdea });
    appendHistory([{ role: 'assistant', content: offlineErr }], reqThreadId);
    if (stillOnSameThread) {
      setStep('ask_idea');
      setOrbPulse('idle');
      setAssistantSpeech(offlineErr);
    }
  };

  const filteredAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const pool =
      assetKindFilter === 'model3d'
        ? MODELS_3D_CATALOG.map((m) => ({
            id: m.id,
            name: m.name,
            kind: 'model3d' as const,
            category: m.category,
            url: m.url,
            tags: m.tags,
            animations: m.animations,
            frames: undefined as string[] | undefined,
            width: undefined as number | undefined,
            height: undefined as number | undefined,
          }))
        : ASSETS_CATALOG.filter((item) => assetKindFilter === 'all' || item.kind === assetKindFilter).map((item) => ({
            ...item,
            animations: undefined as string[] | undefined,
          }));
    return pool
      .filter((item) => {
        if (tokens.length === 0) return true;
        const hay = `${item.id} ${item.name} ${item.category} ${item.tags.join(' ')}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 120);
  }, [assetQuery, assetKindFilter]);

  const handleDeleteThread = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    soundFx.click();
    const remaining = threads.filter((t) => t.id !== id);
    updateThreads(() => remaining);
    if (id === activeThreadId) {
      if (remaining.length > 0) {
        applyThreadToUi(remaining[0]);
      } else {
        createFreshThread(mode, false);
      }
    }
  };

  if (!open) return null;

  const compactOrb = chatHistory.length > 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Голосовой ассистент ГигаЧат"
      style={{ colorScheme: 'dark' }}
      className="fixed inset-0 z-50 bg-[#080B09] text-white flex overflow-hidden select-none dark-scrollbar"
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
                viewPane === 'assets' && assetKindFilter !== 'texture' && assetKindFilter !== 'model3d'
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
                setViewPane('assets');
                setAssetKindFilter('model3d');
              }}
              className={`w-full h-9 px-2.5 rounded-[10px] flex items-center justify-between cursor-pointer text-left ${
                viewPane === 'assets' && assetKindFilter === 'model3d'
                  ? 'bg-[#21A038]/20 text-[#86EFAC]'
                  : 'hover:bg-white/8 text-[#D1D5DB]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers className="w-4 h-4 text-[#38BDF8]" />
                <span>3D Модели .glb</span>
              </span>
              <span className="font-mono-num text-[11px] opacity-75">
                {MODELS_3D_CATALOG.length}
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
            <div className="px-2.5 flex items-center justify-between text-[11px] font-medium text-[#64748B]">
              <span>Недавние запросы</span>
              {threads.length > 0 && (
                <span className="font-mono-num text-[10px] text-[#475569]">{threads.length}</span>
              )}
            </div>
            {threads.length === 0 ? (
              <div className="px-2.5 text-[12px] text-[#475569]">
                История диалогов появится после первого запроса
              </div>
            ) : (
              <div className="space-y-1">
                {threads.map((thread) => {
                  const isActive = thread.id === activeThreadId;
                  const linkedJob = thread.jobId ? bgJobs.find((j) => j.id === thread.jobId) : undefined;
                  const isRunning = linkedJob?.status === 'running';
                  const userMsgCount = thread.chatHistory.filter((m) => m.role === 'user').length;
                  const modeTag =
                    thread.mode === 'pick' ? 'Подбор' : thread.mode === 'edit' ? 'Правка' : 'Создать';
                  return (
                    <div
                      key={thread.id}
                      onClick={() => {
                        soundFx.click();
                        applyThreadToUi(thread);
                        if (isRunning && linkedJob) {
                          setStep('building');
                          setBuildPercent(linkedJob.percent);
                          setBuildStageIndex(linkedJob.stageIndex);
                          setBuildSourceLabel(linkedJob.statusLabel);
                        }
                      }}
                      className={`group w-full px-2.5 py-2 rounded-[9px] text-left cursor-pointer transition-colors border ${
                        isActive
                          ? 'bg-[#21A038]/16 border-[#4ADE80]/30 text-white'
                          : 'border-transparent hover:bg-white/6 text-[#CBD5E1]'
                      }`}
                      title={thread.title}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isRunning && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse shrink-0"
                              title="Генерируется в фоне"
                            />
                          )}
                          <span className="text-[12px] font-medium truncate">
                            {thread.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteThread(thread.id, e)}
                          aria-label="Удалить диалог"
                          className="opacity-70 group-hover:opacity-100 p-1 rounded hover:bg-white/10 text-[#94A3B8] hover:text-[#FCA5A5] shrink-0 cursor-pointer transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-[#64748B]">
                        <span>
                          {modeTag} · {userMsgCount > 0 ? `${userMsgCount} сообщ.` : 'новый'}
                        </span>
                        <span className="font-mono-num">
                          {isRunning && linkedJob ? `${linkedJob.percent}%` : thread.updatedAt}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-white/10">
          {onOpenManualEditor && (
            <button
              type="button"
              onClick={onOpenManualEditor}
              className="w-full h-8 px-2.5 rounded-[8px] bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between text-[11.5px] text-[#94A3B8] hover:text-white cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Для продвинутых: вручную</span>
              </span>
              <span className="text-[10px] text-[#4ADE80]">Про</span>
            </button>
          )}
          <div className="flex items-center justify-between gap-2 px-1">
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
              title="Свернуть окно в фон (генерация продолжится в фоне)"
              className="h-8 px-3 rounded-full bg-white/8 hover:bg-white/15 border border-white/10 flex items-center gap-1.5 text-[12px] text-[#E2E8F0] cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span className="hidden sm:inline">Свернуть в фон</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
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
                  Библиотека ассетов, анимаций и 3D-моделей ({ASSETS_CATALOG.length + MODELS_3D_CATALOG.length})
                </h3>
                <p className="text-[12px] text-[#94A3B8]">
                  Все спрайты (+X) и 3D-модели (+Z) стандартизированы по направлению; ГигаЧат автоматически подбирает текстуры, анимации и модели.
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
                  placeholder="Поиск по тегам: асфальт, гонки, футбол, космос, роботы, леня..."
                  className="w-full h-9 pl-9 pr-3 rounded-full bg-[#131915] border border-white/15 text-[13px] text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#21A038]"
                />
              </div>
              {(
                [
                  ['all', `Все (${ASSETS_CATALOG.length})`],
                  ['model3d', `3D Модели (${MODELS_3D_CATALOG.length})`],
                  ['animation', `Анимации (${ASSETS_CATALOG.filter((a) => a.kind === 'animation').length})`],
                  ['texture', `Текстуры (${ASSETS_CATALOG.filter((a) => a.kind === 'texture').length})`],
                  ['sprite', `Спрайты (${ASSETS_CATALOG.filter((a) => a.kind === 'sprite').length})`],
                  ['meme', `Мемы (${ASSETS_CATALOG.filter((a) => a.kind === 'meme').length})`],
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
                    const prefix =
                      item.kind === 'model3d'
                        ? `в 3D с моделью ${item.id}`
                        : item.kind === 'texture'
                          ? `с текстурой ${item.id}`
                          : `с ассетом ${item.id}`;
                    setInputVal((prev) => (prev ? `${prev}, ${prefix}` : `Сделай игру ${prefix} (${item.name})`));
                    setViewPane('call');
                  }}
                  className="p-2 rounded-[12px] bg-[#121714] hover:bg-[#19231D] border border-white/10 hover:border-[#21A038] text-left flex flex-col gap-1.5 cursor-pointer transition-colors"
                >
                  <div className="h-16 rounded-[8px] bg-[#0B0F0C] overflow-hidden flex items-center justify-center">
                    {item.kind === 'model3d' ? (
                      <div className="flex flex-col items-center justify-center gap-0.5 text-[#86EFAC]">
                        <span className="px-2 py-0.5 rounded-[5px] bg-[#21A038]/25 border border-[#21A038]/50 font-mono-num text-[11px] font-bold">
                          {item.animations && item.animations.length > 0
                            ? `3D · ${item.animations.length} аним.`
                            : '3D GLB'}
                        </span>
                        <span className="text-[10px] text-[#94A3B8] uppercase">{item.category}</span>
                      </div>
                    ) : (
                      <div className="relative w-full h-full flex items-center justify-center">
                        <img
                          src={item.url}
                          alt={item.name}
                          className={item.kind === 'texture' ? 'w-full h-full object-cover' : 'w-12 h-12 object-contain'}
                        />
                        {item.kind === 'animation' && item.frames && (
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[#86EFAC] text-[9.5px] font-mono-num">
                            {item.frames.length}f
                          </span>
                        )}
                      </div>
                    )}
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
                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[#94A3B8]">
                    Сборка продолжится в фоне даже после закрытия окна
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-8 px-3 rounded-[9px] bg-white/10 hover:bg-white/15 border border-white/15 text-[12px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Minimize2 className="w-3.5 h-3.5 text-[#4ADE80]" />
                    <span>Свернуть в фон</span>
                  </button>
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
