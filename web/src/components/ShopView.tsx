import React, { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  KeyRound,
  Lock,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { HeroSkin, SubscriptionTier, UserRole } from '../types/game';
import { HERO_SKINS } from '../data/mockGames';
import { apiClient, type SubscriptionPlan } from '../api/client';

const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    title: 'Старт',
    badge: 'Базовый',
    price_rub: 0,
    price_coins: 0,
    bonus_coins: 0,
    daily_token_limit: 25000,
    daily_ai_limit: 20,
    features: [
      '25 000 токенов ИИ в день',
      'До 20 генераций игр в сутки',
      'Детский режим и 2D/3D конструктор',
    ],
  },
  {
    id: 'plus',
    title: 'Сбер Игры Плюс',
    badge: '×3 токенов',
    price_rub: 199,
    price_coins: 150,
    bonus_coins: 100,
    daily_token_limit: 75000,
    daily_ai_limit: 60,
    features: [
      '75 000 токенов ИИ в день (в 3 раза больше)',
      'До 60 генераций 2D/3D игр в сутки',
      '+100 сберкоинов в подарок при оформлении',
    ],
  },
  {
    id: 'pro',
    title: 'Создатель Pro',
    badge: '×8 токенов',
    price_rub: 399,
    price_coins: 300,
    bonus_coins: 250,
    daily_token_limit: 200000,
    daily_ai_limit: 150,
    features: [
      '200 000 токенов ИИ в день (в 8 раз больше)',
      'До 150 генераций 2D/3D игр в сутки',
      'Приоритетные сложные 3D-миры и +250 сберкоинов',
    ],
  },
];

interface ShopViewProps {
  isAuthenticated?: boolean;
  currentNick?: string;
  currentRole?: UserRole;
  coins: number;
  subscriptionTier?: SubscriptionTier;
  dailyTokenUsed?: number;
  dailyTokenLimit?: number;
  ownedSkins: string[];
  activeSkinId: string;
  onBuySkin: (skin: HeroSkin) => void;
  onEquipSkin: (skinId: string) => void;
  onOpenParentModal: () => void;
  onRequireAuth?: () => void;
  onSubscriptionUpdated?: (payload: {
    tier: SubscriptionTier;
    dailyTokenLimit: number;
    dailyAiLimit: number;
    coins: number;
  }) => void;
}

export const ShopView: React.FC<ShopViewProps> = ({
  isAuthenticated = false,
  currentNick = 'guest',
  currentRole = 'child_senior',
  coins,
  subscriptionTier = 'free',
  dailyTokenUsed = 0,
  dailyTokenLimit = 25000,
  ownedSkins,
  activeSkinId,
  onBuySkin,
  onEquipSkin,
  onOpenParentModal,
  onRequireAuth,
  onSubscriptionUpdated,
}) => {
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_PLANS);
  const [pinPromptPlan, setPinPromptPlan] = useState<SubscriptionPlan | null>(null);
  const [parentPin, setParentPin] = useState('');
  const [busyTier, setBusyTier] = useState<SubscriptionTier | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void apiClient.fetchShopPlans().then((remote) => {
      if (remote && remote.length > 0) setPlans(remote);
    });
  }, []);

  const currentPlan = plans.find((p) => p.id === subscriptionTier) ?? plans[0];
  const tokenPct =
    dailyTokenLimit > 0 ? Math.min(100, Math.round((dailyTokenUsed / dailyTokenLimit) * 100)) : 100;
  const isChildAccount = currentRole === 'child_junior' || currentRole === 'child_senior';

  const handleSubscribe = async (
    plan: SubscriptionPlan,
    paymentMethod: 'demo_card' | 'coins',
    pinValue?: string
  ) => {
    if (!isAuthenticated) {
      onRequireAuth?.();
      return;
    }
    if (plan.id !== 'free' && paymentMethod === 'demo_card' && isChildAccount && !pinValue) {
      setPinPromptPlan(plan);
      setParentPin('');
      setStatusMsg(null);
      return;
    }

    setBusyTier(plan.id);
    setStatusMsg(null);
    const res = await apiClient.subscribePlan(plan.id, paymentMethod, currentNick, pinValue);
    setBusyTier(null);

    if (res.ok && res.user) {
      setPinPromptPlan(null);
      onSubscriptionUpdated?.({
        tier: (res.user.subscription_tier as SubscriptionTier) || plan.id,
        dailyTokenLimit: res.user.daily_token_limit ?? plan.daily_token_limit,
        dailyAiLimit: res.user.daily_ai_limit ?? plan.daily_ai_limit,
        coins: res.user.coins,
      });
      setStatusMsg({
        kind: 'ok',
        text: `Тариф «${plan.title}» активирован! Лимит: ${plan.daily_token_limit.toLocaleString('ru-RU')} токенов/день.`,
      });
      return;
    }

    if (!res.offline) {
      setStatusMsg({ kind: 'err', text: res.error || 'Не удалось оформить подписку.' });
      return;
    }

    // Офлайн fallback
    if (plan.id !== 'free' && paymentMethod === 'demo_card' && isChildAccount && pinValue !== '1234') {
      setStatusMsg({ kind: 'err', text: 'Неверный PIN родителя (демо: 1234).' });
      return;
    }
    if (plan.id !== 'free' && paymentMethod === 'coins' && coins < plan.price_coins) {
      setStatusMsg({
        kind: 'err',
        text: `Недостаточно сберкоинов: нужно ${plan.price_coins}, у вас ${coins}.`,
      });
      return;
    }
    const nextCoins =
      plan.id === 'free'
        ? coins
        : paymentMethod === 'coins'
          ? coins - plan.price_coins
          : coins + plan.bonus_coins;

    setPinPromptPlan(null);
    onSubscriptionUpdated?.({
      tier: plan.id,
      dailyTokenLimit: plan.daily_token_limit,
      dailyAiLimit: plan.daily_ai_limit,
      coins: nextCoins,
    });
    setStatusMsg({
      kind: 'ok',
      text: `Тариф «${plan.title}» активирован! Лимит: ${plan.daily_token_limit.toLocaleString('ru-RU')} токенов/день.`,
    });
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Шапка магазина: текущий тариф + запас токенов + баланс монет */}
      <section className="rounded-[20px] bg-gradient-to-r from-[#143D22] via-[#1B6B35] to-[#0E7490] text-white p-5 sm:p-7 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[12px] font-bold">
            <Crown className="w-3.5 h-3.5 text-[#FACC15]" />
            <span>Магазин и подписки Сбер Игр</span>
          </div>
          <h1
            style={{ fontFamily: 'var(--font-display)' }}
            className="text-[24px] sm:text-[30px] font-extrabold leading-tight"
          >
            Больше токенов для генерации игр
          </h1>
          <p className="text-[13.5px] text-white/85">
            Выбирайте подписку для увеличения дневного лимита токенов или открывайте скины героев за сберкоины.
          </p>
        </div>

        <div className="bg-white/12 backdrop-blur rounded-[16px] border border-white/20 p-4 min-w-[270px] space-y-2.5">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-white/80">Текущий тариф:</span>
            <span className="font-bold text-[#FACC15]">{currentPlan.title}</span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[12px] font-mono-num">
              <span>Токены сегодня</span>
              <span>
                {dailyTokenUsed.toLocaleString('ru-RU')} / {dailyTokenLimit.toLocaleString('ru-RU')}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-black/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#4ADE80] transition-all"
                style={{ width: `${tokenPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-white/15 text-[13px]">
            <span className="inline-flex items-center gap-1.5 font-mono-num font-bold">
              <Coins className="w-4 h-4 text-[#FACC15]" />
              {coins} сберкоинов
            </span>
            <button
              type="button"
              onClick={onOpenParentModal}
              className="text-[12px] font-semibold underline text-white/90 hover:text-white cursor-pointer"
            >
              Кабинет родителя
            </button>
          </div>
        </div>
      </section>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-[12px] border text-[13.5px] font-semibold ${
            statusMsg.kind === 'ok'
              ? 'bg-[#EEF8F0] border-[#A7DFB9] text-[#146B24]'
              : 'bg-[#FCE8E6] border-[#F4C7C3] text-[#A5281B]'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Подтверждение PIN родителя при оформлении подписки с детского аккаунта */}
      {pinPromptPlan && (
        <div className="p-4 rounded-[14px] bg-[#F5F9FF] border border-[#BFDBFE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#1E40AF]">
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>
              Подтвердите оформление «{pinPromptPlan.title}» PIN-кодом родителя (демо: 1234)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="password"
              value={parentPin}
              onChange={(e) => setParentPin(e.target.value)}
              placeholder="PIN (1234)"
              className="w-32 h-9 px-3 rounded-[8px] bg-white border border-[#BFDBFE] text-[13px] font-mono-num"
            />
            <button
              type="button"
              onClick={() => void handleSubscribe(pinPromptPlan, 'demo_card', parentPin)}
              className="h-9 px-4 rounded-[8px] bg-[#21A038] hover:bg-[#19872E] text-white text-[13px] font-semibold cursor-pointer"
            >
              Подтвердить
            </button>
            <button
              type="button"
              onClick={() => setPinPromptPlan(null)}
              className="h-9 px-3 rounded-[8px] bg-white border border-[var(--border-subtle)] text-[13px] cursor-pointer"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {/* Секция 1: Подписки на токены */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="heading-tight text-[20px] font-bold text-[#141A16] flex items-center gap-2">
            <Zap className="w-5 h-5 text-[#21A038]" />
            <span>Подписки на токены ИИ</span>
          </h2>
          {!isAuthenticated && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="h-8 px-3 rounded-[8px] bg-[#FEF3C7] text-[#92400E] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Войдите для оформления</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const isCurrent = isAuthenticated && subscriptionTier === plan.id;
            const isPro = plan.id === 'pro';
            const isPlus = plan.id === 'plus';
            return (
              <div
                key={plan.id}
                className={`rounded-[18px] p-5 border-2 flex flex-col justify-between gap-5 bg-white transition-shadow ${
                  isCurrent
                    ? 'border-[#21A038] shadow-[0_8px_24px_rgba(33,160,56,0.14)]'
                    : isPro
                      ? 'border-[#F59E0B]/60 hover:shadow-md'
                      : 'border-[var(--border-subtle)] hover:border-[#21A038]/60'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[18px] font-extrabold text-[#141A16]">
                      {plan.title}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        isPro
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : isPlus
                            ? 'bg-[#E7F6EC] text-[#146B24]'
                            : 'bg-[#F3F4F6] text-[#4B5563]'
                      }`}
                    >
                      {isCurrent ? 'Активен' : plan.badge}
                    </span>
                  </div>

                  <div className="p-3 rounded-[12px] bg-[#F5FBF7] border border-[#CBE7D5]">
                    <div className="text-[11.5px] font-semibold text-[#15803D] uppercase tracking-wider">
                      Лимит токенов
                    </div>
                    <div className="font-mono-num text-[24px] font-extrabold text-[#141A16]">
                      {plan.daily_token_limit.toLocaleString('ru-RU')}{' '}
                      <span className="text-[13px] font-semibold text-[#4B5563]">/ день</span>
                    </div>
                  </div>

                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-num text-[22px] font-extrabold text-[#141A16]">
                      {plan.price_rub === 0 ? 'Бесплатно' : `${plan.price_rub} ₽/мес`}
                    </span>
                    {plan.price_coins > 0 && (
                      <span className="text-[12.5px] font-semibold text-[#854D0E]">
                        или {plan.price_coins} монет
                      </span>
                    )}
                  </div>

                  <ul className="space-y-2 text-[13px] text-[var(--text-secondary)]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#21A038] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                  {isCurrent ? (
                    <div className="h-10 rounded-[10px] bg-[#EEF8F0] text-[#146B24] text-[13px] font-bold flex items-center justify-center gap-1.5">
                      <Check className="w-4 h-4" />
                      <span>Текущий тариф</span>
                    </div>
                  ) : plan.id === 'free' ? (
                    <button
                      type="button"
                      disabled={busyTier !== null}
                      onClick={() => void handleSubscribe(plan, 'demo_card')}
                      className="w-full h-10 rounded-[10px] bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#141A16] text-[13px] font-semibold cursor-pointer"
                    >
                      Перейти на Старт
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={busyTier !== null}
                        onClick={() => void handleSubscribe(plan, 'demo_card')}
                        className="w-full h-10 rounded-[10px] bg-[#21A038] hover:bg-[#19872E] text-white text-[13px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        {busyTier === plan.id
                          ? 'Оформляем…'
                          : `Оформить · ${plan.price_rub} ₽ (демо)`}
                      </button>
                      <button
                        type="button"
                        disabled={busyTier !== null}
                        onClick={() => void handleSubscribe(plan, 'coins')}
                        className="w-full h-9 rounded-[10px] bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FDE047] text-[#854D0E] text-[12.5px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        Взять за {plan.price_coins} сберкоинов
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Секция 2: Скины героев за сберкоины */}
      <section className="space-y-4">
        <h2 className="heading-tight text-[20px] font-bold text-[#141A16] flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#21A038]" />
          <span>Скины героев</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {HERO_SKINS.map((skin) => {
            const owned = ownedSkins.includes(skin.id);
            const equipped = activeSkinId === skin.id;
            return (
              <div
                key={skin.id}
                className="rounded-[16px] bg-white border border-[var(--border-subtle)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="w-11 h-11 rounded-[12px] font-mono-num text-[13px] font-extrabold flex items-center justify-center"
                      style={{ backgroundColor: skin.swatch, color: skin.ink }}
                    >
                      {skin.code}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[#F3F4F6] text-[#4B5563]">
                      {skin.tier}
                    </span>
                  </div>
                  <div>
                    <div className="text-[15px] font-bold text-[#141A16]">{skin.name}</div>
                    <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                      {skin.description}
                    </p>
                  </div>
                </div>

                {equipped ? (
                  <div className="h-9 rounded-[10px] bg-[#EEF8F0] text-[#146B24] text-[12.5px] font-bold flex items-center justify-center gap-1">
                    <Check className="w-4 h-4" />
                    <span>Выбран</span>
                  </div>
                ) : owned ? (
                  <button
                    type="button"
                    onClick={() => onEquipSkin(skin.id)}
                    className="h-9 rounded-[10px] bg-[#18181B] hover:bg-[#27272A] text-white text-[12.5px] font-semibold cursor-pointer"
                  >
                    Надеть
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        onRequireAuth?.();
                        return;
                      }
                      onBuySkin(skin);
                    }}
                    disabled={isAuthenticated && coins < skin.price}
                    className="h-9 rounded-[10px] bg-[#21A038] hover:bg-[#19872E] disabled:opacity-50 text-white text-[12.5px] font-bold cursor-pointer"
                  >
                    Купить · {skin.price} монет
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
