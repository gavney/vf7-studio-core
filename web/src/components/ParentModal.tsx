import React, { useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { apiClient, type ParentChildSummary } from '../api/client';
import { DEMO_ACCOUNTS, checkSafeContent } from '../utils/roles';
import { loadLocalAccounts, saveLocalAccounts } from './AuthModal';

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
  const [children, setChildren] = useState<ParentChildSummary[]>([]);
  const [childNick, setChildNick] = useState('');
  const [childPassword, setChildPassword] = useState('');
  const [childRole, setChildRole] = useState<'child_junior' | 'child_senior'>('child_junior');
  const [childRegError, setChildRegError] = useState<string | null>(null);
  const [childRegSuccess, setChildRegSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !unlocked) return;
    void apiClient.fetchParentChildren(currentNick).then((rows) => {
      if (rows) setChildren(rows);
    });
  }, [open, unlocked, currentNick]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[12px] max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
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

            {/* Регистрация аккаунта ребёнка родителем */}
            <div className="p-3.5 rounded-[10px] bg-[#F5F9FF] border border-[#CFE0F5] space-y-2.5">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#1A5296]">
                <UserPlus className="w-4 h-4" />
                <span>Зарегистрировать аккаунт ребёнка</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={childNick}
                  onChange={(e) => setChildNick(e.target.value)}
                  placeholder="Логин ребёнка"
                  className="h-8 px-2.5 rounded-[6px] bg-white border border-[#CFE0F5] text-[12.5px]"
                />
                <input
                  type="password"
                  value={childPassword}
                  onChange={(e) => setChildPassword(e.target.value)}
                  placeholder="Пароль (от 4 симв.)"
                  className="h-8 px-2.5 rounded-[6px] bg-white border border-[#CFE0F5] text-[12.5px]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={childRole}
                  onChange={(e) => setChildRole(e.target.value as 'child_junior' | 'child_senior')}
                  className="flex-1 h-8 px-2 rounded-[6px] bg-white border border-[#CFE0F5] text-[12px]"
                >
                  <option value="child_junior">Ребёнок 6–9 лет (детский режим)</option>
                  <option value="child_senior">Ребёнок 10–13 лет</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    setChildRegError(null);
                    setChildRegSuccess(null);
                    const clean = childNick.trim().replace(/^@+/, '');
                    if (clean.length < 2 || !/^[a-zA-Z0-9_а-яА-ЯёЁ-]+$/.test(clean)) {
                      setChildRegError('Логин ребёнка: от 2 символов (буквы, цифры, _ или -).');
                      return;
                    }
                    const safe = checkSafeContent(clean);
                    if (!safe.ok) {
                      setChildRegError(safe.reason ?? 'Недопустимый логин.');
                      return;
                    }
                    if (childPassword.length < 4) {
                      setChildRegError('Пароль ребёнка должен быть не короче 4 символов.');
                      return;
                    }
                    const res = await apiClient.parentRegisterChild(currentNick, {
                      child_nickname: clean,
                      child_password: childPassword,
                      child_role: childRole,
                      daily_ai_limit: aiQuotaMax,
                      uploads_allowed: allowUploads,
                    });
                    if (res.ok && res.child) {
                      setChildRegSuccess(`Аккаунт ребёнка @${res.child.nickname} создан и привязан!`);
                      setChildNick('');
                      setChildPassword('');
                      const rows = await apiClient.fetchParentChildren(currentNick);
                      if (rows) setChildren(rows);
                      return;
                    }
                    if (!res.offline) {
                      setChildRegError(res.error || 'Не удалось создать аккаунт ребёнка.');
                      return;
                    }
                    const locals = loadLocalAccounts();
                    const taken =
                      DEMO_ACCOUNTS.some((a) => a.nickname.toLowerCase() === clean.toLowerCase()) ||
                      locals.some((a) => a.nickname.toLowerCase() === clean.toLowerCase());
                    if (taken) {
                      setChildRegError('Такой логин уже занят.');
                      return;
                    }
                    saveLocalAccounts([
                      ...locals,
                      {
                        nickname: clean,
                        password: childPassword,
                        role: childRole,
                        coins: 200,
                        parentNick: currentNick,
                      },
                    ]);
                    setChildren((prev) => [
                      {
                        nickname: clean,
                        role: childRole,
                        coins: 200,
                        daily_ai_used: 0,
                        daily_ai_limit: aiQuotaMax,
                        uploads_allowed: allowUploads,
                      },
                      ...prev,
                    ]);
                    setChildRegSuccess(`Аккаунт ребёнка @${clean} создан!`);
                    setChildNick('');
                    setChildPassword('');
                  }}
                  className="h-8 px-3 rounded-[6px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-semibold cursor-pointer"
                >
                  Создать ребёнка
                </button>
              </div>
              {childRegError && (
                <div className="text-[11.5px] text-[#B91C1C] font-medium">{childRegError}</div>
              )}
              {childRegSuccess && (
                <div className="text-[11.5px] text-[#15803D] font-semibold">{childRegSuccess}</div>
              )}
              {children.length > 0 && (
                <div className="pt-1 border-t border-[#DBEAFE] space-y-1">
                  <div className="text-[11px] font-semibold text-[#1E3A8A]">
                    Привязанные дети ({children.length}):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {children.map((c) => (
                      <span
                        key={c.nickname}
                        className="px-2 py-0.5 rounded-[6px] bg-white border border-[#BFDBFE] text-[11.5px] font-mono-num text-[#1E3A8A]"
                      >
                        @{c.nickname} ({c.role === 'child_junior' ? '6–9' : '10–13'})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
