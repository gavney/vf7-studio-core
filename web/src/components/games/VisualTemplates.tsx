import React from 'react';
import { Plus, RotateCcw, Sparkles, Volume2, Zap } from 'lucide-react';
import type {
  BuilderConfig,
  ClickerConfig,
  ClinicConfig,
  GameManifest,
  HeroSkin,
  MatchConfig,
  MergeConfig,
} from '../../types/game';
import { soundFx } from '../../utils/soundFx';

type QuestConfig = NonNullable<GameManifest['quest']>;

// ---------------------------------------------------------------------------
// 1. CLINIC / DENTIST (Визуальный кабинет врача с HD-персонажами и приборами)
// ---------------------------------------------------------------------------
const PATIENT_SPRITES = [
  '/assets/hd/hd-hero-panda.png',
  '/assets/hd/hd-hero-rabbit.png',
  '/assets/hd/hd-hero-penguin.png',
  '/assets/hd/hd-hero-heroine.png',
];

function toolIconFor(id: string, name: string): string {
  const s = `${id} ${name}`.toLowerCase();
  if (s.includes('thermo') || s.includes('термо') || s.includes('темп')) return '/assets/hd/hd-item-pill-red.png';
  if (s.includes('stetho') || s.includes('стето') || s.includes('серд')) return '/assets/hd/hd-item-heart.png';
  if (s.includes('band') || s.includes('пласт') || s.includes('shield')) return '/assets/hd/hd-item-shield.png';
  if (s.includes('vit') || s.includes('витам') || s.includes('apple')) return '/assets/hd/hd-item-apple.png';
  if (s.includes('brush') || s.includes('щёт')) return '/assets/hd/hd-item-sword-silver.png';
  if (s.includes('mirror') || s.includes('зерк')) return '/assets/hd/hd-item-gem-blue.png';
  if (s.includes('rinse') || s.includes('опол')) return '/assets/hd/hd-item-pill-green.png';
  return '/assets/hd/hd-item-star.png';
}

export const ClinicScene: React.FC<{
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
  activeSkin,
  onWin,
}) => {
  const patient = clinicData.patients[patientIdx] ?? clinicData.patients[0];
  const isDentist = /стомат|зуб/i.test(`${clinicData.clinicName} ${patient.symptom}`);
  const avatar = PATIENT_SPRITES[patientIdx % PATIENT_SPRITES.length];

  const handleApplyTool = (tool: { id: string; name: string; code: string }) => {
    if (clinicWon) return;
    if (tool.id === patient.toolId) {
      soundFx.pickup();
      const nextStreak = clinicStreak + 1;
      setClinicStreak(nextStreak);
      setClinicScore((s) => s + 100 * nextStreak);
      setPatientHealth(100);
      if (patientIdx + 1 >= clinicData.patients.length) {
        setClinicFeedback(`Помощь оказана (${patient.remedy}). Все пациенты здоровы!`);
        setClinicWon(true);
        soundFx.win();
        onWin?.();
      } else {
        setClinicFeedback(`Отлично! ${patient.remedy}. Следующий пациент входит в кабинет.`);
        setTimeout(() => {
          setPatientIdx((i) => i + 1);
          setPatientHealth(40);
          setClinicFeedback(null);
        }, 700);
      }
    } else {
      soundFx.hit();
      setClinicStreak(0);
      setPatientHealth((h) => Math.max(20, h - 10));
      setClinicFeedback(`Не тот инструмент: попробуй ${patient.toolLabel}.`);
    }
  };

  return (
    <div className="relative w-full h-full min-h-[440px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-[#131820] border border-[#2B3340] text-[#F4F4F2] select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#28313E] pb-3 text-[12px]">
        <div className="flex items-center gap-2">
          <img src="/assets/hd/hd-item-heart.png" alt="" className="w-5 h-5 object-contain" />
          <span className="font-semibold text-[14px]">{clinicData.clinicName}</span>
        </div>
        <div className="flex items-center gap-4 font-mono-num">
          <span className="text-[#94A3B8]">
            Серия: <strong className="text-[#4ADE80]">x{Math.max(1, clinicStreak)}</strong>
          </span>
          <span className="text-[#94A3B8]">
            Рейтинг: <strong className="text-white">{clinicScore}</strong>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#1E823A]/20 text-[#4ADE80] border border-[#1E823A]/40">
            Пациент {patientIdx + 1} / {clinicData.patients.length}
          </span>
        </div>
      </div>

      {/* Визуальный кабинет осмотра */}
      <div className="my-auto py-3">
        <div className="bg-gradient-to-br from-[#1C2533] to-[#161C26] border border-[#303B4D] rounded-[14px] p-4 sm:p-5 max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-5 bg-[#121720] border border-[#293342] rounded-[12px] p-4 flex flex-col items-center gap-3 relative overflow-hidden">
            {/* Монитор пульса (ЭКГ) на фоне */}
            <svg viewBox="0 0 180 32" className="w-full h-6 opacity-65">
              <polyline
                fill="none"
                stroke={patientHealth >= 90 ? '#4ADE80' : '#F59E0B'}
                strokeWidth="2"
                points="0,16 32,16 42,6 50,26 58,10 66,16 110,16 120,6 128,26 136,10 144,16 180,16"
              />
            </svg>

            <div className="relative flex items-center justify-center w-24 h-24 rounded-full bg-[#1E2B3C] border-2 border-[#364A63]">
              <img src={avatar} alt={patient.name} className="w-16 h-16 object-contain" />
              <img
                src={isDentist ? '/assets/hd/hd-item-star.png' : '/assets/hd/hd-item-heart.png'}
                alt=""
                className={`w-6 h-6 object-contain absolute -top-1 -right-1 ${
                  patientHealth >= 100 ? 'scale-110' : 'opacity-60 grayscale'
                }`}
              />
            </div>

            <div className="w-full space-y-1">
              <div className="flex justify-between font-mono-num text-[11px] text-[#94A3B8]">
                <span>Самочувствие</span>
                <span className="text-white font-semibold">{patientHealth}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#242D3B] overflow-hidden">
                <div
                  className={`h-full transition-all rounded-full ${
                    patientHealth >= 90 ? 'bg-[#21A038]' : 'bg-[#F59E0B]'
                  }`}
                  style={{ width: `${patientHealth}%` }}
                />
              </div>
            </div>
          </div>

          <div className="sm:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[17px] font-bold text-white">{patient.name}</div>
                <div className="text-[11.5px] text-[#94A3B8]">
                  Врач: {activeSkin.name}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#1E293B] border border-[#334155] font-mono-num text-[10.5px] text-[#4ADE80]">
                {isDentist ? 'КРЕСЛО' : 'ОСМОТР'}
              </span>
            </div>

            <div className="p-3.5 rounded-[10px] bg-[#121720] border border-[#293342] text-[13.5px] text-[#E2E8F0]">
              <span className="text-[#94A3B8] text-[11px] uppercase block mb-0.5">Жалоба пациента</span>
              {patient.symptom}
            </div>

            {clinicFeedback && (
              <div
                className={`px-3.5 py-2.5 rounded-[10px] border text-[12.5px] font-medium ${
                  patientHealth >= 90
                    ? 'bg-[#163825] border-[#2D754A] text-[#BBF7D0]'
                    : 'bg-[#381B1E] border-[#7A3035] text-[#FECACA]'
                }`}
              >
                {clinicFeedback}
              </div>
            )}
          </div>
        </div>
      </div>

      {clinicWon ? (
        <div className="rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-3 flex items-center justify-between text-[13px]">
          <span className="text-[#DCFCE7] font-medium">
            Смена завершена! Рейтинг: {clinicScore}. Начислено +25 монет.
          </span>
          <button
            type="button"
            onClick={() => {
              setPatientIdx(0);
              setClinicFeedback(null);
              setClinicScore(0);
              setClinicStreak(0);
              setPatientHealth(40);
              setClinicWon(false);
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#21A038] text-white text-[12px] font-semibold cursor-pointer"
          >
            Новый приём
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="text-[11.5px] text-[#94A3B8]">
            Выберите подходящий инструмент для лечения:
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {clinicData.tools.map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => handleApplyTool(tool)}
                className="p-2.5 rounded-[10px] bg-[#1C2431] border border-[#323E50] hover:border-[#4ADE80] hover:bg-[#232D3D] flex items-center gap-2.5 text-left cursor-pointer transition-colors"
              >
                <span className="w-9 h-9 rounded-[8px] bg-[#121720] border border-[#2B3544] flex items-center justify-center shrink-0">
                  <img
                    src={toolIconFor(tool.id, tool.name)}
                    alt={tool.name}
                    className="w-6 h-6 object-contain"
                  />
                </span>
                <span className="text-[12.5px] font-medium leading-tight text-white">
                  {tool.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 2. CLICKER (Пекарня / Энерго-кликер с реальным пончиком, печью и апгрейдами)
// ---------------------------------------------------------------------------
export const ClickerScene: React.FC<{
  clickerData: ClickerConfig;
  clickScore: number;
  setClickScore: React.Dispatch<React.SetStateAction<number>>;
  perClick: number;
  setPerClick: React.Dispatch<React.SetStateAction<number>>;
  perSec: number;
  setPerSec: React.Dispatch<React.SetStateAction<number>>;
  upgradeLevels: Record<string, number>;
  setUpgradeLevels: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  comboMeter: number;
  setComboMeter: React.Dispatch<React.SetStateAction<number>>;
  bonusVisible: boolean;
  setBonusVisible: React.Dispatch<React.SetStateAction<boolean>>;
  clickWon: boolean;
  setClickWon: React.Dispatch<React.SetStateAction<boolean>>;
  clickPopups: Array<{ id: number; text: string; x: number; y: number }>;
  setClickPopups: React.Dispatch<
    React.SetStateAction<Array<{ id: number; text: string; x: number; y: number }>>
  >;
  onWin?: () => void;
}> = ({
  clickerData,
  clickScore,
  setClickScore,
  perClick,
  setPerClick,
  perSec,
  setPerSec,
  upgradeLevels,
  setUpgradeLevels,
  comboMeter,
  setComboMeter,
  bonusVisible,
  setBonusVisible,
  clickWon,
  setClickWon,
  clickPopups,
  setClickPopups,
  onWin,
}) => {
  const progress = Math.min(100, Math.round((clickScore / clickerData.targetScore) * 100));
  const comboMult = comboMeter >= 75 ? 3 : comboMeter >= 35 ? 2 : 1;
  const isBakery = /пек|бул|donut|понч|хлеб/i.test(
    `${clickerData.resourceName} ${clickerData.upgrades.map((u) => u.name).join(' ')}`,
  );
  const mainAsset = isBakery ? '/assets/hd/hd-item-donut.png' : '/assets/hd/hd-item-bolt.png';

  const handleTap = () => {
    if (clickWon) return;
    soundFx.click();
    const gain = perClick * comboMult;
    setComboMeter((c) => Math.min(100, c + 12));
    const popId = Date.now() + Math.random();
    const px = (Math.random() - 0.5) * 100;
    const py = -20 - Math.random() * 25;
    setClickPopups((p) => [...p.slice(-5), { id: popId, text: `+${gain}`, x: px, y: py }]);
    setTimeout(() => {
      setClickPopups((p) => p.filter((x) => x.id !== popId));
    }, 650);

    setClickScore((prev) => {
      const next = prev + gain;
      if (next >= clickerData.targetScore) {
        setClickWon(true);
        soundFx.win();
        onWin?.();
      }
      return next;
    });
  };

  const handleBonusSpark = () => {
    if (clickWon || !bonusVisible) return;
    soundFx.pickup();
    setBonusVisible(false);
    const bonus = Math.max(10, perClick * 8);
    setClickScore((prev) => {
      const next = prev + bonus;
      if (next >= clickerData.targetScore) {
        setClickWon(true);
        soundFx.win();
        onWin?.();
      }
      return next;
    });
  };

  const getUpgradeCost = (up: ClickerConfig['upgrades'][number]) => {
    const lvl = upgradeLevels[up.id] ?? 0;
    return Math.round(up.cost * Math.pow(1.35, lvl));
  };

  const buyUpgrade = (up: ClickerConfig['upgrades'][number]) => {
    const cost = getUpgradeCost(up);
    if (clickScore < cost || clickWon) return;
    soundFx.pickup();
    setClickScore((s) => s - cost);
    setPerClick((c) => c + up.perClick);
    setPerSec((s) => s + up.perSec);
    setUpgradeLevels((prev) => ({ ...prev, [up.id]: (prev[up.id] ?? 0) + 1 }));
  };

  const upgradeIcons = [
    '/assets/hd/hd-item-star.png',
    '/assets/hd/hd-decor-torch.png',
    '/assets/hd/hd-hero-robot.png',
  ];

  return (
    <div className="relative w-full h-full min-h-[440px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-gradient-to-b from-[#1B1722] to-[#141418] border border-[#302B3B] text-[#F4F4F2] select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2736] pb-3 text-[12px]">
        <div className="flex items-center gap-2 font-mono-num">
          <img src={mainAsset} alt="" className="w-5 h-5 object-contain" />
          <span className="text-[#CBD5E1]">
            {clickerData.resourceName}:{' '}
            <b className="text-white text-[15px]">{clickScore}</b> / {clickerData.targetScore}
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono-num">
          <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#FACC15]">
            Комбо x{comboMult}
          </span>
          <span className="text-[#4ADE80]">
            +{perClick * comboMult}/клик · +{perSec}/сек
          </span>
        </div>
      </div>

      {/* Прогресс-бар цели + комбо */}
      <div className="grid grid-cols-12 gap-2 mt-3 items-center">
        <div className="col-span-9 h-3 rounded-full bg-[#24202C] overflow-hidden border border-[#383145]">
          <div
            className="h-full bg-gradient-to-r from-[#1E823A] to-[#4ADE80] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="col-span-3 h-3 rounded-full bg-[#24202C] overflow-hidden border border-[#383145]">
          <div
            className="h-full bg-[#F59E0B] transition-all"
            style={{ width: `${comboMeter}%` }}
          />
        </div>
      </div>

      {/* Центральный стенд клика */}
      <div className="my-auto flex flex-col items-center justify-center gap-3 py-4 relative">
        {bonusVisible && !clickWon && (
          <button
            type="button"
            onClick={handleBonusSpark}
            className="px-3.5 py-1.5 rounded-full bg-[#FACC15] text-[#141413] font-mono-num text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shadow-lg animate-bounce"
          >
            <Zap className="w-3.5 h-3.5" />
            Золотой бонус +{Math.max(10, perClick * 8)}
          </button>
        )}

        <div className="relative flex items-center justify-center">
          {clickPopups.map((pop) => (
            <span
              key={pop.id}
              className="pointer-events-none absolute left-1/2 top-0 font-mono-num text-[16px] font-bold text-[#4ADE80] z-10"
              style={{ transform: `translate(${pop.x}px, ${pop.y}px)` }}
            >
              {pop.text}
            </span>
          ))}
          <button
            type="button"
            onClick={handleTap}
            className="w-40 h-40 rounded-full bg-gradient-to-br from-[#2B2238] via-[#221D2D] to-[#1A1624] hover:brightness-110 active:scale-95 border-2 border-[#4ADE80]/50 shadow-[0_0_40px_rgba(33,160,56,0.18)] flex flex-col items-center justify-center gap-1 cursor-pointer transition-transform"
          >
            <img src={mainAsset} alt={clickerData.resourceName} className="w-20 h-20 object-contain drop-shadow-md" />
            <span className="font-mono-num text-[13px] font-bold text-[#4ADE80]">
              +{perClick * comboMult}
            </span>
          </button>
        </div>

        <span className="text-[12px] text-[#94A3B8]">
          Нажимайте на {clickerData.resourceName.toLowerCase()} для комбо x3 и покупайте улучшения снизу
        </span>
      </div>

      {clickWon ? (
        <div className="rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-3 flex items-center justify-between text-[13px]">
          <span className="text-[#DCFCE7]">Цель {clickerData.targetScore} достигнута! Начислено +25 монет.</span>
          <button
            type="button"
            onClick={() => {
              setClickScore(0);
              setPerClick(clickerData.basePerClick);
              setPerSec(0);
              setUpgradeLevels({});
              setComboMeter(0);
              setClickWon(false);
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#21A038] text-white text-[12px] font-semibold cursor-pointer"
          >
            Сброс
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {clickerData.upgrades.map((up, idx) => {
            const cost = getUpgradeCost(up);
            const lvl = upgradeLevels[up.id] ?? 0;
            const canBuy = clickScore >= cost;
            return (
              <button
                key={up.id}
                type="button"
                disabled={!canBuy}
                onClick={() => buyUpgrade(up)}
                className={`p-2.5 rounded-[10px] border flex items-center gap-2.5 text-left transition-colors ${
                  canBuy
                    ? 'bg-[#221E2C] border-[#433A54] hover:border-[#4ADE80] cursor-pointer'
                    : 'bg-[#18151F] border-[#2A2535] opacity-55 cursor-not-allowed'
                }`}
              >
                <span className="w-9 h-9 rounded-[8px] bg-[#14111A] border border-[#322B40] flex items-center justify-center shrink-0">
                  <img src={upgradeIcons[idx % upgradeIcons.length]} alt="" className="w-6 h-6 object-contain" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[12.5px] font-semibold truncate">{up.name}</span>
                    <span className="font-mono-num text-[10px] text-[#94A3B8]">Ур.{lvl}</span>
                  </div>
                  <div className="font-mono-num text-[11px] text-[#4ADE80] mt-0.5">
                    {cost} · {up.perClick > 0 ? `+${up.perClick}/кл` : `+${up.perSec}/с`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. MATCH (Карточки с реальными HD-предметами сокровищницы)
// ---------------------------------------------------------------------------
const MATCH_ICONS = [
  '/assets/hd/hd-item-key-yellow.png',
  '/assets/hd/hd-item-gem-red.png',
  '/assets/hd/hd-item-crown.png',
  '/assets/hd/hd-item-chest.png',
  '/assets/hd/hd-item-star.png',
  '/assets/hd/hd-item-gem-blue.png',
  '/assets/hd/hd-item-shield.png',
  '/assets/hd/hd-item-medal.png',
];

function iconForMatchCard(code: string, idx: number): string {
  const c = code.toLowerCase();
  if (c.includes('key') || c.includes('кл')) return '/assets/hd/hd-item-key-yellow.png';
  if (c.includes('gem') || c.includes('ру') || c.includes('кр')) return '/assets/hd/hd-item-gem-red.png';
  if (c.includes('map') || c.includes('карт')) return '/assets/hd/hd-item-star.png';
  if (c.includes('orb') || c.includes('сф')) return '/assets/hd/hd-item-gem-blue.png';
  if (c.includes('clk') || c.includes('час')) return '/assets/hd/hd-item-medal.png';
  return MATCH_ICONS[idx % MATCH_ICONS.length];
}

export const MatchScene: React.FC<{
  matchData: MatchConfig;
  matchCards: Array<{ idx: number; code: string; label: string; tone: string; matched: boolean }>;
  setMatchCards: React.Dispatch<
    React.SetStateAction<Array<{ idx: number; code: string; label: string; tone: string; matched: boolean }>>
  >;
  openIndices: number[];
  setOpenIndices: React.Dispatch<React.SetStateAction<number[]>>;
  matchMoves: number;
  setMatchMoves: React.Dispatch<React.SetStateAction<number>>;
  matchStreak: number;
  setMatchStreak: React.Dispatch<React.SetStateAction<number>>;
  matchWon: boolean;
  setMatchWon: React.Dispatch<React.SetStateAction<boolean>>;
  onWin?: () => void;
}> = ({
  matchData,
  matchCards,
  setMatchCards,
  openIndices,
  setOpenIndices,
  matchMoves,
  setMatchMoves,
  matchStreak,
  setMatchStreak,
  matchWon,
  setMatchWon,
  onWin,
}) => {
  const matchedCount = matchCards.filter((c) => c.matched).length / 2;

  const uniqueCodes = Array.from(new Set(matchCards.map((c) => c.code)));

  const handleCardClick = (pos: number) => {
    if (matchWon || matchCards[pos]?.matched || openIndices.includes(pos)) return;
    if (openIndices.length === 2) return;
    soundFx.click();
    const nextOpen = [...openIndices, pos];
    setOpenIndices(nextOpen);

    if (nextOpen.length === 2) {
      setMatchMoves((m) => m + 1);
      const [a, b] = nextOpen;
      if (matchCards[a].code === matchCards[b].code) {
        soundFx.pickup();
        setMatchStreak((s) => s + 1);
        setTimeout(() => {
          setMatchCards((prev) => {
            const updated = prev.map((c, idx) =>
              idx === a || idx === b ? { ...c, matched: true } : c,
            );
            if (updated.every((c) => c.matched)) {
              setMatchWon(true);
              soundFx.win();
              onWin?.();
            }
            return updated;
          });
          setOpenIndices([]);
        }, 240);
      } else {
        setMatchStreak(0);
        setTimeout(() => setOpenIndices([]), 520);
      }
    }
  };

  const stars =
    matchMoves <= matchData.targetPairs + 3
      ? '★★★'
      : matchMoves <= matchData.targetPairs + 7
        ? '★★☆'
        : '★☆☆';

  return (
    <div className="relative w-full h-full min-h-[440px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-gradient-to-b from-[#1A2029] to-[#12161D] border border-[#2C3644] text-[#F4F4F2] select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#293240] pb-3 text-[12px]">
        <span className="font-mono-num text-[#CBD5E1]">
          Найденные пары: <strong className="text-white">{matchedCount}</strong> / {matchData.targetPairs}
        </span>
        <div className="flex items-center gap-4 font-mono-num">
          <span className="text-[#94A3B8]">
            Ходы: <strong className="text-white">{matchMoves}</strong>
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#1E823A]/20 text-[#4ADE80] border border-[#1E823A]/40">
            Серия x{Math.max(1, matchStreak)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 my-auto py-4 max-w-xl mx-auto w-full">
        {matchCards.map((card, pos) => {
          const revealed = card.matched || openIndices.includes(pos);
          const codeIdx = Math.max(0, uniqueCodes.indexOf(card.code));
          const iconSrc = iconForMatchCard(card.code, codeIdx);
          return (
            <button
              key={card.idx}
              type="button"
              onClick={() => handleCardClick(pos)}
              className={`h-24 rounded-[12px] border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                card.matched
                  ? 'bg-[#1A3526] border-[#4ADE80] text-[#DCFCE7]'
                  : revealed
                    ? 'bg-[#222B38] border-[#38BDF8] text-white scale-[1.02]'
                    : 'bg-gradient-to-br from-[#1F2734] to-[#171D28] border-[#333F52] hover:border-[#4ADE80]'
              }`}
            >
              {revealed ? (
                <>
                  <img src={iconSrc} alt={card.label} className="w-10 h-10 object-contain" />
                  <span className="text-[11px] font-medium text-[#E2E8F0]">{card.label}</span>
                </>
              ) : (
                <Sparkles className="w-5 h-5 text-[#4ADE80]/45" />
              )}
            </button>
          );
        })}
      </div>

      {matchWon && (
        <div className="rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-3 flex items-center justify-between text-[13px]">
          <span className="text-[#DCFCE7]">
            Все пары найдены за {matchMoves} ходов ({stars}). Начислено +25 монет.
          </span>
          <button
            type="button"
            onClick={() => {
              setMatchCards((prev) => prev.map((c) => ({ ...c, matched: false })));
              setOpenIndices([]);
              setMatchMoves(0);
              setMatchStreak(0);
              setMatchWon(false);
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#21A038] text-white text-[12px] font-semibold cursor-pointer"
          >
            Заново
          </button>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4. BUILDER (Визуальная ферма/стройка 3x3 на зелёном лугу с HD-постройками)
// ---------------------------------------------------------------------------
function buildingSprite(id: string, isGoal: boolean): string {
  const s = id.toLowerCase();
  if (isGoal || s.includes('barn') || s.includes('house') || s.includes('base')) {
    return '/assets/hd/hd-obj-house.png';
  }
  if (s.includes('gh') || s.includes('green') || s.includes('тепл') || s.includes('flower')) {
    return '/assets/hd/hd-decor-flower-red.png';
  }
  if (s.includes('bed') || s.includes('гряд') || s.includes('farm')) {
    return '/assets/hd/hd-decor-bush.png';
  }
  return '/assets/hd/hd-decor-tree-green.png';
}

export const BuilderScene: React.FC<{
  builderData: BuilderConfig;
  resources: number;
  setResources: React.Dispatch<React.SetStateAction<number>>;
  plots: Array<string | null>;
  setPlots: React.Dispatch<React.SetStateAction<Array<string | null>>>;
  selectedBuildingId: string;
  setSelectedBuildingId: React.Dispatch<React.SetStateAction<string>>;
  builderWon: boolean;
  setBuilderWon: React.Dispatch<React.SetStateAction<boolean>>;
  onWin?: () => void;
}> = ({
  builderData,
  resources,
  setResources,
  plots,
  setPlots,
  selectedBuildingId,
  setSelectedBuildingId,
  builderWon,
  setBuilderWon,
  onWin,
}) => {
  const selectedB =
    builderData.buildings.find((b) => b.id === selectedBuildingId) ?? builderData.buildings[0];
  const totalIncome = plots.reduce((acc, bId) => {
    const b = builderData.buildings.find((x) => x.id === bId);
    return acc + (b?.income ?? 0);
  }, 0);

  const handlePlotClick = (idx: number) => {
    if (builderWon) return;
    if (plots[idx] !== null) {
      const existing = builderData.buildings.find((b) => b.id === plots[idx]);
      if (existing) {
        soundFx.click();
        setResources((r) => r + Math.floor(existing.cost * 0.5));
        setPlots((prev) => prev.map((v, i) => (i === idx ? null : v)));
      }
      return;
    }
    if (resources < selectedB.cost) {
      soundFx.hit();
      return;
    }
    soundFx.pickup();
    setResources((r) => r - selectedB.cost);
    setPlots((prev) => prev.map((val, i) => (i === idx ? selectedB.id : val)));
    if (selectedB.isGoal) {
      soundFx.win();
      setBuilderWon(true);
      onWin?.();
    }
  };

  return (
    <div className="relative w-full h-full min-h-[440px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-gradient-to-b from-[#17281D] to-[#111C15] border border-[#2C4434] text-[#F4F4F2] select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#283F30] pb-3 text-[12px]">
        <div className="flex items-center gap-3 font-mono-num">
          <span className="flex items-center gap-1.5 text-[#E2E8F0]">
            <img src="/assets/hd/hd-item-apple.png" alt="" className="w-5 h-5 object-contain" />
            {builderData.resourceLabel}: <b className="text-white text-[15px]">{resources}</b>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#1E823A]/25 text-[#4ADE80] border border-[#1E823A]/40">
            +{totalIncome} / 1.5с
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            soundFx.click();
            setResources((r) => r + 6);
          }}
          className="px-3.5 py-1.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[12px] font-semibold cursor-pointer"
        >
          + Собрать урожай (+6)
        </button>
      </div>

      {/* Изометрическая 3x3 поляна */}
      <div className="my-auto py-3 flex flex-col items-center gap-2">
        <div className="grid grid-cols-3 gap-2.5 p-3 rounded-[16px] bg-[#213B29] border-2 border-[#365D42] max-w-[360px] w-full shadow-inner">
          {plots.map((bId, idx) => {
            const b = builderData.buildings.find((x) => x.id === bId);
            return (
              <button
                key={idx}
                type="button"
                title={b ? 'Нажми для сноса (+50%)' : 'Поставить постройку'}
                onClick={() => handlePlotClick(idx)}
                className={`h-24 rounded-[12px] border-2 flex flex-col items-center justify-center gap-1 cursor-pointer transition-all relative overflow-hidden ${
                  b
                    ? b.isGoal
                      ? 'bg-[#255234] border-[#4ADE80] text-white'
                      : 'bg-[#294A34] border-[#4B7F5B] hover:border-[#FCA5A5]'
                    : 'bg-[#1B3122] border-dashed border-[#3C664A] hover:border-[#4ADE80]'
                }`}
              >
                {b ? (
                  <>
                    <img
                      src={buildingSprite(b.id, Boolean(b.isGoal))}
                      alt={b.name}
                      className="w-11 h-11 object-contain drop-shadow"
                    />
                    <span className="text-[10.5px] font-medium text-[#DCFCE7] px-1 truncate max-w-full">
                      {b.name}
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] text-[#78B98D]/70 font-mono-num">+ Земля</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {builderWon ? (
        <div className="rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-3 flex items-center justify-between text-[13px]">
          <span className="text-[#DCFCE7]">Построен {selectedB.name}! Ферма процветает (+25 мон).</span>
          <button
            type="button"
            onClick={() => {
              setResources(builderData.startResources);
              setPlots(Array(9).fill(null));
              setBuilderWon(false);
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#21A038] text-white text-[12px] font-semibold cursor-pointer"
          >
            Заново
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {builderData.buildings.map((b) => {
            const active = selectedBuildingId === b.id;
            const affordable = resources >= b.cost;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBuildingId(b.id)}
                className={`p-2.5 rounded-[10px] border flex items-center gap-2.5 text-left cursor-pointer ${
                  active
                    ? 'bg-[#22462E] border-[#4ADE80]'
                    : 'bg-[#192A1F] border-[#2E4A38]'
                } ${!affordable ? 'opacity-65' : ''}`}
              >
                <img
                  src={buildingSprite(b.id, Boolean(b.isGoal))}
                  alt={b.name}
                  className="w-8 h-8 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold truncate">{b.name}</div>
                  <div className="font-mono-num text-[11px] text-[#4ADE80]">
                    {b.cost} · {b.isGoal ? 'Финал' : `+${b.income}/т`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 5. QUEST (Сюжетная сцена с иллюстрированным задником и HD-персонажами)
// ---------------------------------------------------------------------------
export const QuestScene: React.FC<{
  questData: QuestConfig;
  currentNodeId: string;
  setCurrentNodeId: React.Dispatch<React.SetStateAction<string>>;
  inventory: string[];
  setInventory: React.Dispatch<React.SetStateAction<string[]>>;
  questSteps: number;
  setQuestSteps: React.Dispatch<React.SetStateAction<number>>;
  activeSkin: HeroSkin;
  compact?: boolean;
  onWin?: () => void;
}> = ({
  questData,
  currentNodeId,
  setCurrentNodeId,
  inventory,
  setInventory,
  questSteps,
  setQuestSteps,
  activeSkin,
  compact,
  onWin,
}) => {
  const node = questData.nodes[currentNodeId] ?? Object.values(questData.nodes)[0];

  const handleChoice = (choice: NonNullable<typeof node.choices>[number]) => {
    soundFx.click();
    if (choice.requiresItem && !inventory.includes(choice.requiresItem)) {
      const loseNode = Object.entries(questData.nodes).find(([, n]) => n.ending === 'lose');
      if (loseNode) setCurrentNodeId(loseNode[0]);
      return;
    }
    if (choice.givesItem && !inventory.includes(choice.givesItem)) {
      soundFx.pickup();
      setInventory((prev) => [...prev, choice.givesItem!]);
    }
    const nextNode = questData.nodes[choice.to];
    setCurrentNodeId(choice.to);
    setQuestSteps((s) => s + 1);
    if (nextNode?.ending === 'win') {
      soundFx.win();
      onWin?.();
    }
  };

  const sceneLower = `${node.scene} ${node.dialog}`.toLowerCase();
  const isSpace = /косм|орбит|звёзд|кораб|планет|кратер|гейл|стыков|отсек|шлюз|станц|марс|луна/.test(sceneLower);
  const bgHero = isSpace ? '/assets/hd/hd-hero-ship-blue.png' : '/assets/hd/hd-hero-adventurer.png';
  const bgProp = isSpace ? '/assets/hd/hd-item-star.png' : '/assets/hd/hd-decor-tree-green.png';

  return (
    <div className="relative w-full h-full min-h-[440px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-[#121620] border border-[#2C3544] text-[#F4F4F2]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#28303E] text-[12px]">
        <div className="flex items-center gap-3 font-mono-num text-[#CBD5E1]">
          <span>Локация: <strong className="text-white">{node.scene}</strong></span>
          <span className="text-[#4ADE80]">Шаг {questSteps}</span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {inventory.length > 0 ? (
            inventory.map((item) => (
              <span
                key={item}
                className="px-2.5 py-0.5 rounded-full bg-[#1E3B2B] border border-[#2E6A47] text-[#BBF7D0] text-[11px] font-medium flex items-center gap-1"
              >
                <img src="/assets/hd/hd-item-key-yellow.png" alt="" className="w-3.5 h-3.5 object-contain" />
                {item}
              </span>
            ))
          ) : (
            <span className="text-[11px] text-[#64748B]">Инвентарь пуст</span>
          )}
        </div>
      </div>

      {/* Иллюстрированная сцена */}
      <div className={`my-auto ${compact ? 'py-2' : 'py-3'} max-w-2xl mx-auto w-full space-y-3`}>
        <div
          className={`relative h-36 rounded-[14px] border border-[#2E3A4D] overflow-hidden flex items-center justify-between px-8 ${
            isSpace
              ? 'bg-gradient-to-b from-[#0D162B] via-[#131F3D] to-[#1A2644]'
              : 'bg-gradient-to-b from-[#1A2F28] via-[#213B31] to-[#17261E]'
          }`}
        >
          {/* Декор фона */}
          {isSpace ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-white/70 absolute top-5 left-12" />
              <span className="w-1 h-1 rounded-full bg-white/50 absolute top-8 left-1/2" />
              <span className="w-2 h-2 rounded-full bg-[#38BDF8]/60 absolute top-6 right-24" />
            </>
          ) : (
            <div className="absolute bottom-0 inset-x-0 h-5 bg-[#26422F] border-t border-[#3B6B4A]" />
          )}
          <img src={bgHero} alt={activeSkin.name} className="w-16 h-16 object-contain z-10 drop-shadow-lg" />
          <img src={bgProp} alt="" className="w-14 h-14 object-contain z-10 drop-shadow-lg" />
        </div>

        <div className="bg-[#1A212D] border border-[#303B4E] rounded-[12px] p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono-num uppercase tracking-wider text-[#4ADE80]">
            <span>{node.speaker}</span>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  const utter = new SpeechSynthesisUtterance(node.dialog);
                  utter.lang = 'ru-RU';
                  window.speechSynthesis.speak(utter);
                }
              }}
              className="px-2.5 py-0.5 rounded-full bg-[#121720] border border-[#334155] hover:border-[#4ADE80] text-[#E2E8F0] normal-case flex items-center gap-1 cursor-pointer"
            >
              <Volume2 className="w-3 h-3" />
              Озвучить
            </button>
          </div>
          <p className="text-[14.5px] text-white leading-relaxed">{node.dialog}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2 max-w-2xl mx-auto w-full">
        {node.ending ? (
          <button
            type="button"
            onClick={() => {
              setCurrentNodeId(questData.start);
              setInventory([]);
              setQuestSteps(1);
            }}
            className="w-full py-2.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {node.ending === 'win' ? 'Финал пройден (+25 мон). Начать сначала' : 'Тупик. Вернуться к началу'}
          </button>
        ) : (
          node.choices?.map((ch) => {
            const locked = ch.requiresItem && !inventory.includes(ch.requiresItem);
            return (
              <button
                key={ch.text}
                type="button"
                onClick={() => handleChoice(ch)}
                className={`w-full py-2.5 px-4 rounded-[10px] text-[13px] font-medium flex items-center justify-between border transition-colors cursor-pointer ${
                  locked
                    ? 'bg-[#1D222B] text-[#64748B] border-[#2C3340]'
                    : 'bg-[#F8FAFC] text-[#141E18] border-[#CBD5E1] hover:bg-[#E2F8EA] hover:border-[#21A038]'
                }`}
              >
                <span>{ch.text}</span>
                {ch.requiresItem && (
                  <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-full bg-[#E2E8F0] text-[#141E18]">
                    {locked ? `Нужен: ${ch.requiresItem}` : 'Доступно'}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 6. MERGE (Оранжерея / Алхимия слияния с HD-артефактами)
// ---------------------------------------------------------------------------
const MERGE_TIER_ICONS = [
  '/assets/hd/hd-decor-flower-blue.png',
  '/assets/hd/hd-decor-flower-red.png',
  '/assets/hd/hd-decor-bush.png',
  '/assets/hd/hd-item-gem-green.png',
  '/assets/hd/hd-item-gem-red.png',
  '/assets/hd/hd-item-crown.png',
];

export const MergeScene: React.FC<{
  mergeData: MergeConfig;
  board: Array<number | null>;
  setBoard: React.Dispatch<React.SetStateAction<Array<number | null>>>;
  selectedSlot: number | null;
  setSelectedSlot: React.Dispatch<React.SetStateAction<number | null>>;
  mergeScore: number;
  setMergeScore: React.Dispatch<React.SetStateAction<number>>;
  mergeEnergy: number;
  setMergeEnergy: React.Dispatch<React.SetStateAction<number>>;
  mergeWon: boolean;
  setMergeWon: React.Dispatch<React.SetStateAction<boolean>>;
  onWin?: () => void;
}> = ({
  mergeData,
  board,
  setBoard,
  selectedSlot,
  setSelectedSlot,
  mergeScore,
  setMergeScore,
  mergeEnergy,
  setMergeEnergy,
  mergeWon,
  setMergeWon,
  onWin,
}) => {
  const handleSlotClick = (idx: number) => {
    if (mergeWon) return;
    const val = board[idx];
    if (selectedSlot === null) {
      if (val !== null) {
        soundFx.click();
        setSelectedSlot(idx);
      }
      return;
    }
    if (selectedSlot === idx) {
      setSelectedSlot(null);
      return;
    }
    const prevVal = board[selectedSlot];
    if (prevVal !== null && val === prevVal && prevVal < mergeData.targetLevel) {
      const nextLevel = prevVal + 1;
      const nextBoard = [...board];
      nextBoard[selectedSlot] = null;
      nextBoard[idx] = nextLevel;
      setBoard(nextBoard);
      setSelectedSlot(null);
      setMergeScore((s) => s + nextLevel * 25);
      soundFx.pickup();
      if (nextLevel >= mergeData.targetLevel) {
        setMergeWon(true);
        soundFx.win();
        onWin?.();
      }
    } else if (val === null && prevVal !== null) {
      const nextBoard = [...board];
      nextBoard[idx] = prevVal;
      nextBoard[selectedSlot] = null;
      setBoard(nextBoard);
      setSelectedSlot(null);
    } else {
      setSelectedSlot(val !== null ? idx : null);
    }
  };

  const spawnItem = () => {
    const emptyIdx = board.findIndex((x) => x === null);
    if (emptyIdx === -1 || mergeEnergy <= 0) return;
    soundFx.click();
    const nextBoard = [...board];
    nextBoard[emptyIdx] = 1;
    setBoard(nextBoard);
    setMergeEnergy((e) => Math.max(0, e - 1));
  };

  const targetItem = mergeData.items[mergeData.items.length - 1];

  return (
    <div className="relative w-full h-full min-h-[440px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-gradient-to-b from-[#172522] to-[#111917] border border-[#2C423B] text-[#F4F4F2]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#273B35] text-[12px]">
        <div className="flex items-center gap-2 flex-wrap">
          {mergeData.items.map((it, i) => (
            <span key={it.level} className="flex items-center gap-1 text-[11px]">
              <img
                src={MERGE_TIER_ICONS[(it.level - 1) % MERGE_TIER_ICONS.length]}
                alt={it.name}
                className="w-5 h-5 object-contain"
              />
              {i < mergeData.items.length - 1 && <span className="text-[#64748B]">→</span>}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-3 font-mono-num">
          <span className="text-[#4ADE80]">Энергия: {mergeEnergy}/10</span>
          <span className="text-white">Очки: {mergeScore}</span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2.5 my-auto py-4 max-w-lg mx-auto w-full">
        {board.map((lvl, idx) => {
          const item = mergeData.items.find((i) => i.level === lvl);
          const isSelected = selectedSlot === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleSlotClick(idx)}
              className={`h-24 rounded-[12px] flex flex-col items-center justify-center gap-1 border-2 transition-all cursor-pointer ${
                item
                  ? 'bg-[#1D2F2A] border-[#3B5E53] hover:border-[#4ADE80]'
                  : 'bg-[#15221E] border-dashed border-[#2C453E]'
              } ${isSelected ? 'ring-2 ring-[#4ADE80] border-[#4ADE80] scale-[1.03]' : ''}`}
            >
              {item ? (
                <>
                  <img
                    src={MERGE_TIER_ICONS[(item.level - 1) % MERGE_TIER_ICONS.length]}
                    alt={item.name}
                    className="w-10 h-10 object-contain drop-shadow"
                  />
                  <span className="text-[10.5px] text-[#E2E8F0] font-medium truncate max-w-full px-1">
                    {item.name}
                  </span>
                </>
              ) : (
                <span className="font-mono-num text-[#3D5E54] text-[12px]">·</span>
              )}
            </button>
          );
        })}
      </div>

      {mergeWon ? (
        <div className="rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-3 flex items-center justify-between text-[13px]">
          <span className="text-[#DCFCE7]">
            Синтез завершён ({targetItem.name})! Очки: {mergeScore}. +25 монет.
          </span>
          <button
            type="button"
            onClick={() => {
              setBoard([1, 1, 2, null, 1, null, 2, null, 1, null, null, null]);
              setMergeScore(0);
              setMergeEnergy(8);
              setMergeWon(false);
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#21A038] text-white text-[12px] font-semibold cursor-pointer"
          >
            Сброс
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={spawnItem}
            disabled={!board.includes(null) || mergeEnergy <= 0}
            className="col-span-3 py-2.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Plus className="w-4 h-4" />
            Вырастить «{mergeData.items[0].name}» (-1 эн.)
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setMergeEnergy((e) => Math.min(10, e + 3));
            }}
            className="py-2.5 rounded-full bg-[#1D2F2A] border border-[#3B5E53] hover:border-[#4ADE80] text-[12px] font-medium cursor-pointer"
          >
            +3 энергии
          </button>
        </div>
      )}
    </div>
  );
};
