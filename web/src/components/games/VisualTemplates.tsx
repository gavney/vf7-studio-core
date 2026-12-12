import React from 'react';
import { RotateCcw, Sparkles, Volume2, Zap } from 'lucide-react';
import type {
  BuilderConfig,
  ClickerConfig,
  ClinicConfig,
  GameManifest,
  HeroSkin,
  MatchConfig,
  MergeConfig,
} from '../../types/game';
import { MEME_POOL } from '../../data/memes';
import { soundFx } from '../../utils/soundFx';
import { ClinicRealisticScene } from './ClinicRealisticScene';
import { HayDayFarmScene } from './HayDayFarmScene';

type QuestConfig = NonNullable<GameManifest['quest']>;

// ---------------------------------------------------------------------------
// 1. CLINIC / DENTIST (Детализированный кабинет врача и дантиста)
// ---------------------------------------------------------------------------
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
}> = (props) => <ClinicRealisticScene {...props} />;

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
  const [stage, setStage] = React.useState(1);
  const [prestigeMult, setPrestigeMult] = React.useState(1);
  const currentTarget = Math.round(clickerData.targetScore * Math.pow(3.2, stage - 1));
  const progress = Math.min(100, Math.round((clickScore / currentTarget) * 100));
  const comboMult = comboMeter >= 75 ? 3 : comboMeter >= 35 ? 2 : 1;
  const isBakery = /пек|бул|donut|понч|хлеб/i.test(
    `${clickerData.resourceName} ${clickerData.upgrades.map((u) => u.name).join(' ')}`,
  );
  const mainAsset = isBakery ? '/assets/hd/hd-item-donut.png' : '/assets/hd/hd-item-bolt.png';

  const handleTap = () => {
    soundFx.click();
    const gain = perClick * comboMult * prestigeMult;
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
      if (next >= currentTarget && !clickWon) {
        setClickWon(true);
        soundFx.win();
        onWin?.();
      }
      return next;
    });
  };

  const handleBonusSpark = () => {
    if (!bonusVisible) return;
    soundFx.pickup();
    setBonusVisible(false);
    const bonus = Math.max(10, perClick * 10 * prestigeMult);
    setClickScore((prev) => {
      const next = prev + bonus;
      if (next >= currentTarget && !clickWon) {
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
    if (clickScore < cost) return;
    soundFx.pickup();
    setClickScore((s) => s - cost);
    setPerClick((c) => c + up.perClick);
    setPerSec((s) => s + up.perSec);
    setUpgradeLevels((prev) => ({ ...prev, [up.id]: (prev[up.id] ?? 0) + 1 }));
  };

  const extraUpgrades: ClickerConfig['upgrades'] = stage >= 2
    ? [
        { id: 'u_conv', name: 'Конвейер теста', cost: 260, perClick: 12, perSec: 18 },
        { id: 'u_chef', name: 'Шеф-робот Сбер', cost: 820, perClick: 28, perSec: 55 },
      ]
    : [];
  const allUpgrades = [...clickerData.upgrades, ...extraUpgrades];

  const upgradeIcons = [
    '/assets/hd/hd-item-star.png',
    '/assets/hd/hd-decor-torch.png',
    '/assets/hd/hd-hero-robot.png',
    '/assets/hd/hd-item-bolt.png',
    '/assets/hd/hd-item-crown.png',
  ];

  const bakeryCustomer = MEME_POOL[(stage + Math.floor(clickScore / 35)) % 9];
  const customerQuote =
    bakeryCustomer.id === 'voronin'
      ? '«Египетская сила, дайте свежую сдобу!»'
      : bakeryCustomer.id === 'meme67'
        ? '«Заказываю ровно 67 тёплых булочек!»'
        : bakeryCustomer.id === 'chinazes'
          ? '«Аромат на весь район — чиназес!»'
          : `«${bakeryCustomer.phrase}»`;

  return (
    <div
      className="relative w-full h-full min-h-[490px] flex flex-col justify-between p-4 sm:p-5 rounded-[14px] overflow-hidden border border-[#5B402D] text-[#F4F4F2] select-none bg-cover bg-center"
      style={{
        backgroundImage: isBakery
          ? `linear-gradient(180deg, rgba(24, 16, 12, 0.72) 0%, rgba(28, 18, 13, 0.56) 55%, rgba(20, 14, 11, 0.88) 100%), url('/assets/scenes/bakery-bg.jpg')`
          : 'linear-gradient(180deg, #1B1722 0%, #141418 100%)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3 text-[12px]">
        <div className="flex items-center gap-2 font-mono-num">
          <img src={mainAsset} alt="" className="w-5 h-5 object-contain" />
          <span className="text-[#FDE68A]">
            {clickerData.resourceName}:{' '}
            <b className="text-white text-[15px]">{clickScore}</b> / {currentTarget}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#21A038]/80 text-white border border-[#4ADE80]/50 text-[10.5px]">
            Этап {stage}{prestigeMult > 1 ? ` · Престиж x${prestigeMult}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono-num">
          <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B]/25 border border-[#F59E0B]/55 text-[#FDE047] font-semibold">
            Комбо x{comboMult}
          </span>
          <span className="text-[#86EFAC] font-semibold">
            +{perClick * comboMult * prestigeMult}/клик · +{perSec * prestigeMult}/сек
          </span>
        </div>
      </div>

      {/* Прогресс-бар цели + комбо */}
      <div className="grid grid-cols-12 gap-2 mt-3 items-center">
        <div className="col-span-9 h-3 rounded-full bg-black/50 overflow-hidden border border-white/15">
          <div
            className="h-full bg-gradient-to-r from-[#21A038] to-[#4ADE80] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="col-span-3 h-3 rounded-full bg-black/50 overflow-hidden border border-white/15">
          <div
            className="h-full bg-[#F59E0B] transition-all"
            style={{ width: `${comboMeter}%` }}
          />
        </div>
      </div>

      {/* Центральный прилавок + мемный покупатель в очереди */}
      <div className="my-auto grid grid-cols-1 md:grid-cols-12 gap-4 items-center py-4">
        <div className="hidden md:flex md:col-span-4 flex-col gap-2 rounded-[14px] bg-black/60 backdrop-blur-xs border border-white/15 p-3">
          <div className="flex items-center gap-2.5">
            <img
              src={bakeryCustomer.imageUrl}
              alt={bakeryCustomer.name}
              className="w-12 h-12 rounded-[10px] object-cover border border-[#FACC15]/60 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-[#FACC15] font-mono-num">
                Гость пекарни
              </div>
              <div className="text-[13px] font-bold text-white truncate">{bakeryCustomer.name}</div>
            </div>
          </div>
          <p className="text-[11.5px] text-[#E2E8F0] leading-snug bg-white/5 rounded-[8px] px-2.5 py-2">
            {customerQuote}
          </p>
        </div>

        <div className="md:col-span-4 flex flex-col items-center justify-center gap-2.5 relative">
          {bonusVisible && (
            <button
              type="button"
              onClick={handleBonusSpark}
              className="px-3.5 py-1.5 rounded-full bg-[#FACC15] text-[#141413] font-mono-num text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shadow-lg animate-bounce"
            >
              <Zap className="w-3.5 h-3.5" />
              Золотой бонус +{Math.max(10, perClick * 10 * prestigeMult)}
            </button>
          )}

          <div className="relative flex items-center justify-center">
            {clickPopups.map((pop) => (
              <span
                key={pop.id}
                className="pointer-events-none absolute left-1/2 top-0 font-mono-num text-[17px] font-bold text-[#FDE047] drop-shadow z-10"
                style={{ transform: `translate(${pop.x}px, ${pop.y}px)` }}
              >
                {pop.text}
              </span>
            ))}
            <button
              type="button"
              onClick={handleTap}
              className="w-40 h-40 rounded-full bg-gradient-to-br from-[#F59E0B]/30 via-[#2B1F16]/85 to-[#1A130F]/95 hover:brightness-110 active:scale-95 border-2 border-[#FDE047]/65 shadow-[0_14px_40px_rgba(0,0,0,0.55)] flex flex-col items-center justify-center gap-1 cursor-pointer transition-transform"
            >
              <img src={mainAsset} alt={clickerData.resourceName} className="w-20 h-20 object-contain drop-shadow-md" />
              <span className="font-mono-num text-[13px] font-bold text-[#4ADE80]">
                +{perClick * comboMult * prestigeMult}
              </span>
            </button>
          </div>

          <span className="text-[11.5px] text-[#FDE68A] text-center bg-black/45 px-3 py-1 rounded-full">
            Кликай для комбо x3 и открывай новые этапы!
          </span>
        </div>

        <div className="hidden md:flex md:col-span-4 flex-col gap-2 rounded-[14px] bg-black/60 backdrop-blur-xs border border-white/15 p-3 text-[11.5px]">
          <div className="text-[10.5px] font-mono-num uppercase tracking-wider text-[#4ADE80]">
            Статус смены
          </div>
          <div className="flex justify-between text-[#E2E8F0]">
            <span>Прогресс цели:</span>
            <strong className="font-mono-num text-white">{progress}%</strong>
          </div>
          <div className="flex justify-between text-[#E2E8F0]">
            <span>Множитель комбо:</span>
            <strong className="font-mono-num text-[#FACC15]">x{comboMult}</strong>
          </div>
          <div className="flex justify-between text-[#E2E8F0]">
            <span>Авто-выпечка:</span>
            <strong className="font-mono-num text-[#4ADE80]">{perSec * prestigeMult}/с</strong>
          </div>
        </div>
      </div>

      {clickWon && (
        <div className="mb-2 rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span className="text-[#DCFCE7]">Этап {stage} пройден (+25 монет)! Можешь идти дальше бесконечно.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.win();
                setStage((s) => s + 1);
                setClickWon(false);
              }}
              className="px-3.5 py-1.5 rounded-full bg-[#21A038] hover:bg-[#1B872E] text-white text-[12px] font-semibold cursor-pointer"
            >
              Этап {stage + 1} (Цель {Math.round(clickerData.targetScore * Math.pow(3.2, stage))}) →
            </button>
            {stage >= 3 && (
              <button
                type="button"
                onClick={() => {
                  soundFx.win();
                  setPrestigeMult((m) => m * 2);
                  setStage(1);
                  setClickScore(0);
                  setPerClick(clickerData.basePerClick);
                  setPerSec(0);
                  setUpgradeLevels({});
                  setClickWon(false);
                }}
                className="px-3 py-1.5 rounded-full bg-[#F59E0B] text-[#141413] text-[12px] font-bold cursor-pointer"
              >
                Престиж x{prestigeMult * 2}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {allUpgrades.map((up, idx) => {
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
  const isFarmMode = /ферм|урожа|гряд|амбар|hay/i.test(
    `${builderData.resourceLabel} ${builderData.buildings.map((b) => b.name).join(' ')}`
  );
  if (isFarmMode) {
    return <HayDayFarmScene builderData={builderData} onWin={onWin} />;
  }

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

  const farmBuyer = MEME_POOL[(plots.filter(Boolean).length + (resources >= 60 ? 11 : 0)) % MEME_POOL.length];

  return (
    <div
      className="relative w-full h-full min-h-[490px] flex flex-col justify-between p-4 sm:p-5 rounded-[14px] overflow-hidden border border-[#2C4434] text-[#F4F4F2] select-none bg-cover bg-center"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(17, 29, 20, 0.45) 0%, rgba(18, 34, 21, 0.35) 50%, rgba(16, 26, 18, 0.85) 100%), url('/assets/scenes/farm-bg.jpg')`,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/20 text-[12px]">
        <div className="flex items-center gap-3 font-mono-num bg-black/50 px-3 py-1.5 rounded-full backdrop-blur-xs">
          <span className="flex items-center gap-1.5 text-[#E2E8F0]">
            <img src="/assets/hd/hd-item-apple.png" alt="" className="w-5 h-5 object-contain" />
            {builderData.resourceLabel}: <b className="text-white text-[15px]">{resources}</b>
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#21A038] text-white text-[11px]">
            +{totalIncome} / 1.5с
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            soundFx.click();
            setResources((r) => r + 6);
          }}
          className="px-4 py-1.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[12px] font-semibold cursor-pointer shadow-md"
        >
          + Собрать урожай (+6)
        </button>
      </div>

      {/* Солнечная поляна 3x3 + заказчик-мем */}
      <div className="my-auto py-3 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="hidden md:flex md:col-span-4 flex-col gap-2 rounded-[14px] bg-black/60 backdrop-blur-xs border border-white/20 p-3">
          <div className="flex items-center gap-2.5">
            <img
              src={farmBuyer.imageUrl}
              alt={farmBuyer.name}
              className="w-11 h-11 rounded-[10px] object-cover border border-[#4ADE80] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-[#4ADE80] font-mono-num">
                Рынок фермы
              </div>
              <div className="text-[12.5px] font-bold text-white truncate">{farmBuyer.name}</div>
            </div>
          </div>
          <p className="text-[11px] text-[#E2E8F0] leading-snug bg-white/5 rounded-[8px] px-2.5 py-1.5">
            {farmBuyer.id === 'stonks'
              ? '«Цены на грядки и теплицы летят вверх — STONKS!»'
              : `«${farmBuyer.phrase} Закупаю свежий урожай!»`}
          </p>
        </div>

        <div className="md:col-span-8 flex justify-center">
          <div className="grid grid-cols-3 gap-2.5 p-3 rounded-[18px] bg-[#2D4F2E]/85 backdrop-blur-xs border-2 border-[#6B9F4E] max-w-[380px] w-full shadow-2xl">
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
                        ? 'bg-gradient-to-b from-[#2F7C40] to-[#1E562B] border-[#FACC15] text-white shadow-lg'
                        : 'bg-gradient-to-b from-[#496F3C] to-[#34542B] border-[#84CC16]/70 hover:border-[#FCA5A5]'
                      : 'bg-[#5A422B]/75 border-dashed border-[#A8865E] hover:border-[#86EFAC]'
                  }`}
                >
                  {b ? (
                    <>
                      <img
                        src={buildingSprite(b.id, Boolean(b.isGoal))}
                        alt={b.name}
                        className="w-11 h-11 object-contain drop-shadow"
                      />
                      <span className="text-[10.5px] font-semibold text-white px-1 truncate max-w-full">
                        {b.name}
                      </span>
                    </>
                  ) : (
                    <span className="text-[11px] text-[#FDE68A]/85 font-mono-num font-semibold">+ Грядка</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {builderWon ? (
        <div className="rounded-[10px] bg-[#1E3B2B] border border-[#2E6A47] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span className="text-[#DCFCE7]">Построен {selectedB.name}! Ферма процветает (+25 мон).</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.win();
                setResources((r) => r + 80);
                setPlots(Array(9).fill(null));
                setBuilderWon(false);
              }}
              className="px-3.5 py-1.5 rounded-full bg-[#21A038] hover:bg-[#1B872E] text-white text-[12px] font-semibold cursor-pointer"
            >
              Новый сезон (+80 урожая) →
            </button>
            <button
              type="button"
              onClick={() => {
                setResources(builderData.startResources);
                setPlots(Array(9).fill(null));
                setBuilderWon(false);
              }}
              className="px-3 py-1.5 rounded-full bg-[#24382B] text-[#DCFCE7] text-[12px] cursor-pointer"
            >
              Сброс
            </button>
          </div>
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
  const [shields, setShields] = React.useState(3);
  const [cipherVal, setCipherVal] = React.useState('');
  const [seqPicked, setSeqPicked] = React.useState<string[]>([]);
  const [puzzleError, setPuzzleError] = React.useState<string | null>(null);

  const node = questData.nodes[currentNodeId] ?? Object.values(questData.nodes)[0];

  React.useEffect(() => {
    setCipherVal('');
    setSeqPicked([]);
    setPuzzleError(null);
  }, [currentNodeId]);

  const damageShip = (amount: number) => {
    setShields((prev) => {
      const next = Math.max(0, prev - amount);
      if (next <= 0) {
        const loseNode = Object.entries(questData.nodes).find(([, n]) => n.ending === 'lose');
        if (loseNode) setCurrentNodeId(loseNode[0]);
      }
      return next;
    });
  };

  const advanceTo = (nextId: string, rewardItem?: string) => {
    if (rewardItem && !inventory.includes(rewardItem)) {
      soundFx.pickup();
      setInventory((prev) => [...prev, rewardItem]);
    }
    const nextNode = questData.nodes[nextId];
    setCurrentNodeId(nextId);
    setQuestSteps((s) => s + 1);
    if (nextNode?.ending === 'win') {
      soundFx.win();
      onWin?.();
    }
  };

  const handleChoice = (choice: NonNullable<typeof node.choices>[number]) => {
    soundFx.click();
    if (choice.requiresItem && !inventory.includes(choice.requiresItem)) {
      setPuzzleError(`Требуется предмет: ${choice.requiresItem}`);
      return;
    }
    if (choice.damageShield && choice.damageShield > 0) {
      soundFx.hit();
      setPuzzleError('Ошибка расчёта! Щит корабля получил удар.');
      damageShip(choice.damageShield);
      if (choice.to === currentNodeId) return;
    }
    if (choice.givesItem && !inventory.includes(choice.givesItem)) {
      soundFx.pickup();
      setInventory((prev) => [...prev, choice.givesItem!]);
    }
    advanceTo(choice.to);
  };

  const solvePuzzleAttempt = (candidate: string) => {
    const pz = node.puzzle;
    if (!pz) return;
    if (candidate.trim().toLowerCase() === pz.answer.trim().toLowerCase()) {
      setPuzzleError(null);
      soundFx.win();
      advanceTo(pz.successTo, pz.rewardItem);
    } else {
      soundFx.hit();
      setCipherVal('');
      setSeqPicked([]);
      setPuzzleError('Неверный ответ! Повреждение щита (-1). Попробуй ещё раз.');
      damageShip(1);
    }
  };

  const sceneLower = `${node.scene} ${node.dialog}`.toLowerCase();
  const isSpace = /косм|орбит|звёзд|кораб|планет|кратер|гейл|стыков|отсек|шлюз|станц|марс|луна|энергоузел|астероид/.test(sceneLower);
  const bgHero = isSpace ? '/assets/hd/hd-hero-ship-blue.png' : '/assets/hd/hd-hero-adventurer.png';
  const bgProp = isSpace ? '/assets/hd/hd-item-star.png' : '/assets/hd/hd-decor-tree-green.png';
  const crewMeme = puzzleError
    ? MEME_POOL[14] // Гарольд
    : node.ending === 'win'
      ? MEME_POOL[7] // Чиназес
      : MEME_POOL[(questSteps + 9) % MEME_POOL.length];

  return (
    <div className="relative w-full h-full min-h-[460px] flex flex-col justify-between p-4 sm:p-5 rounded-[12px] bg-[#121620] border border-[#2C3544] text-[#F4F4F2]">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#28303E] text-[12px]">
        <div className="flex items-center gap-3 font-mono-num text-[#CBD5E1]">
          <span>Локация: <strong className="text-white">{node.scene}</strong></span>
          <span className="text-[#4ADE80]">Этап {questSteps}</span>
          <span className="px-2 py-0.5 rounded-[6px] bg-[#1E293B] border border-[#334155] text-[#38BDF8]">
            Щиты: {'🛡️'.repeat(shields)}{shields === 0 ? '0' : ''}
          </span>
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

      {/* Иллюстрированная сцена + мем-напарник */}
      <div className={`my-auto ${compact ? 'py-2' : 'py-3'} max-w-2xl mx-auto w-full space-y-3`}>
        <div
          className={`relative h-32 rounded-[14px] border border-[#2E3A4D] overflow-hidden flex items-center justify-between px-6 sm:px-8 ${
            isSpace
              ? 'bg-gradient-to-r from-[#091224] via-[#132140] to-[#0E1E2E]'
              : 'bg-gradient-to-r from-[#1A2F28] via-[#213B31] to-[#17261E]'
          }`}
        >
          {isSpace ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-white/80 absolute top-4 left-12" />
              <span className="w-1 h-1 rounded-full bg-white/60 absolute top-7 left-1/2" />
              <span className="w-2 h-2 rounded-full bg-[#38BDF8]/70 absolute top-5 right-28" />
              <div className="w-16 h-16 rounded-full bg-[#1E3A5F]/60 border border-[#38BDF8]/30 absolute -bottom-5 left-1/2 -translate-x-1/2" />
            </>
          ) : (
            <div className="absolute bottom-0 inset-x-0 h-5 bg-[#26422F] border-t border-[#3B6B4A]" />
          )}
          <img src={bgHero} alt={activeSkin.name} className="w-16 h-16 object-contain z-10 drop-shadow-lg" />
          <div className="z-10 flex items-center gap-2.5 bg-black/55 backdrop-blur-xs border border-white/15 rounded-[12px] px-3 py-2 max-w-[230px]">
            <img
              src={crewMeme.imageUrl}
              alt={crewMeme.name}
              className="w-10 h-10 rounded-[8px] object-cover shrink-0 border border-[#21A038]"
            />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-[#4ADE80] truncate">{crewMeme.name}</div>
              <div className="text-[10.5px] text-[#E2E8F0] truncate">{crewMeme.phrase}</div>
            </div>
          </div>
          <img src={bgProp} alt="" className="w-12 h-12 object-contain z-10 drop-shadow-lg" />
        </div>

        <div className="bg-[#1A212D] border border-[#303B4E] rounded-[12px] p-3.5 space-y-2">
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
          <p className="text-[13.5px] text-white leading-relaxed">{node.dialog}</p>
        </div>

        {puzzleError && (
          <div className="px-3 py-2 rounded-[8px] bg-[#7F1D1D]/70 border border-[#EF4444]/60 text-[12px] text-[#FEE2E2]">
            {puzzleError}
          </div>
        )}

        {/* ИНТЕРАКТИВНЫЕ ЗАГАДКИ И КОДОВЫЕ ЗАМКИ */}
        {node.puzzle && !node.ending && (
          <div className="bg-[#161D2A] border border-[#334155] rounded-[12px] p-3.5 space-y-3">
            <div className="text-[12.5px] font-medium text-[#BAE6FD]">{node.puzzle.prompt}</div>

            {node.puzzle.kind === 'cipher' && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-10 rounded-[8px] bg-[#0B101B] border border-[#334155] px-3 flex items-center font-mono-num text-[18px] tracking-[0.25em] text-[#4ADE80]">
                    {cipherVal || '----'}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCipherVal('')}
                    className="h-10 px-3 rounded-[8px] bg-[#242E42] text-[12px] text-[#CBD5E1] cursor-pointer"
                  >
                    Сброс
                  </button>
                  <button
                    type="button"
                    onClick={() => solvePuzzleAttempt(cipherVal)}
                    className="h-10 px-4 rounded-[8px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[13px] font-semibold cursor-pointer"
                  >
                    Ввод
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setCipherVal((v) => (v.length < 6 ? v + d : v))}
                      className="h-9 rounded-[8px] bg-[#222B3D] hover:bg-[#313E57] border border-[#3B4A66] font-mono-num text-[14px] font-bold text-white cursor-pointer"
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {node.puzzle.kind === 'sequence' && node.puzzle.items && (
              <div className="space-y-2.5">
                <div className="min-h-[36px] px-3 py-1.5 rounded-[8px] bg-[#0B101B] border border-[#334155] text-[12.5px] font-mono-num text-[#FACC15] flex items-center justify-between">
                  <span>{seqPicked.length > 0 ? seqPicked.join(' → ') : 'Выбери по очереди...'}</span>
                  {seqPicked.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSeqPicked([])}
                      className="text-[11px] text-[#94A3B8] hover:text-white cursor-pointer"
                    >
                      Очистить
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {node.puzzle.items.map((item) => {
                    const pickedIdx = seqPicked.indexOf(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        disabled={pickedIdx >= 0}
                        onClick={() => {
                          soundFx.click();
                          const next = [...seqPicked, item];
                          setSeqPicked(next);
                          if (next.length === node.puzzle!.items!.length) {
                            solvePuzzleAttempt(next.join('→'));
                          }
                        }}
                        className={`h-10 px-2.5 rounded-[8px] border text-[12.5px] font-semibold cursor-pointer ${
                          pickedIdx >= 0
                            ? 'bg-[#21A038]/30 border-[#21A038] text-[#86EFAC]'
                            : 'bg-[#222B3D] hover:bg-[#2E3A52] border-[#3B4A66] text-white'
                        }`}
                      >
                        {pickedIdx >= 0 ? `${pickedIdx + 1}. ${item}` : item}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {node.puzzle.kind === 'riddle' && node.puzzle.items && (
              <div className="flex flex-col gap-2">
                {node.puzzle.items.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => solvePuzzleAttempt(opt)}
                    className="w-full py-2 px-3 rounded-[8px] bg-[#222B3D] hover:bg-[#21A038] border border-[#3B4A66] text-left text-[13px] font-medium text-white cursor-pointer transition-colors"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 max-w-2xl mx-auto w-full">
        {node.ending ? (
          <button
            type="button"
            onClick={() => {
              setShields(3);
              setCurrentNodeId(questData.start);
              setInventory([]);
              setQuestSteps(1);
            }}
            className="w-full py-2.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {node.ending === 'win' ? 'Миссия пройдена (+25 мон). Начать сначала' : 'Щиты потеряны. Начать заново'}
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
// 6. MERGE / MATCH-3 (Оранжерея: графическое многоуровневое 3-в-ряд с блоками мха и комбо)
// ---------------------------------------------------------------------------
interface M3Tile {
  kind: number;
  bomb: boolean;
  frost: number;
}

const M3_GEMS = [
  { name: 'Алый бутон', icon: '/assets/hd/hd-decor-flower-red.png', bg: 'from-[#5A1D2B] to-[#3B121C]', border: '#FB7185' },
  { name: 'Синий лотос', icon: '/assets/hd/hd-decor-flower-blue.png', bg: 'from-[#18385E] to-[#10243D]', border: '#38BDF8' },
  { name: 'Изумруд', icon: '/assets/hd/hd-item-gem-green.png', bg: 'from-[#164A32] to-[#0E3121]', border: '#4ADE80' },
  { name: 'Рубин', icon: '/assets/hd/hd-item-gem-red.png', bg: 'from-[#632617] to-[#3E170E]', border: '#FB923C' },
  { name: 'Золотая звезда', icon: '/assets/hd/hd-item-star.png', bg: 'from-[#574214] to-[#38290B]', border: '#FACC15' },
  { name: 'Корона', icon: '/assets/hd/hd-item-crown.png', bg: 'from-[#44255C] to-[#2B163B]', border: '#C084FC' },
];

const M3_LEVELS = [
  { level: 1, title: 'Оранжерея 1: Первые ростки', target: 260, moves: 16, kinds: 5, frostCells: [] as number[] },
  { level: 2, title: 'Оранжерея 2: Морозные плитки', target: 560, moves: 18, kinds: 5, frostCells: [14, 15, 20, 21] },
  { level: 3, title: 'Оранжерея 3: Ромб алхимии', target: 920, moves: 20, kinds: 6, frostCells: [8, 9, 13, 16, 19, 22, 26, 27] },
  { level: 4, title: 'Оранжерея 4: Мастер синтеза', target: 1350, moves: 22, kinds: 6, frostCells: [1, 4, 7, 10, 14, 15, 20, 21, 25, 28] },
];

const M3_SIZE = 6;

function findMatchIndices(grid: Array<M3Tile | null>): { matched: Set<number>; fourPlus: Set<number> } {
  const matched = new Set<number>();
  const fourPlus = new Set<number>();
  // Горизонтали
  for (let r = 0; r < M3_SIZE; r++) {
    let c = 0;
    while (c < M3_SIZE) {
      const idx = r * M3_SIZE + c;
      const cell = grid[idx];
      if (!cell) {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < M3_SIZE && grid[r * M3_SIZE + end]?.kind === cell.kind) end++;
      const runLen = end - c;
      if (runLen >= 3) {
        for (let k = c; k < end; k++) matched.add(r * M3_SIZE + k);
        if (runLen >= 4) fourPlus.add(r * M3_SIZE + c + 1);
      }
      c = end;
    }
  }
  // Вертикали
  for (let c = 0; c < M3_SIZE; c++) {
    let r = 0;
    while (r < M3_SIZE) {
      const idx = r * M3_SIZE + c;
      const cell = grid[idx];
      if (!cell) {
        r++;
        continue;
      }
      let end = r + 1;
      while (end < M3_SIZE && grid[end * M3_SIZE + c]?.kind === cell.kind) end++;
      const runLen = end - r;
      if (runLen >= 3) {
        for (let k = r; k < end; k++) matched.add(k * M3_SIZE + c);
        if (runLen >= 4) fourPlus.add((r + 1) * M3_SIZE + c);
      }
      r = end;
    }
  }
  return { matched, fourPlus };
}

function buildInitialM3Grid(kinds: number, frostCells: number[]): M3Tile[] {
  const grid: M3Tile[] = [];
  for (let i = 0; i < M3_SIZE * M3_SIZE; i++) {
    const r = Math.floor(i / M3_SIZE);
    const c = i % M3_SIZE;
    let kind = Math.floor(Math.random() * kinds);
    while (
      (c >= 2 && grid[i - 1]?.kind === kind && grid[i - 2]?.kind === kind) ||
      (r >= 2 && grid[i - M3_SIZE]?.kind === kind && grid[i - M3_SIZE * 2]?.kind === kind)
    ) {
      kind = (kind + 1) % kinds;
    }
    grid.push({ kind, bomb: false, frost: frostCells.includes(i) ? 1 : 0 });
  }
  return grid;
}

function getM3LevelDef(idx: number) {
  if (idx < M3_LEVELS.length) return M3_LEVELS[idx];
  const levelNum = idx + 1;
  const frostCount = Math.min(14, 6 + ((levelNum - 4) % 8));
  const frostCells: number[] = [];
  for (let f = 0; f < frostCount; f++) {
    frostCells.push((f * 7 + levelNum * 3) % (M3_SIZE * M3_SIZE));
  }
  return {
    level: levelNum,
    title: `Оранжерея ${levelNum}: Бесконечный синтез`,
    target: 1350 + (levelNum - 4) * 520,
    moves: 20 + Math.min(8, Math.floor((levelNum - 4) / 2)),
    kinds: 6,
    frostCells,
  };
}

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
  mergeScore,
  setMergeScore,
  mergeWon,
  setMergeWon,
  onWin,
}) => {
  const [lvlIdx, setLvlIdx] = React.useState(0);
  const lvlDef = getM3LevelDef(lvlIdx);
  const [grid, setGrid] = React.useState<M3Tile[]>(() =>
    buildInitialM3Grid(lvlDef.kinds, lvlDef.frostCells),
  );
  const [selected, setSelected] = React.useState<number | null>(null);
  const [movesLeft, setMovesLeft] = React.useState(lvlDef.moves);
  const [comboText, setComboText] = React.useState<string>('Собери 3+ кристалла в ряд');
  const [lostState, setLostState] = React.useState(false);

  const resetLevel = (nextIdx: number, resetScore = false) => {
    const def = getM3LevelDef(nextIdx);
    setLvlIdx(nextIdx);
    setGrid(buildInitialM3Grid(def.kinds, def.frostCells));
    setMovesLeft(def.moves);
    setSelected(null);
    setLostState(false);
    setComboText(`${def.title} · Цель: ${def.target}`);
    if (resetScore) {
      setMergeScore(0);
      setMergeWon(false);
    }
  };

  const resolveBoard = (startGrid: M3Tile[], currentMoves: number, curScore: number) => {
    let work: Array<M3Tile | null> = startGrid.map((c) => ({ ...c }));
    let totalGain = 0;
    let chain = 0;

    while (true) {
      const { matched, fourPlus } = findMatchIndices(work);
      if (matched.size === 0) break;
      chain += 1;

      // Если среди сработавших есть бомба — взрываем всю строку и колонку!
      const extraClear = new Set<number>();
      for (const idx of matched) {
        if (work[idx]?.bomb) {
          const rr = Math.floor(idx / M3_SIZE);
          const cc = idx % M3_SIZE;
          for (let k = 0; k < M3_SIZE; k++) {
            extraClear.add(rr * M3_SIZE + k);
            extraClear.add(k * M3_SIZE + cc);
          }
        }
      }
      for (const e of extraClear) matched.add(e);

      // Ломаем мох в соседних и совпавших клетках
      for (const idx of matched) {
        const cur = work[idx];
        if (cur && cur.frost > 0) {
          cur.frost = Math.max(0, cur.frost - 1);
        }
        const r = Math.floor(idx / M3_SIZE);
        const c = idx % M3_SIZE;
        [
          r > 0 ? idx - M3_SIZE : -1,
          r < M3_SIZE - 1 ? idx + M3_SIZE : -1,
          c > 0 ? idx - 1 : -1,
          c < M3_SIZE - 1 ? idx + 1 : -1,
        ].forEach((nb) => {
          if (nb >= 0 && work[nb] && work[nb]!.frost > 0) {
            work[nb]!.frost = Math.max(0, work[nb]!.frost - 1);
          }
        });
      }

      totalGain += matched.size * 15 * chain;
      for (const idx of matched) {
        if (fourPlus.has(idx) && work[idx]) {
          work[idx] = { kind: work[idx]!.kind, bomb: true, frost: 0 };
        } else {
          work[idx] = null;
        }
      }

      // Гравитация падения кристаллов сверху вниз
      for (let c = 0; c < M3_SIZE; c++) {
        const col: M3Tile[] = [];
        for (let r = M3_SIZE - 1; r >= 0; r--) {
          const item = work[r * M3_SIZE + c];
          if (item) col.push(item);
        }
        let wi = 0;
        for (let r = M3_SIZE - 1; r >= 0; r--) {
          if (wi < col.length) {
            work[r * M3_SIZE + c] = col[wi++];
          } else {
            work[r * M3_SIZE + c] = {
              kind: Math.floor(Math.random() * lvlDef.kinds),
              bomb: false,
              frost: 0,
            };
          }
        }
      }
    }

    if (totalGain === 0) return false;

    const nextGrid = work as M3Tile[];
    const nextScore = curScore + totalGain;
    const frostRemaining = nextGrid.filter((t) => t.frost > 0).length;
    setGrid(nextGrid);
    setMergeScore(nextScore);
    setComboText(
      chain > 1
        ? `Каскад x${chain}! +${totalGain} очков`
        : `+${totalGain} очков${frostRemaining > 0 ? ` · Осталось льда: ${frostRemaining}` : ''}`,
    );
    soundFx.pickup();

    if (nextScore >= lvlDef.target && frostRemaining === 0) {
      soundFx.win();
      const nxt = lvlIdx + 1;
      const nextDef = getM3LevelDef(nxt);
      if (lvlIdx === 3 && !mergeWon) {
        setMergeWon(true);
        onWin?.();
      }
      setComboText(`Этап ${lvlDef.level} пройден! Переход в ${nextDef.title}`);
      window.setTimeout(() => resetLevel(nxt, false), 650);
    } else if (currentMoves <= 0) {
      setLostState(true);
      soundFx.hit();
    }
    return true;
  };

  const handleCellClick = (idx: number) => {
    if (mergeWon || lostState) return;
    if (selected === null) {
      soundFx.click();
      setSelected(idx);
      return;
    }
    if (selected === idx) {
      setSelected(null);
      return;
    }
    const r1 = Math.floor(selected / M3_SIZE);
    const c1 = selected % M3_SIZE;
    const r2 = Math.floor(idx / M3_SIZE);
    const c2 = idx % M3_SIZE;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) {
      soundFx.click();
      setSelected(idx);
      return;
    }
    if (grid[selected].frost > 0 || grid[idx].frost > 0) {
      soundFx.hit();
      setComboText('Замороженную клетку нельзя двигать — разбей рядом!');
      setSelected(null);
      return;
    }

    const swapped = grid.map((c) => ({ ...c }));
    [swapped[selected], swapped[idx]] = [swapped[idx], swapped[selected]];
    setSelected(null);

    const nextMoves = movesLeft - 1;
    const ok = resolveBoard(swapped, nextMoves, mergeScore);
    if (ok) {
      setMovesLeft(nextMoves);
    } else {
      soundFx.hit();
      setComboText('Нет совпадений в ряд!');
    }
  };

  const reactionMeme = React.useMemo(() => {
    if (mergeWon) return MEME_POOL[7]; // Чиназес
    if (comboText.includes('Каскад')) return MEME_POOL[11]; // Stonks
    if (mergeScore >= 120) return MEME_POOL[2]; // Могну
    return MEME_POOL[(lvlIdx + Math.floor(mergeScore / 45)) % MEME_POOL.length];
  }, [comboText, lvlIdx, mergeScore, mergeWon]);

  return (
    <div className="relative w-full h-full min-h-[500px] flex flex-col justify-between p-4 sm:p-5 rounded-[14px] overflow-hidden bg-gradient-to-br from-[#0F2620] via-[#132924] to-[#0B1714] border border-[#2C4B42] text-[#F4F4F2] select-none">
      {/* Верхняя строка прогресса уровня */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#27443C] text-[12px]">
        <div className="space-y-0.5">
          <div className="font-semibold text-[#A7F3D0]">{lvlDef.title}</div>
          <div className="text-[11px] text-[#94A3B8]">{comboText}</div>
        </div>
        <div className="flex items-center gap-2 font-mono-num">
          <span className="px-2.5 py-1 rounded-[8px] bg-[#18332B] border border-[#2D5E50] text-[#4ADE80]">
            Очки: {mergeScore}/{lvlDef.target}
          </span>
          <span className="px-2.5 py-1 rounded-[8px] bg-[#1D2838] border border-[#334155] text-[#FACC15]">
            Ходы: {movesLeft}
          </span>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setGrid(buildInitialM3Grid(lvlDef.kinds, grid.map((c, i) => (c.frost > 0 ? i : -1)).filter((i) => i >= 0)));
            }}
            className="px-2.5 py-1 rounded-[8px] bg-[#213B33] hover:bg-[#2C4F44] border border-[#3B6859] text-white text-[11px] cursor-pointer"
          >
            Перемешать
          </button>
        </div>
      </div>

      {/* Сбалансированная 2-колоночная оранжерея: слева прогресс + мем-реакция, справа поле 6x6 */}
      <div className="relative z-10 my-auto py-3 grid grid-cols-1 md:grid-cols-12 gap-4 items-center max-w-4xl mx-auto w-full">
        <div className="hidden md:flex md:col-span-4 flex-col gap-3 rounded-[16px] bg-[#0B1714]/80 border border-[#27443C] p-3.5">
          <div className="flex items-center justify-between text-[11px] font-mono-num text-[#A7F3D0]">
            <span>Цель этапа</span>
            <span>{Math.min(100, Math.round((mergeScore / lvlDef.target) * 100))}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-[#172C26] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#21A038] to-[#4ADE80] transition-all"
              style={{ width: `${Math.min(100, Math.round((mergeScore / lvlDef.target) * 100))}%` }}
            />
          </div>
          <div className="flex items-center gap-2.5 pt-2 border-t border-[#1D352E]">
            <img
              src={reactionMeme.imageUrl}
              alt={reactionMeme.name}
              className="w-12 h-12 rounded-[10px] object-cover border border-[#21A038] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#4ADE80] truncate">{reactionMeme.name}</div>
              <div className="text-[11px] text-[#E2E8F0] leading-tight">{reactionMeme.phrase}</div>
            </div>
          </div>
        </div>

        <div className="md:col-span-8 flex justify-center">
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2 p-3 rounded-[16px] bg-[#0B1714]/90 border-2 border-[#2A4C42] shadow-2xl">
          {grid.map((cell, idx) => {
            const gem = M3_GEMS[cell.kind % M3_GEMS.length];
            const isSel = selected === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleCellClick(idx)}
                className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-[10px] bg-gradient-to-br ${gem.bg} border-2 flex items-center justify-center cursor-pointer transition-transform ${
                  isSel ? 'scale-110 ring-2 ring-[#FACC15] z-20' : 'hover:scale-105'
                }`}
                style={{ borderColor: cell.frost > 0 ? '#7DD3FC' : isSel ? '#FACC15' : gem.border }}
              >
                <img
                  src={gem.icon}
                  alt={gem.name}
                  className="w-8 h-8 sm:w-9 sm:h-9 object-contain drop-shadow"
                />
                {cell.bomb && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FACC15] text-[#141413] text-[10px] font-bold flex items-center justify-center shadow">
                    ⚡
                  </span>
                )}
                {cell.frost > 0 && (
                  <div className="absolute inset-0 rounded-[8px] bg-[#38BDF8]/35 border border-[#BAE6FD] flex items-center justify-center text-[11px] font-bold text-white shadow-inner">
                    ❄️
                  </div>
                )}
              </button>
            );
          })}
          </div>
        </div>
      </div>

      {/* Статус финала или подсказка */}
      {mergeWon || lostState ? (
        <div className="relative z-10 rounded-[10px] bg-[#18332B] border border-[#2E6A47] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span className={mergeWon ? 'text-[#DCFCE7]' : 'text-[#FECACA]'}>
            {mergeWon
              ? `Оранжерея пройдена! Можешь продолжать бесконечные уровни! Счёт: ${mergeScore} (+25 мон).`
              : `Ходы закончились на этапе ${lvlDef.level}! Счёт: ${mergeScore}.`}
          </span>
          <div className="flex items-center gap-2">
            {mergeWon && (
              <button
                type="button"
                onClick={() => {
                  setMergeWon(false);
                  resetLevel(lvlIdx + 1, false);
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#21A038] hover:bg-[#1B872E] text-white text-[12px] font-semibold cursor-pointer"
              >
                Уровень {lvlDef.level + 1} →
              </button>
            )}
            <button
              type="button"
              onClick={() => resetLevel(0, true)}
              className="px-3.5 py-1.5 rounded-full bg-[#24382B] text-white text-[12px] font-semibold cursor-pointer"
            >
              Сначала
            </button>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex items-center justify-between text-[11.5px] text-[#94A3B8]">
          <span>Уровень {lvlDef.level} · 4 в ряд = ⚡ крест-бомба</span>
          <span>Соединяй 3+ кристалла соседними кликами</span>
        </div>
      )}
    </div>
  );
};
