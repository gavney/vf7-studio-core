import React from 'react';
import type { CategoryId } from '../types/game';

interface CategorySidebarProps {
  activeCategory: CategoryId;
  onSelectCategory: (id: CategoryId) => void;
  counts: Record<CategoryId, number>;
}

const CATEGORIES: Array<{ id: CategoryId; label: string }> = [
  { id: 'recommended', label: 'Рекомендованные' },
  { id: 'all', label: 'Все игры' },
  { id: 'top', label: 'Топ недели' },
  { id: 'new', label: 'Новые' },
  { id: 'arcade', label: 'Аркады Pro (Бои/Уровни)' },
  { id: 'construct', label: 'Construct 2D' },
  { id: 'clinic', label: 'Врач и клиника' },
  { id: 'clicker', label: 'Кликеры' },
  { id: 'obby', label: 'Обби и паркур' },
  { id: 'quest', label: 'Квесты (3 сцены)' },
  { id: 'merge', label: 'Слияние' },
  { id: 'runner', label: 'Бег и сбор' },
  { id: 'match', label: 'Поиск пар' },
  { id: 'dressup', label: 'Стилизация' },
  { id: 'builder', label: 'Стройка' },
  { id: 'space', label: 'Тема: Космос' },
  { id: 'favorites', label: 'Отмеченные' },
];

export const CategorySidebar: React.FC<CategorySidebarProps> = ({
  activeCategory,
  onSelectCategory,
  counts,
}) => {
  return (
    <>
      <aside
        aria-label="Разделы каталога"
        className="hidden lg:block w-[214px] shrink-0 sticky top-20 self-start surface-panel p-3"
      >
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] px-2.5 mb-2">
          Жанры
        </div>
        <nav className="space-y-0.5">
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-[12px] text-[13px] transition-colors cursor-pointer text-left ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold border border-[var(--accent-border)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                <span className="truncate">{cat.label}</span>
                <span
                  className={`font-mono-num text-[11px] ml-2 ${
                    isActive
                      ? 'text-[var(--accent)] font-semibold'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {counts[cat.id]}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Мобильная полоса категорий */}
      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-medium shrink-0 cursor-pointer border ${
                isActive
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)] font-semibold'
                  : 'bg-[var(--bg-panel)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              {cat.label}
              <span className="font-mono-num ml-1.5 opacity-70">
                {counts[cat.id]}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
};
