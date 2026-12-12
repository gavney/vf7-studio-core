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
      {/* Узкий вертикальный рельс иконок как в Яндекс Играх, плавно раскрывается при наведении */}
      <aside
        aria-label="Жанры игр"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="hidden lg:block w-[56px] shrink-0 relative z-30"
      >
        <div
          className={`sticky top-[62px] bg-white border border-[var(--border-subtle)] rounded-[16px] py-2 transition-all duration-150 ${
            hovered ? 'w-[224px] shadow-xl px-2' : 'w-[56px] px-1.5'
          }`}
        >
          <nav className="space-y-0.5">
            {CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  title={cat.label}
                  onClick={() => onSelectCategory(cat.id)}
                  className={`w-full h-9 flex items-center gap-2.5 rounded-[11px] transition-colors cursor-pointer px-2 ${
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <img
                    src={cat.icon}
                    alt=""
                    className="w-5 h-5 object-contain shrink-0"
                  />
                  {hovered && (
                    <span className="flex-1 flex items-center justify-between min-w-0 text-[13px] whitespace-nowrap">
                      <span className="truncate">{cat.label}</span>
                      <span className="font-mono-num text-[11px] text-[var(--text-muted)] ml-2">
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

      {/* Мобильная лента категорий с иконками */}
      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`h-8 px-3 rounded-full text-[12px] font-medium shrink-0 cursor-pointer border flex items-center gap-1.5 ${
                isActive
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)] font-semibold'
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
