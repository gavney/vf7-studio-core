import React, { useEffect, useMemo, useState } from 'react';
import { Check, ClipboardList, RotateCcw, Sparkles } from 'lucide-react';
import type { ClinicConfig, HeroSkin } from '../../types/game';
import { MEME_POOL } from '../../data/memes';
import { soundFx } from '../../utils/soundFx';

const CLINIC_MEME_PATIENTS = [
  {
    meme: MEME_POOL[0], // Лёня Воронин
    dentistName: 'Лёня Воронин',
    dentistQuote: '«Египетская сила! Котлета из холодильника была слишком твёрдой — спасайте зубы!»',
    doctorName: 'Лёня Воронин',
    doctorQuote: '«Съел холодную окрошку из холодильника ночью — температура 38.6°C!»',
  },
  {
    meme: MEME_POOL[3], // Альтушка
    dentistName: 'Альтушка',
    dentistQuote: '«После трёх банок бабл-ти и конфет нужен срочный дантист!»',
    doctorName: 'Альтушка с Госуслуг',
    doctorQuote: '«Перегуляла под дождём в косухе, замеряй пульс и дай витаминку!»',
  },
  {
    meme: MEME_POOL[5], // Скуф
    dentistName: 'Скуф-танковый',
    dentistQuote: '«От крепкого чая и сухариков к танкам зубы потемнели, док!»',
    doctorName: 'Скуф',
    doctorQuote: '«Засиделся за компьютером, спина ноет и усталость — проверь сердце!»',
  },
  {
    meme: MEME_POOL[14], // Гарольд
    dentistName: 'Гарольд (Терплю)',
    dentistQuote: '«Улыбаюсь на камеру, но кариес ноет уже неделю!»',
    doctorName: 'Гарольд',
    doctorQuote: '«Всё в порядке, я просто терплю 39.1°C и царапину на руке!»',
  },
  {
    meme: MEME_POOL[4], // Грязнулька
    dentistName: 'Грязнулька',
    dentistQuote: '«Энергетик и сладкие батончики во дворе сделали своё дело!»',
    doctorName: 'Грязнулька',
    doctorQuote: '«Подскользнулась во дворе в пуховике — нужен пластырь и осмотр!»',
  },
  {
    meme: MEME_POOL[9], // Чилловый парень
    dentistName: 'Чилловый парень',
    dentistQuote: '«Я просто чиллю в кресле стоматолога, сделай улыбку сияющей.»',
    doctorName: 'Чилловый парень',
    doctorQuote: '«Не парюсь, но плановый чек-ап и витаминка не помешают.»',
  },
];

interface ToothIssue {
  id: string;
  toothIdx: number; // 0..5 top arch, 6..11 bottom arch
  kind: 'plaque' | 'caries' | 'debris' | 'polish' | 'breath';
  toolKey: string;
  label: string;
  healed: boolean;
}

interface DoctorSymptom {
  id: string;
  zone: 'forehead' | 'chest' | 'arm' | 'mouth';
  toolKey: string;
  label: string;
  x: number;
  y: number;
  healed: boolean;
}

const TOOL_KEY_ALIASES: Record<string, string[]> = {
  drill: ['drill', 'бор', 'сверл'],
  mirror: ['mirror', 'зерк', 'осмотр'],
  pliers: ['pliers', 'щипц', 'пинцет', 'удален'],
  brush: ['brush', 'щёт', 'щет', 'чист'],
  rinse: ['rinse', 'опол', 'спрей', 'вод'],
  polish: ['polish', 'полир', 'пломб'],
  thermo: ['thermo', 'термо', 'темп'],
  stetho: ['stetho', 'стето', 'серд', 'пульс'],
  band: ['band', 'пласт', 'бинт', 'повяз'],
  vitamin: ['vit', 'витам', 'сироп', 'капл'],
};

function normalizeToolKey(id: string, name: string): string {
  const s = `${id} ${name}`.toLowerCase();
  for (const [key, hints] of Object.entries(TOOL_KEY_ALIASES)) {
    if (hints.some((h) => s.includes(h))) return key;
  }
  return id;
}

const RealisticToolSvg: React.FC<{ toolKey: string; className?: string }> = ({
  toolKey,
  className = 'w-11 h-14',
}) => {
  switch (toolKey) {
    case 'drill':
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <defs>
            <linearGradient id="metalBlue" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="45%" stopColor="#E0F2FE" />
              <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
          </defs>
          <path d="M30 88 C30 92, 34 92, 34 88 L35 66 L29 66 Z" fill="#64748B" />
          <rect x="25" y="34" width="14" height="34" rx="5" fill="url(#metalBlue)" stroke="#1E3A8A" strokeWidth="1.5" />
          <path d="M27 34 L30 14 L38 14 L36 34 Z" fill="url(#metalBlue)" stroke="#1E3A8A" strokeWidth="1.4" />
          <rect x="34" y="10" width="12" height="7" rx="3" fill="#CBD5E1" stroke="#334155" strokeWidth="1.3" />
          <line x1="46" y1="13.5" x2="56" y2="13.5" stroke="#94A3B8" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="32" cy="48" r="2.5" fill="#1D4ED8" />
        </svg>
      );
    case 'mirror':
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <defs>
            <linearGradient id="mirrorGlass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="65%" stopColor="#BAE6FD" />
              <stop offset="100%" stopColor="#60A5FA" />
            </linearGradient>
          </defs>
          <rect x="29" y="42" width="6" height="46" rx="3" fill="#F59E0B" stroke="#92400E" strokeWidth="1.4" />
          <rect x="30.5" y="28" width="3" height="16" fill="#CBD5E1" />
          <circle cx="32" cy="20" r="13" fill="#94A3B8" stroke="#334155" strokeWidth="1.6" />
          <circle cx="32" cy="20" r="9.5" fill="url(#mirrorGlass)" />
          <path d="M26 16 Q30 13 36 16" stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'pliers':
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <path d="M27 12 C23 22, 26 30, 31 36 L34 36 C38 30, 41 22, 37 12 C35 18, 33 24, 32 28 C31 24, 29 18, 27 12 Z" fill="#94A3B8" stroke="#334155" strokeWidth="1.4" />
          <circle cx="32" cy="37" r="4.5" fill="#CBD5E1" stroke="#334155" strokeWidth="1.5" />
          <path d="M29 40 C22 54, 17 72, 18 86 C21 88, 24 85, 25 80 C25 68, 28 54, 31 41 Z" fill="#60A5FA" stroke="#1E3A8A" strokeWidth="1.4" />
          <path d="M35 40 C42 54, 47 72, 46 86 C43 88, 40 85, 39 80 C39 68, 36 54, 33 41 Z" fill="#60A5FA" stroke="#1E3A8A" strokeWidth="1.4" />
        </svg>
      );
    case 'brush':
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <rect x="26" y="42" width="12" height="46" rx="6" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="1.5" />
          <rect x="29" y="50" width="6" height="16" rx="3" fill="#93C5FD" />
          <circle cx="32" cy="74" r="3" fill="#22C55E" />
          <rect x="29.5" y="18" width="5" height="26" rx="2" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.2" />
          <rect x="25" y="10" width="14" height="13" rx="4" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.3" />
          <rect x="26.5" y="12" width="11" height="5" rx="2" fill="#FACC15" />
        </svg>
      );
    case 'rinse':
    case 'polish':
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <path d="M22 44 C18 46, 16 54, 16 64 L16 82 C16 86, 20 88, 24 88 L42 88 C46 88, 48 85, 48 81 L48 64 C48 54, 46 46, 40 44 Z" fill={toolKey === 'polish' ? '#10B981' : '#F97316'} stroke="#7C2D12" strokeWidth="1.5" />
          <rect x="25" y="56" width="14" height="20" rx="4" fill="#FEF3C7" />
          <path d="M32 60 C29 65, 28 69, 32 72 C36 69, 35 65, 32 60 Z" fill="#0EA5E9" />
          <rect x="26" y="34" width="12" height="10" rx="2" fill="#1D4ED8" />
          <path d="M22 24 L46 24 L50 32 L38 32 L38 35 L24 35 Z" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.3" />
          <path d="M16 28 L25 28 L25 38 L20 38 Z" fill="#FACC15" />
        </svg>
      );
    case 'thermo':
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <rect x="24" y="14" width="16" height="62" rx="8" fill="#F8FAFC" stroke="#475569" strokeWidth="1.6" />
          <rect x="29" y="74" width="6" height="12" rx="3" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
          <rect x="27" y="24" width="10" height="22" rx="3" fill="#0F172A" />
          <text x="32" y="38" textAnchor="middle" fill="#4ADE80" fontSize="6" fontFamily="monospace">36.6</text>
          <circle cx="32" cy="58" r="4" fill="#21A038" />
        </svg>
      );
    case 'stetho':
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <path d="M20 14 C16 32, 22 48, 32 48 C42 48, 48 32, 44 14" fill="none" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
          <circle cx="20" cy="14" r="3" fill="#0F172A" />
          <circle cx="44" cy="14" r="3" fill="#0F172A" />
          <path d="M32 48 L32 66 C32 76, 44 78, 44 68" fill="none" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
          <circle cx="44" cy="66" r="10" fill="#CBD5E1" stroke="#334155" strokeWidth="2" />
          <circle cx="44" cy="66" r="5.5" fill="#38BDF8" />
        </svg>
      );
    case 'band':
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <g transform="rotate(-24 32 48)">
            <rect x="12" y="36" width="40" height="24" rx="11" fill="#FDE68A" stroke="#D97706" strokeWidth="1.6" />
            <rect x="24" y="38" width="16" height="20" rx="3" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="1" />
            <circle cx="18" cy="44" r="1.3" fill="#B45309" />
            <circle cx="18" cy="52" r="1.3" fill="#B45309" />
            <circle cx="46" cy="44" r="1.3" fill="#B45309" />
            <circle cx="46" cy="52" r="1.3" fill="#B45309" />
          </g>
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 96" className={className}>
          <rect x="20" y="34" width="24" height="48" rx="6" fill="#21A038" stroke="#14532D" strokeWidth="1.6" />
          <rect x="25" y="20" width="14" height="14" rx="3" fill="#E2E8F0" stroke="#475569" strokeWidth="1.3" />
          <rect x="23" y="48" width="18" height="22" rx="3" fill="#FFFFFF" />
          <path d="M32 53 L32 65 M26 59 L38 59" stroke="#EF4444" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
  }
};

function buildDentistIssues(
  patientIdx: number,
  tools: ClinicConfig['tools']
): ToothIssue[] {
  const keys = tools.map((t) => normalizeToolKey(t.id, t.name));
  const pickTool = (preferred: string[], fallbackIdx: number) => {
    for (const p of preferred) {
      if (keys.includes(p)) return p;
    }
    return keys[fallbackIdx % Math.max(1, keys.length)] ?? 'brush';
  };

  const tBrush = pickTool(['brush'], 0);
  const tDrill = pickTool(['drill', 'mirror'], 1);
  const tPliers = pickTool(['pliers', 'polish', 'mirror'], 2);
  const tRinse = pickTool(['rinse', 'polish'], 3);

  const configs: ToothIssue[][] = [
    [
      { id: 'i1', toothIdx: 0, kind: 'plaque', toolKey: tBrush, label: 'Жёлтый налёт (щётка)', healed: false },
      { id: 'i2', toothIdx: 2, kind: 'caries', toolKey: tDrill, label: 'Кариес на моляре (бор / зеркало)', healed: false },
      { id: 'i3', toothIdx: 5, kind: 'debris', toolKey: tPliers, label: 'Заноза / осколок (щипцы / зеркало)', healed: false },
      { id: 'i4', toothIdx: 9, kind: 'caries', toolKey: tDrill, label: 'Тёмное пятно (бор / зеркало)', healed: false },
      { id: 'i5', toothIdx: 11, kind: 'plaque', toolKey: tBrush, label: 'Налёт внизу (щётка)', healed: false },
      { id: 'i6', toothIdx: -1, kind: 'breath', toolKey: tRinse, label: 'Освежить дыхание (спрей)', healed: false },
    ],
    [
      { id: 'j1', toothIdx: 1, kind: 'caries', toolKey: tDrill, label: 'Кариес верхнего зуба', healed: false },
      { id: 'j2', toothIdx: 4, kind: 'plaque', toolKey: tBrush, label: 'Сладкий налёт', healed: false },
      { id: 'j3', toothIdx: 7, kind: 'debris', toolKey: tPliers, label: 'Кусочек карамели', healed: false },
      { id: 'j4', toothIdx: 10, kind: 'caries', toolKey: tDrill, label: 'Нижний кариес', healed: false },
      { id: 'j5', toothIdx: -1, kind: 'breath', toolKey: tRinse, label: 'Спрей-ополаскиватель', healed: false },
    ],
    [
      { id: 'k1', toothIdx: 0, kind: 'debris', toolKey: tPliers, label: 'Удалить крошки', healed: false },
      { id: 'k2', toothIdx: 3, kind: 'plaque', toolKey: tBrush, label: 'Очистить передние зубы', healed: false },
      { id: 'k3', toothIdx: 8, kind: 'caries', toolKey: tDrill, label: 'Залечить кариес', healed: false },
      { id: 'k4', toothIdx: 10, kind: 'plaque', toolKey: tBrush, label: 'Полировка эмали', healed: false },
      { id: 'k5', toothIdx: -1, kind: 'breath', toolKey: tRinse, label: 'Финальный спрей', healed: false },
    ],
  ];

  return configs[patientIdx % configs.length];
}

function buildDoctorSymptoms(
  patientIdx: number,
  tools: ClinicConfig['tools']
): DoctorSymptom[] {
  const keys = tools.map((t) => normalizeToolKey(t.id, t.name));
  const pick = (k: string, idx: number) => (keys.includes(k) ? k : keys[idx % Math.max(1, keys.length)] ?? k);

  const sets: DoctorSymptom[][] = [
    [
      { id: 'd1', zone: 'arm', toolKey: pick('band', 2), label: 'Царапина на руке (Пластырь)', x: 245, y: 236, healed: false },
      { id: 'd2', zone: 'forehead', toolKey: pick('thermo', 0), label: 'Жар 38.6°C (Термометр)', x: 160, y: 78, healed: false },
      { id: 'd3', zone: 'chest', toolKey: pick('stetho', 1), label: 'Прослушать пульс (Стетоскоп)', x: 160, y: 214, healed: false },
    ],
    [
      { id: 'e1', zone: 'forehead', toolKey: pick('thermo', 0), label: 'Высокая температура 39.1°C', x: 160, y: 78, healed: false },
      { id: 'e2', zone: 'chest', toolKey: pick('stetho', 1), label: 'Проверить дыхание', x: 160, y: 214, healed: false },
      { id: 'e3', zone: 'mouth', toolKey: pick('vitamin', 3), label: 'Принять витамин C', x: 160, y: 146, healed: false },
    ],
    [
      { id: 'f1', zone: 'arm', toolKey: pick('band', 2), label: 'Обработать ссадину', x: 245, y: 236, healed: false },
      { id: 'f2', zone: 'mouth', toolKey: pick('vitamin', 3), label: 'Восстановить силы (Витамин)', x: 160, y: 146, healed: false },
      { id: 'f3', zone: 'chest', toolKey: pick('stetho', 1), label: 'Контрольный осмотр сердца', x: 160, y: 214, healed: false },
    ],
  ];

  return sets[patientIdx % sets.length];
}

const UPPER_TEETH = [
  { x: 112, y: 184, w: 22, h: 24, r: -10 },
  { x: 136, y: 176, w: 24, h: 26, r: -4 },
  { x: 162, y: 173, w: 26, h: 28, r: -1 },
  { x: 192, y: 173, w: 26, h: 28, r: 1 },
  { x: 220, y: 176, w: 24, h: 26, r: 4 },
  { x: 246, y: 184, w: 22, h: 24, r: 10 },
];

const LOWER_TEETH = [
  { x: 115, y: 248, w: 22, h: 23, r: 10 },
  { x: 139, y: 254, w: 24, h: 24, r: 4 },
  { x: 164, y: 257, w: 25, h: 25, r: 1 },
  { x: 192, y: 257, w: 25, h: 25, r: -1 },
  { x: 219, y: 254, w: 24, h: 24, r: -4 },
  { x: 244, y: 248, w: 22, h: 23, r: -10 },
];

export const ClinicRealisticScene: React.FC<{
  clinicData: ClinicConfig;
  patientIdx: number;
  setPatientIdx: React.Dispatch<React.SetStateAction<number>>;
  patientHealth: number;
  setPatientHealth: React.Dispatch<React.SetStateAction<number>>;
  clinicFeedback: string | null;
  setClinicFeedback: React.Dispatch<React.SetStateAction<string | null>>;
  clinicScore: number;
  setClinicScore: React.Dispatch<React.SetStateAction<number>>;
  clinicStreak: number;
  setClinicStreak: React.Dispatch<React.SetStateAction<number>>;
  clinicWon: boolean;
  setClinicWon: React.Dispatch<React.SetStateAction<boolean>>;
  activeSkin: HeroSkin;
  onWin?: () => void;
}> = ({
  clinicData,
  patientIdx,
  setPatientIdx,
  patientHealth,
  setPatientHealth,
  clinicFeedback,
  setClinicFeedback,
  clinicScore,
  setClinicScore,
  clinicStreak,
  setClinicStreak,
  clinicWon,
  setClinicWon,
  onWin,
}) => {
  const [endlessShift, setEndlessShift] = useState(0);
  const patient = clinicData.patients[patientIdx] ?? clinicData.patients[0];
  const isDentist = /стомат|зуб|дантист/i.test(`${clinicData.clinicName} ${patient.symptom}`);
  const memePersona = CLINIC_MEME_PATIENTS[(patientIdx + endlessShift) % CLINIC_MEME_PATIENTS.length];
  const displayPatientName =
    endlessShift > 0 || /ёжик|робот|кот/i.test(patient.name)
      ? (isDentist ? memePersona.dentistName : memePersona.doctorName)
      : `${patient.name} · ${memePersona.meme.name}`;
  const displayQuote = isDentist ? memePersona.dentistQuote : memePersona.doctorQuote;

  const normalizedTools = useMemo(
    () =>
      clinicData.tools.map((t) => ({
        ...t,
        toolKey: normalizeToolKey(t.id, t.name),
      })),
    [clinicData.tools]
  );

  const [selectedToolKey, setSelectedToolKey] = useState<string>(
    normalizedTools[0]?.toolKey ?? 'brush'
  );
  const [toothIssues, setToothIssues] = useState<ToothIssue[]>(() =>
    buildDentistIssues(patientIdx, clinicData.tools)
  );
  const [docSymptoms, setDocSymptoms] = useState<DoctorSymptom[]>(() =>
    buildDoctorSymptoms(patientIdx, clinicData.tools)
  );
  const [sparkFx, setSparkFx] = useState<{ x: number; y: number; text: string } | null>(null);

  useEffect(() => {
    setToothIssues(buildDentistIssues(patientIdx + endlessShift, clinicData.tools));
    setDocSymptoms(buildDoctorSymptoms(patientIdx + endlessShift, clinicData.tools));
  }, [patientIdx, endlessShift, clinicData.tools]);

  const activeItems = isDentist ? toothIssues : docSymptoms;
  const healedCount = activeItems.filter((i) => i.healed).length;
  const totalCount = Math.max(1, activeItems.length);
  const computedHealth = Math.round(35 + (healedCount / totalCount) * 65);

  useEffect(() => {
    setPatientHealth(computedHealth);
  }, [computedHealth, setPatientHealth]);

  const advanceIfPatientDone = (updatedHealed: number) => {
    if (updatedHealed < totalCount) return;
    if (patientIdx + 1 >= clinicData.patients.length) {
      setClinicFeedback(`Отлично! Все пациенты клиники полностью здоровы!`);
      setClinicWon(true);
      soundFx.win();
      onWin?.();
    } else {
      setClinicFeedback(`${patient.name} здоров(а)! Заходит следующий пациент...`);
      window.setTimeout(() => {
        setPatientIdx((i) => i + 1);
        setClinicFeedback(null);
      }, 950);
    }
  };

  const handleTreatTarget = (
    targetId: string,
    expectedToolKey: string,
    fxX: number,
    fxY: number
  ) => {
    if (clinicWon) return;
    if (selectedToolKey !== expectedToolKey) {
      soundFx.hit();
      setClinicStreak(0);
      const expectedName =
        normalizedTools.find((t) => t.toolKey === expectedToolKey)?.name ?? expectedToolKey;
      setClinicFeedback(`Выбери инструмент «${expectedName}» в лотке ниже!`);
      return;
    }

    soundFx.pickup();
    const nextStreak = clinicStreak + 1;
    setClinicStreak(nextStreak);
    setClinicScore((s) => s + 80 * nextStreak);
    setClinicFeedback(null);
    const fxLabel = nextStreak >= 3 ? `${memePersona.meme.shortTag}! +${80 * nextStreak}` : 'Вылечено!';
    setSparkFx({ x: fxX, y: fxY, text: fxLabel });
    window.setTimeout(() => setSparkFx(null), 650);

    if (isDentist) {
      setToothIssues((prev) => {
        const next = prev.map((it) => (it.id === targetId ? { ...it, healed: true } : it));
        advanceIfPatientDone(next.filter((x) => x.healed).length);
        return next;
      });
    } else {
      setDocSymptoms((prev) => {
        const next = prev.map((it) => (it.id === targetId ? { ...it, healed: true } : it));
        advanceIfPatientDone(next.filter((x) => x.healed).length);
        return next;
      });
    }
  };

  const patientColors = [
    { hair: '#7C3E1D', shirt: '#E11D48', eye: '#38BDF8', skin: '#FBCFA8', shade: '#E8AC82' },
    { hair: '#3B2F2F', shirt: '#0284C7', eye: '#22C55E', skin: '#FAD5B8', shade: '#E4B18D' },
    { hair: '#D97706', shirt: '#7C3AED', eye: '#60A5FA', skin: '#FDE0C6', shade: '#E7B992' },
  ][patientIdx % 3];

  const breathDirty = isDentist && toothIssues.some((t) => t.kind === 'breath' && !t.healed);

  const bgSceneUrl = isDentist ? '/assets/scenes/dentist-room.jpg' : '/assets/scenes/doctor-room.jpg';

  return (
    <div
      className="relative w-full h-full min-h-[540px] flex flex-col justify-between rounded-[14px] overflow-hidden border border-[#3B4252] text-white select-none bg-cover bg-center"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(16, 20, 28, 0.25) 0%, rgba(16, 20, 28, 0.08) 60%, rgba(16, 20, 28, 0.28) 100%), url('${bgSceneUrl}')`,
      }}
    >
      {/* Верхний HUD приёма */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#1B1E2B]/88 backdrop-blur-xs border-b border-white/15 text-[12px] z-20">
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-0.5 rounded-full bg-[#21A038] text-white font-semibold text-[11px]">
            {clinicData.clinicName}
          </span>
          <span className="font-semibold text-[13.5px] text-white">{displayPatientName}</span>
          <span className="hidden sm:inline text-[#CBD5E1] text-[11.5px]">
            — {patient.symptom}
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono-num">
          <span className="text-[#CBD5E1]">
            Здоровье: <strong className="text-[#4ADE80]">{patientHealth}%</strong>
          </span>
          <span className="text-[#CBD5E1]">
            Очки: <strong className="text-[#FACC15]">{clinicScore}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-white/10 text-white text-[11px]">
            Пациент {patientIdx + 1} / {clinicData.patients.length}
          </span>
        </div>
      </div>

      {/* Центральный кабинет с пациентом + карточкой мема слева + медкартой справа */}
      <div className="relative flex-1 flex items-center justify-center p-2 sm:p-4 overflow-hidden">
        {/* Карточка пациента с мемом слева */}
        <div className="hidden md:flex flex-col gap-2 absolute top-3 left-3 z-20 w-[205px] rounded-[14px] bg-white/95 border-2 border-[#21A038] text-[#141413] p-2.5 shadow-xl">
          <div className="flex items-center gap-2">
            <img
              src={memePersona.meme.imageUrl}
              alt={memePersona.meme.name}
              className="w-11 h-11 rounded-[10px] object-cover border border-[#CBD5E1] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#14532D] truncate">{displayPatientName}</div>
              <div className="text-[10px] text-[#64748B] font-mono-num">
                {endlessShift > 0 ? `Смена #${endlessShift + 1}` : 'Живая очередь'}
              </div>
            </div>
          </div>
          <p className="text-[10.5px] leading-snug text-[#334155] bg-[#F1F5F9] rounded-[8px] px-2 py-1.5">
            {displayQuote}
          </p>
        </div>

        {/* Медкарта-чек-лист в правом верхнем углу */}
        <div className="hidden sm:block absolute top-3 right-3 z-20 w-[196px] rounded-[14px] bg-[#E8FBF1]/95 border-[3px] border-[#21A038] text-[#1E293B] p-2.5 shadow-xl">
          <div className="flex items-center gap-1.5 pb-1.5 mb-1.5 border-b border-[#BCE3CC] font-bold text-[11.5px] text-[#14532D]">
            <ClipboardList className="w-4 h-4 text-[#21A038]" />
            <span>План лечения</span>
          </div>
          <ul className="space-y-1 text-[10.5px]">
            {activeItems.map((it) => (
              <li
                key={it.id}
                onClick={() => setSelectedToolKey(it.toolKey)}
                className={`flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-[6px] cursor-pointer ${
                  it.healed ? 'bg-[#DCFCE7] text-[#15803D] line-through' : 'bg-white/90 hover:bg-white'
                }`}
              >
                <span className="truncate">{it.label}</span>
                {it.healed ? (
                  <Check className="w-3.5 h-3.5 text-[#21A038] shrink-0" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* Интерактивный SVG-пациент крупным планом */}
        {isDentist ? (
          <svg
            viewBox="0 0 380 330"
            className="w-full max-w-[430px] h-auto drop-shadow-[0_14px_28px_rgba(0,0,0,0.32)]"
          >
            <defs>
              <radialGradient id="skinGrad" cx="50%" cy="42%" r="55%">
                <stop offset="0%" stopColor={patientColors.skin} />
                <stop offset="100%" stopColor={patientColors.shade} />
              </radialGradient>
              <radialGradient id="mouthCavity" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#991B1B" />
                <stop offset="100%" stopColor="#450A0A" />
              </radialGradient>
              <linearGradient id="toothIvory" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#E2E8F0" />
              </linearGradient>
              <linearGradient id="toothDirty" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="100%" stopColor="#CA8A04" />
              </linearGradient>
              <radialGradient id="badBreath" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#4ADE80" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#22C55E" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Кресло пациента и плечи */}
            <rect x="118" y="218" width="144" height="86" rx="28" fill="#FDE047" opacity="0.7" />
            <path d="M110 330 C118 262, 262 262, 270 330 Z" fill={patientColors.shirt} />
            <path d="M168 256 L190 282 L212 256 Z" fill="#FFFFFF" opacity="0.25" />
            <rect x="172" y="230" width="36" height="36" rx="14" fill={patientColors.shade} />

            {/* Волосы сзади и уши */}
            <ellipse cx="92" cy="144" rx="16" ry="22" fill={patientColors.shade} />
            <ellipse cx="288" cy="144" rx="16" ry="22" fill={patientColors.shade} />
            <path d="M98 124 C96 38, 284 38, 282 124 C274 72, 106 72, 98 124 Z" fill={patientColors.hair} />

            {/* Голова */}
            <ellipse cx="190" cy="148" rx="92" ry="96" fill="url(#skinGrad)" />

            {/* Пышная чёлка */}
            <path
              d="M96 122 C96 58, 146 24, 190 18 C236 24, 284 58, 284 122 C264 84, 224 72, 190 78 C156 72, 116 84, 96 122 Z"
              fill={patientColors.hair}
            />
            <path
              d="M150 28 L178 4 L194 26 L216 8 L226 36 Z"
              fill={patientColors.hair}
            />

            {/* Брови и крупные выразительные глаза */}
            <path d="M126 86 Q146 78 164 86" stroke="#451A03" strokeWidth="5" fill="none" strokeLinecap="round" />
            <path d="M216 86 Q234 78 254 86" stroke="#451A03" strokeWidth="5" fill="none" strokeLinecap="round" />
            {[146, 234].map((ex) => (
              <g key={ex}>
                <ellipse cx={ex} cy="112" rx="23" ry="21" fill="#FFFFFF" stroke="#B45309" strokeWidth="1.4" />
                <circle cx={ex} cy="113" r="13" fill={patientColors.eye} />
                <circle cx={ex} cy="113" r="7" fill="#0F172A" />
                <circle cx={ex - 4} cy="108" r="4" fill="#FFFFFF" />
              </g>
            ))}

            {/* Нос */}
            <ellipse cx="190" cy="138" rx="14" ry="9" fill={patientColors.shade} />
            <ellipse cx="188" cy="135" rx="8" ry="4" fill="#FFFFFF" opacity="0.25" />

            {/* Широко открытый рот, губы, дёсны и язык */}
            <path
              d="M96 206 C96 154, 284 154, 284 206 C284 282, 96 282, 96 206 Z"
              fill="#FDA4AF"
              stroke="#E11D48"
              strokeWidth="4"
            />
            <path
              d="M104 208 C104 164, 276 164, 276 208 C276 270, 104 270, 104 208 Z"
              fill="url(#mouthCavity)"
            />
            <path d="M148 242 Q190 218 232 242 Q226 268 190 270 Q154 268 148 242 Z" fill="#EF4444" />
            <path d="M168 238 Q190 252 212 238" stroke="#FCA5A5" strokeWidth="2.5" fill="none" opacity="0.7" />

            {/* Запах изо рта — кликабельно спреем-ополаскивателем */}
            {breathDirty && (
              <g
                onClick={() => {
                  const br = toothIssues.find((x) => x.kind === 'breath' && !x.healed);
                  if (br) handleTreatTarget(br.id, br.toolKey, 190, 210);
                }}
                className="cursor-pointer"
              >
                <circle cx="190" cy="212" r="36" fill="url(#badBreath)" />
                <circle cx="150" cy="204" r="9" fill="#86EFAC" opacity="0.55" />
                <circle cx="228" cy="202" r="10" fill="#86EFAC" opacity="0.55" />
              </g>
            )}

            {/* 12 индивидуальных интерактивных зубов (верхняя + нижняя дуга) */}
            {[...UPPER_TEETH, ...LOWER_TEETH].map((tooth, idx) => {
              const issue = toothIssues.find((it) => it.toothIdx === idx);
              const isDirty = issue && !issue.healed;
              const isPlaque = isDirty && issue.kind === 'plaque';
              const isCaries = isDirty && issue.kind === 'caries';
              const isDebris = isDirty && issue.kind === 'debris';

              return (
                <g
                  key={idx}
                  transform={`translate(${tooth.x}, ${tooth.y}) rotate(${tooth.r})`}
                  onClick={() => {
                    if (isDirty && issue) {
                      handleTreatTarget(issue.id, issue.toolKey, tooth.x, tooth.y);
                    }
                  }}
                  className={isDirty ? 'cursor-pointer' : undefined}
                >
                  <rect
                    x={-tooth.w / 2}
                    y={-tooth.h / 2}
                    width={tooth.w}
                    height={tooth.h}
                    rx="7"
                    fill={isPlaque ? 'url(#toothDirty)' : 'url(#toothIvory)'}
                    stroke={isDirty ? '#F59E0B' : '#CBD5E1'}
                    strokeWidth={isDirty ? 1.8 : 1}
                  />
                  {/* Блеск эмали на чистом зубе */}
                  {!isDirty && (
                    <rect x={-tooth.w / 4} y={-tooth.h / 3} width="5" height="9" rx="2" fill="#FFFFFF" opacity="0.9" />
                  )}
                  {/* Налёт */}
                  {isPlaque && (
                    <>
                      <circle cx="-4" cy="-2" r="4" fill="#A16207" opacity="0.65" />
                      <circle cx="4" cy="4" r="3.5" fill="#854D0E" opacity="0.55" />
                    </>
                  )}
                  {/* Кариес */}
                  {isCaries && (
                    <path
                      d="M-6 -4 C-8 3, -2 8, 5 6 C8 2, 6 -6, 0 -6 Z"
                      fill="#27170C"
                      stroke="#78350F"
                      strokeWidth="1.4"
                    />
                  )}
                  {/* Застрявшая ветка / заноза */}
                  {isDebris && (
                    <>
                      <path d="M-2 -4 L9 10 M3 3 L10 -1" stroke="#573114" strokeWidth="2.8" strokeLinecap="round" />
                      <circle cx="0" cy="0" r="3.2" fill="#92400E" />
                    </>
                  )}
                </g>
              );
            })}

            {/* Эффект вспышки при лечении */}
            {sparkFx && (
              <g transform={`translate(${sparkFx.x}, ${sparkFx.y})`}>
                <circle r="18" fill="#4ADE80" opacity="0.35" />
                <text y="-16" textAnchor="middle" fill="#DCFCE7" fontSize="11" fontWeight="bold">
                  {sparkFx.text}
                </text>
              </g>
            )}
          </svg>
        ) : (
          /* Интерактивный реалистичный терапевтический осмотр на базе фото пациента + мед-монитора */
          <div className="relative w-full max-w-[420px] rounded-[20px] bg-white/95 border-[3px] border-[#21A038] shadow-[0_20px_50px_rgba(15,23,42,0.38)] p-4 text-[#141413]">
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] animate-pulse" />
                <span className="text-[12px] font-bold text-[#0F172A]">ЭКГ и диагностика пациента</span>
              </div>
              <svg viewBox="0 0 92 26" className="w-20 h-6 bg-[#0F172A] rounded-[6px] p-1">
                <polyline
                  fill="none"
                  stroke={patientHealth >= 90 ? '#4ADE80' : '#F59E0B'}
                  strokeWidth="2"
                  points="2,14 16,14 22,5 28,22 34,8 40,14 88,14"
                />
              </svg>
            </div>

            <div className="relative w-full h-[250px] rounded-[16px] overflow-hidden bg-[#0F172A] border border-[#CBD5E1]">
              <img
                src={memePersona.meme.imageUrl}
                alt={displayPatientName}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 pointer-events-none" />

              {/* Кликабельные зоны осмотра прямо по пациенту */}
              {docSymptoms.map((sym) => {
                const posClass =
                  sym.zone === 'forehead'
                    ? 'top-4 left-1/2 -translate-x-1/2'
                    : sym.zone === 'mouth'
                      ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
                      : sym.zone === 'chest'
                        ? 'bottom-12 left-1/3 -translate-x-1/2'
                        : 'bottom-10 right-6';
                return (
                  <button
                    key={sym.id}
                    type="button"
                    disabled={sym.healed}
                    onClick={() => !sym.healed && handleTreatTarget(sym.id, sym.toolKey, sym.x, sym.y)}
                    className={`absolute ${posClass} px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 shadow-lg transition-transform ${
                      sym.healed
                        ? 'bg-[#21A038] text-white border border-[#86EFAC]'
                        : 'bg-white text-[#0F172A] border-2 border-[#F59E0B] hover:scale-105 cursor-pointer'
                    }`}
                  >
                    <span>
                      {sym.healed
                        ? `✓ ${sym.zone === 'forehead' ? '36.6°C' : 'Норма'}`
                        : sym.zone === 'forehead'
                          ? '🌡️ 38.6°C'
                          : sym.zone === 'chest'
                            ? '🩺 Пульс'
                            : sym.zone === 'arm'
                              ? '🩹 Царапина'
                              : '💊 Витамин'}
                    </span>
                  </button>
                );
              })}

              <div className="absolute bottom-2 inset-x-3 flex items-center justify-between text-white text-[11.5px]">
                <span className="font-semibold truncate">{displayPatientName}</span>
                <span className="font-mono-num px-2 py-0.5 rounded-full bg-black/55">
                  Здоровье {patientHealth}%
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Баннер ошибки / подсказки */}
        {clinicFeedback && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-[#111827]/92 border border-white/20 text-[12.5px] font-semibold text-white shadow-xl whitespace-nowrap">
            {clinicFeedback}
          </div>
        )}
      </div>

      {/* Нижний стерильный столик с инструментами (как на скрине дантиста!) */}
      {clinicWon ? (
        <div className="bg-[#163825] border-t border-[#2E6A47] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#DCFCE7] font-semibold text-[13.5px]">
            <Sparkles className="w-4 h-4 text-[#4ADE80]" />
            <span>Смена завершена! Пациенты здоровы · Очки: {clinicScore} · +25 монет</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.pickup();
                setEndlessShift((s) => s + 1);
                setPatientIdx(0);
                setClinicFeedback(null);
                setClinicWon(false);
              }}
              className="px-4 py-1.5 rounded-full bg-[#21A038] hover:bg-[#1B872E] text-white text-[12.5px] font-semibold cursor-pointer"
            >
              Ночное дежурство (продолжить) →
            </button>
            <button
              type="button"
              onClick={() => {
                setEndlessShift(0);
                setPatientIdx(0);
                setClinicFeedback(null);
                setClinicScore(0);
                setClinicStreak(0);
                setClinicWon(false);
              }}
              className="px-3.5 py-1.5 rounded-full bg-[#234F33] text-[#DCFCE7] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Сброс
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-gradient-to-t from-[#5CB874] via-[#74C687] to-[#8CD49B] border-t-4 border-[#F472B6] px-3 py-2.5">
          <div className="max-w-2xl mx-auto flex items-center justify-center gap-2 sm:gap-4 flex-wrap">
            {normalizedTools.map((tool) => {
              const active = selectedToolKey === tool.toolKey;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setSelectedToolKey(tool.toolKey);
                    setClinicFeedback(null);
                  }}
                  className={`px-3 py-1.5 rounded-[12px] flex flex-col items-center gap-0.5 transition-all cursor-pointer border-2 ${
                    active
                      ? 'bg-white border-[#21A038] -translate-y-1.5 shadow-lg scale-105'
                      : 'bg-white/75 hover:bg-white border-transparent'
                  }`}
                >
                  <RealisticToolSvg toolKey={tool.toolKey} className="w-9 h-11" />
                  <span className="text-[11px] font-bold text-[#1E293B] whitespace-nowrap">
                    {tool.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
