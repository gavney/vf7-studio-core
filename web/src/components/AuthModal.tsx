import React, { useState } from 'react';
import { Check, KeyRound, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { UserRole } from '../types/game';
import { DEMO_ACCOUNTS, ROLE_META, checkSafeContent } from '../utils/roles';
import { apiClient } from '../api/client';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  currentNick: string;
  currentRole: UserRole;
  expectedParentPin: string;
  onAuthenticate: (payload: {
    nickname: string;
    role: UserRole;
    coins?: number;
  }) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  currentNick,
  currentRole,
  expectedParentPin,
  onAuthenticate,
}) => {
  const [tab, setTab] = useState<'presets' | 'custom'>('presets');
  const [nickInput, setNickInput] = useState('');
  const [customRole, setCustomRole] = useState<UserRole>('child_senior');
  const [pinInput, setPinInput] = useState('1234');
  const [parentPinPrompt, setParentPinPrompt] = useState(false);
  const [parentVerifyPin, setParentVerifyPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const completeLogin = async (nickname: string, role: UserRole, presetCoins?: number) => {
    setBusy(true);
    setError(null);
    const cleanNick = nickname.trim().replace(/^@+/, '');
    const res = await apiClient.login(cleanNick, role, pinInput || undefined);
    setBusy(false);
    onAuthenticate({
      nickname: res?.nickname ?? cleanNick,
      role: (res?.role as UserRole | undefined) ?? role,
      coins: res?.coins ?? presetCoins,
    });
    setParentPinPrompt(false);
    setParentVerifyPin('');
    onClose();
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nickInput.trim().replace(/^@+/, '');
    if (clean.length < 2 || clean.length > 24) {
      setError('Никнейм должен содержать от 2 до 24 символов.');
      return;
    }
    if (!/^[a-zA-Z0-9_а-яА-ЯёЁ-]+$/.test(clean)) {
      setError('Используйте только буквы, цифры, «_» или «-» (без пробелов и контактов).');
      return;
    }
    const safe = checkSafeContent(clean);
    if (!safe.ok) {
      setError(safe.reason ?? 'Никнейм не прошёл проверку безопасности.');
      return;
    }
    if (customRole === 'parent' && pinInput.trim() !== expectedParentPin) {
      setError('Неверный PIN родителя (по умолчанию: 1234).');
      return;
    }
    await completeLogin(clean, customRole);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Аккаунт и выбор роли"
    >
      <div className="w-full max-w-[680px] rounded-[16px] bg-white border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-[0_20px_50px_rgba(0,0,0,0.18)]">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              Авторизация без персональных данных
            </div>
            <h2 className="heading-tight text-[19px] font-bold text-[var(--text-primary)] mt-0.5">
              Аккаунт и права доступа
            </h2>
            <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
              Сейчас:{' '}
              <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                @{currentNick}
              </span>{' '}
              ·{' '}
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-[6px] text-[11.5px] font-semibold"
                style={{
                  backgroundColor: ROLE_META[currentRole].badgeBg,
                  color: ROLE_META[currentRole].badgeText,
                }}
              >
                {ROLE_META[currentRole].label}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно входа"
            className="w-8 h-8 rounded-[8px] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:bg-[#F5F7F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('presets');
              setError(null);
            }}
            className={`h-9 px-3.5 rounded-[10px] text-[12.5px] font-semibold border cursor-pointer transition-colors ${
              tab === 'presets'
                ? 'bg-[#21A038] text-white border-[#21A038]'
                : 'bg-[#F6F8F6] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[#EDF2EE]'
            }`}
          >
            Роли и демо-аккаунты (7)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('custom');
              setError(null);
            }}
            className={`h-9 px-3.5 rounded-[10px] text-[12.5px] font-semibold border cursor-pointer transition-colors ${
              tab === 'custom'
                ? 'bg-[#21A038] text-white border-[#21A038]'
                : 'bg-[#F6F8F6] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[#EDF2EE]'
            }`}
          >
            Войти по нику
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-[10px] bg-[#FCE8E6] border border-[#F4C7C3] text-[#A5281B] text-[12.5px]">
            {error}
          </div>
        )}

        {parentPinPrompt && (
          <div className="p-3.5 rounded-[12px] bg-[#F5F8FB] border border-[#CFE0F5] space-y-2.5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1A5296]">
              <KeyRound className="w-4 h-4" />
              Подтвердите PIN родителя (демо-код: 1234)
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={parentVerifyPin}
                onChange={(e) => setParentVerifyPin(e.target.value)}
                placeholder="Введите PIN (1234)"
                className="flex-1 h-9 px-3 rounded-[8px] bg-white border border-[var(--border-subtle)] text-[13px] font-mono-num"
              />
              <button
                type="button"
                onClick={() => {
                  if (parentVerifyPin.trim() !== expectedParentPin) {
                    setError('Неверный PIN. Подсказка для демо: 1234');
                    return;
                  }
                  void completeLogin('parent_demo', 'parent', 0);
                }}
                className="h-9 px-4 rounded-[8px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[12.5px] font-semibold cursor-pointer"
              >
                Войти
              </button>
              <button
                type="button"
                onClick={() => {
                  setParentPinPrompt(false);
                  setParentVerifyPin('');
                }}
                className="h-9 px-3 rounded-[8px] bg-white border border-[var(--border-subtle)] text-[12.5px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </div>
        )}

        {tab === 'presets' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {DEMO_ACCOUNTS.map((acc) => {
              const meta = ROLE_META[acc.role];
              const isActive =
                currentNick === acc.nickname && currentRole === acc.role;
              return (
                <button
                  key={acc.nickname}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (acc.requiresPin) {
                      setParentPinPrompt(true);
                      setError(null);
                      return;
                    }
                    void completeLogin(acc.nickname, acc.role, acc.coins);
                  }}
                  className={`text-left p-3 rounded-[12px] border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#EEF8F0] border-[#21A038]'
                      : 'bg-[#F9FAF9] border-[var(--border-subtle)] hover:border-[#21A038]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-[13px] font-bold text-[var(--text-primary)]">
                      @{acc.nickname}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-semibold"
                      style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
                    >
                      {isActive && <Check className="w-3 h-3" />}
                      {meta.shortLabel}
                    </span>
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)] mt-1 leading-snug">
                    {acc.note}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleCustomSubmit} className="space-y-3">
            <div className="p-3 rounded-[10px] bg-[#F5F8F6] border border-[var(--border-subtle)] flex items-start gap-2.5 text-[12px] text-[var(--text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-[#21A038] shrink-0 mt-0.5" />
              <span>
                Мы не собираем телефон, email и ФИО. Выберите игровой ник и роль для
                работы с платформой.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Игровой никнейм
                </span>
                <input
                  type="text"
                  value={nickInput}
                  onChange={(e) => setNickInput(e.target.value)}
                  placeholder="Например: tima_dev"
                  className="w-full h-9 px-3 rounded-[8px] bg-[#F9FAF9] border border-[var(--border-subtle)] text-[13px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Роль аккаунта
                </span>
                <select
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value as UserRole)}
                  className="w-full h-9 px-2.5 rounded-[8px] bg-[#F9FAF9] border border-[var(--border-subtle)] text-[13px]"
                >
                  {(Object.keys(ROLE_META) as UserRole[]).map((roleKey) => (
                    <option key={roleKey} value={roleKey}>
                      {ROLE_META[roleKey].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {customRole === 'parent' && (
              <label className="block space-y-1">
                <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                  Родительский PIN (по умолчанию 1234)
                </span>
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  className="w-44 h-9 px-3 rounded-[8px] bg-[#F9FAF9] border border-[var(--border-subtle)] text-[13px] font-mono-num"
                />
              </label>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11.5px] text-[var(--text-muted)]">
                {ROLE_META[customRole].summary}
              </span>
              <button
                type="submit"
                disabled={busy}
                className="h-9 px-4 rounded-[10px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                Войти
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
