import React from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import type { CatalogGame, CategoryId, NavTab } from '../types/game';
import type { CuratedCollectionItem } from '../api/client';
import { CategorySidebar } from './CategorySidebar';
import { GameCard } from './GameCard';

interface CatalogViewProps {
  games: CatalogGame[];
  collections?: CuratedCollectionItem[];
  activeCategory: CategoryId;
  onSelectCategory: (id: CategoryId) => void;
  searchQuery: string;
  likedIds: string[];
  onToggleLike: (id: string) => void;
  onPlayGame: (game: CatalogGame) => void;
  onRemixGame: (game: CatalogGame) => void;
  onNavigate: (tab: NavTab) => void;
}

const CATEGORY_TITLES: Record<CategoryId, string> = {
  all: 'Все опубликованные игры',
  recommended: 'Рекомендованные игры',
  top: 'Топ недели по запускам',
  new: 'Недавно добавленные',
  arcade: 'Аркады Pro: уровни, бои и скрипты',
  construct: 'Сцены Construct 2D с текстурами',
  clinic: 'Симуляторы врача и клиники',
  clicker: 'Кликеры с улучшениями',
  obby: 'Обби и паркур',
  quest: 'Квесты из трёх сцен',
  merge: 'Слияние (Merge)',
  runner: 'Забег по полосам и сбор',
  match: 'Поиск пар и сортировка',
  dressup: 'Стилизация персонажа',
  builder: 'Стройка и ресурсы',
  space: 'Тематическая выборка: Космос',
  favorites: 'Отмеченные вами',
};

export const CatalogView: React.FC<CatalogViewProps> = ({
  games,
  collections: _collections = [],
  activeCategory,
  onSelectCategory,
  searchQuery,
  likedIds,
  onToggleLike,
  onPlayGame,
  onRemixGame,
  onNavigate,
}) => {
  const counts: Record<CategoryId, number> = {
    all: games.length,
    recommended: games.filter((g) => g.categories.includes('recommended')).length,
    top: games.filter((g) => g.categories.includes('top')).length,
    new: games.filter((g) => g.categories.includes('new')).length,
    arcade: games.filter((g) => g.template === 'arcade').length,
    construct: games.filter((g) => g.template === 'construct').length,
    clinic: games.filter((g) => g.template === 'clinic').length,
    clicker: games.filter((g) => g.template === 'clicker').length,
    obby: games.filter((g) => g.template === 'obby').length,
    quest: games.filter((g) => g.template === 'quest').length,
    merge: games.filter((g) => g.template === 'merge').length,
    runner: games.filter((g) => g.template === 'runner').length,
    match: games.filter((g) => g.template === 'match').length,
    dressup: games.filter((g) => g.template === 'dressup').length,
    builder: games.filter((g) => g.template === 'builder').length,
    space: games.filter((g) => g.theme === 'space').length,
    favorites: likedIds.length,
  };

  const filtered = games.filter((g) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      g.title.toLowerCase().includes(q) ||
      g.authorNick.toLowerCase().includes(q) ||
      g.shortHook.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (activeCategory === 'all') return true;
    if (activeCategory === 'favorites') return likedIds.includes(g.id);
    if (
      activeCategory === 'obby' ||
      activeCategory === 'quest' ||
      activeCategory === 'merge' ||
      activeCategory === 'clicker' ||
      activeCategory === 'runner' ||
      activeCategory === 'match' ||
      activeCategory === 'dressup' ||
      activeCategory === 'builder' ||
      activeCategory === 'construct' ||
      activeCategory === 'clinic' ||
      activeCategory === 'arcade'
    ) {
      return g.template === activeCategory;
    }
    if (activeCategory === 'space') return g.theme === 'space';
    return g.categories.includes(activeCategory);
  });

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-4 pb-8 flex flex-col lg:flex-row gap-5">
      {/* Левый рельс категорий */}
      <CategorySidebar
        activeCategory={activeCategory}
        onSelectCategory={onSelectCategory}
        counts={counts}
      />

      <main className="flex-1 min-w-0 space-y-5">
        {/* Витрина в стиле Сбера («Что нового в экосистеме») */}
        {(activeCategory === 'recommended' || activeCategory === 'all') &&
          !searchQuery.trim() && (
            <section className="surface-panel p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <h2 className="heading-tight text-[18px] sm:text-[21px] font-bold text-[var(--text-primary)]">
                  Что нового в экосистеме Сбер Игр
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('feed')}
                  className="text-[12.5px] font-semibold text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  Лента игр <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-5 rounded-[18px] bg-gradient-to-br from-[#E4F9EC] via-[#F2FCF6] to-[#FFFFFF] border border-[#C6EBD4] p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                      Конструктор 2D и ИИ
                    </div>
                    <div className="heading-tight text-[18px] font-bold text-[#141E18] leading-snug">
                      Собери свою игру из 189 ассетов и выведи свой UI
                    </div>
                    <p className="text-[12.5px] text-[var(--text-secondary)]">
                      Редактор сцен, физики, блок-логики и псевдоскриптов
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('editor')}
                      className="btn-primary h-9 px-4 text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Создать игру</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-1.5">
                      {[
                        '/assets/hd/hd-hero-adventurer.png',
                        '/assets/hd/hd-hero-ship-green.png',
                        '/assets/hd/hd-hero-heroine.png',
                      ].map((src) => (
                        <span
                          key={src}
                          className="w-9 h-9 rounded-[10px] bg-white border border-[#CBEAD7] flex items-center justify-center"
                        >
                          <img src={src} alt="" className="w-7 h-7 object-contain" />
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {games.slice(0, 4).map((g, i) => {
                    const thumbs = [
                      '/assets/hd/hd-hero-topsoldier.png',
                      '/assets/hd/hd-item-gem-red.png',
                      '/assets/hd/hd-hero-ship-green.png',
                      '/assets/hd/hd-obj-house.png',
                    ];
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onPlayGame(g)}
                        className="rounded-[18px] bg-[#F8FCFA] hover:bg-white border border-[#D8EEE0] hover:border-[#96D4AE] p-3.5 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-11 h-11 rounded-[12px] bg-white border border-[#D8EEE0] flex items-center justify-center shrink-0">
                            <img
                              src={thumbs[i % thumbs.length]}
                              alt={g.title}
                              className="w-8 h-8 object-contain"
                            />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-semibold text-[#141E18] truncate group-hover:text-[var(--accent)]">
                              {g.title}
                            </div>
                            <div className="text-[11.5px] text-[var(--text-muted)] font-mono-num">
                              {g.manifest.arcade?.levels.length ?? 3} гл. · рейтинг {g.rating}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent)] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

        <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
          <div className="flex items-baseline gap-2.5">
            <h1 className="heading-tight text-[20px] sm:text-[22px] font-bold text-[var(--text-primary)]">
              {CATEGORY_TITLES[activeCategory]}
            </h1>
            <span className="font-mono-num text-[12px] text-[var(--text-muted)]">
              {filtered.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('editor')}
            className="btn-primary h-8 px-4 text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <span>Создать игру</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Основная сетка карточек (плотная, как в Яндекс Играх) */}
        <section>
          {filtered.length === 0 ? (
            <div className="surface-panel p-8 text-center space-y-2.5">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                Игры не найдены
              </div>
              <button
                type="button"
                onClick={() => onSelectCategory('all')}
                className="btn-secondary px-3.5 py-1.5 text-[12.5px] font-medium cursor-pointer"
              >
                Показать все игры
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3">
              {filtered.map((game) => (
                <GameCard
                  key={game.id}
                  game={game}
                  isLiked={likedIds.includes(game.id)}
                  onPlay={onPlayGame}
                  onToggleLike={onToggleLike}
                  onRemix={onRemixGame}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
