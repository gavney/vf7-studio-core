import React, { useState } from 'react';
import { X } from 'lucide-react';
import { SberGamesLogo } from './SberGamesLogo';

interface CoinsModalProps {
  open: boolean;
  onClose: () => void;
  coins: number;
  onAddCoins: (amount: number) => void;
  onOpenParentLimits: () => void;
}

const PACKS = [
  { amount: 105, bonusLabel: '100 Б', strikeLabel: '105 Б', badge: '-5%', popular: false },
  { amount: 265, bonusLabel: '250 Б', strikeLabel: '265 Б', badge: '-6%', popular: true },
  { amount: 535, bonusLabel: '500 Б', strikeLabel: '535 Б', badge: '-8%', popular: false },
  { amount: 750, bonusLabel: '700 Б', strikeLabel: '750 Б', badge: '-8%', popular: false },
  { amount: 1350, bonusLabel: '1250 Б', strikeLabel: '1350 Б', badge: '-8%', popular: false },
  { amount: 2750, bonusLabel: '2500 Б', strikeLabel: '2750 Б', badge: '-10%', popular: false },
];

export const CoinsModal: React.FC<CoinsModalProps> = ({
  open,
  onClose,
  coins,
  onAddCoins,
  onOpenParentLimits,
}) => {
  const [selectedAmount, setSelectedAmount] = useState<number>(265);
  const [customInput, setCustomInput] = useState<string>('');

  if (!open) return null;

  const customNumber = Number(customInput);
  const effectiveAmount =
    customInput.trim() && Number.isFinite(customNumber) && customNumber >= 5
      ? Math.min(10000, Math.floor(customNumber))
      : selectedAmount;

  const handleConfirm = () => {
    if (effectiveAmount > 0) {
      onAddCoins(effectiveAmount);
      setCustomInput('');
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D1410]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-white border border-[var(--border-subtle)] rounded-[22px] max-w-[440px] w-full p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-[var(--bg-recessed)] hover:bg-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1.5">
          <SberGamesLogo />
          <div className="flex items-center gap-1.5 text-[14px] font-medium text-[var(--text-primary)] pt-1">
            <span>У вас</span>
            <img src="/assets/icons/ui-coin.svg" alt="" className="w-4 h-4 object-contain" />
            <span className="font-mono-num font-bold">{coins}</span>
            <span>сберкоинов</span>
          </div>
          <p className="text-[12.5px] text-[var(--text-secondary)] leading-snug">
            Сберкоины — внутренняя валюта для покупки скинов и наград в Сбер Играх.
            Наборы дают больше бонусов.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {PACKS.map((p) => {
            const isSelected = !customInput.trim() && selectedAmount === p.amount;
            return (
              <button
                key={p.amount}
                type="button"
                onClick={() => {
                  setCustomInput('');
                  setSelectedAmount(p.amount);
                }}
                className={`relative rounded-[14px] p-2.5 text-left transition-all cursor-pointer border ${
                  isSelected
                    ? 'bg-[#EAF6EE] border-[#21A038] ring-1 ring-[#21A038]/30'
                    : 'bg-[#F7FAF8] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="absolute -top-1.5 right-1.5 px-1.5 py-0.5 rounded-[6px] bg-[#21A038] text-white font-mono-num text-[10px] font-bold">
                  {p.badge}
                </span>

                <div className="flex items-center gap-1 font-mono-num text-[15px] font-bold text-[#142119]">
                  <img src="/assets/icons/ui-coin.svg" alt="" className="w-4 h-4 object-contain" />
                  <span>{p.amount}</span>
                </div>
                {p.popular ? (
                  <div className="text-[10px] font-semibold text-[#21A038] leading-tight">
                    Хит выбора
                  </div>
                ) : (
                  <div className="h-[14px]" />
                )}
                <div className="mt-1 flex items-center gap-1 text-[11px] font-mono-num">
                  <span className="font-semibold text-[var(--text-primary)]">{p.bonusLabel}</span>
                  <span className="text-[var(--text-muted)] line-through">{p.strikeLabel}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
          <span className="flex-1 h-px bg-[var(--border-subtle)]" />
          <span className="px-2 py-0.5 rounded-full bg-[var(--bg-recessed)] font-medium">
            или
          </span>
          <span className="flex-1 h-px bg-[var(--border-subtle)]" />
        </div>

        <input
          type="number"
          min={5}
          max={10000}
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          placeholder="Другое количество от 5 до 10 000 коинов"
          className="w-full h-10 px-3.5 rounded-[12px] bg-[#F5F5F5] border border-[var(--border-subtle)] focus:border-[#21A038] focus:outline-none text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />

        <button
          type="button"
          onClick={handleConfirm}
          className="w-full h-11 rounded-[12px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[14px] font-semibold cursor-pointer transition-colors"
        >
          Начислить +{effectiveAmount} сберкоинов
        </button>

        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[var(--text-muted)]">
          <span className="flex items-center gap-1.5 text-[#21A038] font-medium">
            <img src="/assets/icons/ui-shield.svg" alt="" className="w-3.5 h-3.5 object-contain" />
            Внутренняя валюта · лимиты родителя
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenParentLimits();
            }}
            className="text-[var(--text-secondary)] hover:text-[#21A038] font-medium underline underline-offset-2 cursor-pointer"
          >
            Настройки родителя →
          </button>
        </div>
      </div>
    </div>
  );
};
