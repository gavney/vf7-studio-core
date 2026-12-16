import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, SlidersHorizontal, Sparkles, Wand2 } from 'lucide-react';
import type { CatalogGame, CategoryId, NavTab, UserRole } from '../types/game';
import type { CuratedCollectionItem } from '../api/client';
import type { GigaChatCallMode } from './GigaChatCallModal';
import { getGameCoverUrl } from '../utils/coverArt';
import { canCreateOrRemix, canDeleteGame } from '../utils/roles';
import { CategorySidebar } from './CategorySidebar';
import { GameCard } from './GameCard';
import { GameCoverArt } from './GameCoverArt';

interface CatalogViewProps {
  games: CatalogGame[];
  recentGames?: CatalogGame[];
  collections?: CuratedCollectionItem[];
  activeCategory: CategoryId;
  onSelectCategory: (id: CategoryId) => void;
  searchQuery: string;
  likedIds: string[];
  onToggleLike: (id: string) => void;
  onPlayGame: (game: CatalogGame) => void;
  onRemixGame: (game: CatalogGame) => void;
  onDeleteGame?: (game: CatalogGame) => void;
  currentRole?: UserRole;
  currentNick?: string;
  onNavigate: (tab: NavTab) => void;
  onOpenManualEditor?: () => void;
  onOpenCoinsModal?: () => void;
  onOpenGigaChat?: (mode: GigaChatCallMode) => void;
}

const CATEGORY_TITLES: Record<CategoryId, string> = {
  all: 'Все игры',
  recommended: 'Рекомендованные игры',
  top: 'Топ недели',
  new: 'Новые игры',
  arcade: 'Аркады Pro: уровни, бои и сюжет',
  construct: 'Construct 2D с текстурами',
  clinic: 'Врач и клиника',
  clicker: 'Кликеры',
  obby: 'Обби и паркур',
  quest: 'Квесты (3 сцены)',
  merge: 'Слияние',
  runner: 'Бег и сбор',
  match: 'Поиск пар',
  dressup: 'Стилизация',
  builder: 'Стройка',
  game3d: '3D Игры (Three.js)',
  custom: 'ГигаКод JS: кастомные игры',
  space: 'Космос',
  favorites: 'Избранные игры',
};

export const CatalogView: React.FC<CatalogViewProps> = ({
  games,
  recentGames = [],
  activeCategory,
  onSelectCategory,
  searchQuery,
  likedIds,
  onToggleLike,
  onPlayGame,
  onRemixGame,
  onDeleteGame,
  currentRole = 'child_senior',
  currentNick = 'kosmokot',
  onNavigate,
  onOpenManualEditor,
  onOpenCoinsModal,
  onOpenGigaChat,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);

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
    game3d: games.filter((g) => g.template === 'game3d').length,
    custom: games.filter((g) => g.template === 'custom').length,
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
      activeCategory === 'arcade' ||
      activeCategory === 'game3d' ||
      activeCategory === 'custom'
    ) {
      return g.template === activeCategory;
    }
    if (activeCategory === 'space') return g.theme === 'space';
    return g.categories.includes(activeCategory);
  });

  // Лента «Мои игры»: недавние + популярные, чтобы полоса всегда была заполнена как в Яндекс Играх
  const myStripGames: CatalogGame[] = [];
  const seenStrip = new Set<string>();
  for (const g of [...recentGames, ...games]) {
    if (seenStrip.has(g.id)) continue;
    seenStrip.add(g.id);
    myStripGames.push(g);
    if (myStripGames.length >= 10) break;
  }

  const heroSlides = [
    {
      id: 'bonus',
      tag: 'Выгодно',
      tagColor: 'bg-[#D94A38] text-white',
      title: '50 сберкоинов в подарок',
      subtitle: 'Получайте бонусы за победы и открывайте скины в магазине Сбер Игр',
      cta: 'Забрать бонус',
      bg: 'from-[#1D9E38] via-[#139149] to-[#0E8388]',
      image: '/assets/covers/mage-arena-royale.jpg',
      icon: '/assets/icons/ui-coin.svg',
      action: () => (onOpenCoinsModal ? onOpenCoinsModal() : onNavigate('shop')),
    },
    {
      id: 'studio',
      tag: 'ИИ-генерация',
      tagColor: 'bg-[#F5C431] text-[#142119]',
      title: 'Создай 2D или 3D игру с ИИ',
      subtitle: 'Опишите идею голосом или текстом — нейросеть соберёт мир, анимации и физику из 1600+ ассетов',
      cta: 'Создать игру с ИИ',
      bg: 'from-[#167E35] via-[#1B933E] to-[#21A038]',
      image: '/assets/covers/construct-robot-school.jpg',
      icon: '/assets/icons/ui-studio.svg',
      action: () => (onOpenGigaChat ? onOpenGigaChat('create') : onNavigate('editor')),
    },
    {
      id: 'courses',
      tag: 'Сбер Курсы',
      tagColor: 'bg-[#F5C431] text-[#142119]',
      title: 'Курсы по созданию игр для детей',
      subtitle: 'Пошаговые уроки с теорией, тестами и конструктором курсов в стиле Stepik — учись и получай сберкоины!',
      cta: 'Открыть Сбер Курсы',
      bg: 'from-[#15803D] via-[#21A038] to-[#0284C7]',
      image: '/assets/covers/construct-robot-school.jpg',
      icon: '/assets/icons/ui-studio.svg',
      action: () => onNavigate('courses'),
    },
    {
      id: 'arcade',
      tag: 'Хит недели',
      tagColor: 'bg-[#F5C431] text-[#142119]',
      title: 'Аркады Pro: Сюжет и боссы',
      subtitle: 'Полноценные многоуровневые экшены, диалоги и прокачка в браузере',
      cta: 'Играть сейчас',
      bg: 'from-[#1D2D26] via-[#1B6E3A] to-[#21A038]',
      image: '/assets/covers/citadel-shooter.jpg',
      icon: '/assets/icons/cat-arcade.svg',
      action: () => {
        const hit = games.find((g) => g.id === 'citadel-shooter') ?? games[0];
        if (hit) onPlayGame(hit);
      },
    },
  ];

  const activeSlide = heroSlides[slideIdx % heroSlides.length];
  const prevSlide = heroSlides[(slideIdx - 1 + heroSlides.length) % heroSlides.length];
  const nextSlide = heroSlides[(slideIdx + 1) % heroSlides.length];

  const showShowcase =
    (activeCategory === 'recommended' || activeCategory === 'all') && !searchQuery.trim();

  return (
    <div className="w-full pr-3 sm:pr-5 pl-0 pt-3 pb-8 flex flex-col lg:flex-row gap-3.5">
      {/* Узкий левый рельс иконок прижатый к левому краю */}
      <CategorySidebar
        activeCategory={activeCategory}
        onSelectCategory={onSelectCategory}
        counts={counts}
      />

      <main className="flex-1 min-w-0 px-2.5 lg:px-0 space-y-5">
        {showShowcase && (
          <>
            {/* Полоса «Мои игры» над баннером (крупные иконки на всю ширину) */}
            <section className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="w-[106px] h-[106px] rounded-[18px] bg-gradient-to-br from-[#64DF1C] via-[#21A038] to-[#0EA5E9] text-white p-2.5 flex flex-col items-center justify-between shrink-0 cursor-pointer hover:brightness-105 transition-all shadow-xs"
              >
                <span className="text-[13px] font-bold leading-tight text-center mt-1 drop-shadow-xs">
                  Мои
                  <br />
                  игры
                </span>
                <span className="w-7 h-7 rounded-full bg-white text-[#21A038] flex items-center justify-center shadow-xs">
                  <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                </span>
              </button>

              {myStripGames.map((g) => {
                const url = getGameCoverUrl(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onPlayGame(g)}
                    className="w-[106px] shrink-0 group text-left cursor-pointer"
                  >
                    <div className="relative w-[106px] h-[106px] rounded-[18px] overflow-hidden border border-[var(--border-subtle)] group-hover:border-[#21A038] bg-white shadow-xs transition-transform group-hover:-translate-y-0.5">
                      {url ? (
                        <img
                          src={url}
                          alt={g.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <GameCoverArt
                          motif={g.coverMotif}
                          tone={g.coverTone}
                          ink={g.coverInk}
                        />
                      )}
                      {g.badge === 'Топ' && (
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-px rounded-[5px] bg-[#21A038] text-white text-[9px] font-bold">
                          Хит
                        </span>
                      )}
                    </div>
                    <div className="mt-1 px-0.5 text-[11.5px] leading-tight font-medium text-[var(--text-primary)] group-hover:text-[#21A038] line-clamp-2">
                      {g.title}
                    </div>
                  </button>
                );
              })}
            </section>

            {/* Широкая промо-карусель с боковыми краями (как в Яндекс Играх, в цветах Сбера) */}
            <section className="relative">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                {/* Левый боковой пик */}
                <button
                  type="button"
                  onClick={() =>
                    setSlideIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)
                  }
                  className="hidden lg:block lg:col-span-2 rounded-[20px] overflow-hidden relative border border-[var(--border-subtle)] cursor-pointer group opacity-90 hover:opacity-100"
                >
                  <img
                    src={prevSlide.image}
                    alt=""
                    className="w-full h-[265px] object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#166E2E]/70 to-[#166E2E]/35" />
                </button>

                {/* Главный центральный баннер */}
                <div
                  className={`lg:col-span-8 rounded-[20px] overflow-hidden relative h-[230px] sm:h-[265px] bg-gradient-to-r ${activeSlide.bg} border border-[#21A038]/30 flex items-center justify-between shadow-sm`}
                >
                  <img
                    src={activeSlide.image}
                    alt={activeSlide.title}
                    className="absolute right-0 inset-y-0 w-[68%] h-full object-cover object-center opacity-95"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#167A2E] via-[#1C8F36]/90 to-transparent" />

                  <span
                    className={`absolute top-3.5 right-3.5 px-2.5 py-1 rounded-[8px] text-[11.5px] font-bold shadow-xs ${activeSlide.tagColor}`}
                  >
                    {activeSlide.tag}
                  </span>

                  <div className="relative z-10 p-5 sm:p-7 max-w-[390px] space-y-2.5 text-white">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11.5px] font-semibold">
                      <img src={activeSlide.icon} alt="" className="w-4 h-4 object-contain" />
                      <span>Сбер Игры</span>
                    </div>
                    <h2 className="heading-tight text-[22px] sm:text-[26px] font-bold leading-tight">
                      {activeSlide.title}
                    </h2>
                    <p className="text-[12.5px] sm:text-[13px] text-white/85 leading-snug">
                      {activeSlide.subtitle}
                    </p>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={activeSlide.action}
                        className="h-10 px-5 rounded-[12px] bg-[#21A038] hover:bg-[#1B872E] text-white text-[13.5px] font-semibold cursor-pointer shadow-sm transition-colors"
                      >
                        {activeSlide.cta}
                      </button>
                    </div>
                  </div>

                  {/* Индикаторы слайдов */}
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5">
                    {heroSlides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Слайд ${idx + 1}`}
                        onClick={() => setSlideIdx(idx)}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === slideIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/45'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Правый боковой пик */}
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => (i + 1) % heroSlides.length)}
                  className="hidden lg:block lg:col-span-2 rounded-[20px] overflow-hidden relative border border-[var(--border-subtle)] cursor-pointer group opacity-90 hover:opacity-100"
                >
                  <img
                    src={nextSlide.image}
                    alt=""
                    className="w-full h-[265px] object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="absolute inset-0 bg-gradient-to-l from-[#166E2E]/70 to-[#166E2E]/35" />
                </button>
              </div>

              {/* Кнопки перелистывания как в Яндекс Играх */}
              <button
                type="button"
                aria-label="Предыдущий баннер"
                onClick={() =>
                  setSlideIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)
                }
                className="hidden sm:flex w-9 h-9 rounded-full bg-white border border-[var(--border-subtle)] shadow-md items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-recessed)] absolute left-2 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Следующий баннер"
                onClick={() => setSlideIdx((i) => (i + 1) % heroSlides.length)}
                className="hidden sm:flex w-9 h-9 rounded-full bg-white border border-[var(--border-subtle)] shadow-md items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-recessed)] absolute right-2 top-1/2 -translate-y-1/2 z-20 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </section>
          </>
        )}

        {/* Заголовок сетки */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h1 className="heading-tight text-[20px] sm:text-[22px] font-bold text-[var(--text-primary)]">
              {CATEGORY_TITLES[activeCategory]}
            </h1>
            <span className="font-mono-num text-[12px] text-[var(--text-muted)]">
              {filtered.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenGigaChat && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenGigaChat('create')}
                  className="h-9 px-4 rounded-full bg-gradient-to-r from-[#21A038] to-[#0D9488] hover:brightness-105 text-white text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Создать игру с ИИ</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenGigaChat('pick')}
                  className="h-9 px-3.5 rounded-full bg-[#141A16] hover:bg-[#1E2922] text-white text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#4ADE80]" />
                  <span>Подобрать с ГигаЧатом</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => (onOpenManualEditor ? onOpenManualEditor() : onNavigate('editor'))}
              title="Открыть ручной редактор уровней, спрайтов и блоков"
              className="h-9 px-3.5 rounded-full bg-white border border-[var(--border-subtle)] hover:border-[#21A038] text-[12px] font-medium text-[#475569] hover:text-[#141A16] flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Для продвинутых: вручную</span>
            </button>
          </div>
        </div>

        {/* Крупные карточки игр на всю ширину экрана */}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-4 gap-y-5">
              {filtered.map((game) => (
                <GameCard
                  key={game.id}
                  game={game}
                  isLiked={likedIds.includes(game.id)}
                  onPlay={onPlayGame}
                  onToggleLike={onToggleLike}
                  onRemix={onRemixGame}
                  canRemix={canCreateOrRemix(currentRole)}
                  canDelete={canDeleteGame(currentRole, game.authorNick, currentNick)}
                  onDelete={onDeleteGame}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
