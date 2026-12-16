import React, { useState } from 'react';
import {
  Bookmark,
  Box,
  Code2,
  Combine,
  Compass,
  Flame,
  Gamepad2,
  Hammer,
  HeartPulse,
  Layers,
  LayoutGrid,
  Mountain,
  MousePointerClick,
  Puzzle,
  Rocket,
  Shirt,
  Trophy,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryId } from '../types/game';

interface CategorySidebarProps {
  activeCategory: CategoryId;
  onSelectCategory: (id: CategoryId) => void;
  counts: Record<CategoryId, number>;
}

const CATEGORIES: Array<{ id: CategoryId; label: string; Icon: LucideIcon }> = [
  { id: 'recommended', label: 'Рекомендованные', Icon: Flame },
  { id: 'all', label: 'Все игры', Icon: LayoutGrid },
  { id: 'top', label: 'Топ недели', Icon: Trophy },
  { id: 'new', label: 'Новые', Icon: Zap },
  { id: 'arcade', label: 'Аркады Pro', Icon: Gamepad2 },
  { id: 'construct', label: 'Construct 2D', Icon: Layers },
  { id: 'clinic', label: 'Врач и клиника', Icon: HeartPulse },
  { id: 'clicker', label: 'Кликеры', Icon: MousePointerClick },
  { id: 'obby', label: 'Обби и паркур', Icon: Mountain },
  { id: 'quest', label: 'Квесты', Icon: Compass },
  { id: 'merge', label: 'Слияние', Icon: Combine },
  { id: 'runner', label: 'Бег и сбор', Icon: Wind },
  { id: 'match', label: 'Поиск пар', Icon: Puzzle },
  { id: 'dressup', label: 'Стилизация', Icon: Shirt },
  { id: 'builder', label: 'Стройка', Icon: Hammer },
  { id: 'game3d', label: '3D Игры', Icon: Box },
  { id: 'custom', label: 'ГигаКод JS', Icon: Code2 },
  { id: 'space', label: 'Космос', Icon: Rocket },
  { id: 'favorites', label: 'Отмеченные', Icon: Bookmark },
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
          className={`sticky top-[68px] bg-white border border-l-0 border-[var(--border-subtle)] rounded-r-[18px] rounded-l-none py-1.5 pr-1.5 pl-1 transition-[width,box-shadow] duration-150 overflow-hidden ${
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
              const Icon = cat.Icon;
              return (
                <button
                  key={cat.id}
                  type="button"
                  title={cat.label}
                  onClick={() => onSelectCategory(cat.id)}
                  className={`w-full h-10 flex items-center rounded-[12px] transition-colors cursor-pointer p-0 text-left focus:outline-none ${
                    isActive
                      ? 'bg-[#18181B] text-white font-semibold'
                      : 'text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#09090B]'
                  }`}
                >
                  <span className="w-[42px] h-10 flex items-center justify-center shrink-0">
                    <Icon className="w-[18px] h-[18px] stroke-[1.85]" />
                  </span>
                  {hovered && (
                    <span className="flex-1 flex items-center justify-between min-w-0 pr-3 text-[13px] whitespace-nowrap">
                      <span className="truncate">{cat.label}</span>
                      <span
                        className={`font-mono-num text-[11px] ml-2 ${
                          isActive ? 'text-white/75' : 'text-[#71717A]'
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
          const Icon = cat.Icon;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`h-8 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer border flex items-center gap-1.5 ${
                isActive
                  ? 'bg-[#18181B] text-white border-[#18181B] font-semibold'
                  : 'bg-white text-[#27272A] border-[var(--border-subtle)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 stroke-[1.9] shrink-0" />
              <span>{cat.label}</span>
              <span className="font-mono-num opacity-70">{counts[cat.id]}</span>
            </button>
          );
        })}
      </div>
    </>
  );
};
