import React, { useState } from 'react';
import { Search, Bell, Plus, Volume2, VolumeX } from 'lucide-react';
import type { AgeMode, CatalogGame, HeroSkin, NavTab } from '../types/game';
import { soundFx } from '../utils/soundFx';
import { SberGamesLogo } from './SberGamesLogo';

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
  onOpenParentModal: () => void;
  ageMode: AgeMode;
  onToggleAgeMode: () => void;
  currentNick: string;
  onSwitchNick: (nick: string) => void;
  activeSkin: HeroSkin;
  notificationsCount: number;
  onOpenNotifications: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'catalog', label: 'Каталог' },
  { id: 'feed', label: 'Лента' },
  { id: 'shop', label: 'Магазин' },
  { id: 'profile', label: 'Профиль' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  coins,
  aiQuotaLeft,
  aiQuotaMax,
  onOpenParentModal,
  ageMode,
  currentNick,
  activeSkin,
  notificationsCount,
  onOpenNotifications,
}) => {
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 pt-2.5 sm:pt-3 pb-2 pointer-events-none">
      <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 pointer-events-auto">
        {/* Левая плавающая капсула Сбера: логотип + разделы */}
        <div className="sber-pill h-12 px-3 sm:px-3.5 flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onTabChange('catalog')}
            className="flex items-center cursor-pointer"
          >
            <SberGamesLogo />
          </button>

          <span className="hidden md:block w-px h-5 bg-[var(--border-subtle)]" />

          <nav aria-label="Основные разделы" className="hidden md:flex items-center gap-0.5">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.id === 'profile'
                  ? activeTab === 'profile' || activeTab === 'studio' || activeTab === 'editor'
                  : activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Центральная поисковая капсула в стиле Сбера */}
        <div className="hidden md:flex items-center flex-1 max-w-[420px] sber-pill h-12 px-4 focus-within:border-[var(--accent)] transition-colors">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0 mr-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              onSearchChange(e.target.value);
              if (activeTab !== 'catalog' && e.target.value.trim()) {
                onTabChange('catalog');
              }
            }}
            placeholder="Поиск игр и жанров"
            className="w-full bg-transparent text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="text-[13px] font-mono-num text-[var(--text-muted)] hover:text-[var(--text-primary)] pl-1.5 cursor-pointer"
            >
              ×
            </button>
          )}
        </div>

        {/* Правая капсула: лимит ИИ, монеты, профиль и CTA */}
        <div className="sber-pill h-12 px-2 sm:px-2.5 flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            title="Поиск игр"
            aria-label="Поиск игр"
            className="md:hidden w-8 h-8 rounded-full bg-[var(--bg-recessed)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenParentModal}
            title="Остаток генераций на сегодня"
            className="hidden sm:flex items-center gap-1 h-8 px-2.5 rounded-full bg-[var(--bg-recessed)] hover:bg-[var(--accent-soft)] text-[12px] text-[var(--text-secondary)] cursor-pointer"
          >
            <span>ИИ</span>
            <span className="font-mono-num font-semibold text-[var(--text-primary)]">
              {String(aiQuotaLeft).padStart(2, '0')}/{String(aiQuotaMax).padStart(2, '0')}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenParentModal}
            title="Баланс монет (демо)"
            className="flex items-center gap-1 h-8 px-2.5 rounded-full bg-[var(--bg-recessed)] hover:bg-[var(--accent-soft)] text-[12px] cursor-pointer"
          >
            <span className="font-mono-num font-semibold text-[var(--text-primary)]">
              {coins}
            </span>
            <span className="hidden sm:inline text-[var(--text-muted)]">мон</span>
            <Plus className="w-3 h-3 text-[var(--accent)]" />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              soundFx.setMuted(next);
              setMuted(next);
            }}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="w-8 h-8 rounded-full hover:bg-[var(--bg-recessed)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            title="События модерации"
            className="relative w-8 h-8 rounded-full hover:bg-[var(--bg-recessed)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            {notificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('profile')}
            title="Профиль, мои игры и создание игр"
            className="h-8 pl-1.5 pr-2.5 rounded-full bg-[var(--bg-recessed)] hover:bg-[var(--accent-soft)] flex items-center gap-1.5 cursor-pointer"
          >
            <span
              className="w-5 h-5 rounded-full font-mono-num text-[9px] font-semibold flex items-center justify-center"
              style={{ backgroundColor: activeSkin.swatch, color: activeSkin.ink }}
            >
              {activeSkin.code}
            </span>
            <span className="hidden lg:inline text-[12px] font-medium text-[var(--text-primary)]">
              @{currentNick}
            </span>
            <span className="hidden xl:inline font-mono-num text-[11px] text-[var(--text-muted)] border-l border-[var(--border-subtle)] pl-1.5">
              {ageMode === 'wizard' ? '6–9' : '10–13'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('editor')}
            className="hidden sm:flex btn-primary h-8 px-3.5 text-[12.5px] font-semibold items-center cursor-pointer"
          >
            Создать игру
          </button>
        </div>
      </div>

      {/* Мобильная плавающая капсула разделов и поиск */}
      <div className="md:hidden px-2.5 pt-2 pointer-events-auto space-y-1.5">
        <nav
          aria-label="Мобильная навигация"
          className="sber-pill grid grid-cols-4 gap-1 p-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.id === 'profile'
                ? activeTab === 'profile' || activeTab === 'studio' || activeTab === 'editor'
                : activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`py-1.5 rounded-full text-[12px] font-medium text-center truncate cursor-pointer ${
                  isActive
                    ? 'bg-[var(--accent)] text-white font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {(mobileSearchOpen || searchQuery.trim().length > 0) && (
          <div className="sber-pill flex items-center h-10 px-3.5">
            <Search className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mr-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeTab !== 'catalog' && e.target.value.trim()) {
                  onTabChange('catalog');
                }
              }}
              placeholder="Поиск игр и жанров"
              className="w-full bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="text-[12px] font-mono-num text-[var(--text-muted)] pl-1.5 cursor-pointer"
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
