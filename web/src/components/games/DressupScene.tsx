import React from 'react';
import { Shuffle } from 'lucide-react';
import type { DressupConfig, HeroSkin } from '../../types/game';
import { soundFx } from '../../utils/soundFx';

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

  return (
    <div className="relative w-full h-full min-h-[440px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-[#14171C] border border-[#2C333D] text-[#F4F4F2]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A303A] pb-3 text-[12px]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[14px] text-[#F4F4F2]">
            {dressupData.characterName}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#1E823A]/20 text-[#4ADE80] border border-[#1E823A]/40 font-mono-num text-[10.5px]">
            {isCarMode ? 'АВТОГАРАЖ' : 'СТУДИЯ СТИЛЯ'}
          </span>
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
            <svg viewBox="0 0 380 190" className="w-full max-w-[380px] h-auto select-none">
              <defs>
                <linearGradient id="carSky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1B2838" />
                  <stop offset="100%" stopColor="#111822" />
                </linearGradient>
                <linearGradient id="carGlass" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0.85" />
                </linearGradient>
                <linearGradient id="flameGrad" x1="1" y1="0" x2="0" y2="0">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="50%" stopColor="#F97316" />
                  <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Фон гаража / трека */}
              <rect x="0" y="0" width="380" height="190" rx="10" fill="url(#carSky)" />
              <line x1="20" y1="36" x2="360" y2="36" stroke="#2D3D52" strokeWidth="1" strokeDasharray="6 6" />
              <rect x="40" y="16" width="60" height="4" rx="2" fill="#4ADE80" fillOpacity="0.35" />
              <rect x="160" y="16" width="60" height="4" rx="2" fill="#4ADE80" fillOpacity="0.35" />
              <rect x="280" y="16" width="60" height="4" rx="2" fill="#4ADE80" fillOpacity="0.35" />

              {/* Дорожное полотно */}
              <rect x="0" y="138" width="380" height="52" fill="#1E232B" />
              <line x1="0" y1="138" x2="380" y2="138" stroke="#364152" strokeWidth="2" />
              {[24, 96, 168, 240, 312].map((lx) => (
                <rect
                  key={lx}
                  x={lx}
                  y="162"
                  width="38"
                  height="4"
                  rx="2"
                  fill={dressupWon ? '#4ADE80' : '#475569'}
                  fillOpacity={dressupWon ? 0.7 : 0.45}
                />
              ))}

              {/* Тень под болидом */}
              <ellipse cx="192" cy="144" rx="126" ry="9" fill="#090B0E" fillOpacity="0.75" />

              {/* Эффект выхлопа / Турбо-пламя */}
              {isTurbo ? (
                <g>
                  <path d="M56 112 L8 104 L22 114 L4 120 L56 124 Z" fill="url(#flameGrad)" />
                  <path d="M56 114 L24 114 L30 119 L56 121 Z" fill="#E0F2FE" fillOpacity="0.85" />
                </g>
              ) : (
                <circle cx="42" cy="118" r="6" fill={boostTone} fillOpacity="0.35" />
              )}

              {/* Задний спойлер (зависит от кузова) */}
              {isRocketBody ? (
                <path
                  d="M66 96 L48 64 L78 68 L94 94 Z"
                  fill={bodyColor}
                  stroke="#E2E8F0"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                />
              ) : isSprintBody ? (
                <g>
                  <rect x="64" y="76" width="6" height="22" fill="#334155" />
                  <path d="M52 72 L86 76 L84 82 L50 78 Z" fill={bodyColor} stroke="#E2E8F0" strokeOpacity="0.4" />
                </g>
              ) : (
                <path d="M58 88 L78 86 L82 96 L56 96 Z" fill={bodyColor} stroke="#E2E8F0" strokeOpacity="0.35" />
              )}

              {/* Основной кузов болида */}
              <path
                d={
                  isRocketBody
                    ? 'M56 124 L66 96 L124 90 L158 66 L228 66 L278 92 L332 104 L336 126 L296 132 L82 132 Z'
                    : 'M58 124 L68 96 L118 92 L154 68 L226 68 L272 94 L326 106 L330 128 L292 132 L80 132 Z'
                }
                fill={bodyColor}
                stroke="#F8FAFC"
                strokeOpacity="0.45"
                strokeWidth="1.8"
              />

              {/* Нижний аэро-обвес и диффузор */}
              <path d="M62 126 L328 126 L320 134 L70 134 Z" fill="#0F172A" />

              {/* Светящаяся батарея на борту */}
              <rect x="134" y="106" width="96" height="10" rx="5" fill="#0F172A" stroke="#334155" />
              <rect x="137" y="108.5" width={isTurbo ? 88 : 66} height="5" rx="2.5" fill={boostTone} />

              {/* Кабина и лобовое стекло */}
              <path
                d="M152 92 L166 72 L222 72 L258 92 Z"
                fill="url(#carGlass)"
                stroke="#BAE6FD"
                strokeOpacity="0.6"
                strokeWidth="1.4"
              />
              <line x1="196" y1="72" x2="192" y2="92" stroke="#0F172A" strokeWidth="2.5" />

              {/* Фары и стоп-сигнал */}
              <path d="M312 108 L330 110 L328 117 L308 115 Z" fill="#FEF08A" />
              <path d="M330 112 L372 104 L372 126 L330 117 Z" fill="#FEF08A" fillOpacity="0.14" />
              <rect x="57" y="102" width="8" height="12" rx="2" fill="#EF4444" />

              {/* Номер на двери */}
              <rect x="172" y="95" width="32" height="10" rx="3" fill="#0F172A" fillOpacity="0.6" />
              <text x="188" y="103" textAnchor="middle" fill="#F8FAFC" fontSize="8" fontFamily="monospace" fontWeight="bold">
                {activeSkin.code}
              </text>

              {/* Колёсные арки и колёса */}
              {[108, 274].map((wx) => (
                <g key={wx}>
                  <circle cx={wx} cy="130" r="24" fill="#090C10" />
                  <circle
                    cx={wx}
                    cy="130"
                    r="21"
                    fill={wheelTone}
                    stroke={isWinterTire ? '#BAE6FD' : '#475569'}
                    strokeWidth={isWinterTire ? 3 : 2}
                    strokeDasharray={isWinterTire ? '5 4' : undefined}
                  />
                  <circle cx={wx} cy="130" r="12" fill="#CBD5E1" />
                  <circle cx={wx} cy="130" r="5" fill={bodyColor} />
                  <line x1={wx - 10} y1="130" x2={wx + 10} y2="130" stroke="#334155" strokeWidth="2" />
                  <line x1={wx} y1="120" x2={wx} y2="140" stroke="#334155" strokeWidth="2" />
                  <line x1={wx - 7} y1="123" x2={wx + 7} y2="137" stroke="#334155" strokeWidth="1.5" />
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
              {dressupWon ? 'ГОТОВ К СТАРТУ' : 'СБОРКА'}
            </span>
          </div>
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
        </div>
      </div>

      {dressupWon ? (
        <div className="rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span className="text-[#DCFCE7] font-medium">
            {isCarMode
              ? 'Болид собран и выехал на трек! Начислено +25 монет.'
              : 'Образ собран и утверждён! Начислено +25 монет.'}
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
            soundFx.win();
            setDressupWon(true);
            onWin?.();
          }}
          className="w-full h-11 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13.5px] font-semibold cursor-pointer transition-colors"
        >
          {isCarMode ? 'Выехать на трек и проверить болид' : 'Подтвердить комплект'}
        </button>
      )}
    </div>
  );
};
