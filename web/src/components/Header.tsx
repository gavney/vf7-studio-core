import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  Compass,
  GraduationCap,
  Home,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Plus,
  Search,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Smile,
  Sparkles,
  UserPlus,
  Volume2,
  VolumeX,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import type { AgeMode, CatalogGame, HeroSkin, NavTab, UserRole } from '../types/game';
import type { GigaChatCallMode } from './GigaChatCallModal';
import { soundFx } from '../utils/soundFx';
import { ROLE_META, isStaffRole } from '../utils/roles';

interface HeaderProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  recentGames?: CatalogGame[];
  onPlayGame?: (game: CatalogGame) => void;
  coins: number;
  aiQuotaLeft?: number;
  aiQuotaMax?: number;
  onOpenCoinsModal: () => void;
  onOpenParentModal: () => void;
  ageMode: AgeMode;
  onToggleAgeMode: () => void;
  isAuthenticated: boolean;
  currentNick: string;
  currentRole: UserRole;
  onSwitchNick: (nick: string) => void;
  onOpenAuthModal: () => void;
  onOpenRegisterModal?: () => void;
  onLogout?: () => void;
  onOpenModerationModal: () => void;
  activeSkin: HeroSkin;
  notificationsCount: number;
  onOpenNotifications: () => void;
  onOpenGigaChat?: (mode: GigaChatCallMode) => void;
  onOpenManualEditor?: () => void;
  onSwitchToKidsMode?: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; Icon: LucideIcon }> = [
  { id: 'catalog', label: 'Главная', Icon: Home },
  { id: 'feed', label: 'Лента', Icon: Compass },
  { id: 'courses', label: 'Курсы', Icon: GraduationCap },
  { id: 'shop', label: 'Магазин', Icon: ShoppingBag },
  { id: 'editor', label: 'Создать', Icon: Wand2 },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  coins,
  onOpenCoinsModal,
  onOpenParentModal,
  ageMode,
  onToggleAgeMode,
  isAuthenticated,
  currentNick,
  currentRole,
  onOpenAuthModal,
  onOpenRegisterModal,
  onLogout,
  onOpenModerationModal,
  notificationsCount,
  onOpenNotifications,
  onOpenGigaChat,
  onOpenManualEditor,
  onSwitchToKidsMode,
}) => {
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const roleMeta = ROLE_META[currentRole];
  const staff = isStaffRole(currentRole);
  const initials = (currentNick.replace(/[^a-zA-Zа-яА-Я0-9]/g, '').slice(0, 2) || 'СБ').toUpperCase();

  return (
    <header
      className="sticky top-0 z-40 w-full border-b border-[#CBE7D5]"
      style={{
        background: 'linear-gradient(180deg, #D9F7E4 0%, #EBFBF1 68%, #FFFFFF 100%)',
      }}
    >
      <div className="w-full px-3 sm:px-5 h-[64px] flex items-center justify-between gap-2 sm:gap-4 relative">
        {/* Левая группа: крупный бренд Сбер Игры + Меню + 4 лаконичные вкладки */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="flex items-center bg-white/95 border border-[#CBE7D5] rounded-[16px] p-1 shadow-[0_3px_12px_rgba(20,60,35,0.07)] gap-1">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onTabChange('catalog');
              }}
              className="h-9 px-2.5 rounded-[12px] hover:bg-[#F1FAF4] transition-colors flex items-center gap-2.5 cursor-pointer shrink-0"
              title="На главную Сбер Игр"
            >
              <img
                src="/assets/sber-games-logo.png"
                alt="Сбер Игры"
                className="w-8 h-8 rounded-[10px] object-cover shadow-[0_3px_10px_rgba(33,160,56,0.28)] ring-1 ring-[#21A038]/20 shrink-0"
              />
              <span
                style={{ fontFamily: 'var(--font-display)' }}
                className="hidden sm:inline-flex items-baseline gap-1 font-extrabold text-[18px] tracking-[-0.03em] leading-none whitespace-nowrap"
              >
                <span className="text-[#141A16]">Сбер</span>
                <span className="bg-gradient-to-r from-[#16A34A] via-[#059669] to-[#0891B2] bg-clip-text text-transparent">
                  Игры
                </span>
              </span>
              <span
                style={{ fontFamily: 'var(--font-display)' }}
                className="sm:hidden font-extrabold text-[15px] tracking-[-0.02em] text-[#141A16] whitespace-nowrap"
              >
                Сбер
              </span>
            </button>

            <div className="w-px h-5 bg-[#DCEEE2]" />

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              className="relative h-9 px-2.5 rounded-[12px] hover:bg-[#F1F8F3] text-[#1A241E] text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Menu className="w-4 h-4 stroke-[2]" />
              <span className="hidden xl:inline">Меню</span>
            </button>
          </div>

          <nav aria-label="Основные разделы" className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isCreateTab = item.id === 'editor';
              const isActive = isCreateTab
                ? activeTab === 'editor' || activeTab === 'studio'
                : activeTab === item.id;
              const Icon = item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  title={isCreateTab ? 'Создать игру с нейросетью ГигаЧат' : item.label}
                  className={`h-9 px-3 rounded-full text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    isCreateTab
                      ? 'bg-[#E6F7EC] hover:bg-[#D2F2DD] text-[#146B24] font-semibold border border-[#A7DFB9] shadow-xs'
                      : isActive
                        ? 'bg-white text-[#141A16] font-semibold border border-[#BFE6CB] shadow-xs'
                        : 'text-[#3F4E44] hover:bg-white/75 hover:text-[#141A16]'
                  }`}
                >
                  <Icon className={`w-4 h-4 stroke-[2] shrink-0 ${isCreateTab ? 'text-[#21A038]' : ''}`} />
                  <span>{item.label}</span>
                  {isCreateTab && !isAuthenticated && <Lock className="w-3 h-3 text-[#146B24]/75" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Центральная сберовская капсула: Поиск + выделенная кнопка ГигаЧат */}
        <div className="hidden md:flex items-center gap-2 flex-1 max-w-[460px] mx-1 min-w-0">
          <div className="w-full h-11 rounded-full bg-white border border-[#BFE6CB] focus-within:border-[#21A038] shadow-[0_4px_18px_rgba(33,160,56,0.12)] pl-3.5 pr-1.5 flex items-center gap-2 transition-colors">
            <Search className="w-4 h-4 text-[#7C8C82] shrink-0" />

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeTab !== 'catalog' && e.target.value.trim()) {
                  onTabChange('catalog');
                }
              }}
              placeholder="Найти игру или идею..."
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[#7E8D83] focus:outline-none"
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="text-[14px] font-mono-num text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1 cursor-pointer"
              >
                ×
              </button>
            )}

            {onOpenGigaChat && (
              <button
                type="button"
                onClick={() => onOpenGigaChat('pick')}
                className="h-8 px-3.5 rounded-full text-white text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 shadow-[0_4px_14px_rgba(14,165,122,0.38)] hover:brightness-110 active:scale-[0.98] transition-all"
                style={{
                  background: 'linear-gradient(135deg, #16A34A 0%, #059669 52%, #0284C7 100%)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Спросите ГигаЧат</span>
              </button>
            )}
          </div>
        </div>

        {/* Правая разгруженная панель: баланс монет, звук, уведомления и профиль */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            title="Поиск игр"
            aria-label="Поиск игр"
            className="sm:hidden w-8 h-8 rounded-full bg-white border border-[#CBE7D5] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          <div className="flex items-center h-9 pl-2.5 pr-1 rounded-full bg-white/95 border border-[#CBE7D5] gap-1.5">
            <img src="/assets/icons/ui-coin.svg" alt="" className="w-4 h-4 object-contain shrink-0" />
            <span className="font-mono-num text-[12.5px] font-bold text-[var(--text-primary)]">
              {coins}
            </span>
            <button
              type="button"
              onClick={onOpenCoinsModal}
              title="Пополнить сберкоины (демо)"
              aria-label="Пополнить сберкоины"
              className="w-6 h-6 rounded-full bg-[#F5C431] hover:bg-[#E7B623] text-[#262626] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              soundFx.setMuted(next);
              setMuted(next);
            }}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="hidden sm:flex w-8 h-8 rounded-full bg-white/95 border border-[#CBE7D5] hover:border-[#21A038] items-center justify-center text-[#3F4E44] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            title="Уведомления"
            className="hidden sm:flex relative w-8 h-8 rounded-full bg-white/95 border border-[#CBE7D5] hover:border-[#21A038] items-center justify-center text-[#3F4E44] cursor-pointer"
          >
            <Bell className="w-4 h-4 stroke-[1.9]" />
            {notificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#21A038]" />
            )}
          </button>

          {onSwitchToKidsMode && (
            <button
              type="button"
              onClick={onSwitchToKidsMode}
              title="Переключить на простой детский интерфейс с большой кнопкой голоса"
              className="h-9 px-3 rounded-full bg-[#FEF9C3] hover:bg-[#FEF08A] border border-[#FDE047] text-[#854D0E] text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              <Smile className="w-4 h-4 shrink-0" />
              <span className="hidden xl:inline">Для детей</span>
            </button>
          )}

          {/* Блок профиля/входа/регистрации/выхода */}
          {isAuthenticated ? (
            <div className="flex items-center bg-white/95 border border-[#CBE7D5] rounded-[14px] p-1 shadow-[0_2px_10px_rgba(20,60,35,0.06)] gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onTabChange('profile')}
                title={`Профиль @${currentNick}`}
                className="hidden sm:flex w-7 h-7 rounded-[9px] bg-[#F3F6F4] hover:bg-[#E7F6EC] text-[#1A241E] font-mono-num text-[11px] font-bold items-center justify-center cursor-pointer"
              >
                {initials}
              </button>
              <button
                type="button"
                onClick={onOpenAuthModal}
                title="Аккаунт и переключение роли"
                className="h-7 px-2.5 rounded-[9px] bg-[#18181B] hover:bg-[#27272A] text-white text-[12px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
              >
                <span className="sm:hidden font-mono-num">{initials}</span>
                <span className="hidden sm:inline">{roleMeta.shortLabel}</span>
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  title="Выйти из аккаунта"
                  aria-label="Выйти из аккаунта"
                  className="h-7 px-2 rounded-[9px] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Выйти</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="h-9 px-3 rounded-full bg-[#21A038] hover:bg-[#19872E] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Войти</span>
              </button>
              {onOpenRegisterModal && (
                <button
                  type="button"
                  onClick={onOpenRegisterModal}
                  className="hidden sm:inline-flex h-9 px-3 rounded-full bg-white hover:bg-[#F2FBF5] border border-[#CBE7D5] text-[#146B24] text-[12.5px] font-bold items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Регистрация</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Выпадающее «Меню» Сбер Игр (сюда перенесена и админка/модерация) */}
        {menuOpen && (
          <div
            className="absolute top-[64px] left-3 w-72 rounded-[14px] bg-white border border-[#CBE7D5] shadow-xl p-2.5 space-y-1 z-50"
            onMouseLeave={() => setMenuOpen(false)}
          >
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Разделы Сбер Игр
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={`menu-${item.id}`}
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onTabChange(item.id);
                  }}
                  className="w-full h-9 px-2.5 rounded-[9px] hover:bg-[#EEF8F0] flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)] cursor-pointer text-left"
                >
                  <Icon className={`w-4 h-4 stroke-[1.9] ${item.id === 'editor' ? 'text-[#21A038]' : 'text-[#27272A]'}`} />
                  <span>{item.id === 'editor' ? 'Создать с ИИ (ГигаЧат)' : item.label}</span>
                </button>
              );
            })}
            {onOpenManualEditor && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenManualEditor();
                }}
                className="w-full h-9 px-2.5 rounded-[9px] hover:bg-[#F3F4F6] flex items-center justify-between text-[12.5px] text-[#475569] cursor-pointer text-left"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#64748B]" />
                  <span>Конструктор вручную</span>
                </span>
                <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-[#E2E8F0] text-[#334155]">
                  Про
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onToggleAgeMode();
              }}
              className="w-full h-9 px-2.5 rounded-[9px] hover:bg-[#EEF8F0] flex items-center justify-between text-[12.5px] text-[var(--text-secondary)] cursor-pointer"
            >
              <span>Возрастной режим</span>
              <span className="font-mono-num font-semibold text-[#21A038]">
                {ageMode === 'wizard' ? '6–9 лет' : '10–13 лет'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenParentModal();
              }}
              className="w-full h-9 px-2.5 rounded-[9px] hover:bg-[#EEF8F0] flex items-center justify-between text-[12.5px] text-[var(--text-secondary)] cursor-pointer"
            >
              <span>Родительский контроль</span>
              <span className="text-[11px] text-[var(--text-muted)]">PIN 1234</span>
            </button>
            {onSwitchToKidsMode && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSwitchToKidsMode();
                }}
                className="w-full h-9 px-2.5 rounded-[9px] bg-[#FEF9C3] hover:bg-[#FEF08A] flex items-center justify-between text-[12.5px] font-bold text-[#854D0E] cursor-pointer"
              >
                <span>Детский интерфейс (простой)</span>
                <Smile className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenAuthModal();
              }}
              className="w-full h-9 px-2.5 rounded-[9px] bg-[#E9F7EC] hover:bg-[#DBF2E0] flex items-center justify-between text-[12.5px] font-semibold text-[#146B24] cursor-pointer"
            >
              <span>{isAuthenticated ? 'Аккаунт / Сменить роль' : 'Войти / Регистрация'}</span>
              <span className="font-mono-num text-[11px]">
                {isAuthenticated ? `@${currentNick}` : 'Гость'}
              </span>
            </button>
            {isAuthenticated && onLogout && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
                className="w-full h-9 px-2.5 rounded-[9px] bg-[#FEF2F2] hover:bg-[#FEE2E2] flex items-center justify-between text-[12.5px] font-semibold text-[#B91C1C] cursor-pointer"
              >
                <span>Выйти из аккаунта</span>
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
            {staff && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenModerationModal();
                }}
                className="w-full h-9 px-2.5 rounded-[9px] bg-[#FCE8E6] hover:bg-[#F7D7D4] flex items-center justify-between text-[12.5px] font-semibold text-[#A5281B] cursor-pointer"
              >
                <span>{currentRole === 'admin' ? 'Админка и модерация' : 'Панель модерации'}</span>
                <Shield className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Мобильная панель разделов и выделенный ГигаЧат */}
      <div className="lg:hidden px-3 pb-2 space-y-1.5 border-t border-[#CBE7D5]/70 pt-1.5 bg-white/90">
        {onOpenGigaChat && (
          <button
            type="button"
            onClick={() => onOpenGigaChat('pick')}
            className="w-full h-9 rounded-full text-white text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_4px_12px_rgba(14,165,122,0.32)]"
            style={{
              background: 'linear-gradient(135deg, #16A34A 0%, #059669 52%, #0284C7 100%)',
            }}
          >
            <Sparkles className="w-4 h-4" />
            <span>Спросите ГигаЧат — подобрать или создать игру</span>
          </button>
        )}
        <nav aria-label="Мобильная навигация" className="grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.id === 'editor'
                ? activeTab === 'editor' || activeTab === 'studio'
                : activeTab === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`h-8 rounded-full text-[11.5px] font-medium flex items-center justify-center gap-1 truncate cursor-pointer ${
                  item.id === 'editor'
                    ? 'bg-[#E6F7EC] text-[#146B24] border border-[#A7DFB9] font-semibold'
                    : isActive
                      ? 'bg-[#18181B] text-white font-semibold'
                      : 'text-[#27272A] bg-[#F5F5F5]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 stroke-[1.9] shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {(mobileSearchOpen || searchQuery.trim().length > 0) && (
          <div className="flex items-center h-9 px-3 rounded-full bg-[#F5F5F5]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeTab !== 'catalog' && e.target.value.trim()) {
                  onTabChange('catalog');
                }
              }}
              placeholder="Найти игру..."
              className="w-full bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="text-[13px] font-mono-num text-[var(--text-muted)] pl-1.5 cursor-pointer"
              >
                ×
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
