import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Clock,
  Copy,
  GraduationCap,
  Layers,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  Course,
  CourseCategory,
  CourseDifficulty,
  CourseProgress,
} from '../../types/course';
import type { UserRole } from '../../types/game';
import {
  COURSE_CATEGORY_META,
  COURSE_DIFFICULTY_META,
  countCourseStats,
  getCourseProgressPercent,
} from '../../data/mockCourses';
import { canDeleteGame } from '../../utils/roles';

interface CoursesViewProps {
  courses: Course[];
  progressMap: Record<string, CourseProgress>;
  currentNick: string;
  currentRole: UserRole;
  onOpenCourse: (courseId: string) => void;
  onCreateCourse: () => void;
  onEditCourse: (course: Course) => void;
  onRemixCourse: (course: Course) => void;
  onDeleteCourse: (courseId: string) => void;
}

type FilterTab = 'all' | 'in_progress' | 'completed' | 'mine';

export const CoursesView: React.FC<CoursesViewProps> = ({
  courses,
  progressMap,
  currentNick,
  currentRole,
  onOpenCourse,
  onCreateCourse,
  onEditCourse,
  onRemixCourse,
  onDeleteCourse,
}) => {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<CourseCategory | 'all'>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<CourseDifficulty | 'all'>('all');

  const summary = useMemo(() => {
    let totalXp = 0;
    let completedCourses = 0;
    let inProgressCount = 0;
    let lastActiveCourseId: string | null = null;

    for (const c of courses) {
      const p = progressMap[c.id];
      if (!p) continue;
      totalXp += p.earnedXp || 0;
      const pct = getCourseProgressPercent(c, p);
      if (pct >= 100) {
        completedCourses += 1;
      } else if (pct > 0) {
        inProgressCount += 1;
        if (!lastActiveCourseId) lastActiveCourseId = c.id;
      }
    }
    return {
      totalXp,
      completedCourses,
      inProgressCount,
      lastActiveCourseId,
    };
  }, [courses, progressMap]);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      if (q) {
        const hay = `${c.title} ${c.subtitle} ${c.tags.join(' ')} ${c.authorNick}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (difficultyFilter !== 'all' && c.difficulty !== difficultyFilter) return false;

      const pct = getCourseProgressPercent(c, progressMap[c.id]);
      if (tab === 'in_progress') return pct > 0 && pct < 100;
      if (tab === 'completed') return pct >= 100;
      if (tab === 'mine') {
        return (
          c.authorNick.toLowerCase() === currentNick.replace(/^@/, '').toLowerCase()
        );
      }
      return true;
    });
  }, [courses, search, categoryFilter, difficultyFilter, tab, progressMap, currentNick]);

  return (
    <div className="max-w-[1320px] mx-auto px-3 sm:px-6 py-5 space-y-6">
      {/* Сбер-баннер раздела Сбер Курсы в стиле Stepik */}
      <section
        className="rounded-[22px] p-5 sm:p-7 text-white relative overflow-hidden shadow-[0_12px_34px_rgba(20,90,45,0.18)]"
        style={{
          background:
            'linear-gradient(120deg, #15803D 0%, #21A038 48%, #059669 82%, #0284C7 100%)',
        }}
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/18 backdrop-blur-xs text-[12px] font-bold">
              <GraduationCap className="w-4 h-4" />
              <span>СБЕР КУРСЫ · АКАДЕМИЯ РАЗРАБОТКИ ИГР ДЛЯ ДЕТЕЙ</span>
            </div>
            <h1 className="text-[24px] sm:text-[30px] font-extrabold leading-tight tracking-tight">
              Учись создавать игры по шагам: теория, тесты и практика
            </h1>
            <p className="text-[14px] sm:text-[15px] text-white/90 leading-relaxed">
              Проходи уроки с подсказками СберКота, решай интерактивные задачки как на Stepik,
              зарабатывай сберкоины и собирай собственные курсы в конструкторе!
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onCreateCourse}
                className="h-10 px-5 rounded-[12px] bg-white text-[#146B24] hover:bg-[#F0FDF4] text-[13.5px] font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer transition-transform active:scale-[0.98]"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Создать свой курс</span>
              </button>
              {summary.lastActiveCourseId && (
                <button
                  type="button"
                  onClick={() => onOpenCourse(summary.lastActiveCourseId!)}
                  className="h-10 px-5 rounded-[12px] bg-white/18 hover:bg-white/26 border border-white/30 text-white text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Продолжить обучение</span>
                </button>
              )}
            </div>
          </div>

          {/* Мини-дашборд ученика */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
            <div className="rounded-[16px] bg-white/14 backdrop-blur-xs border border-white/20 p-3.5 text-center min-w-[96px]">
              <div className="text-[22px] sm:text-[24px] font-extrabold font-mono-num">
                {summary.totalXp}
              </div>
              <div className="text-[11px] font-semibold text-white/85">Опыт XP</div>
            </div>
            <div className="rounded-[16px] bg-white/14 backdrop-blur-xs border border-white/20 p-3.5 text-center min-w-[96px]">
              <div className="text-[22px] sm:text-[24px] font-extrabold font-mono-num">
                {summary.inProgressCount}
              </div>
              <div className="text-[11px] font-semibold text-white/85">В процессе</div>
            </div>
            <div className="rounded-[16px] bg-white/14 backdrop-blur-xs border border-white/20 p-3.5 text-center min-w-[96px]">
              <div className="text-[22px] sm:text-[24px] font-extrabold font-mono-num">
                {summary.completedCourses}
              </div>
              <div className="text-[11px] font-semibold text-white/85">Дипломов</div>
            </div>
          </div>
        </div>
      </section>

      {/* Панель поиска и фильтров */}
      <section className="surface-panel p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Вкладки статуса */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Все курсы (${courses.length})` },
                { id: 'in_progress', label: 'Моё обучение' },
                { id: 'completed', label: 'Пройденные' },
                { id: 'mine', label: 'Созданные мной' },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`h-8 px-3.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#18181B] text-white'
                    : 'bg-[#F4F6F4] text-[#3F4E44] hover:bg-[#E9F7EC] hover:text-[#146B24]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Поиск */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#7C8C82] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Найти курс, тему или тег..."
              className="w-full h-9 pl-9 pr-3 rounded-full bg-[#F7F9F7] border border-[#DCEEE2] focus:border-[#21A038] text-[13px] focus:outline-none"
            />
          </div>
        </div>

        {/* Фильтры по направлению и уровню */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
          <span className="text-[11.5px] font-semibold text-[var(--text-muted)] mr-1">
            Направление:
          </span>
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[#21A038] text-white'
                : 'bg-[#F5F5F5] text-[#575752] hover:bg-[#E9F7EC]'
            }`}
          >
            Все
          </button>
          {(Object.keys(COURSE_CATEGORY_META) as CourseCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#21A038] text-white'
                  : 'bg-[#F5F5F5] text-[#575752] hover:bg-[#E9F7EC]'
              }`}
            >
              {COURSE_CATEGORY_META[cat].label}
            </button>
          ))}

          <span className="text-[var(--border-strong)] mx-1 hidden sm:inline">|</span>
          <span className="text-[11.5px] font-semibold text-[var(--text-muted)] mr-1">
            Сложность:
          </span>
          <button
            type="button"
            onClick={() => setDifficultyFilter('all')}
            className={`h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer ${
              difficultyFilter === 'all'
                ? 'bg-[#18181B] text-white'
                : 'bg-[#F5F5F5] text-[#575752]'
            }`}
          >
            Любая
          </button>
          {(Object.keys(COURSE_DIFFICULTY_META) as CourseDifficulty[]).map((diff) => (
            <button
              key={diff}
              type="button"
              onClick={() => setDifficultyFilter(diff)}
              className={`h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                difficultyFilter === diff
                  ? 'bg-[#18181B] text-white'
                  : 'bg-[#F5F5F5] text-[#575752]'
              }`}
            >
              {COURSE_DIFFICULTY_META[diff].label}
            </button>
          ))}
        </div>
      </section>

      {/* Сетка карточек курсов */}
      {filteredCourses.length === 0 ? (
        <div className="surface-panel p-10 text-center space-y-3">
          <div className="text-[36px]">📚</div>
          <div className="text-[17px] font-bold text-[#141A16]">
            Подходящих курсов не найдено
          </div>
          <p className="text-[13.5px] text-[var(--text-secondary)] max-w-md mx-auto">
            Попробуй сбросить фильтры или создай свой собственный курс в конструкторе!
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setTab('all');
                setCategoryFilter('all');
                setDifficultyFilter('all');
              }}
              className="btn-secondary h-9 px-4 text-[13px] cursor-pointer"
            >
              Сбросить фильтры
            </button>
            <button
              type="button"
              onClick={onCreateCourse}
              className="btn-primary h-9 px-4 text-[13px] font-semibold cursor-pointer"
            >
              Создать курс
            </button>
          </div>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCourses.map((course) => {
            const stats = countCourseStats(course);
            const prog = progressMap[course.id];
            const pct = getCourseProgressPercent(course, prog);
            const catMeta = COURSE_CATEGORY_META[course.category];
            const diffMeta = COURSE_DIFFICULTY_META[course.difficulty];
            const canModify = canDeleteGame(currentRole, course.authorNick, currentNick);

            return (
              <article
                key={course.id}
                className="surface-card overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* Обложка курса */}
                  <div
                    onClick={() => onOpenCourse(course.id)}
                    className={`bg-gradient-to-br ${course.coverGradient} p-4 text-white cursor-pointer relative`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="w-12 h-12 rounded-[14px] bg-white/20 backdrop-blur-xs flex items-center justify-center text-[26px] shadow-xs">
                        {course.coverEmoji}
                      </span>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {course.isOfficial && (
                          <span className="px-2 py-0.5 rounded-full bg-white text-[#146B24] text-[10.5px] font-bold inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Сбер Академия
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-black/25 text-white text-[10.5px] font-semibold">
                          {course.ageGroup} лет
                        </span>
                      </div>
                    </div>

                    <h2 className="mt-3 text-[17px] font-extrabold leading-snug line-clamp-2">
                      {course.title}
                    </h2>
                    <div className="mt-1 text-[11.5px] text-white/85">
                      Автор: @{course.authorNick}
                    </div>
                  </div>

                  {/* Описание и метаданные */}
                  <div className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{ backgroundColor: catMeta.badgeBg, color: catMeta.badgeText }}
                      >
                        {catMeta.label}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{ backgroundColor: diffMeta.bg, color: diffMeta.color }}
                      >
                        {diffMeta.label}
                      </span>
                      {course.status === 'draft' && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold">
                          Черновик
                        </span>
                      )}
                    </div>

                    <p className="text-[13px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                      {course.subtitle || course.description}
                    </p>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11.5px] text-[#575752]">
                      <div className="flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-[#21A038]" />
                        <span>{stats.lessonsCount} уроков</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <BookOpen className="w-3.5 h-3.5 text-[#0EA5E9]" />
                        <span>{stats.stepsCount} шагов</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                        <span>~{stats.totalMinutes} мин</span>
                      </div>
                    </div>

                    {/* Прогресс или награда */}
                    {pct > 0 ? (
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-semibold text-[#146B24]">
                            {pct >= 100 ? 'Курс пройден!' : 'Ваш прогресс'}
                          </span>
                          <span className="font-mono-num font-bold text-[#146B24]">
                            {pct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#E5EFE8] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#21A038]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between pt-1 text-[12px]">
                        <span className="text-[var(--text-muted)]">Награда за финиш:</span>
                        <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#854D0E] bg-[#FEF9C3] px-2 py-0.5 rounded-full">
                          <img src="/assets/icons/ui-coin.svg" alt="" className="w-3.5 h-3.5" />
                          +{course.rewardCoins} монет
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Кнопки действий карточки */}
                <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenCourse(course.id)}
                    className="btn-primary flex-1 h-9 px-3 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {pct >= 100 ? (
                      <>
                        <Award className="w-4 h-4" />
                        <span>Повторить · Диплом</span>
                      </>
                    ) : pct > 0 ? (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Продолжить</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Начать курс</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemixCourse(course)}
                    title="Сделать свою версию (ремикс) курса"
                    className="w-9 h-9 rounded-[10px] border border-[var(--border-subtle)] hover:border-[#21A038] hover:bg-[#E9F7EC] flex items-center justify-center text-[#3F4E44] cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  {canModify && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditCourse(course)}
                        title="Редактировать в конструкторе"
                        className="w-9 h-9 rounded-[10px] border border-[var(--border-subtle)] hover:border-[#21A038] hover:bg-[#E9F7EC] flex items-center justify-center text-[#3F4E44] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {!course.isOfficial && (
                        <button
                          type="button"
                          onClick={() => onDeleteCourse(course.id)}
                          title="Удалить курс"
                          className="w-9 h-9 rounded-[10px] border border-[var(--border-subtle)] hover:border-[#EF4444] hover:bg-[#FEF2F2] flex items-center justify-center text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};
