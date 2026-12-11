import React from 'react';
import type { HeroSkin } from '../types/game';
import { HERO_SKINS } from '../data/mockGames';

interface ShopViewProps {
  coins: number;
  ownedSkins: string[];
  activeSkinId: string;
  onBuySkin: (skin: HeroSkin) => void;
  onEquipSkin: (skinId: string) => void;
  onOpenParentModal: () => void;
}

export const ShopView: React.FC<ShopViewProps> = ({
  coins,
  ownedSkins,
  activeSkinId,
  onBuySkin,
  onEquipSkin,
  onOpenParentModal,
}) => {
  const activeSkin =
    HERO_SKINS.find((s) => s.id === activeSkinId) ?? HERO_SKINS[0];

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-6 space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 surface-panel p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="font-mono-num text-[11px] uppercase tracking-wider text-[var(--accent)] font-medium">
              Косметика без преимущества в игре
            </div>
            <h1 className="heading-tight text-[28px] font-semibold text-[var(--text-primary)]">
              Магазин скинов героя
            </h1>
            <p className="text-[13.5px] text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Каждый скин — набор параметров для слота героя. После покупки он
              автоматически применяется в обби, квестах и слияниях. Оплата
              имитируется в демо-режиме.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="h-9 px-3.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center gap-2 text-[13px]">
              <span className="text-[var(--text-secondary)]">Баланс:</span>
              <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                {coins} мон
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenParentModal}
              className="btn-primary h-9 px-4 text-[13px] font-medium cursor-pointer"
            >
              Пополнить баланс (демо)
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 surface-panel p-5 flex items-center gap-4">
          <div
            className="w-20 h-20 rounded-[8px] flex items-center justify-center font-mono-num text-[22px] font-semibold shrink-0 border border-black/15"
            style={{ backgroundColor: activeSkin.swatch, color: activeSkin.ink }}
          >
            {activeSkin.code}
          </div>
          <div className="space-y-1 min-w-0">
            <div className="font-mono-num text-[11px] uppercase text-[var(--text-muted)]">
              Активный слот
            </div>
            <div className="text-[16px] font-semibold text-[var(--text-primary)]">
              {activeSkin.name}
            </div>
            <p className="text-[12.5px] text-[var(--text-secondary)] leading-snug">
              {activeSkin.description}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {HERO_SKINS.map((skin) => {
          const isOwned = ownedSkins.includes(skin.id);
          const isEquipped = activeSkinId === skin.id;
          const canAfford = coins >= skin.price;

          return (
            <div
              key={skin.id}
              className="surface-card p-3.5 flex flex-col justify-between gap-4"
            >
              <div>
                <div
                  className="h-32 rounded-[6px] flex items-center justify-center relative border border-black/10"
                  style={{ backgroundColor: skin.swatch, color: skin.ink }}
                >
                  <span className="font-mono-num text-[28px] font-semibold tracking-wider">
                    {skin.code}
                  </span>
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[4px] bg-[#141413]/75 text-[#F9F8F6] text-[10px] font-medium">
                    {skin.tier}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 mt-3">
                  <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    {skin.name}
                  </h3>
                  <span className="font-mono-num text-[12px] text-[var(--text-secondary)]">
                    {skin.price === 0 ? 'Базовый' : `${skin.price} мон`}
                  </span>
                </div>
                <p className="text-[12.5px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                  {skin.description}
                </p>
              </div>

              {isEquipped ? (
                <button
                  type="button"
                  disabled
                  className="w-full h-8 rounded-[6px] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-[12.5px] font-medium"
                >
                  Выбран
                </button>
              ) : isOwned ? (
                <button
                  type="button"
                  onClick={() => onEquipSkin(skin.id)}
                  className="w-full btn-secondary h-8 text-[12.5px] font-medium cursor-pointer"
                >
                  Применить
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onBuySkin(skin)}
                  disabled={!canAfford}
                  className="w-full btn-primary h-8 text-[12.5px] font-medium cursor-pointer"
                >
                  {canAfford ? `Купить за ${skin.price}` : 'Недостаточно монет'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
