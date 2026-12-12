import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Info,
  Menu,
  Plus,
  Search,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AgeMode, CatalogGame, HeroSkin, NavTab, UserRole } from '../types/game';
import type { GigaChatCallMode } from './GigaChatCallModal';
import { soundFx } from '../utils/soundFx';
import { getGameCoverUrl } from '../utils/coverArt';
import { ROLE_META, isStaffRole } from '../utils/roles';

interface HeaderProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  recentGames: CatalogGame[];
  onPlayGame: (game: CatalogGame) => void;
  coins: number;
  aiQuotaLeft: number;
  aiQuotaMax: number;
  onOpenCoinsModal: () => void;
  onOpenParentModal: () => void;
  ageMode: AgeMode;
  onToggleAgeMode: () => void;
  currentNick: string;
  currentRole: UserRole;
  onSwitchNick: (nick: string) => void;
  onOpenAuthModal: () => void;
  onOpenModerationModal: () => void;
  activeSkin: HeroSkin;
  notificationsCount: number;
  onOpenNotifications: () => void;
  onOpenGigaChat?: (mode: GigaChatCallMode) => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: string }> = [
  { id: 'catalog', label: 'Главная', icon: '/assets/icons/ui-home.svg' },
  { id: 'feed', label: 'Лента', icon: '/assets/icons/ui-feed.svg' },
  { id: 'shop', label: 'Магазин', icon: '/assets/icons/ui-shop.svg' },
  { id: 'editor', label: 'Создать', icon: '/assets/icons/ui-studio.svg' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  recentGames,
  onPlayGame,
  coins,
  aiQuotaLeft,
  aiQuotaMax,
  onOpenCoinsModal,
  onOpenParentModal,
  ageMode,
  onToggleAgeMode,
  currentNick,
  currentRole,
  onOpenAuthModal,
  onOpenModerationModal,
  notificationsCount,
  onOpenNotifications,
  onOpenGigaChat,
}) => {
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const featuredQuickGame = recentGames[0] ?? null;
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
      <div className="w-full px-3 sm:px-4 h-[60px] flex items-center justify-between gap-2 sm:gap-3 relative">
        {/* Левая группа в стиле Сбера: градиентный лого-бейдж Сбер Игр + белый блок Меню + вкладки */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="flex items-center bg-white/95 border border-[#CBE7D5] rounded-[14px] p-1 shadow-[0_2px_10px_rgba(20,60,35,0.06)] gap-1">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onTabChange('catalog');
              }}
              className="h-8 px-2.5 rounded-[10px] text-white font-bold text-[13px] flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
              style={{
                background: 'linear-gradient(135deg, #21A038 0%, #1DB56B 55%, #00A8B5 100%)',
              }}
              title="На главную Сбер Игр"
            >
              <img
                src="/assets/sber-games-logo.png"
                alt="Сбер Игры"
                className="w-5 h-5 rounded-full object-cover bg-white/90"
              />
              <span className="tracking-tight whitespace-nowrap hidden xs:inline sm:inline">Сбер Игры</span>
              <span className="tracking-tight whitespace-nowrap sm:hidden">Сбер</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              className="relative h-8 px-2.5 rounded-[10px] hover:bg-[#F1F8F3] text-[#1A241E] text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Menu className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Меню</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#21A038]" />
            </button>
          </div>

          <nav aria-label="Основные разделы" className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.id === 'editor'
                  ? activeTab === 'editor' || activeTab === 'studio'
                  : activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`h-9 px-3 rounded-full text-[13px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-white text-[#21A038] font-semibold border border-[#BFE6CB] shadow-xs'
                      : 'text-[#1D2D23] hover:bg-white/75'
                  }`}
                >
                  <img src={item.icon} alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {recentGames.length > 0 && (
            <div className="hidden 2xl:flex items-center gap-1 pl-1">
              {recentGames.slice(0, 3).map((rg) => {
                const url = getGameCoverUrl(rg.id);
                return (
                  <button
                    key={rg.id}
                    type="button"
                    onClick={() => onPlayGame(rg)}
                    title={rg.title}
                    className="w-8 h-8 rounded-[9px] overflow-hidden border border-white hover:border-[#21A038] transition-transform hover:-translate-y-0.5 cursor-pointer shrink-0 bg-[#E9F7EC] shadow-xs"
                  >
                    {url ? (
                      <img src={url} alt={rg.title} className="w-full h-full object-cover" />
                    ) : (
                      <img src="/assets/icons/ui-gamepad.svg" alt={rg.title} className="w-full h-full p-1 object-contain" />
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onTabChange('catalog')}
                aria-label="Все недавние"
                className="w-6 h-8 rounded-[6px] hover:bg-white/70 flex items-center justify-center text-[#3D5245] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Центральная сберовская капсула: Поиск + Спросите ГигаЧат */}
        <div className="hidden md:flex items-center gap-1.5 flex-1 max-w-[360px] 2xl:max-w-[440px] mx-1 min-w-0">
          <div className="w-full h-10 rounded-full bg-white border border-[#BFE6CB] focus-within:border-[#21A038] shadow-[0_4px_18px_rgba(33,160,56,0.12)] px-2.5 flex items-center gap-2 transition-colors">
            <button
              type="button"
              onClick={() => onOpenGigaChat && onOpenGigaChat('pick')}
              title="Помощник ГигаЧат"
              className="w-6 h-6 rounded-full text-[#7C8C82] hover:text-[#21A038] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Info className="w-4 h-4" />
            </button>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeTab !== 'catalog' && e.target.value.trim()) {
                  onTabChange('catalog');
                }
              }}
              placeholder="Найти игру или спросить ГигаЧат..."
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
                className="h-7 px-2.5 rounded-full bg-[#F1F8F3] hover:bg-[#E2F4E7] border border-[#CBE7D5] text-[#177A2C] text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#21A038]" />
                <span>Спросите ГигаЧат</span>
              </button>
            )}
          </div>
        </div>

        {/* Правая панель: быстрый старт, баланс, ИИ, звук, уведомления и сбер-капсула профиля/роли */}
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

          {featuredQuickGame && (
            <button
              type="button"
              onClick={() => onPlayGame(featuredQuickGame)}
              title={`Быстрый старт: ${featuredQuickGame.title}`}
              className="hidden 2xl:flex items-center gap-1.5 h-9 pl-2.5 pr-1 rounded-full bg-white/95 border border-[#CBE7D5] hover:border-[#21A038] transition-colors cursor-pointer"
            >
              <span className="text-[11.5px] font-semibold text-[var(--text-primary)] max-w-[96px] truncate">
                {featuredQuickGame.title}
              </span>
              <span className="w-6 h-6 rounded-full bg-[#F5C431] flex items-center justify-center shrink-0">
                <img src="/assets/icons/ui-flag.svg" alt="" className="w-3.5 h-3.5 object-contain" />
              </span>
            </button>
          )}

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
            onClick={onOpenParentModal}
            title="Лимит ИИ-генераций на сегодня"
            className="hidden 2xl:flex items-center gap-1 h-9 px-2.5 rounded-full bg-white/95 border border-[#CBE7D5] hover:border-[#21A038] text-[11.5px] text-[var(--text-secondary)] cursor-pointer"
          >
            <img src="/assets/icons/ui-sparkles.svg" alt="" className="w-3.5 h-3.5 object-contain" />
            <span className="font-mono-num font-semibold text-[var(--text-primary)]">
              {String(aiQuotaLeft).padStart(2, '0')}/{String(aiQuotaMax).padStart(2, '0')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              soundFx.setMuted(next);
              setMuted(next);
            }}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="hidden sm:flex w-8 h-8 rounded-full bg-white/95 border border-[#CBE7D5] hover:border-[#21A038] items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            title="Уведомления"
            className="hidden sm:flex relative w-8 h-8 rounded-full bg-white/95 border border-[#CBE7D5] hover:border-[#21A038] items-center justify-center cursor-pointer"
          >
            <img src="/assets/icons/ui-bell.svg" alt="" className="w-4 h-4 object-contain" />
            {notificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#21A038]" />
            )}
          </button>

          {staff && (
            <button
              type="button"
              onClick={onOpenModerationModal}
              title="Панель модерации и администрирования"
              className="hidden sm:flex items-center gap-1 h-9 px-2.5 rounded-[12px] bg-[#FCE8E6] hover:bg-[#F7D7D4] border border-[#F2C3BE] text-[#A5281B] text-[12px] font-semibold cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{currentRole === 'admin' ? 'Админка' : 'Модерация'}</span>
            </button>
          )}

          {/* Правый сдвоенный сбер-блок (инициалы + градиентная кнопка роли/профиля) */}
          <div className="flex items-center bg-white/95 border border-[#CBE7D5] rounded-[14px] p-1 shadow-[0_2px_10px_rgba(20,60,35,0.06)] gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onTabChange('profile')}
              title={`Профиль @${currentNick}`}
              className="hidden sm:flex w-8 h-8 rounded-[10px] bg-[#F3F6F4] hover:bg-[#E7F6EC] text-[#1A241E] font-mono-num text-[11.5px] font-bold items-center justify-center cursor-pointer"
            >
              {initials}
            </button>
            <button
              type="button"
              onClick={onOpenAuthModal}
              title="Аккаунт и переключение роли"
              className="h-8 px-2.5 rounded-[10px] text-white text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
              style={{
                background: 'linear-gradient(135deg, #21A038 0%, #10B981 58%, #0EA5A4 100%)',
              }}
            >
              <span className="font-mono-num hidden 2xl:inline">@{currentNick}</span>
              <span className="hidden 2xl:inline">·</span>
              <span className="sm:hidden font-mono-num">{initials}</span>
              <span className="hidden sm:inline">{roleMeta.shortLabel}</span>
              <ChevronDown className="w-3 h-3 opacity-85" />
            </button>
          </div>
        </div>

        {/* Выпадающее «Меню» Сбер Игр */}
        {menuOpen && (
          <div
            className="absolute top-[62px] left-3 w-72 rounded-[14px] bg-white border border-[#CBE7D5] shadow-xl p-2.5 space-y-1 z-50"
            onMouseLeave={() => setMenuOpen(false)}
          >
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Разделы Сбер Игр
            </div>
            {NAV_ITEMS.map((item) => (
              <button
                key={`menu-${item.id}`}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onTabChange(item.id);
                }}
                className="w-full h-9 px-2.5 rounded-[9px] hover:bg-[#EEF8F0] flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)] cursor-pointer text-left"
              >
                <img src={item.icon} alt="" className="w-4 h-4 object-contain" />
                <span>{item.label}</span>
              </button>
            ))}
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
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenAuthModal();
              }}
              className="w-full h-9 px-2.5 rounded-[9px] bg-[#E9F7EC] hover:bg-[#DBF2E0] flex items-center justify-between text-[12.5px] font-semibold text-[#146B24] cursor-pointer"
            >
              <span>Сменить аккаунт / 7 ролей</span>
              <span className="font-mono-num text-[11px]">@{currentNick}</span>
            </button>
            {staff && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenModerationModal();
                }}
                className="w-full h-9 px-2.5 rounded-[9px] bg-[#FCE8E6] hover:bg-[#F7D7D4] flex items-center justify-between text-[12.5px] font-semibold text-[#A5281B] cursor-pointer"
              >
                <span>Панель админа и модерации</span>
                <Shield className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Мобильная панель разделов и поиска */}
      <div className="lg:hidden px-3 pb-2 space-y-1.5 border-t border-[#CBE7D5]/70 pt-1.5 bg-white/90">
        {onOpenGigaChat && (
          <button
            type="button"
            onClick={() => onOpenGigaChat('pick')}
            className="w-full h-8 rounded-full bg-white border border-[#BFE6CB] text-[#177A2C] text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#21A038]" />
            <span>Спросите ГигаЧат — подобрать или создать игру</span>
          </button>
        )}
        <nav aria-label="Мобильная навигация" className="grid grid-cols-4 gap-1">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.id === 'editor'
                ? activeTab === 'editor' || activeTab === 'studio'
                : activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`h-8 rounded-full text-[11.5px] font-medium flex items-center justify-center gap-1 truncate cursor-pointer ${
                  isActive
                    ? 'bg-[#E9F7EC] text-[#21A038] font-semibold'
                    : 'text-[var(--text-secondary)] bg-[#F5F5F5]'
                }`}
              >
                <img src={item.icon} alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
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
