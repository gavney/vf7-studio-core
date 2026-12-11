import React, { useState } from 'react';
import { X } from 'lucide-react';
import { apiClient } from '../api/client';

interface ParentModalProps {
  open: boolean;
  onClose: () => void;
  currentNick: string;
  coins: number;
  onAddDemoCoins: (amount: number) => void;
  aiQuotaMax: number;
  onChangeAiQuotaMax: (val: number) => void;
}

export const ParentModal: React.FC<ParentModalProps> = ({
  open,
  onClose,
  currentNick,
  coins,
  onAddDemoCoins,
  aiQuotaMax,
  onChangeAiQuotaMax,
}) => {
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [allowUploads, setAllowUploads] = useState(true);
  const [monthlyLimit, setMonthlyLimit] = useState(500);
  const [linkCode, setLinkCode] = useState('SB-4821');
  const [linkStatus, setLinkStatus] = useState<string | null>(null);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[8px] max-w-md w-full p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Кабинет родителя
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)]">
              Демо-контур управления лимитами и пополнением
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-[6px] border border-[var(--border-subtle)] hover:bg-[var(--bg-recessed)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {!unlocked ? (
          <div className="space-y-3">
            <p className="text-[12.5px] text-[var(--text-secondary)]">
              Для доступа к настройкам введите PIN-код (в прототипе: 1234).
            </p>
            <input
              type="password"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setPinError('');
              }}
              placeholder="PIN: 1234"
              className="w-full h-9 px-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-center font-mono-num tracking-widest focus:outline-none focus:border-[var(--border-strong)]"
            />
            {pinError && (
              <p className="text-[12px] text-[#B93829] text-center">
                {pinError}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                if (pin === '1234') {
                  setUnlocked(true);
                } else {
                  setPinError('Неверный PIN. Для демо используйте 1234.');
                }
              }}
              className="w-full btn-primary h-9 text-[13px] font-medium cursor-pointer"
            >
              Открыть настройки
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-medium text-[var(--text-primary)]">
                  Текущий баланс: <span className="font-mono-num">{coins}</span>{' '}
                  мон
                </span>
                <span className="font-mono-num text-[10.5px] px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-recessed)] text-[var(--text-secondary)]">
                  ДЕМО
                </span>
              </div>
              <p className="text-[11.5px] text-[var(--text-secondary)]">
                Реальные платежи отключены. Пополнение начисляет монеты
                бесплатно для проверки витрины.
              </p>
              <button
                type="button"
                onClick={() => {
                  onAddDemoCoins(500);
                  setDemoNotice('Начислено +500 монет (демо, 0 ₽).');
                }}
                className="w-full btn-primary h-8 text-[12px] font-medium cursor-pointer"
              >
                Начислить 500 монет (демо · 0 ₽)
              </button>
              {demoNotice && (
                <div className="text-[12px] text-[var(--accent)] font-medium">
                  {demoNotice}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="text-[var(--text-secondary)]">
                  Дневной лимит ИИ-генераций
                </span>
                <span className="font-mono-num font-medium text-[var(--text-primary)]">
                  {aiQuotaMax} / день
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={15}
                value={aiQuotaMax}
                onChange={(e) => onChangeAiQuotaMax(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="text-[var(--text-secondary)]">
                  Месячный лимит расходов
                </span>
                <span className="font-mono-num font-medium text-[var(--text-primary)]">
                  {monthlyLimit} ₽
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2000}
                step={100}
                value={monthlyLimit}
                onChange={(e) => setMonthlyLimit(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <label className="flex items-center justify-between p-2.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] cursor-pointer">
              <span className="text-[12.5px] text-[var(--text-primary)]">
                Разрешить загрузку рисунков на модерацию
              </span>
              <input
                type="checkbox"
                checked={allowUploads}
                onChange={(e) => setAllowUploads(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>

            <div className="p-3 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[var(--text-secondary)]">
                  Код привязки к @{currentNick}
                </span>
                <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                  {linkCode}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={linkCode}
                  onChange={(e) => setLinkCode(e.target.value)}
                  className="flex-1 h-7 px-2 rounded-[4px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] font-mono-num text-[12px]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.linkParent(currentNick, linkCode);
                    setLinkStatus(`Аккаунт @${currentNick} привязан (${linkCode})`);
                  }}
                  className="btn-secondary h-7 px-2.5 text-[11.5px] cursor-pointer"
                >
                  Привязать
                </button>
              </div>
              {linkStatus && (
                <div className="text-[11.5px] text-[var(--accent)]">
                  {linkStatus}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
