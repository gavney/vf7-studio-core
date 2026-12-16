import React, { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  UserPlus,
  X,
} from 'lucide-react';
import type { SubscriptionTier, UserRole } from '../types/game';
import { DEMO_ACCOUNTS, ROLE_META, checkSafeContent } from '../utils/roles';
import { apiClient, setStoredAuthToken } from '../api/client';

export interface LocalAccountRecord {
  nickname: string;
  password: string;
  role: UserRole;
  coins: number;
  parentNick?: string;
  parentPin?: string;
}

export const LOCAL_ACCOUNTS_KEY = 'sber_local_accounts_v1';

export function loadLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalAccountRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAccounts(accounts: LocalAccountRecord[]) {
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
  currentNick: string;
  currentRole: UserRole;
  expectedParentPin: string;
  kidsMode?: boolean;
  initialTab?: 'login' | 'register' | 'presets';
  onAuthenticate: (payload: {
    nickname: string;
    role: UserRole;
    coins?: number;
    subscriptionTier?: SubscriptionTier;
    dailyTokenUsed?: number;
    dailyTokenLimit?: number;
  }) => void;
  onLogout?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  isAuthenticated,
  currentNick,
  currentRole,
  expectedParentPin,
  kidsMode = false,
  initialTab = 'login',
  onAuthenticate,
  onLogout,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'presets'>(initialTab);
  const [nickInput, setNickInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [customRole, setCustomRole] = useState<UserRole>(
    kidsMode ? 'child_junior' : 'child_senior'
  );
  const [pinInput, setPinInput] = useState('1234');

  const [parentRegMode, setParentRegMode] = useState<'existing' | 'new_parent'>('existing');
  const [parentNickInput, setParentNickInput] = useState('');
  const [parentPasswordInput, setParentPasswordInput] = useState('');
  const [newParentNick, setNewParentNick] = useState('');
  const [newParentPassword, setNewParentPassword] = useState('');
  const [newParentPin, setNewParentPin] = useState('1234');

  const [parentPinPrompt, setParentPinPrompt] = useState(false);
  const [parentVerifyPin, setParentVerifyPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const isChildRole = customRole === 'child_junior' || customRole === 'child_senior';
  const loggedInAsParent = isAuthenticated && (currentRole === 'parent' || currentRole === 'admin');

  const completeLocalOrRemote = (
    nickname: string,
    role: UserRole,
    presetCoins?: number,
    extra?: {
      subscriptionTier?: SubscriptionTier;
      dailyTokenUsed?: number;
      dailyTokenLimit?: number;
    }
  ) => {
    onAuthenticate({ nickname, role, coins: presetCoins, ...extra });
    setParentPinPrompt(false);
    setParentVerifyPin('');
    setPasswordInput('');
    setPasswordConfirm('');
    setParentPasswordInput('');
    setNewParentPassword('');
    onClose();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nickInput.trim().replace(/^@+/, '');
    if (clean.length < 2 || clean.length > 24) {
      setError('Логин: от 2 до 24 символов.');
      return;
    }
    if (passwordInput.length < 4) {
      setError('Пароль: минимум 4 символа.');
      return;
    }

    setBusy(true);
    setError(null);
    const res = await apiClient.loginWithPassword(clean, passwordInput);
    setBusy(false);

    if (res.ok && res.user) {
      completeLocalOrRemote(res.user.nickname, res.user.role as UserRole, res.user.coins, {
        subscriptionTier: res.user.subscription_tier,
        dailyTokenUsed: res.user.daily_token_used,
        dailyTokenLimit: res.user.daily_token_limit,
      });
      return;
    }

    if (!res.offline) {
      setError(res.error || 'Неверный логин или пароль.');
      return;
    }

    const demoHit = DEMO_ACCOUNTS.find(
      (a) => a.nickname.toLowerCase() === clean.toLowerCase()
    );
    if (demoHit) {
      if (demoHit.password !== passwordInput) {
        setError('Неверный логин или пароль.');
        return;
      }
      completeLocalOrRemote(demoHit.nickname, demoHit.role, demoHit.coins);
      return;
    }
    const localHit = loadLocalAccounts().find(
      (a) => a.nickname.toLowerCase() === clean.toLowerCase()
    );
    if (!localHit || localHit.password !== passwordInput) {
      setError('Неверный логин или пароль.');
      return;
    }
    completeLocalOrRemote(localHit.nickname, localHit.role, localHit.coins);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nickInput.trim().replace(/^@+/, '');
    if (clean.length < 2 || clean.length > 24) {
      setError('Логин: от 2 до 24 символов.');
      return;
    }
    if (!/^[a-zA-Z0-9_а-яА-ЯёЁ-]+$/.test(clean)) {
      setError('Логин: только буквы, цифры, «_» или «-».');
      return;
    }
    const safe = checkSafeContent(clean);
    if (!safe.ok) {
      setError(safe.reason ?? 'Недопустимый логин.');
      return;
    }
    if (passwordInput.length < 4) {
      setError('Пароль: минимум 4 символа.');
      return;
    }
    if (passwordInput !== passwordConfirm) {
      setError('Пароли не совпадают.');
      return;
    }
    if (customRole === 'parent' && pinInput.trim().length < 4) {
      setError('PIN: минимум 4 символа.');
      return;
    }

    let cleanParentNick = '';
    let cleanNewParentNick = '';
    if (isChildRole && !loggedInAsParent) {
      if (parentRegMode === 'existing') {
        cleanParentNick = parentNickInput.trim().replace(/^@+/, '');
        if (cleanParentNick.length < 2 || parentPasswordInput.length < 4) {
          setError('Укажите логин и пароль родителя.');
          return;
        }
      } else {
        cleanNewParentNick = newParentNick.trim().replace(/^@+/, '');
        if (cleanNewParentNick.length < 2 || !/^[a-zA-Z0-9_а-яА-ЯёЁ-]+$/.test(cleanNewParentNick)) {
          setError('Некорректный логин родителя.');
          return;
        }
        if (cleanNewParentNick.toLowerCase() === clean.toLowerCase()) {
          setError('Логины родителя и ребёнка должны отличаться.');
          return;
        }
        const safeParent = checkSafeContent(cleanNewParentNick);
        if (!safeParent.ok) {
          setError(safeParent.reason ?? 'Недопустимый логин родителя.');
          return;
        }
        if (newParentPassword.length < 4 || newParentPin.trim().length < 4) {
          setError('Пароль и PIN родителя: минимум 4 символа.');
          return;
        }
      }
    }

    setBusy(true);
    setError(null);
    const res = await apiClient.registerAccount({
      nickname: clean,
      password: passwordInput,
      role: customRole,
      pin: customRole === 'parent' ? pinInput.trim() : undefined,
      ...(isChildRole && !loggedInAsParent && parentRegMode === 'existing'
        ? { parent_nickname: cleanParentNick, parent_password: parentPasswordInput }
        : {}),
      ...(isChildRole && !loggedInAsParent && parentRegMode === 'new_parent'
        ? {
            new_parent_nickname: cleanNewParentNick,
            new_parent_password: newParentPassword,
            new_parent_pin: newParentPin.trim() || '1234',
          }
        : {}),
    });
    setBusy(false);

    if (res.ok && res.user) {
      completeLocalOrRemote(res.user.nickname, res.user.role as UserRole, res.user.coins, {
        subscriptionTier: res.user.subscription_tier,
        dailyTokenUsed: res.user.daily_token_used,
        dailyTokenLimit: res.user.daily_token_limit,
      });
      return;
    }

    if (!res.offline) {
      setError(res.error || 'Не удалось зарегистрироваться.');
      return;
    }

    const locals = loadLocalAccounts();
    const isTaken = (n: string) =>
      DEMO_ACCOUNTS.some((a) => a.nickname.toLowerCase() === n.toLowerCase()) ||
      locals.some((a) => a.nickname.toLowerCase() === n.toLowerCase());

    if (isTaken(clean)) {
      setError('Логин занят.');
      return;
    }

    let resolvedParent = loggedInAsParent ? currentNick : '';
    const updatedLocals = [...locals];

    if (isChildRole && !loggedInAsParent) {
      if (parentRegMode === 'existing') {
        const foundParent =
          DEMO_ACCOUNTS.find((a) => a.nickname.toLowerCase() === cleanParentNick.toLowerCase()) ||
          locals.find((a) => a.nickname.toLowerCase() === cleanParentNick.toLowerCase());
        if (!foundParent || (foundParent.role !== 'parent' && foundParent.role !== 'admin')) {
          setError('Родитель не найден.');
          return;
        }
        if (foundParent.password !== parentPasswordInput) {
          setError('Неверный пароль родителя.');
          return;
        }
        resolvedParent = foundParent.nickname;
      } else {
        if (isTaken(cleanNewParentNick)) {
          setError('Логин родителя занят.');
          return;
        }
        updatedLocals.push({
          nickname: cleanNewParentNick,
          password: newParentPassword,
          role: 'parent',
          coins: 0,
          parentPin: newParentPin.trim() || '1234',
        });
        resolvedParent = cleanNewParentNick;
      }
    }

    const starterCoins = isChildRole ? 200 : 0;
    updatedLocals.push({
      nickname: clean,
      password: passwordInput,
      role: customRole,
      coins: starterCoins,
      parentNick: isChildRole ? resolvedParent : undefined,
      parentPin: customRole === 'parent' ? pinInput.trim() || '1234' : undefined,
    });
    saveLocalAccounts(updatedLocals);
    completeLocalOrRemote(clean, customRole, starterCoins);
  };

  const handleDemoLogin = async (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setBusy(true);
    setError(null);
    const res = await apiClient.loginWithPassword(acc.nickname, acc.password, acc.role);
    setBusy(false);
    if (res.ok && res.user) {
      completeLocalOrRemote(res.user.nickname, res.user.role as UserRole, res.user.coins, {
        subscriptionTier: res.user.subscription_tier,
        dailyTokenUsed: res.user.daily_token_used,
        dailyTokenLimit: res.user.daily_token_limit,
      });
      return;
    }
    completeLocalOrRemote(acc.nickname, acc.role, acc.coins);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Аккаунт"
    >
      <div className="w-full max-w-[540px] rounded-[20px] bg-white border border-[var(--border-subtle)] p-5 space-y-4 max-h-[92vh] overflow-y-auto shadow-[0_24px_60px_rgba(0,0,0,0.22)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <h2
              className={`heading-tight font-bold text-[var(--text-primary)] ${
                kidsMode ? 'text-[22px]' : 'text-[18px]'
              }`}
            >
              Аккаунт
            </h2>
            {isAuthenticated && (
              <span className="font-mono-num text-[13px] font-semibold text-[#146B24] bg-[#E7F6EC] px-2 py-0.5 rounded-[6px] truncate">
                @{currentNick}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isAuthenticated && onLogout && (
              <button
                type="button"
                onClick={() => {
                  setStoredAuthToken(null);
                  onLogout();
                  setTab('login');
                  setError(null);
                }}
                className="h-8 px-2.5 rounded-[8px] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[12px] font-semibold text-[#B91C1C] inline-flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Выйти</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
              className="w-8 h-8 rounded-[8px] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:bg-[#F5F7F5] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`${kidsMode ? 'h-11 px-4 text-[15px]' : 'h-9 px-3.5 text-[13px]'} rounded-[10px] font-semibold border cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              tab === 'login'
                ? 'bg-[#21A038] text-white border-[#21A038]'
                : 'bg-[#F6F8F6] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[#EDF2EE]'
            }`}
          >
            <LogIn className="w-4 h-4" />
            <span>Вход</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`${kidsMode ? 'h-11 px-4 text-[15px]' : 'h-9 px-3.5 text-[13px]'} rounded-[10px] font-semibold border cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
              tab === 'register'
                ? 'bg-[#21A038] text-white border-[#21A038]'
                : 'bg-[#F6F8F6] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[#EDF2EE]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Регистрация</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('presets');
              setError(null);
            }}
            className={`${kidsMode ? 'h-11 px-4 text-[15px]' : 'h-9 px-3.5 text-[13px]'} rounded-[10px] font-semibold border cursor-pointer transition-colors ${
              tab === 'presets'
                ? 'bg-[#21A038] text-white border-[#21A038]'
                : 'bg-[#F6F8F6] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[#EDF2EE]'
            }`}
          >
            Демо (7)
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-[10px] bg-[#FCE8E6] border border-[#F4C7C3] text-[#A5281B] text-[13px] font-medium">
            {error}
          </div>
        )}

        {parentPinPrompt && (
          <div className="p-3 rounded-[10px] bg-[#F5F8FB] border border-[#CFE0F5] space-y-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1A5296]">
              <KeyRound className="w-4 h-4" />
              <span>PIN родителя (1234)</span>
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={parentVerifyPin}
                onChange={(e) => setParentVerifyPin(e.target.value)}
                placeholder="1234"
                className="flex-1 h-9 px-3 rounded-[8px] bg-white border border-[var(--border-subtle)] text-[14px] font-mono-num"
              />
              <button
                type="button"
                onClick={() => {
                  if (parentVerifyPin.trim() !== expectedParentPin) {
                    setError('Неверный PIN.');
                    return;
                  }
                  const parentAcc = DEMO_ACCOUNTS.find((a) => a.role === 'parent')!;
                  void handleDemoLogin(parentAcc);
                }}
                className="h-9 px-4 rounded-[8px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[13px] font-semibold cursor-pointer"
              >
                Войти
              </button>
              <button
                type="button"
                onClick={() => {
                  setParentPinPrompt(false);
                  setParentVerifyPin('');
                }}
                className="h-9 px-3 rounded-[8px] bg-white border border-[var(--border-subtle)] text-[13px] cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </div>
        )}

        {tab === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className={`${kidsMode ? 'text-[15px]' : 'text-[12.5px]'} font-semibold text-[var(--text-primary)]`}>
                  Логин
                </span>
                <input
                  type="text"
                  autoComplete="username"
                  value={nickInput}
                  onChange={(e) => setNickInput(e.target.value)}
                  placeholder="kosmokot"
                  className={`w-full px-3 rounded-[10px] bg-[#F9FAF9] border border-[var(--border-subtle)] focus:border-[#21A038] focus:outline-none ${
                    kidsMode ? 'h-12 text-[16px]' : 'h-10 text-[14px]'
                  }`}
                />
              </label>

              <label className="block space-y-1">
                <span className={`${kidsMode ? 'text-[15px]' : 'text-[12.5px]'} font-semibold text-[var(--text-primary)]`}>
                  Пароль
                </span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••"
                    className={`w-full pl-3 pr-9 rounded-[10px] bg-[#F9FAF9] border border-[var(--border-subtle)] focus:border-[#21A038] focus:outline-none ${
                      kidsMode ? 'h-12 text-[16px]' : 'h-10 text-[14px]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Показать пароль"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className={`w-full ${
                kidsMode ? 'h-12 text-[16px]' : 'h-10 text-[14px]'
              } rounded-[10px] bg-[#21A038] hover:bg-[#1B872E] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60`}
            >
              <LogIn className="w-4 h-4" />
              <span>{busy ? 'Входим…' : 'Войти'}</span>
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Логин
                </span>
                <input
                  type="text"
                  autoComplete="username"
                  value={nickInput}
                  onChange={(e) => setNickInput(e.target.value)}
                  placeholder="tima_2026"
                  className="w-full h-10 px-3 rounded-[10px] bg-[#F9FAF9] border border-[var(--border-subtle)] text-[14px] focus:border-[#21A038] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Роль
                </span>
                <select
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value as UserRole)}
                  className="w-full h-10 px-2.5 rounded-[10px] bg-[#F9FAF9] border border-[var(--border-subtle)] text-[14px]"
                >
                  {(Object.keys(ROLE_META) as UserRole[]).map((roleKey) => (
                    <option key={roleKey} value={roleKey}>
                      {ROLE_META[roleKey].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Пароль
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="От 4 символов"
                  className="w-full h-10 px-3 rounded-[10px] bg-[#F9FAF9] border border-[var(--border-subtle)] text-[14px] focus:border-[#21A038] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Повтор пароля
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                  placeholder="••••••"
                  className="w-full h-10 px-3 rounded-[10px] bg-[#F9FAF9] border border-[var(--border-subtle)] text-[14px] focus:border-[#21A038] focus:outline-none"
                />
              </label>
            </div>

            {customRole === 'parent' && (
              <label className="block space-y-1">
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  PIN-код родителя
                </span>
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="1234"
                  className="w-40 h-10 px-3 rounded-[10px] bg-[#F9FAF9] border border-[var(--border-subtle)] text-[14px] font-mono-num"
                />
              </label>
            )}

            {isChildRole && (
              <div className="p-3 rounded-[12px] bg-[#F5F9FF] border border-[#CFE0F5] space-y-2.5">
                {loggedInAsParent ? (
                  <div className="text-[12.5px] font-semibold text-[#1E3A8A]">
                    Родитель: @{currentNick}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-bold text-[#1E40AF]">
                        Родитель
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setParentRegMode('existing');
                            setError(null);
                          }}
                          className={`h-7 px-2.5 rounded-[7px] text-[11.5px] font-semibold border cursor-pointer ${
                            parentRegMode === 'existing'
                              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                              : 'bg-white text-[#1E3A8A] border-[#BFDBFE]'
                          }`}
                        >
                          Есть аккаунт
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setParentRegMode('new_parent');
                            setError(null);
                          }}
                          className={`h-7 px-2.5 rounded-[7px] text-[11.5px] font-semibold border cursor-pointer ${
                            parentRegMode === 'new_parent'
                              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                              : 'bg-white text-[#1E3A8A] border-[#BFDBFE]'
                          }`}
                        >
                          Новый родитель
                        </button>
                      </div>
                    </div>

                    {parentRegMode === 'existing' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={parentNickInput}
                          onChange={(e) => setParentNickInput(e.target.value)}
                          placeholder="Логин родителя"
                          className="h-9 px-3 rounded-[8px] bg-white border border-[#BFDBFE] text-[13px]"
                        />
                        <input
                          type="password"
                          value={parentPasswordInput}
                          onChange={(e) => setParentPasswordInput(e.target.value)}
                          placeholder="Пароль родителя"
                          className="h-9 px-3 rounded-[8px] bg-white border border-[#BFDBFE] text-[13px]"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={newParentNick}
                          onChange={(e) => setNewParentNick(e.target.value)}
                          placeholder="Логин родителя"
                          className="h-9 px-3 rounded-[8px] bg-white border border-[#BFDBFE] text-[13px]"
                        />
                        <input
                          type="password"
                          value={newParentPassword}
                          onChange={(e) => setNewParentPassword(e.target.value)}
                          placeholder="Пароль"
                          className="h-9 px-3 rounded-[8px] bg-white border border-[#BFDBFE] text-[13px]"
                        />
                        <input
                          type="password"
                          value={newParentPin}
                          onChange={(e) => setNewParentPin(e.target.value)}
                          placeholder="PIN (1234)"
                          className="h-9 px-3 rounded-[8px] bg-white border border-[#BFDBFE] text-[13px] font-mono-num"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-10 rounded-[10px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              <span>{busy ? 'Создаём…' : 'Зарегистрироваться'}</span>
            </button>
          </form>
        )}

        {tab === 'presets' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => {
              const meta = ROLE_META[acc.role];
              const isActive =
                isAuthenticated && currentNick === acc.nickname && currentRole === acc.role;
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
                    void handleDemoLogin(acc);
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
                  <div className="text-[11.5px] font-mono-num text-[var(--text-muted)] mt-1">
                    Пароль: {acc.password}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
