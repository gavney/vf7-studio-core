import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Keyboard,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { CatalogGame, GameTemplate, HeroSkin } from '../types/game';
import { checkSafeContent } from '../utils/roles';
import {
  executeCreateGameJob,
  executeEditGameJob,
} from '../utils/backgroundGameBuilder';
import { soundFx } from '../utils/soundFx';

interface SpeechRecEventLike {
  results: ArrayLike<
    ArrayLike<{ transcript: string }> & { isFinal?: boolean }
  >;
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecEventLike) => void) | null;
  onerror: ((ev?: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export type KidsVoicePhase =
  | 'idle'
  | 'listening'
  | 'building'
  | 'done'
  | 'error';

interface KidsVoiceModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  editingGame?: CatalogGame | null;
  isAuthenticated: boolean;
  currentNick: string;
  activeSkin: HeroSkin;
  extraBannedWords?: string[];
  initialPrompt?: string | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onPublishCreatedGame: (game: CatalogGame) => void;
  onApplyEditedGame: (game: CatalogGame) => void;
  onPlayGame: (game: CatalogGame) => void;
}

const CREATE_PROMPTS = [
  { emoji: '🚀', label: 'Космический паркур', prompt: 'Космический паркур по планетам со звёздочками и батутами' },
  { emoji: '🏎️', label: 'Весёлые гонки', prompt: 'Яркие гонки на быстрой машинке с монетками и ускорением' },
  { emoji: '🐾', label: 'Зверята-кликер', prompt: 'Весёлая ферма зверят, где собираешь ягодки и строишь домики' },
  { emoji: '🏰', label: 'Замок с монетками', prompt: 'Добрый 3D замок в облаках, где нужно собрать золотые звёзды' },
];

const EDIT_PROMPTS = [
  { emoji: '⭐', label: 'Больше звёздочек', prompt: 'Добавь больше золотых звёздочек и бонусов на уровне' },
  { emoji: '⚡', label: 'Быстрее и прыгучее', prompt: 'Сделай героя быстрее и добавь высокий супер-прыжок' },
  { emoji: '🌈', label: 'Яркий салют и небо', prompt: 'Сделай мир ещё ярче, добавь салют при победе и облака' },
  { emoji: '🏆', label: 'Новые награды', prompt: 'Добавь побольше весёлых наград и звуков победы' },
];

/**
 * Компактный переливающийся шар-предпросмотр в стиле ChatGPT Voice для главной кнопки на детском экране.
 */
export const KidsMiniOrb: React.FC<{ active?: boolean; size?: 'md' | 'lg' }> = ({
  active = false,
  size = 'lg',
}) => {
  const dim = size === 'lg' ? 'w-44 h-44 sm:w-52 sm:h-52' : 'w-20 h-20';
  return (
    <div className={`relative ${dim} flex items-center justify-center select-none`}>
      <div
        className="absolute inset-0 rounded-full blur-2xl opacity-70 transition-transform duration-700"
        style={{
          background:
            'radial-gradient(circle at 35% 30%, #67E8F9 0%, #22C55E 48%, #0284C7 88%)',
          transform: active ? 'scale(1.16)' : 'scale(1.0)',
        }}
      />
      <div
        className={`relative w-[84%] h-[84%] rounded-full shadow-[0_20px_50px_rgba(14,165,233,0.42)] flex items-center justify-center overflow-hidden transition-transform duration-300 ${
          active ? 'scale-105' : 'group-hover:scale-105'
        }`}
        style={{
          background:
            'radial-gradient(circle at 30% 25%, #E0F2FE 0%, #38BDF8 24%, #22C55E 64%, #065F46 100%)',
        }}
      >
        <div
          className="absolute -inset-4 rounded-full opacity-55 animate-spin"
          style={{
            animationDuration: '9s',
            background:
              'conic-gradient(from 0deg, rgba(255,255,255,0.55), transparent 35%, rgba(167,243,208,0.65) 65%, transparent)',
          }}
        />
        <div
          className="absolute inset-2 rounded-full opacity-40 animate-pulse"
          style={{
            background:
              'radial-gradient(circle at 68% 72%, rgba(255,255,255,0.75) 0%, transparent 55%)',
          }}
        />
        <div className="relative z-10 flex flex-col items-center justify-center text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
          <Mic className={size === 'lg' ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-8 h-8'} />
          {size === 'lg' && (
            <span className="mt-1.5 text-[18px] sm:text-[20px] font-extrabold tracking-wide">
              ГОВОРИТЬ
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export const KidsVoiceModal: React.FC<KidsVoiceModalProps> = ({
  open,
  mode,
  editingGame = null,
  isAuthenticated,
  currentNick,
  activeSkin,
  extraBannedWords = [],
  initialPrompt = null,
  onClose,
  onRequireAuth,
  onPublishCreatedGame,
  onApplyEditedGame,
  onPlayGame,
}) => {
  const [phase, setPhase] = useState<KidsVoicePhase>('idle');
  const [transcript, setTranscript] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultGame, setResultGame] = useState<CatalogGame | null>(null);
  const [mutedSpeech, setMutedSpeech] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [eqBars, setEqBars] = useState<number[]>(() => Array(14).fill(0.18));

  const recognitionRef = useRef<SpeechRecLike | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<KidsVoicePhase>('idle');
  const audioLevelRef = useRef(0);
  const eqBarsRef = useRef<number[]>(Array(14).fill(0.18));
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const transcriptRef = useRef('');
  const buildingLockRef = useRef(false);

  phaseRef.current = phase;

  const speakKids = (text: string) => {
    if (mutedSpeech) return;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'ru-RU';
        utter.rate = 1.02;
        utter.pitch = 1.12;
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // ignore TTS errors
    }
  };

  const cleanupAudioCapture = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    audioLevelRef.current = 0;
    setAudioLevel(0);
  };

  const runIdea = async (rawIdea: string) => {
    if (!isAuthenticated) {
      cleanupAudioCapture();
      onRequireAuth();
      return;
    }
    const cleanIdea = rawIdea.trim();
    if (!cleanIdea || buildingLockRef.current) return;

    cleanupAudioCapture();
    setErrorMsg(null);
    setResultGame(null);

    const safety = checkSafeContent(cleanIdea, extraBannedWords);
    if (!safety.ok) {
      const msg =
        'Ой! Такую идею нельзя — давай сделаем что-то доброе и весёлое про космос, гонки, зверят или магию!';
      setPhase('error');
      setErrorMsg(msg);
      soundFx.hit();
      speakKids(msg);
      return;
    }

    buildingLockRef.current = true;
    setPhase('building');
    setProgressPct(18);
    setStatusLabel(
      mode === 'edit' && editingGame
        ? `Дорабатываю «${editingGame.title}»…`
        : 'Волшебник рисует твою игру…'
    );
    soundFx.click();
    speakKids(
      mode === 'edit'
        ? 'Отлично! Сейчас улучшу твою игру!'
        : 'Здорово! Уже собираю твою игру!'
    );

    const ticker = window.setInterval(() => {
      setProgressPct((p) => Math.min(92, p + (p < 55 ? 8 : 3)));
    }, 850);

    try {
      const low = cleanIdea.toLowerCase();
      const detectedTemplate: GameTemplate =
        /(?:^|[^a-zа-яё0-9])(3d|3д)(?:$|[^a-zа-яё0-9])|трёхмерн|трехмерн/i.test(low)
          ? 'game3d'
          : 'custom';

      const outcome =
        mode === 'edit' && editingGame
          ? await executeEditGameJob({
              editingGame,
              editInstruction: cleanIdea,
              currentNick,
              onProgress: (_stage, pct) => {
                setProgressPct((prev) => Math.max(prev, pct));
              },
            })
          : await executeCreateGameJob({
              cleanIdea,
              detectedTemplate,
              combinedPrompt: cleanIdea,
              currentNick,
              activeSkin,
              onProgress: (_stage, pct) => {
                setProgressPct((prev) => Math.max(prev, pct));
              },
            });

      window.clearInterval(ticker);
      buildingLockRef.current = false;

      if (outcome.status === 'ok' && outcome.game) {
        soundFx.win();
        setProgressPct(100);
        setResultGame(outcome.game);
        setPhase('done');
        if (mode === 'edit') {
          setStatusLabel(`Готово! Игра «${outcome.game.title}» стала ещё лучше!`);
          onApplyEditedGame(outcome.game);
          speakKids('Ура! Твоя игра обновлена!');
        } else {
          setStatusLabel(`Ура! Игра «${outcome.game.title}» готова!`);
          onPublishCreatedGame(outcome.game);
          speakKids('Ура! Игра готова! Нажми Играть!');
        }
      } else {
        setPhase('error');
        const msg =
          outcome.message ||
          'Не получилось сделать игру. Попробуй сказать другую добрую идею!';
        setErrorMsg(msg);
        speakKids(msg);
      }
    } catch {
      window.clearInterval(ticker);
      buildingLockRef.current = false;
      setPhase('error');
      setErrorMsg('Помощник сейчас немного устал. Попробуй ещё раз!');
    }
  };

  const startListening = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    cleanupAudioCapture();
    setErrorMsg(null);
    setResultGame(null);
    setTranscript('');
    transcriptRef.current = '';
    setPhase('listening');
    soundFx.click();

    // Подключаем живой анализатор микрофона для волн шара как в ChatGPT Voice
    let analyser: AnalyserNode | null = null;
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (phaseRef.current !== 'listening') {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.78;
          src.connect(analyser);
        }
      }
    } catch {
      // Микрофон может быть недоступен в браузере — оставим плавную анимацию волн
    }

    if (analyser) {
      const bins = new Uint8Array(analyser.frequencyBinCount);
      const sampleLoop = () => {
        if (phaseRef.current !== 'listening' || !analyser) return;
        analyser.getByteFrequencyData(bins);
        let sum = 0;
        for (let i = 0; i < bins.length; i += 1) sum += bins[i];
        const avg = sum / Math.max(1, bins.length) / 255;
        const boosted = Math.min(1, avg * 2.2);
        audioLevelRef.current = audioLevelRef.current * 0.65 + boosted * 0.35;
        const bars: number[] = [];
        for (let b = 0; b < 14; b += 1) {
          const idx = Math.min(bins.length - 1, Math.floor((b / 14) * bins.length * 0.75));
          bars.push(Math.max(0.14, Math.min(1, (bins[idx] / 255) * 1.45)));
        }
        eqBarsRef.current = bars;
        setAudioLevel(audioLevelRef.current);
        setEqBars(bars);
        window.setTimeout(() => {
          if (phaseRef.current === 'listening') sampleLoop();
        }, 55);
      };
      sampleLoop();
    }

    const SpeechCtor =
      (
        window as unknown as {
          SpeechRecognition?: new () => SpeechRecLike;
          webkitSpeechRecognition?: new () => SpeechRecLike;
        }
      ).SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecLike;
        }
      ).webkitSpeechRecognition;

    if (!SpeechCtor) {
      setShowKeyboard(true);
      setStatusLabel(
        'В этом браузере голос недоступен — напиши идею ниже или выбери кнопку!'
      );
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = 'ru-RU';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onresult = (ev) => {
      let text = '';
      let isFinal = false;
      for (let i = 0; i < ev.results.length; i += 1) {
        const chunk = ev.results[i];
        const seg = chunk?.[0]?.transcript ?? '';
        text += seg;
        if (chunk?.isFinal) isFinal = true;
      }
      const trimmed = text.trim();
      if (trimmed) {
        transcriptRef.current = trimmed;
        setTranscript(trimmed);
      }
      if (isFinal && trimmed) {
        void runIdea(trimmed);
      }
    };

    rec.onerror = () => {
      if (phaseRef.current === 'listening') {
        cleanupAudioCapture();
        setShowKeyboard(true);
        setPhase('idle');
        setErrorMsg(
          'Я тебя плохо расслышал. Нажми на шар ещё раз или выбери идею внизу!'
        );
      }
    };

    rec.onend = () => {
      const pending = transcriptRef.current.trim();
      if (phaseRef.current === 'listening') {
        if (pending) {
          void runIdea(pending);
        } else {
          cleanupAudioCapture();
          setPhase('idle');
        }
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      cleanupAudioCapture();
      setShowKeyboard(true);
      setPhase('idle');
    }
  };

  // Сброс / автозапуск при открытии
  useEffect(() => {
    if (!open) {
      cleanupAudioCapture();
      buildingLockRef.current = false;
      setPhase('idle');
      setTranscript('');
      setTypedInput('');
      setErrorMsg(null);
      setResultGame(null);
      setShowKeyboard(false);
      return;
    }

    if (initialPrompt && initialPrompt.trim()) {
      setTranscript(initialPrompt.trim());
      void runIdea(initialPrompt.trim());
    } else {
      void startListening();
    }

    return () => {
      cleanupAudioCapture();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt, mode, editingGame?.id]);

  // Живой Canvas-шар в стиле ChatGPT Advanced Voice
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let t = 0;
    const render = () => {
      t += phaseRef.current === 'building' ? 0.055 : 0.032;
      const dpr = window.devicePixelRatio || 1;
      const size = 320;
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const curPhase = phaseRef.current;
      const liveLvl = audioLevelRef.current;
      const simPulse =
        curPhase === 'listening'
          ? Math.max(liveLvl, 0.16 + 0.12 * Math.sin(t * 2.7))
          : curPhase === 'building'
            ? 0.28 + 0.12 * Math.sin(t * 3.5)
            : curPhase === 'done'
              ? 0.22 + 0.06 * Math.sin(t * 2.0)
              : 0.08 + 0.04 * Math.sin(t * 1.4);

      const palette =
        curPhase === 'error'
          ? { c1: '#FDBA74', c2: '#F97316', c3: '#E11D48', ring: 'rgba(251, 146, 60, 0.35)' }
          : curPhase === 'done'
            ? { c1: '#FEF08A', c2: '#22C55E', c3: '#0EA5E9', ring: 'rgba(74, 222, 128, 0.42)' }
            : curPhase === 'building'
              ? { c1: '#A5F3FC', c2: '#38BDF8', c3: '#8B5CF6', ring: 'rgba(56, 189, 248, 0.42)' }
              : { c1: '#A7F3D0', c2: '#22C55E', c3: '#0EA5E9', ring: 'rgba(52, 211, 153, 0.38)' };

      // Внешние расходящиеся звуковые кольца
      const ringCount = curPhase === 'listening' || curPhase === 'building' ? 3 : 2;
      for (let r = 0; r < ringCount; r += 1) {
        const wave = ((t * 0.42 + r / ringCount) % 1);
        const radius = 84 + wave * (54 + simPulse * 24);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = palette.ring;
        ctx.lineWidth = 2.4 * (1 - wave);
        ctx.globalAlpha = (1 - wave) * 0.72;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Внешнее мягкое сияние
      const auraGrad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 146);
      auraGrad.addColorStop(0, palette.ring);
      auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 146, 0, Math.PI * 2);
      ctx.fill();

      // Морфинг живой сферы (многогармоническая форма)
      const baseR = 76 + simPulse * 18;
      const amp = curPhase === 'idle' ? 3 : 5 + simPulse * 14;
      const steps = 96;

      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const angle = (i / steps) * Math.PI * 2;
        const n1 = Math.sin(angle * 3 + t * 2.1) * amp * 0.55;
        const n2 = Math.cos(angle * 5 - t * 2.8) * amp * 0.32;
        const n3 = Math.sin(angle * 2 + t * 1.4) * amp * 0.25;
        const r = baseR + n1 + n2 + n3;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      const sphereGrad = ctx.createRadialGradient(
        cx - 24 + Math.sin(t) * 10,
        cy - 26 + Math.cos(t) * 10,
        10,
        cx,
        cy,
        baseR + 18
      );
      sphereGrad.addColorStop(0, '#FFFFFF');
      sphereGrad.addColorStop(0.24, palette.c1);
      sphereGrad.addColorStop(0.62, palette.c2);
      sphereGrad.addColorStop(1, palette.c3);
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.clip();

      // Внутренние перетекающие световые ленты внутри шара
      for (let w = 0; w < 2; w += 1) {
        ctx.beginPath();
        const off = w * 1.8;
        ctx.moveTo(cx - 120, cy);
        for (let x = -120; x <= 120; x += 8) {
          const yOff =
            Math.sin(x * 0.035 + t * (2.2 + w) + off) * (16 + simPulse * 24) +
            (w === 0 ? -10 : 14);
          ctx.lineTo(cx + x, cy + yOff);
        }
        ctx.lineTo(cx + 120, cy + 140);
        ctx.lineTo(cx - 120, cy + 140);
        ctx.closePath();
        ctx.fillStyle =
          w === 0 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(14, 165, 233, 0.24)';
        ctx.fill();
      }
      ctx.restore();

      // Если без Web Audio — мягко обновляем эквалайзер для красоты при прослушивании
      if (curPhase === 'listening' && !streamRef.current) {
        const nextBars: number[] = [];
        for (let b = 0; b < 14; b += 1) {
          nextBars.push(
            0.2 + 0.55 * Math.abs(Math.sin(t * 3.1 + b * 0.55)) * Math.abs(Math.cos(t * 1.7 - b * 0.25))
          );
        }
        eqBarsRef.current = nextBars;
      }

      ctx.restore();
      rafRef.current = window.requestAnimationFrame(render);
    };

    rafRef.current = window.requestAnimationFrame(render);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [open]);

  if (!open) return null;

  const quickList = mode === 'edit' ? EDIT_PROMPTS : CREATE_PROMPTS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Голосовой помощник Сбер Игр"
      className="fixed inset-0 z-[100] flex flex-col justify-between overflow-y-auto px-4 py-5 sm:px-8 sm:py-7 text-white select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 25%, #0F342A 0%, #091B18 48%, #050C0B 100%)',
      }}
    >
      {/* Верхняя панель: название режима + звук + закрытие */}
      <div className="max-w-4xl w-full mx-auto flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
          <Sparkles className="w-5 h-5 text-[#4ADE80]" />
          <span className="text-[16px] sm:text-[18px] font-extrabold">
            {mode === 'edit' && editingGame
              ? `Меняем «${editingGame.title}»`
              : 'Волшебный голос'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMutedSpeech((v) => !v)}
            aria-label={mutedSpeech ? 'Включить озвучку' : 'Выключить озвучку'}
            className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
          >
            {mutedSpeech ? (
              <VolumeX className="w-6 h-6 text-white/70" />
            ) : (
              <Volume2 className="w-6 h-6 text-[#4ADE80]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              cleanupAudioCapture();
              onClose();
            }}
            aria-label="Закрыть голосовой режим"
            className="h-12 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center gap-2 text-[15px] font-bold cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
            <span className="hidden sm:inline">Закрыть</span>
          </button>
        </div>
      </div>

      {/* Центральный экран с живым шаром */}
      <div className="max-w-2xl w-full mx-auto flex flex-col items-center justify-center text-center gap-5 my-auto py-4">
        <button
          type="button"
          onClick={() => {
            if (phase === 'listening') {
              const txt = transcriptRef.current.trim();
              if (txt) {
                void runIdea(txt);
              } else {
                cleanupAudioCapture();
                setPhase('idle');
              }
            } else if (phase !== 'building') {
              void startListening();
            }
          }}
          disabled={phase === 'building'}
          aria-label={
            phase === 'listening'
              ? 'Остановить запись'
              : 'Нажать и сказать голосом'
          }
          className="relative flex items-center justify-center cursor-pointer focus:outline-none disabled:cursor-wait group"
        >
          <canvas
            ref={canvasRef}
            className="w-[260px] h-[260px] sm:w-[320px] sm:h-[320px] transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {phase === 'done' && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <CheckCircle2 className="w-16 h-16 text-white drop-shadow-[0_4px_14px_rgba(0,0,0,0.4)]" />
            </div>
          )}
        </button>

        {/* Эквалайзер звуковой волны как в ChatGPT Voice */}
        {(phase === 'listening' || phase === 'building') && (
          <div
            aria-hidden="true"
            className="h-10 flex items-center justify-center gap-1.5"
          >
            {eqBars.map((val, idx) => {
              const barPct =
                phase === 'building'
                  ? 35 + ((idx * 17 + progressPct) % 55)
                  : Math.round(18 + val * 82 + audioLevel * 12);
              return (
                <span
                  key={idx}
                  className="w-2 rounded-full transition-all duration-100"
                  style={{
                    height: `${Math.min(100, barPct)}%`,
                    background:
                      phase === 'building'
                        ? 'linear-gradient(180deg, #A5F3FC 0%, #38BDF8 100%)'
                        : 'linear-gradient(180deg, #86EFAC 0%, #0EA5E9 100%)',
                  }}
                />
              );
            })}
          </div>
        )}

        {/* Живой статус / распознанная речь */}
        <div className="space-y-2.5 max-w-xl px-2">
          <h2
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-[26px] sm:text-[34px] font-extrabold leading-tight text-white"
          >
            {phase === 'listening'
              ? 'Слушаю тебя…'
              : phase === 'building'
                ? statusLabel || 'Создаю твою игру…'
                : phase === 'done'
                  ? statusLabel
                  : phase === 'error'
                    ? 'Ой, давай иначе!'
                    : mode === 'edit'
                      ? 'Что изменить в игре?'
                      : 'Какую игру придумаем?'}
          </h2>

          {transcript && phase !== 'error' && (
            <div className="inline-block px-5 py-2.5 rounded-[20px] bg-white/10 border border-white/15 text-[18px] sm:text-[20px] font-bold text-[#A7F3D0]">
              «{transcript}»
            </div>
          )}

          {phase === 'listening' && !transcript && (
            <p className="text-[17px] sm:text-[19px] text-white/75 font-medium">
              {mode === 'edit'
                ? 'Например: «Добавь больше звёздочек и сделай героя быстрее!»'
                : 'Например: «Хочу весёлые гонки на машинке или прыжки в космосе!»'}
            </p>
          )}

          {phase === 'building' && (
            <div className="max-w-md mx-auto pt-2 space-y-2">
              <div className="w-full h-4 rounded-full bg-white/15 overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progressPct}%`,
                    background: 'linear-gradient(90deg, #22C55E 0%, #38BDF8 100%)',
                  }}
                />
              </div>
              <div className="text-[16px] font-bold font-mono-num text-[#86EFAC]">
                {progressPct}%
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 rounded-[20px] bg-[#7F1D1D]/70 border border-[#FCA5A5]/45 text-[17px] font-bold text-[#FECACA]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Большая кнопка действия при готовности или быстрые подсказки */}
        {phase === 'done' && resultGame && (
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                cleanupAudioCapture();
                onClose();
                if (mode === 'create') {
                  onPlayGame(resultGame);
                }
              }}
              className="h-16 px-9 rounded-[22px] bg-[#22C55E] hover:bg-[#16A34A] text-white text-[22px] font-extrabold inline-flex items-center gap-3 cursor-pointer shadow-[0_12px_32px_rgba(34,197,94,0.45)] transition-transform active:scale-95"
            >
              <Play className="w-7 h-7 fill-current" />
              <span>{mode === 'edit' ? 'ИГРАТЬ ДАЛЬШЕ!' : 'ИГРАТЬ!'}</span>
            </button>
            <button
              type="button"
              onClick={() => void startListening()}
              className="h-16 px-6 rounded-[22px] bg-white/10 hover:bg-white/20 border border-white/20 text-white text-[17px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>Сказать ещё</span>
            </button>
          </div>
        )}

        {(phase === 'idle' || phase === 'listening' || phase === 'error') && (
          <div className="w-full max-w-2xl space-y-3 pt-2">
            <div className="flex flex-wrap justify-center gap-2.5">
              {quickList.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setTranscript(item.prompt);
                    void runIdea(item.prompt);
                  }}
                  className="h-12 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[15px] sm:text-[16px] font-bold inline-flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
                >
                  <span className="text-[20px]">{item.emoji}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            {showKeyboard && (
              <div className="max-w-lg mx-auto flex gap-2 pt-2">
                <input
                  type="text"
                  value={typedInput}
                  onChange={(e) => setTypedInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && typedInput.trim()) {
                      setTranscript(typedInput.trim());
                      void runIdea(typedInput);
                    }
                  }}
                  placeholder={
                    mode === 'edit'
                      ? 'Что изменить в игре?'
                      : 'Напиши идею игры словами…'
                  }
                  className="flex-1 h-14 px-5 rounded-[18px] bg-white/12 border border-white/25 text-white placeholder:text-white/50 text-[17px] font-semibold focus:outline-none focus:border-[#4ADE80]"
                />
                <button
                  type="button"
                  disabled={!typedInput.trim()}
                  onClick={() => {
                    setTranscript(typedInput.trim());
                    void runIdea(typedInput);
                  }}
                  className="h-14 px-5 rounded-[18px] bg-[#22C55E] hover:bg-[#16A34A] text-white font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <Send className="w-5 h-5" />
                  <span>Готово</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Нижняя панель управления в стиле ChatGPT Voice Mode */}
      <div className="max-w-md w-full mx-auto flex items-center justify-center gap-5 pb-2">
        <button
          type="button"
          onClick={() => setShowKeyboard((v) => !v)}
          title="Написать словами"
          aria-label="Переключить ввод текстом"
          className={`w-14 h-14 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
            showKeyboard
              ? 'bg-[#22C55E]/30 border-[#4ADE80] text-white'
              : 'bg-white/10 hover:bg-white/20 border-white/15 text-white/80'
          }`}
        >
          <Keyboard className="w-6 h-6" />
        </button>

        <button
          type="button"
          disabled={phase === 'building'}
          onClick={() => {
            if (phase === 'listening') {
              const txt = transcriptRef.current.trim();
              if (txt) {
                void runIdea(txt);
              } else {
                cleanupAudioCapture();
                setPhase('idle');
              }
            } else {
              void startListening();
            }
          }}
          aria-label={phase === 'listening' ? 'Завершить запись' : 'Включить микрофон'}
          className={`w-20 h-20 rounded-full flex items-center justify-center cursor-pointer transition-all shadow-xl active:scale-95 disabled:opacity-45 ${
            phase === 'listening'
              ? 'bg-[#EF4444] hover:bg-[#DC2626] ring-4 ring-[#FCA5A5]/45'
              : 'bg-[#22C55E] hover:bg-[#16A34A] ring-4 ring-[#86EFAC]/35'
          }`}
        >
          {phase === 'listening' ? (
            <MicOff className="w-9 h-9 text-white" />
          ) : (
            <Mic className="w-9 h-9 text-white" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            cleanupAudioCapture();
            onClose();
          }}
          title="Выйти в детское меню"
          aria-label="Выйти в детское меню"
          className="w-14 h-14 rounded-full bg-white/10 hover:bg-[#EF4444]/80 border border-white/15 flex items-center justify-center text-white cursor-pointer transition-colors"
        >
          <X className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};
