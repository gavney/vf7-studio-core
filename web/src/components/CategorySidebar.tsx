import React, { useState } from 'react';
import type { CategoryId } from '../types/game';

interface CategorySidebarProps {
  activeCategory: CategoryId;
  onSelectCategory: (id: CategoryId) => void;
  counts: Record<CategoryId, number>;
}

const CATEGORIES: Array<{ id: CategoryId; label: string; icon: string }> = [
  { id: 'recommended', label: 'Рекомендованные', icon: '/assets/icons/cat-recommended.svg' },
  { id: 'all', label: 'Все игры', icon: '/assets/icons/cat-all.svg' },
  { id: 'top', label: 'Топ недели', icon: '/assets/icons/cat-top.svg' },
  { id: 'new', label: 'Новые', icon: '/assets/icons/cat-new.svg' },
  { id: 'arcade', label: 'Аркады Pro', icon: '/assets/icons/cat-arcade.svg' },
  { id: 'construct', label: 'Construct 2D', icon: '/assets/icons/cat-construct.svg' },
  { id: 'clinic', label: 'Врач и клиника', icon: '/assets/icons/cat-clinic.svg' },
  { id: 'clicker', label: 'Кликеры', icon: '/assets/icons/cat-clicker.svg' },
  { id: 'obby', label: 'Обби и паркур', icon: '/assets/icons/cat-obby.svg' },
  { id: 'quest', label: 'Квесты', icon: '/assets/icons/cat-quest.svg' },
  { id: 'merge', label: 'Слияние', icon: '/assets/icons/cat-merge.svg' },
  { id: 'runner', label: 'Бег и сбор', icon: '/assets/icons/cat-runner.svg' },
  { id: 'match', label: 'Поиск пар', icon: '/assets/icons/cat-match.svg' },
  { id: 'dressup', label: 'Стилизация', icon: '/assets/icons/cat-dressup.svg' },
  { id: 'builder', label: 'Стройка', icon: '/assets/icons/cat-builder.svg' },
  { id: 'custom', label: 'ГигаКод JS', icon: '/assets/icons/ui-sparkles.svg' },
  { id: 'space', label: 'Космос', icon: '/assets/icons/cat-space.svg' },
  { id: 'favorites', label: 'Отмеченные', icon: '/assets/icons/cat-favorites.svg' },
];

export const CategorySidebar: React.FC<CategorySidebarProps> = ({
  activeCategory,
  onSelectCategory,
  counts,
}) => {
  const [hovered, setHovered] = useState(false);

  return (
    <>
      <aside
        aria-label="Жанры игр"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="hidden lg:block w-[54px] shrink-0 relative z-30"
      >
        <div
          className={`sticky top-[62px] bg-white border border-l-0 border-[var(--border-subtle)] rounded-r-[18px] rounded-l-none py-1.5 pr-1.5 pl-1 transition-[width,box-shadow] duration-150 overflow-hidden ${
            hovered
              ? 'w-[228px] shadow-[0_12px_32px_rgba(0,0,0,0.12)]'
              : 'w-[54px] shadow-[0_1px_4px_rgba(0,0,0,0.04)]'
          }`}
        >
          <nav className="flex flex-col gap-0.5">
            {CATEGORIES.filter(
              (c) => counts[c.id] > 0 || c.id === 'all' || c.id === 'favorites'
            ).map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  title={cat.label}
                  onClick={() => onSelectCategory(cat.id)}
                  className={`w-full h-10 flex items-center rounded-[12px] transition-colors cursor-pointer p-0 text-left focus:outline-none ${
                    isActive
                      ? 'bg-[#E9F7EC] text-[#21A038] font-semibold'
                      : 'text-[#595959] hover:bg-[#F5F5F5] hover:text-[#262626]'
                  }`}
                >
                  <span className="w-[42px] h-10 flex items-center justify-center shrink-0">
                    <img
                      src={cat.icon}
                      alt=""
                      className="w-5 h-5 object-contain"
                    />
                  </span>
                  {hovered && (
                    <span className="flex-1 flex items-center justify-between min-w-0 pr-3 text-[13px] whitespace-nowrap">
                      <span className="truncate">{cat.label}</span>
                      <span
                        className={`font-mono-num text-[11px] ml-2 ${
                          isActive ? 'text-[#21A038]' : 'text-[#8C8C8C]'
                        }`}
                      >
                        {counts[cat.id]}
                      </span>
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {CATEGORIES.filter(
          (c) => counts[c.id] > 0 || c.id === 'all' || c.id === 'favorites'
        ).map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`h-8 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer border flex items-center gap-1.5 ${
                isActive
                  ? 'bg-[#21A038] text-white border-[#21A038] font-semibold'
                  : 'bg-white text-[var(--text-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              <img src={cat.icon} alt="" className="w-4 h-4 object-contain shrink-0" />
              <span>{cat.label}</span>
              <span className="font-mono-num opacity-70">{counts[cat.id]}</span>
            </button>
          );
        })}
      </div>
    </>
  );
};
