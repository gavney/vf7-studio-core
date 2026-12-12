import React, { useState } from 'react';
import { ChevronRight, Plus, Search, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { AgeMode, CatalogGame, HeroSkin, NavTab } from '../types/game';
import type { GigaChatCallMode } from './GigaChatCallModal';
import { soundFx } from '../utils/soundFx';
import { getGameCoverUrl } from '../utils/coverArt';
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
  onOpenCoinsModal: () => void;
  onOpenParentModal: () => void;
  ageMode: AgeMode;
  onToggleAgeMode: () => void;
  currentNick: string;
  onSwitchNick: (nick: string) => void;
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
  currentNick,
  notificationsCount,
  onOpenNotifications,
  onOpenGigaChat,
}) => {
  const [muted, setMuted] = useState(() => soundFx.isMuted());
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const featuredQuickGame = recentGames[0] ?? null;

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[var(--border-subtle)] w-full">
      <div className="w-full px-3 sm:px-4 h-[56px] flex items-center justify-between gap-2 sm:gap-3">
        {/* Левая группа в стиле Яндекс Игр: логотип, поиск и мини-иконки недавних игр */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onTabChange('catalog')}
            className="flex items-center cursor-pointer shrink-0"
          >
            <SberGamesLogo />
          </button>

          <div className="hidden sm:flex items-center h-9 w-[190px] lg:w-[220px] rounded-full bg-[#F5F5F5] border border-transparent focus-within:border-[#21A038] focus-within:bg-white px-3 transition-colors">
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
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="text-[14px] font-mono-num text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1 cursor-pointer"
              >
                ×
              </button>
            ) : (
              <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0 ml-1" />
            )}
          </div>

          {recentGames.length > 0 && (
            <div className="hidden xl:flex items-center gap-1 pl-1">
              {recentGames.slice(0, 4).map((rg) => {
                const url = getGameCoverUrl(rg.id);
                return (
                  <button
                    key={rg.id}
                    type="button"
                    onClick={() => onPlayGame(rg)}
                    title={rg.title}
                    className="w-8 h-8 rounded-[8px] overflow-hidden border border-[var(--border-subtle)] hover:border-[#21A038] transition-transform hover:-translate-y-0.5 cursor-pointer shrink-0 bg-[#E9F7EC]"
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
                className="w-6 h-8 rounded-[6px] hover:bg-[var(--bg-recessed)] flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Центральная навигация (как Главная / Каталог / Магазин в Яндекс Играх) */}
        <nav aria-label="Основные разделы" className="hidden md:flex items-center gap-1">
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
                className={`h-9 px-3.5 rounded-full text-[13.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#E9F7EC] text-[#21A038] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[#F5F5F5]'
                }`}
              >
                <img src={item.icon} alt="" className="w-4 h-4 object-contain shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
          {onOpenGigaChat && (
            <button
              type="button"
              onClick={() => onOpenGigaChat('pick')}
              className="h-9 px-3.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Спросить у ГигаЧата</span>
            </button>
          )}
        </nav>

        {/* Правая панель: быстрый запуск, баланс сберкоинов (+), квота ИИ, уведомления, профиль */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            title="Поиск игр"
            aria-label="Поиск игр"
            className="sm:hidden w-8 h-8 rounded-full bg-[#F5F5F5] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {featuredQuickGame && (
            <button
              type="button"
              onClick={() => onPlayGame(featuredQuickGame)}
              title={`Быстрый старт: ${featuredQuickGame.title}`}
              className="hidden lg:flex items-center gap-2 h-9 pl-3 pr-1 rounded-full bg-[#F5F5F5] hover:bg-[#E9F7EC] transition-colors cursor-pointer"
            >
              <span className="text-[12px] font-semibold text-[var(--text-primary)] max-w-[110px] truncate">
                {featuredQuickGame.title}
              </span>
              <span className="w-7 h-7 rounded-full bg-[#F5C431] flex items-center justify-center shrink-0">
                <img src="/assets/icons/ui-flag.svg" alt="" className="w-4 h-4 object-contain" />
              </span>
            </button>
          )}

          <div className="flex items-center h-9 pl-2.5 pr-1 rounded-full bg-[#F5F5F5] gap-1.5">
            <img src="/assets/icons/ui-coin.svg" alt="" className="w-4 h-4 object-contain shrink-0" />
            <span className="font-mono-num text-[13px] font-bold text-[var(--text-primary)]">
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
            className="hidden xl:flex items-center gap-1.5 h-9 px-2.5 rounded-full bg-[#F5F5F5] hover:bg-[#E9F7EC] text-[12px] text-[var(--text-secondary)] cursor-pointer"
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
            className="hidden sm:flex w-9 h-9 rounded-full bg-[#F5F5F5] hover:bg-[#E9F7EC] items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            title="Уведомления"
            className="relative w-9 h-9 rounded-full bg-[#F5F5F5] hover:bg-[#E9F7EC] flex items-center justify-center cursor-pointer"
          >
            <img src="/assets/icons/ui-bell.svg" alt="" className="w-4 h-4 object-contain" />
            {notificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#21A038]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('profile')}
            title={`Профиль @${currentNick}`}
            className="relative w-9 h-9 rounded-full bg-[#E9F7EC] border border-[#A5E0B1] flex items-center justify-center cursor-pointer"
          >
            <img src="/assets/icons/ui-avatar.svg" alt={currentNick} className="w-6 h-6 object-contain" />
            <span className="absolute -top-1 -right-1.5 px-1 py-px rounded-full bg-[#21A038] text-white text-[8.5px] font-bold leading-none">
              New
            </span>
          </button>
        </div>
      </div>

      {/* Мобильная панель разделов и поиска */}
      <div className="md:hidden px-3 pb-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-1.5 bg-white">
        {/* Мобильная панель: кнопка ГигаЧат + навигация */}
        {onOpenGigaChat && (
          <button
            type="button"
            onClick={() => onOpenGigaChat('pick')}
            className="w-full h-8 rounded-full bg-[#21A038] text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Спросить у ГигаЧата (подобрать игру)</span>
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
          {onOpenGigaChat && (
            <button
              type="button"
              onClick={() => onOpenGigaChat('pick')}
              className="h-9 px-3.5 rounded-full bg-[#21A038] hover:bg-[#198B2E] text-white text-[13px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Спросить у ГигаЧата</span>
            </button>
          )}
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
