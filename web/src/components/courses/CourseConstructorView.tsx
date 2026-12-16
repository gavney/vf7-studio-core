import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  Eye,
  HelpCircle,
  Layers,
  Pencil,
  Plus,
  Save,
  Settings,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  Course,
  CourseAgeGroup,
  CourseCategory,
  CourseDifficulty,
  CourseLesson,
  CourseModule,
  CourseStep,
  CourseStepType,
  TheoryDiagramKind,
} from '../../types/course';
import type { GameTemplate } from '../../types/game';
import {
  COURSE_CATEGORY_META,
  COURSE_COVER_GRADIENTS,
  COURSE_DIFFICULTY_META,
  countCourseStats,
  createEmptyLesson,
  createEmptyModule,
  createEmptyStep,
} from '../../data/mockCourses';
import { StepContentRenderer, STEP_TYPE_META } from './StepContentRenderer';
import { checkSafeContent } from '../../utils/roles';

interface CourseConstructorViewProps {
  initialCourse: Course;
  extraBannedWords?: string[];
  onCancel: () => void;
  onSaveCourse: (course: Course) => void;
}

const EMOJI_CHOICES = ['🎮', '🚀', '🧠', '💻', '🧊', '🐱', '⚡', '🏆', '🎨', '🤖'];

const TEMPLATE_CHOICES: Array<{ value: GameTemplate | ''; label: string }> = [
  { value: '', label: 'Без привязки к шаблону' },
  { value: 'construct', label: 'Construct 2D (платформеры)' },
  { value: 'arcade', label: 'Аркады Pro' },
  { value: 'game3d', label: '3D Игры (Three.js)' },
  { value: 'clicker', label: 'Кликер' },
  { value: 'quest', label: 'Квест' },
  { value: 'obby', label: 'Обби и паркур' },
];

export const CourseConstructorView: React.FC<CourseConstructorViewProps> = ({
  initialCourse,
  extraBannedWords = [],
  onCancel,
  onSaveCourse,
}) => {
  const [course, setCourse] = useState<Course>(() => structuredClone(initialCourse));
  const [selectedPane, setSelectedPane] = useState<'meta' | 'step'>(() =>
    initialCourse.modules[0]?.lessons[0]?.steps[0] ? 'step' : 'meta'
  );
  const [activeModId, setActiveModId] = useState<string>(
    initialCourse.modules[0]?.id ?? ''
  );
  const [activeLessonId, setActiveLessonId] = useState<string>(
    initialCourse.modules[0]?.lessons[0]?.id ?? ''
  );
  const [activeStepId, setActiveStepId] = useState<string>(
    initialCourse.modules[0]?.lessons[0]?.steps[0]?.id ?? ''
  );
  const [previewStep, setPreviewStep] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeModule =
    course.modules.find((m) => m.id === activeModId) ?? course.modules[0];
  const activeLesson =
    activeModule?.lessons.find((l) => l.id === activeLessonId) ??
    activeModule?.lessons[0];
  const activeStep =
    activeLesson?.steps.find((s) => s.id === activeStepId) ??
    activeLesson?.steps[0];

  const stats = countCourseStats(course);

  const updateModule = (modId: string, updater: (m: CourseModule) => CourseModule) => {
    setCourse((prev) => ({
      ...prev,
      modules: prev.modules.map((m) => (m.id === modId ? updater(m) : m)),
    }));
  };

  const updateLesson = (
    modId: string,
    lessonId: string,
    updater: (l: CourseLesson) => CourseLesson
  ) => {
    updateModule(modId, (m) => ({
      ...m,
      lessons: m.lessons.map((l) => (l.id === lessonId ? updater(l) : l)),
    }));
  };

  const updateActiveStep = (updater: (s: CourseStep) => CourseStep) => {
    if (!activeModule || !activeLesson || !activeStep) return;
    updateLesson(activeModule.id, activeLesson.id, (l) => ({
      ...l,
      steps: l.steps.map((s) => (s.id === activeStep.id ? updater(s) : s)),
    }));
  };

  const handleAddModule = () => {
    const newMod = createEmptyModule(course.modules.length + 1);
    setCourse((prev) => ({ ...prev, modules: [...prev.modules, newMod] }));
    setActiveModId(newMod.id);
    setActiveLessonId(newMod.lessons[0].id);
    setActiveStepId(newMod.lessons[0].steps[0].id);
    setSelectedPane('step');
    setPreviewStep(false);
  };

  const handleDeleteModule = (modId: string) => {
    if (course.modules.length <= 1) return;
    const nextMods = course.modules.filter((m) => m.id !== modId);
    setCourse((prev) => ({ ...prev, modules: nextMods }));
    if (activeModId === modId && nextMods[0]) {
      setActiveModId(nextMods[0].id);
      setActiveLessonId(nextMods[0].lessons[0]?.id ?? '');
      setActiveStepId(nextMods[0].lessons[0]?.steps[0]?.id ?? '');
    }
  };

  const handleAddLesson = (modId: string) => {
    const mod = course.modules.find((m) => m.id === modId);
    const newLesson = createEmptyLesson((mod?.lessons.length ?? 0) + 1);
    updateModule(modId, (m) => ({
      ...m,
      lessons: [...m.lessons, newLesson],
    }));
    setActiveModId(modId);
    setActiveLessonId(newLesson.id);
    setActiveStepId(newLesson.steps[0].id);
    setSelectedPane('step');
    setPreviewStep(false);
  };

  const handleDeleteLesson = (modId: string, lessonId: string) => {
    const mod = course.modules.find((m) => m.id === modId);
    if (!mod || mod.lessons.length <= 1) return;
    const nextLessons = mod.lessons.filter((l) => l.id !== lessonId);
    updateModule(modId, (m) => ({ ...m, lessons: nextLessons }));
    if (activeLessonId === lessonId && nextLessons[0]) {
      setActiveLessonId(nextLessons[0].id);
      setActiveStepId(nextLessons[0].steps[0]?.id ?? '');
    }
  };

  const handleAddStep = (type: CourseStepType) => {
    if (!activeModule || !activeLesson) return;
    const newStep = createEmptyStep(type, activeLesson.steps.length + 1);
    updateLesson(activeModule.id, activeLesson.id, (l) => ({
      ...l,
      steps: [...l.steps, newStep],
    }));
    setActiveStepId(newStep.id);
    setSelectedPane('step');
    setPreviewStep(false);
  };

  const handleMoveStep = (stepId: string, dir: -1 | 1) => {
    if (!activeModule || !activeLesson) return;
    const idx = activeLesson.steps.findIndex((s) => s.id === stepId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= activeLesson.steps.length) return;
    const copy = [...activeLesson.steps];
    const tmp = copy[idx];
    copy[idx] = copy[nextIdx];
    copy[nextIdx] = tmp;
    updateLesson(activeModule.id, activeLesson.id, (l) => ({ ...l, steps: copy }));
  };

  const handleDeleteStep = (stepId: string) => {
    if (!activeModule || !activeLesson || activeLesson.steps.length <= 1) return;
    const nextSteps = activeLesson.steps.filter((s) => s.id !== stepId);
    updateLesson(activeModule.id, activeLesson.id, (l) => ({
      ...l,
      steps: nextSteps,
    }));
    if (activeStepId === stepId && nextSteps[0]) {
      setActiveStepId(nextSteps[0].id);
    }
  };

  const handleChangeStepType = (nextType: CourseStepType) => {
    if (!activeStep) return;
    const template = createEmptyStep(nextType, 1);
    updateActiveStep((s) => ({
      ...template,
      id: s.id,
      title: s.title,
      xp: s.xp,
      coinsReward: s.coinsReward,
    }));
  };

  const handleSave = (status: 'published' | 'draft') => {
    setErrorMsg(null);
    if (!course.title.trim()) {
      setErrorMsg('Укажи название курса.');
      setSelectedPane('meta');
      return;
    }

    // Проверка безопасности всего текста курса
    const allTextParts: string[] = [
      course.title,
      course.subtitle,
      course.description,
      course.tags.join(' '),
    ];
    for (const mod of course.modules) {
      allTextParts.push(mod.title, mod.description ?? '');
      for (const l of mod.lessons) {
        allTextParts.push(l.title);
        for (const s of l.steps) {
          allTextParts.push(
            s.title,
            ...(s.theoryParagraphs ?? []),
            s.keyRule ?? '',
            s.mascotTip ?? '',
            s.question ?? '',
            s.taskDescription ?? ''
          );
        }
      }
    }

    const safe = checkSafeContent(allTextParts.join(' '), extraBannedWords);
    if (!safe.ok) {
      setErrorMsg(safe.reason ?? 'Текст курса содержит запрещённые слова или контакты.');
      return;
    }

    onSaveCourse({
      ...course,
      status,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  return (
    <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-4 space-y-4">
      {/* Верхняя панель конструктора курса */}
      <div className="surface-panel p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="btn-secondary h-9 px-3 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Назад</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#21A038]">
                Конструктор Сбер Курсов
              </span>
              <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                {stats.modulesCount} мод. · {stats.lessonsCount} ур. · {stats.stepsCount} шагов
              </span>
            </div>
            <h1 className="text-[16px] sm:text-[18px] font-extrabold text-[#141A16] truncate">
              {course.coverEmoji} {course.title || 'Новый курс'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedPane === 'step' && activeStep && (
            <button
              type="button"
              onClick={() => setPreviewStep((v) => !v)}
              className={`h-9 px-3.5 rounded-[10px] border text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                previewStep
                  ? 'bg-[#18181B] border-[#18181B] text-white'
                  : 'bg-white border-[var(--border-strong)] text-[#141A16] hover:bg-[#F4F8F5]'
              }`}
            >
              {previewStep ? <Pencil className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{previewStep ? 'Редактировать шаг' : 'Предпросмотр'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSave('draft')}
            className="btn-secondary h-9 px-3.5 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>В черновик</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave('published')}
            className="btn-primary h-9 px-4 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Опубликовать курс</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-[12px] bg-[#FEF2F2] border border-[#FCA5A5] px-4 py-2.5 text-[13px] font-medium text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* Основная сетка: Структура (левая колонка) + Редактор (правая колонка) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Левая панель: дерево модулей, уроков и шагов */}
        <aside className="lg:col-span-4 surface-panel p-3.5 space-y-3">
          <button
            type="button"
            onClick={() => {
              setSelectedPane('meta');
              setPreviewStep(false);
            }}
            className={`w-full p-3 rounded-[12px] border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
              selectedPane === 'meta'
                ? 'bg-[#E9F7EC] border-[#21A038] text-[#141A16]'
                : 'bg-[#F8FAF8] border-[#DCEEE2] hover:border-[#21A038]/60 text-[#262626]'
            }`}
          >
            <Settings className="w-4 h-4 text-[#21A038] shrink-0" />
            <div>
              <div className="text-[13px] font-bold">Паспорт и обложка курса</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Название, возраст, эмодзи и награда
              </div>
            </div>
          </button>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Программа курса
            </span>
            <button
              type="button"
              onClick={handleAddModule}
              className="h-7 px-2.5 rounded-[8px] bg-[#E9F7EC] hover:bg-[#D2F2DD] text-[#146B24] text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Модуль</span>
            </button>
          </div>

          <div className="space-y-2.5 max-h-[64vh] overflow-y-auto pr-0.5">
            {course.modules.map((mod, mIdx) => {
              const isModActive = activeModule?.id === mod.id;
              return (
                <div
                  key={mod.id}
                  className={`rounded-[14px] border p-2.5 space-y-2 ${
                    isModActive
                      ? 'bg-[#FAFCFA] border-[#A5E0B1]'
                      : 'bg-white border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[#21A038] shrink-0">
                      М{mIdx + 1}
                    </span>
                    <input
                      type="text"
                      value={mod.title}
                      onChange={(e) =>
                        updateModule(mod.id, (m) => ({ ...m, title: e.target.value }))
                      }
                      className="flex-1 min-w-0 h-7 px-2 rounded-[7px] bg-white border border-[var(--border-subtle)] focus:border-[#21A038] text-[12.5px] font-bold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddLesson(mod.id)}
                      title="Добавить урок"
                      className="w-7 h-7 rounded-[7px] bg-[#E9F7EC] text-[#146B24] hover:bg-[#D2F2DD] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    {course.modules.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteModule(mod.id)}
                        title="Удалить модуль"
                        className="w-7 h-7 rounded-[7px] hover:bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Уроки модуля */}
                  <div className="space-y-1.5 pl-2">
                    {mod.lessons.map((lesson) => {
                      const isLessonActive =
                        isModActive && activeLesson?.id === lesson.id;
                      return (
                        <div
                          key={lesson.id}
                          className={`rounded-[10px] border p-2 space-y-1.5 ${
                            isLessonActive
                              ? 'bg-white border-[#21A038]/60 shadow-2xs'
                              : 'bg-[#F8FAF8] border-[var(--border-subtle)]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={lesson.title}
                              onFocus={() => {
                                setActiveModId(mod.id);
                                setActiveLessonId(lesson.id);
                              }}
                              onChange={(e) =>
                                updateLesson(mod.id, lesson.id, (l) => ({
                                  ...l,
                                  title: e.target.value,
                                }))
                              }
                              className="flex-1 min-w-0 h-7 px-2 rounded-[6px] bg-white border border-[var(--border-subtle)] focus:border-[#21A038] text-[12px] font-semibold focus:outline-none"
                            />
                            {mod.lessons.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteLesson(mod.id, lesson.id)}
                                title="Удалить урок"
                                className="w-6 h-6 rounded-[6px] hover:bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>

                          {/* Шаги урока */}
                          <div className="space-y-1">
                            {lesson.steps.map((s, sIdx) => {
                              const isStepSelected =
                                selectedPane === 'step' && activeStep?.id === s.id;
                              const meta = STEP_TYPE_META[s.type];
                              return (
                                <div
                                  key={s.id}
                                  className={`flex items-center gap-1 rounded-[8px] px-2 py-1.5 transition-colors ${
                                    isStepSelected
                                      ? 'bg-[#E9F7EC] border border-[#21A038]'
                                      : 'hover:bg-[#F1F5F2] border border-transparent'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveModId(mod.id);
                                      setActiveLessonId(lesson.id);
                                      setActiveStepId(s.id);
                                      setSelectedPane('step');
                                      setPreviewStep(false);
                                    }}
                                    className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
                                  >
                                    <span className="font-mono-num text-[11px] font-bold text-[#21A038] shrink-0">
                                      {sIdx + 1}.
                                    </span>
                                    <span
                                      className="px-1.5 py-px rounded text-[10px] font-semibold shrink-0"
                                      style={{
                                        backgroundColor: meta.badgeBg,
                                        color: meta.badgeText,
                                      }}
                                    >
                                      {meta.shortLabel}
                                    </span>
                                    <span className="text-[12px] font-medium text-[#141A16] truncate">
                                      {s.title}
                                    </span>
                                  </button>

                                  {isStepSelected && (
                                    <div className="flex items-center gap-0.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={sIdx === 0}
                                        onClick={() => handleMoveStep(s.id, -1)}
                                        className="w-5 h-5 rounded hover:bg-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={sIdx === lesson.steps.length - 1}
                                        onClick={() => handleMoveStep(s.id, 1)}
                                        className="w-5 h-5 rounded hover:bg-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                      {lesson.steps.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteStep(s.id)}
                                          className="w-5 h-5 rounded hover:bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Быстрое добавление шага в активный урок */}
                          {isLessonActive && (
                            <div className="flex flex-wrap gap-1 pt-1 border-t border-[var(--border-subtle)]">
                              {(
                                [
                                  { type: 'theory', label: '+ Теория' },
                                  { type: 'quiz_single', label: '+ Тест' },
                                  { type: 'quiz_multi', label: '+ Мульти' },
                                  { type: 'quiz_text', label: '+ Ввод' },
                                  { type: 'quiz_order', label: '+ Порядок' },
                                  { type: 'practice', label: '+ Практика' },
                                ] as Array<{ type: CourseStepType; label: string }>
                              ).map((btn) => (
                                <button
                                  key={btn.type}
                                  type="button"
                                  onClick={() => handleAddStep(btn.type)}
                                  className="h-6 px-2 rounded-[6px] bg-[#E9F7EC] hover:bg-[#D2F2DD] text-[#146B24] text-[10.5px] font-semibold cursor-pointer"
                                >
                                  {btn.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Правая панель: Редактор метаданных курса или Редактор / Предпросмотр шага */}
        <section className="lg:col-span-8 surface-panel p-5 sm:p-6">
          {selectedPane === 'meta' && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <Layers className="w-5 h-5 text-[#21A038]" />
                <h2 className="text-[18px] font-bold text-[#141A16]">
                  Настройки и оформление курса
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Название курса
                  </label>
                  <input
                    type="text"
                    value={course.title}
                    onChange={(e) => setCourse({ ...course, title: e.target.value })}
                    placeholder="Например: Как сделать космический платформер за 15 минут"
                    className="w-full h-10 px-3.5 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] focus:border-[#21A038] text-[14px] font-medium focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Короткий слоган (подзаголовок)
                  </label>
                  <input
                    type="text"
                    value={course.subtitle}
                    onChange={(e) => setCourse({ ...course, subtitle: e.target.value })}
                    className="w-full h-10 px-3.5 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] focus:border-[#21A038] text-[13.5px] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Описание курса для учеников
                  </label>
                  <textarea
                    rows={3}
                    value={course.description}
                    onChange={(e) =>
                      setCourse({ ...course, description: e.target.value })
                    }
                    className="w-full p-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] focus:border-[#21A038] text-[13.5px] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Направление
                  </label>
                  <select
                    value={course.category}
                    onChange={(e) =>
                      setCourse({
                        ...course,
                        category: e.target.value as CourseCategory,
                      })
                    }
                    className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13.5px] focus:outline-none"
                  >
                    {(Object.keys(COURSE_CATEGORY_META) as CourseCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {COURSE_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Сложность
                  </label>
                  <select
                    value={course.difficulty}
                    onChange={(e) =>
                      setCourse({
                        ...course,
                        difficulty: e.target.value as CourseDifficulty,
                      })
                    }
                    className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13.5px] focus:outline-none"
                  >
                    {(Object.keys(COURSE_DIFFICULTY_META) as CourseDifficulty[]).map(
                      (diff) => (
                        <option key={diff} value={diff}>
                          {COURSE_DIFFICULTY_META[diff].label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Возрастная группа
                  </label>
                  <select
                    value={course.ageGroup}
                    onChange={(e) =>
                      setCourse({
                        ...course,
                        ageGroup: e.target.value as CourseAgeGroup,
                      })
                    }
                    className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13.5px] focus:outline-none"
                  >
                    <option value="6-9">6–9 лет (младшие)</option>
                    <option value="10-13">10–13 лет (старшие)</option>
                    <option value="8-14">8–14 лет (для всех)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Награда сберкоинами за финиш
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    step={5}
                    value={course.rewardCoins}
                    onChange={(e) =>
                      setCourse({
                        ...course,
                        rewardCoins: Math.max(10, Math.min(200, Number(e.target.value) || 50)),
                      })
                    }
                    className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] font-mono-num text-[13.5px] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Иконка курса
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {EMOJI_CHOICES.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setCourse({ ...course, coverEmoji: em })}
                        className={`w-9 h-9 rounded-[10px] border text-[18px] flex items-center justify-center cursor-pointer ${
                          course.coverEmoji === em
                            ? 'bg-[#E9F7EC] border-[#21A038] ring-2 ring-[#21A038]/25'
                            : 'bg-white border-[var(--border-subtle)] hover:bg-[#F5F5F5]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12.5px] font-semibold text-[#141A16]">
                    Цвет обложки
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {COURSE_COVER_GRADIENTS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        title={g.label}
                        onClick={() => setCourse({ ...course, coverGradient: g.css })}
                        className={`w-9 h-9 rounded-[10px] bg-gradient-to-br ${g.css} cursor-pointer border-2 ${
                          course.coverGradient === g.css
                            ? 'border-[#141A16] scale-105'
                            : 'border-white'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {selectedPane === 'step' && activeStep && previewStep && (
            <div className="space-y-4">
              <div className="rounded-[10px] bg-[#E9F7EC] border border-[#A5E0B1] px-3.5 py-2 text-[12px] font-semibold text-[#146B24] flex items-center justify-between">
                <span>Режим предпросмотра — именно так шаг увидит ученик</span>
                <button
                  type="button"
                  onClick={() => setPreviewStep(false)}
                  className="underline cursor-pointer"
                >
                  Вернуться к редактированию
                </button>
              </div>
              <StepContentRenderer
                step={activeStep}
                isCompleted={false}
                previewMode
                onCompleteStep={() => {}}
              />
            </div>
          )}

          {selectedPane === 'step' && activeStep && !previewStep && (
            <div className="space-y-5">
              {/* Заголовок и тип шага */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  {activeStep.type === 'theory' && (
                    <BookOpen className="w-5 h-5 text-[#21A038]" />
                  )}
                  {activeStep.type === 'practice' && (
                    <Wrench className="w-5 h-5 text-[#21A038]" />
                  )}
                  {activeStep.type.startsWith('quiz') && (
                    <HelpCircle className="w-5 h-5 text-[#1D4ED8]" />
                  )}
                  <h2 className="text-[17px] font-bold text-[#141A16]">
                    Редактор шага
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeStep.type}
                    onChange={(e) =>
                      handleChangeStepType(e.target.value as CourseStepType)
                    }
                    className="h-8 px-2.5 rounded-[8px] bg-[#F8FAF8] border border-[#CBE7D5] text-[12.5px] font-semibold focus:outline-none"
                  >
                    <option value="theory">Теория</option>
                    <option value="quiz_single">Тест (1 ответ)</option>
                    <option value="quiz_multi">Тест (несколько ответов)</option>
                    <option value="quiz_text">Задание (ввод ответа)</option>
                    <option value="quiz_order">Алгоритм (порядок)</option>
                    <option value="practice">Практика в игре</option>
                  </select>

                  <label className="flex items-center gap-1 text-[12px] text-[var(--text-secondary)]">
                    <span>XP:</span>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      step={5}
                      value={activeStep.xp}
                      onChange={(e) =>
                        updateActiveStep((s) => ({
                          ...s,
                          xp: Math.max(5, Number(e.target.value) || 10),
                        }))
                      }
                      className="w-16 h-8 px-2 rounded-[8px] bg-[#F8FAF8] border border-[#CBE7D5] font-mono-num text-[12.5px]"
                    />
                  </label>

                  <label className="flex items-center gap-1 text-[12px] text-[var(--text-secondary)]">
                    <span>Монеты:</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={5}
                      value={activeStep.coinsReward ?? 0}
                      onChange={(e) =>
                        updateActiveStep((s) => ({
                          ...s,
                          coinsReward: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-16 h-8 px-2 rounded-[8px] bg-[#F8FAF8] border border-[#CBE7D5] font-mono-num text-[12.5px]"
                    />
                  </label>
                </div>
              </div>

              {/* Название шага */}
              <div className="space-y-1.5">
                <label className="text-[12.5px] font-semibold text-[#141A16]">
                  Заголовок шага
                </label>
                <input
                  type="text"
                  value={activeStep.title}
                  onChange={(e) =>
                    updateActiveStep((s) => ({ ...s, title: e.target.value }))
                  }
                  className="w-full h-10 px-3.5 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] focus:border-[#21A038] text-[14px] font-semibold focus:outline-none"
                />
              </div>

              {/* Поля ТЕОРИИ */}
              {activeStep.type === 'theory' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[12.5px] font-semibold text-[#141A16]">
                      Объяснение для детей (каждый абзац с новой строки)
                    </label>
                    <textarea
                      rows={5}
                      value={(activeStep.theoryParagraphs ?? []).join('\n\n')}
                      onChange={(e) =>
                        updateActiveStep((s) => ({
                          ...s,
                          theoryParagraphs: e.target.value
                            .split(/\n{2,}/)
                            .map((p) => p.trim())
                            .filter(Boolean),
                        }))
                      }
                      className="w-full p-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] focus:border-[#21A038] text-[13.5px] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[12.5px] font-semibold text-[#141A16]">
                        Главное правило (зелёный блок)
                      </label>
                      <input
                        type="text"
                        value={activeStep.keyRule ?? ''}
                        onChange={(e) =>
                          updateActiveStep((s) => ({ ...s, keyRule: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13px] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[12.5px] font-semibold text-[#141A16]">
                        Наглядная схема
                      </label>
                      <select
                        value={activeStep.diagram ?? 'none'}
                        onChange={(e) =>
                          updateActiveStep((s) => ({
                            ...s,
                            diagram: e.target.value as TheoryDiagramKind,
                          }))
                        }
                        className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13px] focus:outline-none"
                      >
                        <option value="none">Без схемы</option>
                        <option value="coordinates">Координаты X, Y (2D)</option>
                        <option value="event_rule">Событие «Если → То»</option>
                        <option value="game_loop">Игровой цикл (Core Loop)</option>
                        <option value="level_curve">Правило 3 шагов уровня</option>
                        <option value="axes_3d">Три оси 3D (X, Y, Z)</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12.5px] font-semibold text-[#141A16]">
                      Пример кода или псевдокода (необязательно)
                    </label>
                    <textarea
                      rows={3}
                      value={activeStep.codeExample ?? ''}
                      onChange={(e) =>
                        updateActiveStep((s) => ({ ...s, codeExample: e.target.value }))
                      }
                      className="w-full p-3 rounded-[10px] bg-[#141E18] text-[#ECFEF2] font-mono-num text-[12.5px] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12.5px] font-semibold text-[#141A16]">
                      Совет СберКота 🐱
                    </label>
                    <input
                      type="text"
                      value={activeStep.mascotTip ?? ''}
                      onChange={(e) =>
                        updateActiveStep((s) => ({ ...s, mascotTip: e.target.value }))
                      }
                      className="w-full h-10 px-3 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Поля ТЕСТОВ */}
              {activeStep.type.startsWith('quiz') && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[12.5px] font-semibold text-[#141A16]">
                      Текст вопроса
                    </label>
                    <textarea
                      rows={2}
                      value={activeStep.question ?? ''}
                      onChange={(e) =>
                        updateActiveStep((s) => ({ ...s, question: e.target.value }))
                      }
                      className="w-full p-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13.5px] focus:outline-none"
                    />
                  </div>

                  {(activeStep.type === 'quiz_single' ||
                    activeStep.type === 'quiz_multi') && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[12.5px] font-semibold text-[#141A16]">
                          Варианты ответа (отметь правильный)
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveStep((s) => ({
                              ...s,
                              options: [
                                ...(s.options ?? []),
                                {
                                  id: `opt-${Date.now()}`,
                                  text: 'Новый вариант',
                                },
                              ],
                            }))
                          }
                          className="h-7 px-2.5 rounded-[7px] bg-[#E9F7EC] text-[#146B24] text-[11.5px] font-bold cursor-pointer"
                        >
                          + Вариант
                        </button>
                      </div>

                      {(activeStep.options ?? []).map((opt) => {
                        const isChecked =
                          activeStep.type === 'quiz_single'
                            ? activeStep.correctOptionId === opt.id
                            : (activeStep.correctOptionIds ?? []).includes(opt.id);
                        return (
                          <div key={opt.id} className="flex items-center gap-2">
                            <input
                              type={
                                activeStep.type === 'quiz_single' ? 'radio' : 'checkbox'
                              }
                              name={`correct-${activeStep.id}`}
                              checked={isChecked}
                              onChange={() => {
                                if (activeStep.type === 'quiz_single') {
                                  updateActiveStep((s) => ({
                                    ...s,
                                    correctOptionId: opt.id,
                                  }));
                                } else {
                                  updateActiveStep((s) => {
                                    const cur = s.correctOptionIds ?? [];
                                    const next = cur.includes(opt.id)
                                      ? cur.filter((x) => x !== opt.id)
                                      : [...cur, opt.id];
                                    return { ...s, correctOptionIds: next };
                                  });
                                }
                              }}
                              className="w-4 h-4 accent-[#21A038] cursor-pointer"
                            />
                            <input
                              type="text"
                              value={opt.text}
                              onChange={(e) =>
                                updateActiveStep((s) => ({
                                  ...s,
                                  options: (s.options ?? []).map((o) =>
                                    o.id === opt.id ? { ...o, text: e.target.value } : o
                                  ),
                                }))
                              }
                              className="flex-1 h-9 px-3 rounded-[9px] bg-white border border-[var(--border-subtle)] text-[13px] focus:border-[#21A038] focus:outline-none"
                            />
                            {(activeStep.options?.length ?? 0) > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveStep((s) => ({
                                    ...s,
                                    options: (s.options ?? []).filter(
                                      (o) => o.id !== opt.id
                                    ),
                                  }))
                                }
                                className="w-8 h-8 rounded-[8px] hover:bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeStep.type === 'quiz_text' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-[12.5px] font-semibold text-[#141A16]">
                          Правильные ответы (через запятую)
                        </label>
                        <input
                          type="text"
                          value={(activeStep.acceptedAnswers ?? []).join(', ')}
                          onChange={(e) =>
                            updateActiveStep((s) => ({
                              ...s,
                              acceptedAnswers: e.target.value
                                .split(',')
                                .map((x) => x.trim())
                                .filter(Boolean),
                            }))
                          }
                          className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13px] focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[12.5px] font-semibold text-[#141A16]">
                          Подсказка в поле ввода
                        </label>
                        <input
                          type="text"
                          value={activeStep.placeholder ?? ''}
                          onChange={(e) =>
                            updateActiveStep((s) => ({
                              ...s,
                              placeholder: e.target.value,
                            }))
                          }
                          className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13px] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {activeStep.type === 'quiz_order' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[12.5px] font-semibold text-[#141A16]">
                          Шаги в ПРАВИЛЬНОМ порядке (ученику они перемешаются)
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveStep((s) => ({
                              ...s,
                              orderItems: [
                                ...(s.orderItems ?? []),
                                {
                                  id: `ord-${Date.now()}`,
                                  text: 'Новый шаг',
                                },
                              ],
                            }))
                          }
                          className="h-7 px-2.5 rounded-[7px] bg-[#E9F7EC] text-[#146B24] text-[11.5px] font-bold cursor-pointer"
                        >
                          + Шаг
                        </button>
                      </div>
                      {(activeStep.orderItems ?? []).map((item, idx) => (
                        <div key={item.id} className="flex items-center gap-2">
                          <span className="w-6 text-center font-mono-num text-[12px] font-bold text-[#21A038]">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            value={item.text}
                            onChange={(e) =>
                              updateActiveStep((s) => ({
                                ...s,
                                orderItems: (s.orderItems ?? []).map((o) =>
                                  o.id === item.id ? { ...o, text: e.target.value } : o
                                ),
                              }))
                            }
                            className="flex-1 h-9 px-3 rounded-[9px] bg-white border border-[var(--border-subtle)] text-[13px] focus:outline-none"
                          />
                          {(activeStep.orderItems?.length ?? 0) > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveStep((s) => ({
                                  ...s,
                                  orderItems: (s.orderItems ?? []).filter(
                                    (o) => o.id !== item.id
                                  ),
                                }))
                              }
                              className="w-8 h-8 rounded-[8px] hover:bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[12.5px] font-semibold text-[#141A16]">
                        Подсказка для ученика
                      </label>
                      <input
                        type="text"
                        value={activeStep.hint ?? ''}
                        onChange={(e) =>
                          updateActiveStep((s) => ({ ...s, hint: e.target.value }))
                        }
                        className="w-full h-10 px-3 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[12.5px] font-semibold text-[#141A16]">
                        Объяснение после верного ответа
                      </label>
                      <input
                        type="text"
                        value={activeStep.explanation ?? ''}
                        onChange={(e) =>
                          updateActiveStep((s) => ({
                            ...s,
                            explanation: e.target.value,
                          }))
                        }
                        className="w-full h-10 px-3 rounded-[10px] bg-[#E9F7EC] border border-[#A5E0B1] text-[13px] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Поля ПРАКТИКИ */}
              {activeStep.type === 'practice' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[12.5px] font-semibold text-[#141A16]">
                      Практическое задание
                    </label>
                    <textarea
                      rows={3}
                      value={activeStep.taskDescription ?? ''}
                      onChange={(e) =>
                        updateActiveStep((s) => ({
                          ...s,
                          taskDescription: e.target.value,
                        }))
                      }
                      className="w-full p-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13.5px] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[12.5px] font-semibold text-[#141A16]">
                        Пункты чек-листа
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveStep((s) => ({
                            ...s,
                            checklist: [...(s.checklist ?? []), 'Новый пункт проверки'],
                          }))
                        }
                        className="h-7 px-2.5 rounded-[7px] bg-[#E9F7EC] text-[#146B24] text-[11.5px] font-bold cursor-pointer"
                      >
                        + Пункт
                      </button>
                    </div>
                    {(activeStep.checklist ?? []).map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item}
                          onChange={(e) =>
                            updateActiveStep((s) => ({
                              ...s,
                              checklist: (s.checklist ?? []).map((c, i) =>
                                i === idx ? e.target.value : c
                              ),
                            }))
                          }
                          className="flex-1 h-9 px-3 rounded-[9px] bg-white border border-[var(--border-subtle)] text-[13px] focus:outline-none"
                        />
                        {(activeStep.checklist?.length ?? 0) > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveStep((s) => ({
                                ...s,
                                checklist: (s.checklist ?? []).filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                            className="w-8 h-8 rounded-[8px] hover:bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[12.5px] font-semibold text-[#141A16]">
                        Кнопка быстрого перехода в конструктор игр
                      </label>
                      <select
                        value={activeStep.targetTemplate ?? ''}
                        onChange={(e) =>
                          updateActiveStep((s) => ({
                            ...s,
                            targetTemplate: (e.target.value || undefined) as
                              | GameTemplate
                              | undefined,
                          }))
                        }
                        className="w-full h-10 px-3 rounded-[10px] bg-[#F8FAF8] border border-[#CBE7D5] text-[13px] focus:outline-none"
                      >
                        {TEMPLATE_CHOICES.map((tc) => (
                          <option key={tc.value} value={tc.value}>
                            {tc.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[12.5px] font-semibold text-[#141A16]">
                        Совет по практике
                      </label>
                      <input
                        type="text"
                        value={activeStep.practiceTip ?? ''}
                        onChange={(e) =>
                          updateActiveStep((s) => ({
                            ...s,
                            practiceTip: e.target.value,
                          }))
                        }
                        className="w-full h-10 px-3 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[12px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#21A038]" />
                  <span>Изменения сохранятся после нажатия «Опубликовать курс»</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewStep(true)}
                  className="text-[#146B24] font-semibold hover:underline cursor-pointer"
                >
                  Проверить в предпросмотре →
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
