import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  HelpCircle,
  Menu,
  Pencil,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type {
  Course,
  CourseLesson,
  CourseProgress,
  CourseStep,
  StepSubmissionRecord,
} from '../../types/course';
import {
  COURSE_DIFFICULTY_META,
  countCourseStats,
  getCourseProgressPercent,
} from '../../data/mockCourses';
import { StepContentRenderer } from './StepContentRenderer';
import { CourseCertificateModal } from './CourseCertificateModal';

interface CoursePlayerViewProps {
  course: Course;
  progress?: CourseProgress;
  currentNick: string;
  canEdit: boolean;
  onBackToCatalog: () => void;
  onEditCourse: (course: Course) => void;
  onRemixCourse: (course: Course) => void;
  onCompleteStep: (
    course: Course,
    step: CourseStep,
    lessonId: string,
    submission?: StepSubmissionRecord
  ) => { coinsEarned: number; courseJustCompleted: boolean };
  onOpenTemplate?: (template: string) => void;
  onPlaySampleGame?: (gameId: string) => void;
}

interface FlatStepRef {
  moduleIndex: number;
  moduleId: string;
  moduleTitle: string;
  lessonIndex: number;
  lesson: CourseLesson;
  stepIndex: number;
  step: CourseStep;
}

export const CoursePlayerView: React.FC<CoursePlayerViewProps> = ({
  course,
  progress,
  currentNick,
  canEdit,
  onBackToCatalog,
  onEditCourse,
  onRemixCourse,
  onCompleteStep,
  onOpenTemplate,
  onPlaySampleGame,
}) => {
  const flatSteps = useMemo<FlatStepRef[]>(() => {
    const list: FlatStepRef[] = [];
    course.modules.forEach((mod, moduleIndex) => {
      mod.lessons.forEach((lesson, lessonIndex) => {
        lesson.steps.forEach((step, stepIndex) => {
          list.push({
            moduleIndex,
            moduleId: mod.id,
            moduleTitle: mod.title,
            lessonIndex,
            lesson,
            stepIndex,
            step,
          });
        });
      });
    });
    return list;
  }, [course]);

  const initialStepId = useMemo(() => {
    if (progress?.lastStepId && flatSteps.some((f) => f.step.id === progress.lastStepId)) {
      return progress.lastStepId;
    }
    const completed = new Set(progress?.completedStepIds ?? []);
    const firstUnfinished = flatSteps.find((f) => !completed.has(f.step.id));
    return firstUnfinished?.step.id ?? flatSteps[0]?.step.id ?? '';
  }, [flatSteps, progress?.lastStepId, progress?.completedStepIds]);

  const [activeStepId, setActiveStepId] = useState<string>(initialStepId);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    course.modules.forEach((m) => {
      map[m.id] = true;
    });
    return map;
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!flatSteps.some((f) => f.step.id === activeStepId) && flatSteps[0]) {
      setActiveStepId(flatSteps[0].step.id);
    }
  }, [flatSteps, activeStepId]);

  const currentIndex = Math.max(
    0,
    flatSteps.findIndex((f) => f.step.id === activeStepId)
  );
  const currentRef = flatSteps[currentIndex];
  const prevRef = currentIndex > 0 ? flatSteps[currentIndex - 1] : undefined;
  const nextRef =
    currentIndex < flatSteps.length - 1 ? flatSteps[currentIndex + 1] : undefined;

  const completedSet = useMemo(
    () => new Set(progress?.completedStepIds ?? []),
    [progress?.completedStepIds]
  );

  const stats = useMemo(() => countCourseStats(course), [course]);
  const progressPct = getCourseProgressPercent(course, progress);
  const completedCount = flatSteps.filter((f) => completedSet.has(f.step.id)).length;
  const diffMeta = COURSE_DIFFICULTY_META[course.difficulty];

  const handleStepComplete = (submission?: StepSubmissionRecord) => {
    if (!currentRef) return;
    const result = onCompleteStep(
      course,
      currentRef.step,
      currentRef.lesson.id,
      submission
    );
    if (result.courseJustCompleted) {
      setRewardBanner(
        `Курс пройден на 100%! Награда: +${result.coinsEarned} сберкоинов и диплом!`
      );
      setCertOpen(true);
    } else if (result.coinsEarned > 0) {
      setRewardBanner(`Награда за шаг: +${result.coinsEarned} сберкоинов!`);
      window.setTimeout(() => setRewardBanner(null), 3500);
    }
  };

  if (!currentRef) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="surface-panel p-8 text-center space-y-3">
          <div className="text-[18px] font-bold">В этом курсе пока нет шагов</div>
          <p className="text-[13.5px] text-[var(--text-secondary)]">
            Добавь уроки и шаги в конструкторе курсов, чтобы начать обучение.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onBackToCatalog}
              className="btn-secondary h-9 px-4 text-[13px] cursor-pointer"
            >
              ← К курсам
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEditCourse(course)}
                className="btn-primary h-9 px-4 text-[13px] font-semibold cursor-pointer"
              >
                Открыть конструктор
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Шапка сайдбара с прогрессом в стиле Stepik + Сбер */}
      <div className="p-4 border-b border-[var(--border-subtle)] space-y-3">
        <button
          type="button"
          onClick={onBackToCatalog}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#146B24] hover:text-[#21A038] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Все Сбер Курсы</span>
        </button>

        <div className="flex items-start gap-2.5">
          <div
            className={`w-10 h-10 rounded-[12px] bg-gradient-to-br ${course.coverGradient} flex items-center justify-center text-[20px] shrink-0 shadow-xs`}
          >
            {course.coverEmoji}
          </div>
          <div className="min-w-0">
            <h1 className="text-[14.5px] font-bold text-[#141A16] leading-snug line-clamp-2">
              {course.title}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
              <span
                className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold"
                style={{ backgroundColor: diffMeta.bg, color: diffMeta.color }}
              >
                {diffMeta.label}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {course.ageGroup} лет
              </span>
            </div>
          </div>
        </div>

        {/* Прогресс-бар */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-[#141A16]">
              Прогресс: {progressPct}%
            </span>
            <span className="font-mono-num text-[var(--text-muted)]">
              {completedCount}/{stats.stepsCount} шагов
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#E5EFE8] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progressPct}%`,
                background: 'linear-gradient(90deg, #21A038 0%, #059669 100%)',
              }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {canEdit && (
            <button
              type="button"
              onClick={() => onEditCourse(course)}
              className="h-7 px-2.5 rounded-[8px] bg-[#F3F6F4] hover:bg-[#E9F7EC] text-[11.5px] font-semibold text-[#141A16] inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>Редактор</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onRemixCourse(course)}
            className="h-7 px-2.5 rounded-[8px] bg-[#F3F6F4] hover:bg-[#E9F7EC] text-[11.5px] font-semibold text-[#141A16] inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
            <span>Ремикс</span>
          </button>
        </div>
      </div>

      {/* Дерево модулей и уроков (как в Stepik) */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {course.modules.map((mod, mIdx) => {
          const isOpen = expandedModules[mod.id] ?? true;
          return (
            <div key={mod.id} className="space-y-1">
              <button
                type="button"
                onClick={() =>
                  setExpandedModules((prev) => ({ ...prev, [mod.id]: !isOpen }))
                }
                className="w-full px-2.5 py-2 rounded-[10px] hover:bg-[#F4F8F5] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#21A038]">
                    Раздел {mIdx + 1}
                  </div>
                  <div className="text-[12.5px] font-bold text-[#141A16] leading-snug">
                    {mod.title.replace(/^Модуль\s+\d+\.\s*/i, '')}
                  </div>
                </div>
                {isOpen ? (
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="pl-2 space-y-1">
                  {mod.lessons.map((lesson) => {
                    const isActiveLesson = currentRef.lesson.id === lesson.id;
                    const doneInLesson = lesson.steps.filter((s) =>
                      completedSet.has(s.id)
                    ).length;
                    const lessonComplete =
                      lesson.steps.length > 0 && doneInLesson === lesson.steps.length;

                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => {
                          if (lesson.steps[0]) {
                            setActiveStepId(lesson.steps[0].id);
                            setMobileSidebarOpen(false);
                          }
                        }}
                        className={`w-full px-2.5 py-2 rounded-[10px] border text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                          isActiveLesson
                            ? 'bg-[#E9F7EC] border-[#A5E0B1] text-[#141A16]'
                            : 'bg-white border-transparent hover:bg-[#F5F7F5] text-[#3F3F46]'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[11px] font-bold ${
                            lessonComplete
                              ? 'bg-[#21A038] text-white'
                              : isActiveLesson
                                ? 'bg-[#146B24] text-white'
                                : 'bg-[#EDEDED] text-[#595959]'
                          }`}
                        >
                          {lessonComplete ? <Check className="w-3 h-3 stroke-[2.5]" /> : '•'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-semibold leading-snug">
                            {lesson.title}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] font-mono-num mt-0.5">
                            {doneInLesson}/{lesson.steps.length} шагов · ~{lesson.durationMin} мин
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Блок диплома внизу сайдбара */}
      <div className="p-3 border-t border-[var(--border-subtle)] bg-[#F9FCFA]">
        <button
          type="button"
          disabled={progressPct < 100}
          onClick={() => setCertOpen(true)}
          className={`w-full p-3 rounded-[12px] border text-left flex items-center gap-2.5 transition-all ${
            progressPct === 100
              ? 'bg-gradient-to-r from-[#21A038] to-[#059669] border-[#16A34A] text-white cursor-pointer shadow-sm hover:brightness-105'
              : 'bg-white border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
          }`}
        >
          <Award className="w-5 h-5 shrink-0" />
          <div className="min-w-0">
            <div className="text-[12.5px] font-bold">
              {progressPct === 100 ? 'Открыть сертификат!' : 'Сертификат Сбер Курсов'}
            </div>
            <div className="text-[11px] opacity-85 truncate">
              {progressPct === 100
                ? 'Все шаги пройдены — можно скачать'
                : `Пройди все шаги (осталось ${stats.stepsCount - completedCount})`}
            </div>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <div className="w-full min-h-[calc(100vh-64px)] flex flex-col lg:flex-row bg-[#F5F7F5]">
      {/* Левая колонка программы курса (Desktop) */}
      <aside className="hidden lg:flex lg:flex-col w-[300px] xl:w-[320px] shrink-0 bg-white border-r border-[var(--border-subtle)] sticky top-[64px] h-[calc(100vh-64px)]">
        {sidebarContent}
      </aside>

      {/* Мобильный выезжающий оглавление курса */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[300px] max-w-[85vw] bg-white h-full shadow-2xl flex flex-col relative">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Закрыть программу"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-[#F3F4F6] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </div>
          <div
            className="flex-1 bg-black/45"
            onClick={() => setMobileSidebarOpen(false)}
          />
        </div>
      )}

      {/* Основная область урока в стиле Stepik */}
      <main className="flex-1 min-w-0 px-3 sm:px-6 lg:px-8 py-5 max-w-[920px] mx-auto w-full space-y-4">
        {/* Мобильная кнопка программы */}
        <div className="lg:hidden flex items-center justify-between gap-2 bg-white border border-[var(--border-subtle)] rounded-[14px] px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#141A16] cursor-pointer"
          >
            <Menu className="w-4 h-4 text-[#21A038]" />
            <span>Программа курса</span>
          </button>
          <span className="font-mono-num text-[12px] font-bold text-[#21A038]">
            {progressPct}% ({completedCount}/{stats.stepsCount})
          </span>
        </div>

        {/* Уведомление о награде */}
        {rewardBanner && (
          <div className="rounded-[14px] bg-[#14532D] text-white px-4 py-3 flex items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold">
              <Sparkles className="w-4 h-4 text-[#4ADE80] shrink-0" />
              <span>{rewardBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setRewardBanner(null)}
              className="text-white/75 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Верхняя панель урока + Stepik-полоска шагов */}
        <div className="surface-panel p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11.5px] font-semibold text-[#21A038]">
                {currentRef.moduleTitle}
              </div>
              <div className="text-[16px] sm:text-[17px] font-bold text-[#141A16]">
                {currentRef.lesson.title}
              </div>
            </div>
            <div className="text-[12px] font-mono-num text-[var(--text-muted)]">
              Шаг {currentRef.stepIndex + 1} из {currentRef.lesson.steps.length}
            </div>
          </div>

          {/* Горизонтальная лента шагов (фирменная фишка Stepik в цветах Сбера) */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Шаги урока">
            {currentRef.lesson.steps.map((s, idx) => {
              const isActive = s.id === currentRef.step.id;
              const isDone = completedSet.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveStepId(s.id)}
                  title={`${idx + 1}. ${s.title}`}
                  className={`h-10 min-w-[44px] px-2.5 rounded-[10px] border-2 flex items-center justify-center gap-1.5 text-[12.5px] font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#E9F7EC] border-[#21A038] text-[#146B24] shadow-xs ring-2 ring-[#21A038]/20'
                      : isDone
                        ? 'bg-[#21A038] border-[#1B872E] text-white hover:brightness-105'
                        : 'bg-[#F8FAF8] border-[#DCEEE2] text-[#575752] hover:border-[#21A038]/60'
                  }`}
                >
                  {s.type === 'theory' && <BookOpen className="w-3.5 h-3.5 shrink-0" />}
                  {s.type === 'practice' && <Wrench className="w-3.5 h-3.5 shrink-0" />}
                  {s.type.startsWith('quiz') && <HelpCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span className="font-mono-num">{idx + 1}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Карточка контента шага */}
        <div className="surface-panel p-5 sm:p-7">
          <StepContentRenderer
            step={currentRef.step}
            isCompleted={completedSet.has(currentRef.step.id)}
            submission={progress?.submissions?.[currentRef.step.id]}
            onCompleteStep={handleStepComplete}
            hasNextStep={Boolean(nextRef)}
            onNextStep={() => {
              if (nextRef) setActiveStepId(nextRef.step.id);
            }}
            onOpenTemplate={onOpenTemplate}
            onPlaySampleGame={onPlaySampleGame}
          />
        </div>

        {/* Нижняя навигация между шагами */}
        <div className="flex items-center justify-between gap-3 pt-1 pb-6">
          <button
            type="button"
            disabled={!prevRef}
            onClick={() => prevRef && setActiveStepId(prevRef.step.id)}
            className="btn-secondary h-10 px-4 text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Предыдущий шаг</span>
          </button>

          {nextRef ? (
            <button
              type="button"
              onClick={() => setActiveStepId(nextRef.step.id)}
              className="btn-secondary h-10 px-4 text-[13px] font-semibold inline-flex items-center gap-2 border-[#A5E0B1] text-[#146B24] hover:bg-[#E9F7EC] cursor-pointer"
            >
              <span>Следующий шаг</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (progressPct === 100) {
                  setCertOpen(true);
                } else {
                  onBackToCatalog();
                }
              }}
              className="btn-primary h-10 px-5 text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span>{progressPct === 100 ? 'Получить диплом!' : 'К списку курсов'}</span>
            </button>
          )}
        </div>
      </main>

      <CourseCertificateModal
        open={certOpen}
        onClose={() => setCertOpen(false)}
        course={course}
        studentNick={currentNick}
        earnedXp={progress?.earnedXp ?? stats.totalXp}
        completedAt={progress?.completedAt}
      />
    </div>
  );
};
