import React, { useEffect, useState } from 'react';
import { Coins, Shuffle, Trophy, Wrench } from 'lucide-react';
import type { DressupConfig, HeroSkin } from '../../types/game';
import { MEME_POOL } from '../../data/memes';
import { soundFx } from '../../utils/soundFx';
import { CarRaceCanvas, type CarBuildSpecs } from './CarRaceCanvas';

interface GarageSaveState {
  coins: number;
  stage: number;
  wins: number;
  bestPlace: number | null;
  engineLvl: number;
  nitroLvl: number;
  handlingLvl: number;
  decalIdx: number;
  outfit?: Record<string, string>;
}

const GARAGE_SAVE_KEY = 'sber_garage_race_save_v1';

const CAR_MEME_DECALS = [
  { id: 'none', label: 'Без наклейки', tag: '', meme: null },
  { id: 'mognu', label: 'МОГНУ GT', tag: 'МОГНУ', meme: MEME_POOL[2] },
  { id: 'm67', label: '67 TURBO', tag: '67!', meme: MEME_POOL[1] },
  { id: 'chinazes', label: 'ЧИНАЗЕС', tag: 'ЧИНАЗЕС', meme: MEME_POOL[7] },
  { id: 'voronin', label: 'ЕГИПЕТСКАЯ СИЛА', tag: 'ВОРОНИН', meme: MEME_POOL[0] },
  { id: 'stonks', label: 'STONKS PRO', tag: 'STONKS', meme: MEME_POOL[11] },
];

interface DressupSceneProps {
  dressupData: DressupConfig;
  selectedOutfit: Record<string, string>;
  setSelectedOutfit: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  dressupWon: boolean;
  setDressupWon: (won: boolean) => void;
  activeSkin: HeroSkin;
  onWin?: () => void;
}

export const DressupScene: React.FC<DressupSceneProps> = ({
  dressupData,
  selectedOutfit,
  setSelectedOutfit,
  dressupWon,
  setDressupWon,
  activeSkin,
  onWin,
}) => {
  const getSelectedOption = (slotName?: string) => {
    if (!slotName) return undefined;
    const slot = dressupData.slots.find((s) => s.slot === slotName);
    return (
      slot?.options.find((o) => o.id === selectedOutfit[slotName]) ??
      slot?.options[0]
    );
  };

  const slot0 = dressupData.slots[0];
  const slot1 = dressupData.slots[1];
  const slot2 = dressupData.slots[2];

  const opt0 = getSelectedOption(slot0?.slot);
  const opt1 = getSelectedOption(slot1?.slot);
  const opt2 = getSelectedOption(slot2?.slot);

  const isCarMode =
    /болид|машин|авто|гараж|трек|кузов|шин/i.test(
      `${dressupData.characterName} ${dressupData.goalHint} ${slot0?.label ?? ''} ${slot1?.label ?? ''}`,
    );

  const [garageSave, setGarageSave] = useState<GarageSaveState>(() => {
    try {
      const raw = localStorage.getItem(GARAGE_SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GarageSaveState;
        if (typeof parsed.coins === 'number') return parsed;
      }
    } catch {
      // ignore invalid storage
    }
    return {
      coins: 60,
      stage: 1,
      wins: 0,
      bestPlace: null,
      engineLvl: 1,
      nitroLvl: 1,
      handlingLvl: 1,
      decalIdx: 1,
    };
  });

  useEffect(() => {
    if (!isCarMode) return;
    try {
      localStorage.setItem(GARAGE_SAVE_KEY, JSON.stringify({ ...garageSave, outfit: selectedOutfit }));
    } catch {
      // ignore quota
    }
  }, [garageSave, selectedOutfit, isCarMode]);

  const handleRandomize = () => {
    soundFx.click();
    const next: Record<string, string> = {};
    for (const s of dressupData.slots) {
      const pick = s.options[Math.floor(Math.random() * s.options.length)];
      if (pick) next[s.slot] = pick.id;
    }
    setSelectedOutfit(next);
    setDressupWon(false);
  };

  const bodyColor = opt0?.tone ?? '#1E823A';
  const wheelTone = opt1?.tone ?? '#262623';
  const boostTone = opt2?.tone ?? '#38BDF8';
  const isRocketBody = /ракет|rocket|гипер/i.test(opt0?.name ?? '');
  const isSprintBody = /спринт|спорт/i.test(opt0?.name ?? '');
  const isWinterTire = /зим|снег/i.test(opt1?.name ?? '');
  const isTurbo = /турбо|форсаж|нитро/i.test(opt2?.name ?? '');

  const [raceMode, setRaceMode] = useState(false);
  const carDecalIdx = garageSave.decalIdx;
  const setCarDecalIdx = (idx: number) => setGarageSave((g) => ({ ...g, decalIdx: idx }));
  const activeDecal = CAR_MEME_DECALS[carDecalIdx % CAR_MEME_DECALS.length];

  const baseSpeed = isRocketBody ? 280 : isSprintBody ? 260 : 235;
  const maxSpeedKmh = baseSpeed + (isTurbo ? 18 : 0) + (garageSave.engineLvl - 1) * 18;
  const accelPower = (isTurbo ? 3 : 2) + (isRocketBody ? 1 : 0) + (garageSave.nitroLvl - 1);
  const handlingPower = (isWinterTire ? 3 : 2) + (isSprintBody ? 1 : 0) + (garageSave.handlingLvl - 1);
  const armorMax = (isWinterTire ? 4 : 3) + (garageSave.handlingLvl >= 3 ? 1 : 0);

  const carSpecs: CarBuildSpecs = {
    bodyColor,
    boostTone,
    bodyVariant: isRocketBody ? 'rocket' : isSprintBody ? 'sprint' : 'aero',
    winterTires: isWinterTire,
    turboBattery: isTurbo,
    decalTag: activeDecal.tag,
    decalLabel: activeDecal.label,
    decalMeme: activeDecal.meme,
    maxSpeedKmh,
    accelPower,
    handlingPower,
    armorMax,
  };

  const buyTuning = (key: 'engineLvl' | 'nitroLvl' | 'handlingLvl') => {
    const cur = garageSave[key];
    if (cur >= 5) return;
    const cost = 40 + (cur - 1) * 35;
    if (garageSave.coins < cost) {
      soundFx.hit();
      return;
    }
    soundFx.win();
    setGarageSave((g) => ({
      ...g,
      coins: g.coins - cost,
      [key]: cur + 1,
    }));
  };

  if (raceMode && isCarMode) {
    return (
      <CarRaceCanvas
        specs={carSpecs}
        stage={garageSave.stage}
        onFinishRace={(res) => {
          setDressupWon(true);
          onWin?.();
          setGarageSave((g) => ({
            ...g,
            coins: g.coins + res.coinsEarned,
            wins: res.place <= 3 ? g.wins + 1 : g.wins,
            bestPlace: g.bestPlace === null ? res.place : Math.min(g.bestPlace, res.place),
          }));
        }}
        onNextStage={() => setGarageSave((g) => ({ ...g, stage: g.stage + 1 }))}
        onBackToGarage={() => setRaceMode(false)}
      />
    );
  }

  return (
    <div className="relative w-full h-full min-h-[440px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-[#14171C] border border-[#2C333D] text-[#F4F4F2]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A303A] pb-3 text-[12px]">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[14px] text-[#F4F4F2]">
              {dressupData.characterName}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#1E823A]/20 text-[#4ADE80] border border-[#1E823A]/40 font-mono-num text-[10.5px]">
              {isCarMode ? `ГАРАЖ · ЭТАП ${garageSave.stage}` : 'СТУДИЯ СТИЛЯ'}
            </span>
            {isCarMode && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FACC15] font-mono-num text-[11px] flex items-center gap-1">
                <Coins className="w-3 h-3" /> {garageSave.coins}
              </span>
            )}
            {isCarMode && garageSave.bestPlace !== null && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[#CBD5E1] font-mono-num text-[11px]">
                <Trophy className="w-3 h-3 text-[#4ADE80]" /> Лучшее: {garageSave.bestPlace} место
              </span>
            )}
          </div>
        <div className="flex items-center gap-3">
          <span className="text-[#86EFAC] hidden sm:inline">{dressupData.goalHint}</span>
          <button
            type="button"
            onClick={handleRandomize}
            className="px-3 py-1 rounded-full bg-[#1F252E] border border-[#3A4352] hover:border-[#4ADE80] text-[11.5px] flex items-center gap-1.5 cursor-pointer"
          >
            <Shuffle className="w-3 h-3 text-[#4ADE80]" />
            Случайный набор
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 my-auto py-3 items-center">
        {/* Визуальная сцена сборки */}
        <div className="md:col-span-6 rounded-[12px] border border-[#2E3642] overflow-hidden bg-gradient-to-b from-[#1B2330] via-[#171E28] to-[#11151B] p-4 flex flex-col items-center justify-between gap-2">
          {isCarMode ? (
            <svg viewBox="0 0 420 205" className="w-full max-w-[420px] h-auto select-none">
              <defs>
                <linearGradient id="carSky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#16202E" />
                  <stop offset="65%" stopColor="#0E141E" />
                  <stop offset="100%" stopColor="#090D14" />
                </linearGradient>
                <linearGradient id="bodyMetallic" x1="0" y1="0" x2="0.85" y2="1">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
                  <stop offset="18%" stopColor={bodyColor} />
                  <stop offset="68%" stopColor={bodyColor} />
                  <stop offset="100%" stopColor="#0A0F14" />
                </linearGradient>
                <linearGradient id="carGlass" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.95" />
                  <stop offset="45%" stopColor="#0284C7" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#0F172A" stopOpacity="0.96" />
                </linearGradient>
                <linearGradient id="rimMetal" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#F8FAFC" />
                  <stop offset="50%" stopColor="#94A3B8" />
                  <stop offset="100%" stopColor="#475569" />
                </linearGradient>
                <linearGradient id="flameGrad" x1="1" y1="0" x2="0" y2="0">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="45%" stopColor="#F97316" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
                </linearGradient>
                <radialGradient id="headBeam" cx="0%" cy="50%" r="100%">
                  <stop offset="0%" stopColor="#FEF9C3" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Студийный шоурум / трек с верхним софтбоксом */}
              <rect x="0" y="0" width="420" height="205" rx="12" fill="url(#carSky)" />
              <rect x="75" y="14" width="110" height="4" rx="2" fill="#E2E8F0" fillOpacity="0.45" />
              <rect x="235" y="14" width="110" height="4" rx="2" fill="#E2E8F0" fillOpacity="0.45" />
              <ellipse cx="215" cy="95" rx="165" ry="62" fill={bodyColor} fillOpacity="0.12" />

              {/* Асфальтовое покрытие и разметка */}
              <rect x="0" y="146" width="420" height="59" fill="#171C24" />
              <line x1="0" y1="146" x2="420" y2="146" stroke="#334155" strokeWidth="1.8" />
              {[22, 102, 182, 262, 342].map((lx) => (
                <rect
                  key={lx}
                  x={lx}
                  y="174"
                  width={dressupWon ? 54 : 36}
                  height="3.5"
                  rx="1.8"
                  fill={dressupWon ? '#4ADE80' : '#475569'}
                  fillOpacity={dressupWon ? 0.75 : 0.45}
                />
              ))}

              {/* Мягкая контактная тень под днищем */}
              <ellipse cx="212" cy="153" rx="154" ry="11" fill="#040608" fillOpacity="0.88" />

              {/* Нитро / выхлопная вспышка при Турбо */}
              {isTurbo && (
                <g>
                  <path d="M54 128 L6 120 L22 130 L4 137 L54 140 Z" fill="url(#flameGrad)" />
                  <path d="M54 130 L24 131 L30 135 L54 137 Z" fill="#E0F2FE" fillOpacity="0.9" />
                </g>
              )}

              {/* Заднее карбоновое антикрыло / спойлер */}
              {isRocketBody ? (
                <g>
                  <path d="M74 98 L62 66 L72 66 L86 98 Z" fill="#1E293B" />
                  <path d="M44 62 C64 56, 88 58, 96 67 L54 71 Z" fill={bodyColor} stroke="#F8FAFC" strokeOpacity="0.5" strokeWidth="1.2" />
                </g>
              ) : isSprintBody ? (
                <g>
                  <path d="M70 98 L64 78 L71 78 L80 98 Z" fill="#1E293B" />
                  <path d="M52 75 L90 79 L88 85 L48 81 Z" fill="#0F172A" stroke="#64748B" strokeWidth="1" />
                </g>
              ) : (
                <path d="M54 96 C66 90, 82 90, 92 98 L58 102 Z" fill={bodyColor} stroke="#E2E8F0" strokeOpacity="0.35" />
              )}

              {/* Скульптурный плавный кузов GT-спорткара (кривые Безье) */}
              <path
                d={
                  isRocketBody
                    ? 'M48 134 C46 114, 52 100, 74 96 C102 92, 132 62, 188 60 C236 58, 272 78, 304 92 C338 97, 366 105, 372 124 C374 133, 368 140, 354 142 L66 142 C54 142, 49 139, 48 134 Z'
                    : 'M52 135 C50 115, 58 100, 78 96 C108 93, 138 64, 192 63 C238 62, 270 81, 300 94 C334 99, 362 108, 368 126 C370 134, 364 140, 350 142 L68 142 C56 142, 52 139, 52 135 Z'
                }
                fill={bodyColor}
              />
              {/* Металлический блик и объём по борту */}
              <path
                d="M54 134 C53 116, 62 101, 80 97 C110 94, 140 65, 192 64 C236 63, 268 81, 298 95 C332 100, 360 109, 366 126 L350 140 L68 140 Z"
                fill="url(#bodyMetallic)"
              />
              {/* Линия плеча кузова и глянцевый хайлайт */}
              <path
                d="M72 103 C124 98, 250 96, 344 114"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="2"
                strokeLinecap="round"
              />

              {/* Карбоновый сплиттер, порог и задний диффузор */}
              <path d="M52 137 L366 137 C368 143, 360 146, 348 146 L62 146 C54 146, 50 142, 52 137 Z" fill="#0B0F17" />
              <rect x="148" y="138" width="112" height="3" rx="1.5" fill={boostTone} fillOpacity="0.85" />

              {/* Аэродинамический воздухозаборник на двери */}
              <path d="M198 106 C214 106, 232 114, 238 128 L184 128 C186 116, 190 108, 198 106 Z" fill="#0F172A" fillOpacity="0.72" />
              <rect x="192" y="114" width="38" height="4" rx="2" fill={boostTone} />

              {/* Остекление салона (лобовое + боковое стекло + стойка) */}
              <path
                d="M128 93 C144 74, 168 68, 196 68 C230 68, 260 80, 282 94 L128 93 Z"
                fill="url(#carGlass)"
                stroke="#E0F2FE"
                strokeOpacity="0.55"
                strokeWidth="1.2"
              />
              <path d="M192 68 L184 94" stroke="#0B0F17" strokeWidth="3.5" />
              <path d="M150 76 L176 74 L164 89 L142 89 Z" fill="#FFFFFF" fillOpacity="0.24" />

              {/* Матричные LED-фары с лучом и LED-полоса стоп-сигнала */}
              <path d="M326 110 C342 110, 356 115, 363 122 L334 121 Z" fill="#FEF08A" />
              <path d="M362 118 L418 102 L418 138 L360 124 Z" fill="url(#headBeam)" />
              <path d="M51 107 L64 109 L62 116 L50 114 Z" fill="#EF4444" />

              {/* Код болида и мем-наклейка на двери */}
              <rect x="150" y="102" width="32" height="12" rx="3" fill="#090D14" fillOpacity="0.78" />
              <text x="166" y="111" textAnchor="middle" fill="#F8FAFC" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                {activeSkin.code}
              </text>
              {activeDecal.tag && (
                <rect x="188" y="102" width="54" height="12" rx="3" fill="#21A038" fillOpacity="0.95" />
              )}
              {activeDecal.tag && (
                <text x="215" y="110.5" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontFamily="sans-serif" fontWeight="bold">
                  {activeDecal.tag}
                </text>
              )}

              {/* Колёсные арки, резина, тормозные диски с суппортом и 5-спицевые литые диски */}
              {[110, 304].map((wx) => (
                <g key={wx}>
                  <path d={`M${wx - 33} 144 A33 33 0 0 1 ${wx + 33} 144 Z`} fill="#05070A" />
                  <circle
                    cx={wx}
                    cy="140"
                    r="27"
                    fill={wheelTone}
                    stroke={isWinterTire ? '#BAE6FD' : '#1E293B'}
                    strokeWidth={isWinterTire ? 3 : 2.2}
                    strokeDasharray={isWinterTire ? '6 4' : undefined}
                  />
                  {/* Тормозной диск и яркий суппорт */}
                  <circle cx={wx} cy="140" r="18" fill="#475569" />
                  <path d={`M${wx + 6} 127 A15 15 0 0 1 ${wx + 15} 140 L${wx + 8} 140 Z`} fill="#EF4444" />
                  {/* Литой 5-спицевый диск */}
                  <circle cx={wx} cy="140" r="19" fill="none" stroke="url(#rimMetal)" strokeWidth="2.8" />
                  {[0, 72, 144, 216, 288].map((deg) => (
                    <line
                      key={deg}
                      x1={wx}
                      y1="140"
                      x2={wx + Math.cos((deg * Math.PI) / 180) * 17}
                      y2={140 + Math.sin((deg * Math.PI) / 180) * 17}
                      stroke="url(#rimMetal)"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  ))}
                  <circle cx={wx} cy="140" r="5.5" fill={bodyColor} stroke="#F8FAFC" strokeWidth="1" />
                </g>
              ))}
            </svg>
          ) : (
            /* Персонаж / космо-костюм с детализированным SVG */
            <svg viewBox="0 0 220 200" className="w-full max-w-[230px] h-auto select-none">
              <ellipse cx="110" cy="182" rx="68" ry="10" fill="#0B0E13" />
              {opt2 && (
                <rect
                  x="138"
                  y="82"
                  width="24"
                  height="56"
                  rx="8"
                  fill={boostTone}
                  stroke="#E2E8F0"
                  strokeOpacity="0.4"
                />
              )}
              {/* Ноги и ботинки */}
              <rect x="86" y="138" width="18" height="36" rx="6" fill="#334155" />
              <rect x="116" y="138" width="18" height="36" rx="6" fill="#334155" />
              <rect x="82" y="166" width="24" height="12" rx="5" fill="#1E293B" />
              <rect x="114" y="166" width="24" height="12" rx="5" fill="#1E293B" />
              {/* Торс костюма */}
              <rect
                x="76"
                y="74"
                width="68"
                height="68"
                rx="16"
                fill={wheelTone}
                stroke="#F8FAFC"
                strokeOpacity="0.45"
                strokeWidth="2"
              />
              {/* Нагрудный модуль */}
              <rect x="92" y="92" width="36" height="22" rx="6" fill="#0F172A" />
              <circle cx="110" cy="103" r="6" fill={boostTone} />
              {/* Руки */}
              <rect x="54" y="80" width="18" height="46" rx="8" fill={wheelTone} stroke="#F8FAFC" strokeOpacity="0.3" />
              <rect x="148" y="80" width="18" height="46" rx="8" fill={wheelTone} stroke="#F8FAFC" strokeOpacity="0.3" />
              {/* Шлем */}
              <circle
                cx="110"
                cy="46"
                r="28"
                fill={bodyColor}
                stroke="#F8FAFC"
                strokeOpacity="0.5"
                strokeWidth="2"
              />
              <rect x="88" y="34" width="44" height="20" rx="9" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.5" />
              <line x1="94" y1="39" x2="112" y2="39" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          )}

          <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#262D38] text-[11.5px] font-mono-num">
            <span className="text-[#CBD5E1]">
              {[opt0?.name, opt1?.name, opt2?.name].filter(Boolean).join(' · ')}
            </span>
            <span className="text-[#4ADE80]">
              {isCarMode ? `${maxSpeedKmh} км/ч · Нитро x${accelPower}` : dressupWon ? 'ГОТОВ К СТАРТУ' : 'СБОРКА'}
            </span>
          </div>

          {isCarMode && (
            <div className="w-full grid grid-cols-3 gap-2 pt-2 text-[10.5px]">
              {[
                { key: 'engineLvl' as const, label: 'Двигатель', val: `${maxSpeedKmh} км/ч`, lvl: garageSave.engineLvl },
                { key: 'nitroLvl' as const, label: 'Нитро', val: `Ур.${accelPower}`, lvl: garageSave.nitroLvl },
                { key: 'handlingLvl' as const, label: 'Подвеска', val: `Ур.${handlingPower}`, lvl: garageSave.handlingLvl },
              ].map((t) => {
                const cost = 40 + (t.lvl - 1) * 35;
                const maxed = t.lvl >= 5;
                return (
                  <button
                    key={t.key}
                    type="button"
                    disabled={maxed || garageSave.coins < cost}
                    onClick={() => buyTuning(t.key)}
                    className={`p-2 rounded-[8px] border text-left transition-colors ${
                      maxed
                        ? 'bg-[#192E1F] border-[#21A038]/50 text-[#86EFAC]'
                        : garageSave.coins >= cost
                          ? 'bg-[#1B2330] border-[#38475C] hover:border-[#4ADE80] cursor-pointer'
                          : 'bg-[#13171E] border-[#232A36] opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[#94A3B8]">
                      <span>{t.label}</span>
                      <Wrench className="w-3 h-3 text-[#4ADE80]" />
                    </div>
                    <div className="font-mono-num font-bold text-white mt-0.5">{t.val}</div>
                    <div className="font-mono-num text-[10px] text-[#FACC15] mt-0.5">
                      {maxed ? 'МАКС' : `+Ур · ${cost} 🪙`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Слоты конфигурации */}
        <div className="md:col-span-6 space-y-3.5">
          {dressupData.slots.map((slot) => (
            <div key={slot.slot} className="space-y-1.5">
              <div className="text-[12px] text-[#94A3B8] font-medium">
                {slot.label}
              </div>
              <div className="flex flex-wrap gap-2">
                {slot.options.map((opt) => {
                  const active = (selectedOutfit[slot.slot] ?? slot.options[0]?.id) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        setSelectedOutfit((prev) => ({
                          ...prev,
                          [slot.slot]: opt.id,
                        }));
                        setDressupWon(false);
                      }}
                      className={`px-3 py-2 rounded-[10px] text-[12.5px] font-medium border flex items-center gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#1E823A] text-white border-[#4ADE80]'
                          : 'bg-[#1F252E] text-[#E2E8F0] border-[#333C4A] hover:border-[#64748B]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                        style={{ backgroundColor: opt.tone }}
                      />
                      {opt.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {isCarMode && (
            <div className="space-y-1.5">
              <div className="text-[12px] text-[#94A3B8] font-medium">Мем-наклейка и радио</div>
              <div className="flex flex-wrap gap-1.5">
                {CAR_MEME_DECALS.map((dc, idx) => {
                  const active = idx === carDecalIdx;
                  return (
                    <button
                      key={dc.id}
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        setCarDecalIdx(idx);
                      }}
                      className={`px-2.5 py-1.5 rounded-[10px] text-[11.5px] font-medium border flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#1E823A] text-white border-[#4ADE80]'
                          : 'bg-[#1F252E] text-[#E2E8F0] border-[#333C4A] hover:border-[#64748B]'
                      }`}
                    >
                      {dc.meme && (
                        <img src={dc.meme.imageUrl} alt="" className="w-4 h-4 rounded-[4px] object-cover" />
                      )}
                      {dc.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {dressupWon && !isCarMode ? (
        <div className="rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span className="text-[#DCFCE7] font-medium">
            Образ собран и утверждён! Начислено +25 монет.
          </span>
          <button
            type="button"
            onClick={() => setDressupWon(false)}
            className="px-3.5 py-1.5 rounded-full bg-[#21A038] text-white text-[12px] font-semibold cursor-pointer"
          >
            Доработать сборку
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            if (isCarMode) {
              soundFx.pickup();
              setRaceMode(true);
            } else {
              soundFx.win();
              setDressupWon(true);
              onWin?.();
            }
          }}
          className="w-full h-11 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13.5px] font-semibold cursor-pointer transition-colors"
        >
          {isCarMode
            ? `Выехать на трассу (Этап ${garageSave.stage} · ${maxSpeedKmh} км/ч)`
            : 'Подтвердить комплект'}
        </button>
      )}
    </div>
  );
};
