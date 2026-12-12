import React, { useEffect, useMemo, useState } from 'react';
import { Check, Coins, RotateCcw, Sparkles, Truck, Warehouse } from 'lucide-react';
import type { BuilderConfig } from '../../types/game';
import { MEME_POOL } from '../../data/memes';
import { soundFx } from '../../utils/soundFx';

interface CropDef {
  id: 'wheat' | 'corn' | 'carrot' | 'strawberry';
  name: string;
  emoji: string;
  seedCost: number;
  growSec: number;
  yieldAmt: number;
  sellPrice: number;
  xp: number;
  unlockLvl: number;
  color: string;
}

interface ProdDef {
  id: 'egg' | 'milk' | 'bread' | 'cake';
  name: string;
  emoji: string;
  buildingId: 'coop' | 'cow' | 'bakery';
  buildingName: string;
  buildingEmoji: string;
  unlockCost: number;
  unlockLvl: number;
  inputs: Partial<Record<ItemId, number>>;
  prodSec: number;
  yieldAmt: number;
  sellPrice: number;
  xp: number;
}

type ItemId = CropDef['id'] | ProdDef['id'];

const CROPS: CropDef[] = [
  { id: 'wheat', name: 'Пшеница', emoji: '🌾', seedCost: 0, growSec: 4, yieldAmt: 2, sellPrice: 4, xp: 4, unlockLvl: 1, color: '#FACC15' },
  { id: 'corn', name: 'Кукуруза', emoji: '🌽', seedCost: 3, growSec: 7, yieldAmt: 2, sellPrice: 8, xp: 7, unlockLvl: 1, color: '#FDE047' },
  { id: 'carrot', name: 'Морковь', emoji: '🥕', seedCost: 6, growSec: 11, yieldAmt: 2, sellPrice: 13, xp: 11, unlockLvl: 2, color: '#FB923C' },
  { id: 'strawberry', name: 'Клубника', emoji: '🍓', seedCost: 11, growSec: 16, yieldAmt: 2, sellPrice: 22, xp: 18, unlockLvl: 3, color: '#F43F5E' },
];

const PRODS: ProdDef[] = [
  {
    id: 'egg',
    name: 'Яйца',
    emoji: '🥚',
    buildingId: 'coop',
    buildingName: 'Курятник',
    buildingEmoji: '🐔',
    unlockCost: 0,
    unlockLvl: 1,
    inputs: { wheat: 2 },
    prodSec: 7,
    yieldAmt: 2,
    sellPrice: 16,
    xp: 12,
  },
  {
    id: 'milk',
    name: 'Молоко',
    emoji: '🥛',
    buildingId: 'cow',
    buildingName: 'Коровник',
    buildingEmoji: '🐮',
    unlockCost: 55,
    unlockLvl: 1,
    inputs: { corn: 2 },
    prodSec: 11,
    yieldAmt: 2,
    sellPrice: 26,
    xp: 18,
  },
  {
    id: 'bread',
    name: 'Хлеб',
    emoji: '🍞',
    buildingId: 'bakery',
    buildingName: 'Пекарня',
    buildingEmoji: '🥐',
    unlockCost: 90,
    unlockLvl: 2,
    inputs: { wheat: 3, egg: 1 },
    prodSec: 12,
    yieldAmt: 1,
    sellPrice: 38,
    xp: 26,
  },
  {
    id: 'cake',
    name: 'Торт',
    emoji: '🍰',
    buildingId: 'bakery',
    buildingName: 'Кондитерская',
    buildingEmoji: '🎂',
    unlockCost: 150,
    unlockLvl: 3,
    inputs: { strawberry: 2, milk: 1, egg: 1 },
    prodSec: 16,
    yieldAmt: 1,
    sellPrice: 82,
    xp: 48,
  },
];

const ITEM_META: Record<ItemId, { name: string; emoji: string; sellPrice: number }> = {
  wheat: { name: 'Пшеница', emoji: '🌾', sellPrice: 4 },
  corn: { name: 'Кукуруза', emoji: '🌽', sellPrice: 8 },
  carrot: { name: 'Морковь', emoji: '🥕', sellPrice: 13 },
  strawberry: { name: 'Клубника', emoji: '🍓', sellPrice: 22 },
  egg: { name: 'Яйца', emoji: '🥚', sellPrice: 16 },
  milk: { name: 'Молоко', emoji: '🥛', sellPrice: 26 },
  bread: { name: 'Хлеб', emoji: '🍞', sellPrice: 38 },
  cake: { name: 'Торт', emoji: '🍰', sellPrice: 82 },
};

interface FarmPlotState {
  cropId: CropDef['id'] | null;
  plantedAt: number;
  growMs: number;
}

interface BuildingJob {
  prodId: ProdDef['id'] | null;
  startedAt: number;
  durationMs: number;
}

interface FarmOrder {
  id: string;
  memeIdx: number;
  quote: string;
  reqs: Partial<Record<ItemId, number>>;
  coinsReward: number;
  xpReward: number;
}

interface FarmSaveState {
  coins: number;
  xp: number;
  level: number;
  unlockedPlots: number;
  plots: FarmPlotState[];
  barn: Record<ItemId, number>;
  unlockedBuildings: Record<ProdDef['id'], boolean>;
  jobs: Record<ProdDef['id'], BuildingJob>;
  orders: FarmOrder[];
  ordersCompleted: number;
  bigBarnBuilt: boolean;
}

const SAVE_KEY = 'hayday_farm_save_v1';
const XP_PER_LEVEL = [0, 40, 100, 190, 320, 500, 750, 1100];

function buildOrder(level: number, seedOffset: number): FarmOrder {
  const poolMemes = [0, 7, 9, 11, 3, 5, 1, 2];
  const memeIdx = poolMemes[(seedOffset + Math.floor(Math.random() * 100)) % poolMemes.length];
  const quotes: Record<number, string> = {
    0: 'Египетская сила! Надо срочно покормить семью!',
    7: 'Сюда! Забираю свежачок с грядки — чиназес!',
    9: 'Я просто чиллю у грузовика и жду доставку.',
    11: 'Рынок просит урожай — акции летят вверх, STONKS!',
    3: 'Без вкусной выпечки и клубники вайба нет!',
    5: 'Закинь пару продуктов к вечернему чаю!',
    1: 'Мне ровно 67 граммов пользы и хруста!',
    2: 'Мой урожай вкуснее твоего — я тебя могну!',
  };

  const reqs: Partial<Record<ItemId, number>> = {};
  reqs.wheat = 2 + (seedOffset % 3);
  if (level >= 1) {
    if (seedOffset % 2 === 0) reqs.corn = 2;
    else reqs.egg = 1 + (seedOffset % 2);
  }
  if (level >= 2) {
    if (seedOffset % 3 === 0) reqs.carrot = 2;
    else reqs.milk = 1;
  }
  if (level >= 3 && seedOffset % 2 === 1) {
    reqs.bread = 1;
  }

  let baseVal = 0;
  for (const [k, qty] of Object.entries(reqs) as Array<[ItemId, number]>) {
    baseVal += (ITEM_META[k]?.sellPrice ?? 6) * qty;
  }

  return {
    id: `ord-${Date.now()}-${seedOffset}-${Math.floor(Math.random() * 999)}`,
    memeIdx,
    quote: quotes[memeIdx] ?? 'Везите свежие фермерские продукты!',
    reqs,
    coinsReward: Math.round(baseVal * 1.45) + 12,
    xpReward: Math.round(baseVal * 0.65) + 10,
  };
}

function makeDefaultSave(startCoins: number): FarmSaveState {
  return {
    coins: Math.max(45, startCoins),
    xp: 0,
    level: 1,
    unlockedPlots: 6,
    plots: Array.from({ length: 12 }, (_, idx) =>
      idx < 2
        ? { cropId: 'wheat', plantedAt: Date.now() - 4500, growMs: 4000 }
        : { cropId: null, plantedAt: 0, growMs: 0 }
    ),
    barn: {
      wheat: 4,
      corn: 2,
      carrot: 0,
      strawberry: 0,
      egg: 1,
      milk: 0,
      bread: 0,
      cake: 0,
    },
    unlockedBuildings: {
      egg: true,
      milk: false,
      bread: false,
      cake: false,
    },
    jobs: {
      egg: { prodId: null, startedAt: 0, durationMs: 0 },
      milk: { prodId: null, startedAt: 0, durationMs: 0 },
      bread: { prodId: null, startedAt: 0, durationMs: 0 },
      cake: { prodId: null, startedAt: 0, durationMs: 0 },
    },
    orders: [buildOrder(1, 0), buildOrder(1, 1), buildOrder(1, 2)],
    ordersCompleted: 0,
    bigBarnBuilt: false,
  };
}

export const HayDayFarmScene: React.FC<{
  builderData: BuilderConfig;
  onWin?: () => void;
}> = ({ builderData, onWin }) => {
  const [state, setState] = useState<FarmSaveState>(() => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FarmSaveState;
        if (parsed && Array.isArray(parsed.plots) && parsed.barn) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted save
    }
    return makeDefaultSave(builderData.startResources);
  });

  const [selectedSeed, setSelectedSeed] = useState<CropDef['id']>('wheat');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<string | null>(null);
  const [truckBusy, setTruckBusy] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2200);
  };

  const gainXpAndUpdateLevel = (curXp: number, curLvl: number, deltaXp: number) => {
    const nextXp = curXp + deltaXp;
    let nextLvl = curLvl;
    while (nextLvl < XP_PER_LEVEL.length && nextXp >= XP_PER_LEVEL[nextLvl]) {
      nextLvl += 1;
    }
    return { nextXp, nextLvl, leveledUp: nextLvl > curLvl };
  };

  const handlePlotClick = (idx: number) => {
    if (idx >= state.unlockedPlots) {
      const unlockCost = 35 + (idx - 5) * 20;
      if (state.coins < unlockCost) {
        soundFx.hit();
        showToast(`Нужно ${unlockCost} монет для расширения поля`);
        return;
      }
      soundFx.win();
      setState((prev) => ({
        ...prev,
        coins: prev.coins - unlockCost,
        unlockedPlots: Math.max(prev.unlockedPlots, idx + 1),
      }));
      showToast('Открыта новая плодородная грядка!');
      return;
    }

    const plot = state.plots[idx];
    if (plot.cropId) {
      const elapsed = nowMs - plot.plantedAt;
      if (elapsed >= plot.growMs) {
        const crop = CROPS.find((c) => c.id === plot.cropId)!;
        soundFx.pickup();
        setState((prev) => {
          const { nextXp, nextLvl, leveledUp } = gainXpAndUpdateLevel(prev.xp, prev.level, crop.xp);
          if (leveledUp) showToast(`Новый уровень фермы ${nextLvl}!`);
          const nextPlots = prev.plots.map((p, i) =>
            i === idx ? { cropId: null, plantedAt: 0, growMs: 0 } : p
          );
          return {
            ...prev,
            xp: nextXp,
            level: nextLvl,
            plots: nextPlots,
            barn: {
              ...prev.barn,
              [crop.id]: (prev.barn[crop.id] ?? 0) + crop.yieldAmt,
            },
          };
        });
        return;
      }
      // Быстрый полив: ускоряет созревание оставшегося времени на 2 секунды
      soundFx.click();
      setState((prev) => ({
        ...prev,
        plots: prev.plots.map((p, i) =>
          i === idx ? { ...p, plantedAt: p.plantedAt - 2000 } : p
        ),
      }));
      return;
    }

    const crop = CROPS.find((c) => c.id === selectedSeed) ?? CROPS[0];
    if (state.level < crop.unlockLvl) {
      soundFx.hit();
      showToast(`${crop.name} откроется на уровне ${crop.unlockLvl}`);
      return;
    }
    if (state.coins < crop.seedCost) {
      soundFx.hit();
      showToast(`Не хватает монет на семена (${crop.seedCost} мон.)`);
      return;
    }
    soundFx.click();
    setState((prev) => ({
      ...prev,
      coins: prev.coins - crop.seedCost,
      plots: prev.plots.map((p, i) =>
        i === idx ? { cropId: crop.id, plantedAt: Date.now(), growMs: crop.growSec * 1000 } : p
      ),
    }));
  };

  const harvestAllReady = () => {
    let harvested = 0;
    const added: Partial<Record<ItemId, number>> = {};
    let totalXp = 0;
    const now = Date.now();
    const nextPlots = state.plots.map((p, idx) => {
      if (idx < state.unlockedPlots && p.cropId && now - p.plantedAt >= p.growMs) {
        const crop = CROPS.find((c) => c.id === p.cropId)!;
        harvested += 1;
        added[crop.id] = (added[crop.id] ?? 0) + crop.yieldAmt;
        totalXp += crop.xp;
        return { cropId: null, plantedAt: 0, growMs: 0 };
      }
      return p;
    });
    if (harvested === 0) {
      soundFx.click();
      // Иначе полить все растущие
      setState((prev) => ({
        ...prev,
        plots: prev.plots.map((p) => (p.cropId ? { ...p, plantedAt: p.plantedAt - 2500 } : p)),
      }));
      showToast('Полили грядки (+2.5с роста)');
      return;
    }
    soundFx.pickup();
    setState((prev) => {
      const nextBarn = { ...prev.barn };
      for (const [k, v] of Object.entries(added) as Array<[ItemId, number]>) {
        nextBarn[k] = (nextBarn[k] ?? 0) + v;
      }
      const { nextXp, nextLvl } = gainXpAndUpdateLevel(prev.xp, prev.level, totalXp);
      return {
        ...prev,
        xp: nextXp,
        level: nextLvl,
        plots: nextPlots,
        barn: nextBarn,
      };
    });
    showToast(`Собрано грядок: ${harvested} (+${totalXp} XP)`);
  };

  const handleBuildingAction = (prod: ProdDef) => {
    const unlocked = state.unlockedBuildings[prod.id];
    if (!unlocked) {
      if (state.level < prod.unlockLvl) {
        soundFx.hit();
        showToast(`Откроется на уровне ${prod.unlockLvl}`);
        return;
      }
      if (state.coins < prod.unlockCost) {
        soundFx.hit();
        showToast(`Нужно ${prod.unlockCost} монет`);
        return;
      }
      soundFx.win();
      setState((prev) => ({
        ...prev,
        coins: prev.coins - prod.unlockCost,
        unlockedBuildings: { ...prev.unlockedBuildings, [prod.id]: true },
      }));
      showToast(`Построено: ${prod.buildingName}!`);
      return;
    }

    const job = state.jobs[prod.id];
    if (job.prodId) {
      const ready = nowMs - job.startedAt >= job.durationMs;
      if (!ready) {
        soundFx.click();
        return;
      }
      soundFx.pickup();
      setState((prev) => {
        const { nextXp, nextLvl } = gainXpAndUpdateLevel(prev.xp, prev.level, prod.xp);
        return {
          ...prev,
          xp: nextXp,
          level: nextLvl,
          barn: {
            ...prev.barn,
            [prod.id]: (prev.barn[prod.id] ?? 0) + prod.yieldAmt,
          },
          jobs: {
            ...prev.jobs,
            [prod.id]: { prodId: null, startedAt: 0, durationMs: 0 },
          },
        };
      });
      showToast(`Готово: ${prod.emoji} ${prod.name} x${prod.yieldAmt}`);
      return;
    }

    // Проверка ингредиентов в амбаре
    for (const [k, reqQty] of Object.entries(prod.inputs) as Array<[ItemId, number]>) {
      if ((state.barn[k] ?? 0) < reqQty) {
        soundFx.hit();
        showToast(`Не хватает: ${ITEM_META[k].emoji} ${ITEM_META[k].name} (${reqQty} шт.)`);
        return;
      }
    }

    soundFx.click();
    setState((prev) => {
      const nextBarn = { ...prev.barn };
      for (const [k, reqQty] of Object.entries(prod.inputs) as Array<[ItemId, number]>) {
        nextBarn[k] = Math.max(0, (nextBarn[k] ?? 0) - reqQty);
      }
      return {
        ...prev,
        barn: nextBarn,
        jobs: {
          ...prev.jobs,
          [prod.id]: {
            prodId: prod.id,
            startedAt: Date.now(),
            durationMs: prod.prodSec * 1000,
          },
        },
      };
    });
  };

  const canDeliverOrder = (ord: FarmOrder) =>
    (Object.entries(ord.reqs) as Array<[ItemId, number]>).every(
      ([k, qty]) => (state.barn[k] ?? 0) >= qty
    );

  const handleDeliverOrder = (ord: FarmOrder) => {
    if (!canDeliverOrder(ord)) {
      soundFx.hit();
      showToast('Сначала собери нужные продукты в амбар!');
      return;
    }
    soundFx.win();
    setTruckBusy(true);
    window.setTimeout(() => setTruckBusy(false), 750);

    setState((prev) => {
      const nextBarn = { ...prev.barn };
      for (const [k, qty] of Object.entries(ord.reqs) as Array<[ItemId, number]>) {
        nextBarn[k] = Math.max(0, (nextBarn[k] ?? 0) - qty);
      }
      const nextCompleted = prev.ordersCompleted + 1;
      const { nextXp, nextLvl } = gainXpAndUpdateLevel(prev.xp, prev.level, ord.xpReward);
      if (nextCompleted === 3 && !prev.bigBarnBuilt) {
        onWin?.();
      }
      return {
        ...prev,
        coins: prev.coins + ord.coinsReward,
        xp: nextXp,
        level: nextLvl,
        barn: nextBarn,
        ordersCompleted: nextCompleted,
        orders: prev.orders.map((o) =>
          o.id === ord.id ? buildOrder(nextLvl, nextCompleted + 3) : o
        ),
      };
    });
    showToast(`Грузовик доставил заказ! +${ord.coinsReward} монет`);
  };

  const handleBuildBigBarn = () => {
    if (state.bigBarnBuilt) return;
    if (state.coins < 180) {
      soundFx.hit();
      showToast('Для Большого Амбара нужно 180 монет');
      return;
    }
    soundFx.win();
    setState((prev) => ({
      ...prev,
      coins: prev.coins - 180,
      bigBarnBuilt: true,
      unlockedPlots: 12,
    }));
    onWin?.();
    showToast('Большой Амбар построен! Открыты все 12 грядок!');
  };

  const sellOneFromBarn = (id: ItemId) => {
    if ((state.barn[id] ?? 0) <= 0) return;
    const price = ITEM_META[id].sellPrice;
    soundFx.pickup();
    setState((prev) => ({
      ...prev,
      coins: prev.coins + price,
      barn: { ...prev.barn, [id]: Math.max(0, prev.barn[id] - 1) },
    }));
  };

  const nextLevelXp = XP_PER_LEVEL[Math.min(state.level, XP_PER_LEVEL.length - 1)] || 1200;
  const xpPct = Math.min(100, Math.round((state.xp / nextLevelXp) * 100));

  const readyCropsCount = useMemo(
    () =>
      state.plots.filter(
        (p, i) => i < state.unlockedPlots && p.cropId && nowMs - p.plantedAt >= p.growMs
      ).length,
    [state.plots, state.unlockedPlots, nowMs]
  );

  return (
    <div
      className="relative w-full h-full min-h-[540px] flex flex-col justify-between p-3.5 sm:p-4 rounded-[14px] overflow-hidden border border-[#426E35] text-[#F4F4F2] select-none bg-cover bg-center"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(18, 30, 16, 0.42) 0%, rgba(16, 30, 14, 0.25) 45%, rgba(14, 24, 12, 0.85) 100%), url('/assets/scenes/farm-bg.jpg')`,
      }}
    >
      {/* Верхняя панель Hay Day: Уровень, Опыт, Монеты, Сброс */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/20 text-[12px]">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 bg-[#1B3A1F]/90 border border-[#65A30D] px-2.5 py-1 rounded-full shadow">
            <span className="w-5 h-5 rounded-full bg-[#38BDF8] text-[#0F172A] font-extrabold text-[11px] flex items-center justify-center font-mono-num">
              {state.level}
            </span>
            <div className="w-20 h-2 rounded-full bg-black/50 overflow-hidden">
              <div className="h-full bg-[#38BDF8] transition-all" style={{ width: `${xpPct}%` }} />
            </div>
            <span className="font-mono-num text-[10.5px] text-[#BAE6FD]">
              {state.xp} XP
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#1B3A1F]/90 border border-[#FACC15]/70 px-3 py-1 rounded-full font-mono-num shadow">
            <Coins className="w-3.5 h-3.5 text-[#FACC15]" />
            <strong className="text-[#FEF08A] text-[13.5px]">{state.coins}</strong>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-black/45 text-[11px] text-[#DCFCE7] font-mono-num">
            Заказов: {state.ordersCompleted}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={harvestAllReady}
            className="px-3.5 py-1.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[12px] font-bold cursor-pointer shadow-md flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {readyCropsCount > 0 ? `Собрать готовое (${readyCropsCount})` : 'Полить все грядки'}
          </button>

          {!state.bigBarnBuilt && (
            <button
              type="button"
              onClick={handleBuildBigBarn}
              className="px-3 py-1.5 rounded-full bg-[#D97706] hover:bg-[#B45309] text-white text-[11.5px] font-bold cursor-pointer shadow"
            >
              Большой Амбар (180 🪙)
            </button>
          )}

          <button
            type="button"
            title="Начать ферму заново"
            onClick={() => {
              const fresh = makeDefaultSave(builderData.startResources);
              setState(fresh);
              showToast('Ферма сброшена');
            }}
            className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 border border-white/20 flex items-center justify-center text-[#E2E8F0] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Всплывающее уведомление */}
      {toast && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-[#141413]/92 border border-[#4ADE80] text-[12px] font-semibold text-white shadow-xl whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Основная 3-колоночная сцена Hay Day */}
      <div className="my-2 grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1 items-stretch">
        {/* ЛЕВАЯ КОЛОНКА: Доска заказов с мемами + Грузовик */}
        <div className="lg:col-span-4 rounded-[14px] bg-[#2D1E12]/88 backdrop-blur-xs border-2 border-[#8B5E34] p-2.5 flex flex-col justify-between gap-2 shadow-xl">
          <div className="flex items-center justify-between border-b border-[#6E4928] pb-1.5">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#FDE68A]">
              <Truck className={`w-4 h-4 text-[#F87171] ${truckBusy ? 'translate-x-2 transition-transform' : ''}`} />
              <span>Доска заказов</span>
            </div>
            <span className="text-[10.5px] text-[#CBD5E1] font-mono-num">Сохраняется авто</span>
          </div>

          <div className="space-y-2 flex-1 overflow-y-auto">
            {state.orders.map((ord) => {
              const meme = MEME_POOL[ord.memeIdx] ?? MEME_POOL[0];
              const ready = canDeliverOrder(ord);
              return (
                <div
                  key={ord.id}
                  className={`rounded-[10px] p-2 border transition-colors ${
                    ready
                      ? 'bg-[#203823]/95 border-[#4ADE80]'
                      : 'bg-[#3C2818]/90 border-[#6E4928]'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <img
                      src={meme.imageUrl}
                      alt={meme.name}
                      className="w-8 h-8 rounded-[7px] object-cover border border-white/20 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold text-white truncate">{meme.name}</div>
                      <div className="text-[10px] text-[#E2E8F0] truncate">{ord.quote}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap gap-1">
                      {(Object.entries(ord.reqs) as Array<[ItemId, number]>).map(([k, req]) => {
                        const have = state.barn[k] ?? 0;
                        const ok = have >= req;
                        return (
                          <span
                            key={k}
                            className={`px-1.5 py-0.5 rounded-[5px] text-[10.5px] font-mono-num border ${
                              ok
                                ? 'bg-[#14532D] border-[#4ADE80]/60 text-[#DCFCE7]'
                                : 'bg-black/40 border-white/10 text-[#FECACA]'
                            }`}
                          >
                            {ITEM_META[k].emoji} {have}/{req}
                          </span>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeliverOrder(ord)}
                      className={`px-2.5 py-1 rounded-[7px] text-[10.5px] font-bold cursor-pointer flex items-center gap-1 ${
                        ready
                          ? 'bg-[#21A038] hover:bg-[#198B2E] text-white shadow'
                          : 'bg-white/10 text-[#94A3B8]'
                      }`}
                    >
                      {ready && <Check className="w-3 h-3" />}
                      +{ord.coinsReward}🪙
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ЦЕНТР: Солнечное поле грядок + мешок семян */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-2.5">
          <div className="rounded-[16px] bg-[#234321]/82 backdrop-blur-xs border-2 border-[#6EA94A] p-3 shadow-2xl flex-1 flex flex-col justify-center">
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {state.plots.map((plot, idx) => {
                const locked = idx >= state.unlockedPlots;
                const unlockCost = 35 + (idx - 5) * 20;
                const crop = plot.cropId ? CROPS.find((c) => c.id === plot.cropId) : null;
                const elapsed = crop ? nowMs - plot.plantedAt : 0;
                const pct = crop ? Math.min(100, Math.round((elapsed / plot.growMs) * 100)) : 0;
                const ready = Boolean(crop && elapsed >= plot.growMs);
                const remSec = crop ? Math.max(0, Math.ceil((plot.growMs - elapsed) / 1000)) : 0;

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handlePlotClick(idx)}
                    className={`h-20 rounded-[12px] border-2 flex flex-col items-center justify-center p-1 relative transition-all cursor-pointer ${
                      locked
                        ? 'bg-[#1D311B]/75 border-dashed border-[#4F7747] opacity-85 hover:opacity-100'
                        : ready
                          ? 'bg-gradient-to-b from-[#3E7A2D] to-[#2B5920] border-[#FACC15] shadow-md scale-[1.02]'
                          : crop
                            ? 'bg-gradient-to-b from-[#5E4026] to-[#462F1B] border-[#84CC16]/75'
                            : 'bg-[#6A4A2D]/85 border-[#9B7249] hover:border-[#4ADE80]'
                    }`}
                  >
                    {locked ? (
                      <>
                        <span className="text-[14px]">🔒</span>
                        <span className="text-[10px] font-mono-num text-[#FDE68A] font-bold">
                          +{unlockCost} 🪙
                        </span>
                      </>
                    ) : crop ? (
                      <>
                        <span className={`text-[24px] leading-none ${ready ? 'animate-bounce' : ''}`}>
                          {ready ? crop.emoji : pct >= 45 ? '🌿' : '🌱'}
                        </span>
                        <span className="text-[9.5px] font-bold text-white mt-0.5">
                          {ready ? `Готово +${crop.yieldAmt}` : `${remSec}с`}
                        </span>
                        {!ready && (
                          <div className="w-12 h-1.5 rounded-full bg-black/50 mt-0.5 overflow-hidden">
                            <div
                              className="h-full bg-[#4ADE80]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="text-[13px] opacity-75">🟫</span>
                        <span className="text-[9.5px] text-[#FDE68A] font-semibold">Посадить</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Выбор семян для посева */}
          <div className="grid grid-cols-4 gap-1.5 bg-black/60 backdrop-blur-xs border border-white/15 p-2 rounded-[12px]">
            {CROPS.map((crop) => {
              const active = selectedSeed === crop.id;
              const locked = state.level < crop.unlockLvl;
              return (
                <button
                  key={crop.id}
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setSelectedSeed(crop.id);
                  }}
                  className={`p-1.5 rounded-[9px] border flex flex-col items-center text-center cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#21A038] border-[#86EFAC] text-white'
                      : 'bg-[#1D241E] border-white/10 text-[#CBD5E1] hover:border-white/30'
                  } ${locked ? 'opacity-55' : ''}`}
                >
                  <span className="text-[18px] leading-none">{crop.emoji}</span>
                  <span className="text-[10.5px] font-bold mt-0.5 truncate w-full">{crop.name}</span>
                  <span className="text-[9.5px] font-mono-num text-[#FDE68A]">
                    {locked ? `Ур.${crop.unlockLvl}` : crop.seedCost === 0 ? 'Беспл.' : `${crop.seedCost}🪙`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ПРАВАЯ КОЛОНКА: Животные и Переработка + Амбар */}
        <div className="lg:col-span-3 flex flex-col gap-2.5">
          <div className="rounded-[14px] bg-[#16281B]/88 backdrop-blur-xs border border-[#3E6B47] p-2.5 space-y-1.5">
            <div className="text-[11px] font-bold text-[#86EFAC] uppercase tracking-wider">
              Животные и Цеха
            </div>
            {PRODS.map((prod) => {
              const unlocked = state.unlockedBuildings[prod.id];
              const job = state.jobs[prod.id];
              const ready = Boolean(job.prodId && nowMs - job.startedAt >= job.durationMs);
              const remSec = job.prodId
                ? Math.max(0, Math.ceil((job.durationMs - (nowMs - job.startedAt)) / 1000))
                : 0;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => handleBuildingAction(prod)}
                  className={`w-full p-2 rounded-[9px] border flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                    !unlocked
                      ? 'bg-black/45 border-white/15 hover:border-[#FACC15]'
                      : ready
                        ? 'bg-[#21A038] border-[#86EFAC] text-white animate-pulse'
                        : job.prodId
                          ? 'bg-[#2E3822] border-[#A3E635]/60'
                          : 'bg-[#1D3523] border-[#3D6B49] hover:border-[#4ADE80]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[20px] leading-none">{prod.buildingEmoji}</span>
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-bold truncate">{prod.buildingName}</div>
                      <div className="text-[10px] text-[#E2E8F0] truncate">
                        {!unlocked
                          ? `Открыть (${prod.unlockCost} 🪙 · Ур.${prod.unlockLvl})`
                          : ready
                            ? `Забрать ${prod.emoji} +${prod.yieldAmt}!`
                            : job.prodId
                              ? `Готовится ${prod.emoji} · ${remSec}с`
                              : `${Object.entries(prod.inputs)
                                  .map(([k, q]) => `${ITEM_META[k as ItemId].emoji}${q}`)
                                  .join(' ')} → ${prod.emoji}`}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Амбар (клик продаёт 1 шт.) */}
          <div className="rounded-[14px] bg-[#141A15]/88 backdrop-blur-xs border border-[#324236] p-2.5 flex-1">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FDE68A]">
                <Warehouse className="w-3.5 h-3.5" />
                <span>Амбар (клик = продать)</span>
              </div>
              {state.bigBarnBuilt && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#21A038] text-white font-bold">
                  Большой
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(ITEM_META) as ItemId[]).map((id) => {
                const qty = state.barn[id] ?? 0;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => sellOneFromBarn(id)}
                    title={`Продать 1 шт. за ${ITEM_META[id].sellPrice} 🪙`}
                    className={`px-2 py-1 rounded-[7px] border flex items-center justify-between text-[11px] font-mono-num ${
                      qty > 0
                        ? 'bg-[#222B23] border-[#3C5140] hover:border-[#FACC15] text-white cursor-pointer'
                        : 'bg-black/30 border-white/5 text-[#64748B] cursor-not-allowed'
                    }`}
                  >
                    <span>
                      {ITEM_META[id].emoji} {qty}
                    </span>
                    <span className="text-[9.5px] text-[#FDE68A]">+{ITEM_META[id].sellPrice}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
