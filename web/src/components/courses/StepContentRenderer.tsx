import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Gamepad2,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { CourseStep, StepSubmissionRecord } from '../../types/course';
import { TheoryDiagram } from './TheoryDiagram';
import { soundFx } from '../../utils/soundFx';

interface StepContentRendererProps {
  step: CourseStep;
  isCompleted: boolean;
  submission?: StepSubmissionRecord;
  previewMode?: boolean;
  onCompleteStep: (submission?: StepSubmissionRecord) => void;
  onNextStep?: () => void;
  hasNextStep?: boolean;
  onOpenTemplate?: (template: string) => void;
  onPlaySampleGame?: (gameId: string) => void;
}

function deterministicShuffle<T extends { id: string }>(items: T[], seedStr: string): T[] {
  if (items.length <= 1) return items;
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  // Ensure shuffled list isn't identical to canonical order when >= 2 items
  if (arr.every((it, idx) => it.id === items[idx].id)) {
    const first = arr.shift()!;
    arr.push(first);
  }
  return arr;
}

export const STEP_TYPE_META: Record<
  CourseStep['type'],
  { label: string; shortLabel: string; badgeBg: string; badgeText: string }
> = {
  theory: {
    label: 'Теория',
    shortLabel: 'Теория',
    badgeBg: '#E9F7EC',
    badgeText: '#146B24',
  },
  quiz_single: {
    label: 'Тест · 1 ответ',
    shortLabel: 'Тест',
    badgeBg: '#EEF4FF',
    badgeText: '#1D4ED8',
  },
  quiz_multi: {
    label: 'Тест · несколько ответов',
    shortLabel: 'Выбор',
    badgeBg: '#F3E8FF',
    badgeText: '#6B21A8',
  },
  quiz_text: {
    label: 'Задача · ввод ответа',
    shortLabel: 'Ввод',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
  },
  quiz_order: {
    label: 'Алгоритм · порядок',
    shortLabel: 'Порядок',
    badgeBg: '#E0F2FE',
    badgeText: '#0369A1',
  },
  practice: {
    label: 'Практика в игре',
    shortLabel: 'Практика',
    badgeBg: '#DCFCE7',
    badgeText: '#166534',
  },
};

export const StepContentRenderer: React.FC<StepContentRendererProps> = ({
  step,
  isCompleted,
  submission,
  previewMode = false,
  onCompleteStep,
  onNextStep,
  hasNextStep = false,
  onOpenTemplate,
  onPlaySampleGame,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(submission?.selectedIds ?? []);
  const [textAnswer, setTextAnswer] = useState<string>(submission?.textAnswer ?? '');
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<'idle' | 'correct' | 'wrong'>(
    submission?.status ?? (isCompleted && step.type !== 'theory' ? 'correct' : 'idle')
  );
  const [attempts, setAttempts] = useState<number>(submission?.attempts ?? 0);

  const initialOrder = useMemo(() => {
    const items = step.orderItems ?? [];
    if (submission?.orderIds && submission.orderIds.length === items.length) {
      const map = new Map(items.map((it) => [it.id, it]));
      const restored = submission.orderIds
        .map((id) => map.get(id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
      if (restored.length === items.length) return restored;
    }
    return deterministicShuffle(items, step.id);
  }, [step.id, step.orderItems, submission?.orderIds]);

  const [orderList, setOrderList] = useState(initialOrder);
  const [checkedItems, setCheckedItems] = useState<boolean[]>(() => {
    const len = step.checklist?.length ?? 0;
    if (submission?.checkedItems && submission.checkedItems.length === len) {
      return submission.checkedItems;
    }
    return Array(len).fill(isCompleted);
  });

  // Reset local interactive state when switching to a different step
  useEffect(() => {
    setSelectedIds(submission?.selectedIds ?? []);
    setTextAnswer(submission?.textAnswer ?? '');
    setShowHint(false);
    setFeedback(
      submission?.status ?? (isCompleted && step.type !== 'theory' ? 'correct' : 'idle')
    );
    setAttempts(submission?.attempts ?? 0);
    setOrderList(initialOrder);
    const len = step.checklist?.length ?? 0;
    if (submission?.checkedItems && submission.checkedItems.length === len) {
      setCheckedItems(submission.checkedItems);
    } else {
      setCheckedItems(Array(len).fill(isCompleted));
    }
  }, [step.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const meta = STEP_TYPE_META[step.type];

  const handleCheckQuiz = () => {
    let ok = false;
    if (step.type === 'quiz_single') {
      ok = selectedIds.length === 1 && selectedIds[0] === step.correctOptionId;
    } else if (step.type === 'quiz_multi') {
      const expected = [...(step.correctOptionIds ?? [])].sort();
      const actual = [...selectedIds].sort();
      ok =
        expected.length > 0 &&
        expected.length === actual.length &&
        expected.every((v, idx) => v === actual[idx]);
    } else if (step.type === 'quiz_text') {
      const norm = textAnswer.trim().toLowerCase();
      ok = (step.acceptedAnswers ?? []).some((a) => a.trim().toLowerCase() === norm);
    } else if (step.type === 'quiz_order') {
      const canonical = step.orderItems ?? [];
      ok =
        canonical.length > 0 &&
        orderList.length === canonical.length &&
        orderList.every((item, idx) => item.id === canonical[idx].id);
    }

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    setFeedback(ok ? 'correct' : 'wrong');

    if (ok) {
      soundFx.win();
      onCompleteStep({
        status: 'correct',
        selectedIds,
        textAnswer,
        orderIds: orderList.map((o) => o.id),
        attempts: nextAttempts,
      });
    } else {
      soundFx.click();
    }
  };

  const handleRetry = () => {
    setFeedback('idle');
    if (step.type === 'quiz_order') {
      setOrderList(deterministicShuffle(step.orderItems ?? [], `${step.id}-${attempts}`));
    }
  };

  const moveOrderItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= orderList.length) return;
    const copy = [...orderList];
    const tmp = copy[idx];
    copy[idx] = copy[nextIdx];
    copy[nextIdx] = tmp;
    setOrderList(copy);
    if (feedback === 'wrong') setFeedback('idle');
  };

  const allChecklistDone =
    (step.checklist?.length ?? 0) === 0 || checkedItems.every(Boolean);

  return (
    <div className="space-y-5">
      {/* Шапка шага */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold"
              style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
            >
              {step.type === 'theory' && <BookOpen className="w-3.5 h-3.5" />}
              {step.type === 'practice' && <Wrench className="w-3.5 h-3.5" />}
              {step.type.startsWith('quiz') && <HelpCircle className="w-3.5 h-3.5" />}
              <span>{meta.label}</span>
            </span>

            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F5F5F5] text-[#262626] font-mono-num text-[11.5px] font-semibold">
              +{step.xp} XP
            </span>

            {(step.coinsReward ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF9C3] border border-[#FDE047] text-[#854D0E] font-mono-num text-[11.5px] font-semibold">
                <img src="/assets/icons/ui-coin.svg" alt="" className="w-3.5 h-3.5" />
                +{step.coinsReward} монет
              </span>
            )}

            {isCompleted && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#21A038] text-white text-[11.5px] font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Пройдено</span>
              </span>
            )}
          </div>

          <h2 className="text-[20px] sm:text-[22px] font-bold text-[#141A16] leading-snug">
            {step.title}
          </h2>
        </div>
      </div>

      {/* КОНТЕНТ: ТЕОРИЯ */}
      {step.type === 'theory' && (
        <div className="space-y-4">
          <div className="space-y-3 text-[15px] leading-relaxed text-[#262626]">
            {(step.theoryParagraphs ?? []).map((p, idx) => (
              <p key={idx} className="whitespace-pre-line">
                {p}
              </p>
            ))}
          </div>

          {step.diagram && step.diagram !== 'none' && (
            <TheoryDiagram kind={step.diagram} />
          )}

          {step.keyRule && (
            <div className="rounded-[14px] bg-[#E9F7EC] border border-[#A5E0B1] p-4 flex items-start gap-3">
              <div className="w-8 h-8 rounded-[10px] bg-[#21A038] text-white flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11.5px] font-bold uppercase tracking-wider text-[#146B24]">
                  Запомни правило
                </div>
                <div className="text-[14px] font-semibold text-[#141A16] mt-0.5">
                  {step.keyRule}
                </div>
              </div>
            </div>
          )}

          {step.codeExample && step.codeExample.trim() && (
            <div className="rounded-[14px] bg-[#141E18] border border-[#243B2C] p-4 overflow-x-auto">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6EE7B7] mb-1.5">
                Пример логики / кода
              </div>
              <pre className="font-mono-num text-[13px] leading-relaxed text-[#ECFEF2] m-0 whitespace-pre-wrap">
                {step.codeExample}
              </pre>
            </div>
          )}

          {step.mascotTip && step.mascotTip.trim() && (
            <div className="rounded-[14px] bg-[#FFFBEB] border border-[#FDE68A] p-3.5 flex items-start gap-3">
              <span className="text-[22px] leading-none shrink-0" aria-hidden="true">
                🐱
              </span>
              <div className="text-[13.5px] text-[#78350F]">
                <span className="font-bold">Подсказка СберКота: </span>
                {step.mascotTip.replace(/^Совет СберКота:\s*/i, '')}
              </div>
            </div>
          )}

          {!previewMode && (
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onCompleteStep({ status: 'correct', attempts: 1 });
                  if (hasNextStep && onNextStep) {
                    onNextStep();
                  }
                }}
                className="btn-primary h-10 px-5 text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isCompleted
                    ? hasNextStep
                      ? 'Изучено · Следующий шаг →'
                      : 'Шаг пройден ✓'
                    : hasNextStep
                      ? 'Понятно, дальше →'
                      : 'Отметить как изученное ✓'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* КОНТЕНТ: ТЕСТЫ */}
      {step.type.startsWith('quiz') && (
        <div className="space-y-4">
          <div className="text-[15.5px] font-semibold text-[#141A16] leading-relaxed">
            {step.question}
          </div>

          {step.type === 'quiz_single' && (
            <div className="space-y-2">
              {(step.options ?? []).map((opt) => {
                const chosen = selectedIds.includes(opt.id);
                const isCorrectOpt = feedback === 'correct' && opt.id === step.correctOptionId;
                const isWrongChosen = feedback === 'wrong' && chosen && opt.id !== step.correctOptionId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={feedback === 'correct'}
                    onClick={() => {
                      setSelectedIds([opt.id]);
                      if (feedback === 'wrong') setFeedback('idle');
                    }}
                    className={`w-full text-left p-3.5 rounded-[14px] border-2 transition-all flex items-center gap-3 cursor-pointer ${
                      isCorrectOpt
                        ? 'bg-[#E9F7EC] border-[#21A038] text-[#141A16]'
                        : isWrongChosen
                          ? 'bg-[#FEF2F2] border-[#EF4444] text-[#991B1B]'
                          : chosen
                            ? 'bg-[#F0FDF4] border-[#21A038] text-[#141A16]'
                            : 'bg-white border-[var(--border-subtle)] hover:border-[#9AC9AB] text-[#262626]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        chosen || isCorrectOpt
                          ? 'border-[#21A038] bg-[#21A038]'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {(chosen || isCorrectOpt) && (
                        <span className="w-2 h-2 rounded-full bg-white" />
                      )}
                    </span>
                    <span className="text-[14px] font-medium flex-1">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {step.type === 'quiz_multi' && (
            <div className="space-y-2">
              <div className="text-[12px] text-[var(--text-muted)]">
                Можно выбрать несколько вариантов ответа
              </div>
              {(step.options ?? []).map((opt) => {
                const chosen = selectedIds.includes(opt.id);
                const isCorrectOpt =
                  feedback === 'correct' && (step.correctOptionIds ?? []).includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={feedback === 'correct'}
                    onClick={() => {
                      setSelectedIds((prev) =>
                        prev.includes(opt.id)
                          ? prev.filter((x) => x !== opt.id)
                          : [...prev, opt.id]
                      );
                      if (feedback === 'wrong') setFeedback('idle');
                    }}
                    className={`w-full text-left p-3.5 rounded-[14px] border-2 transition-all flex items-center gap-3 cursor-pointer ${
                      isCorrectOpt
                        ? 'bg-[#E9F7EC] border-[#21A038] text-[#141A16]'
                        : chosen
                          ? 'bg-[#F0FDF4] border-[#21A038] text-[#141A16]'
                          : 'bg-white border-[var(--border-subtle)] hover:border-[#9AC9AB] text-[#262626]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-[6px] border-2 flex items-center justify-center shrink-0 text-[12px] font-bold ${
                        chosen || isCorrectOpt
                          ? 'border-[#21A038] bg-[#21A038] text-white'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {(chosen || isCorrectOpt) && '✓'}
                    </span>
                    <span className="text-[14px] font-medium flex-1">{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}

          {step.type === 'quiz_text' && (
            <div className="space-y-2">
              <input
                type="text"
                value={textAnswer}
                disabled={feedback === 'correct'}
                onChange={(e) => {
                  setTextAnswer(e.target.value);
                  if (feedback === 'wrong') setFeedback('idle');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && textAnswer.trim() && feedback !== 'correct') {
                    handleCheckQuiz();
                  }
                }}
                placeholder={step.placeholder ?? 'Введи свой ответ...'}
                className="w-full max-w-md h-11 px-4 rounded-[12px] bg-[#F8FAF8] border-2 border-[#CBE7D5] focus:border-[#21A038] focus:bg-white text-[14.5px] font-medium text-[#141A16] focus:outline-none"
              />
            </div>
          )}

          {step.type === 'quiz_order' && (
            <div className="space-y-2">
              <div className="text-[12px] text-[var(--text-muted)]">
                Используй стрелки вверх и вниз, чтобы выстроить верную последовательность
              </div>
              <div className="space-y-2">
                {orderList.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-[14px] border-2 flex items-center justify-between gap-3 ${
                      feedback === 'correct'
                        ? 'bg-[#E9F7EC] border-[#21A038]'
                        : 'bg-white border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-[8px] bg-[#F1F5F9] text-[#334155] font-mono-num text-[12px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-[14px] font-medium text-[#141A16]">
                        {item.text}
                      </span>
                    </div>
                    {feedback !== 'correct' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveOrderItem(idx, -1)}
                          disabled={idx === 0}
                          title="Поднять выше"
                          className="w-8 h-8 rounded-[8px] border border-[var(--border-subtle)] hover:bg-[#E9F7EC] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveOrderItem(idx, 1)}
                          disabled={idx === orderList.length - 1}
                          title="Опустить ниже"
                          className="w-8 h-8 rounded-[8px] border border-[var(--border-subtle)] hover:bg-[#E9F7EC] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Подсказка */}
          {step.hint && (
            <div>
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0E7490] hover:underline cursor-pointer"
              >
                <Lightbulb className="w-4 h-4" />
                <span>{showHint ? 'Скрыть подсказку' : 'Показать подсказку'}</span>
              </button>
              {showHint && (
                <div className="mt-2 p-3 rounded-[12px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#78350F]">
                  {step.hint}
                </div>
              )}
            </div>
          )}

          {/* Кнопки проверки в стиле Stepik */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {feedback !== 'correct' ? (
              <button
                type="button"
                disabled={
                  (step.type === 'quiz_single' && selectedIds.length === 0) ||
                  (step.type === 'quiz_multi' && selectedIds.length === 0) ||
                  (step.type === 'quiz_text' && !textAnswer.trim())
                }
                onClick={handleCheckQuiz}
                className="btn-primary h-10 px-5 text-[13.5px] font-semibold cursor-pointer"
              >
                Отправить ответ
              </button>
            ) : (
              <>
                {hasNextStep && onNextStep && !previewMode && (
                  <button
                    type="button"
                    onClick={onNextStep}
                    className="btn-primary h-10 px-5 text-[13.5px] font-semibold cursor-pointer"
                  >
                    Следующий шаг →
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRetry}
                  className="btn-secondary h-10 px-4 text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Решить заново</span>
                </button>
              </>
            )}
          </div>

          {/* Вердикт */}
          {feedback === 'correct' && (
            <div className="rounded-[14px] bg-[#E9F7EC] border border-[#21A038]/50 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#21A038] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-[14px] font-bold text-[#146B24]">
                  Верно! Отличная работа (+{step.xp} XP
                  {(step.coinsReward ?? 0) > 0 ? `, +${step.coinsReward} монет` : ''})
                </div>
                {step.explanation && (
                  <div className="text-[13.5px] text-[#141A16]">{step.explanation}</div>
                )}
              </div>
            </div>
          )}

          {feedback === 'wrong' && (
            <div className="rounded-[14px] bg-[#FEF2F2] border border-[#FCA5A5] p-4 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-[14px] font-bold text-[#991B1B]">
                  Пока не совсем так — попробуй ещё раз!
                </div>
                <div className="text-[13px] text-[#7F1D1D]">
                  В «Сбер Курсах» количество попыток не ограничено. Посмотри подсказку и выбери другой вариант.
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* КОНТЕНТ: ПРАКТИКА */}
      {step.type === 'practice' && (
        <div className="space-y-4">
          <div className="rounded-[14px] bg-[#F7FBF8] border border-[#CBE7D5] p-4 text-[14.5px] text-[#141A16] leading-relaxed">
            {step.taskDescription}
          </div>

          {(step.targetTemplate || step.sampleGameId) && !previewMode && (
            <div className="flex flex-wrap items-center gap-2.5">
              {step.targetTemplate && onOpenTemplate && (
                <button
                  type="button"
                  onClick={() => onOpenTemplate(step.targetTemplate!)}
                  className="h-9 px-4 rounded-[12px] bg-[#E9F7EC] hover:bg-[#D2F2DD] border border-[#A5E0B1] text-[#146B24] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Wrench className="w-4 h-4" />
                  <span>Открыть конструктор игр</span>
                </button>
              )}
              {step.sampleGameId && onPlaySampleGame && (
                <button
                  type="button"
                  onClick={() => onPlaySampleGame(step.sampleGameId!)}
                  className="h-9 px-4 rounded-[12px] bg-white hover:bg-[#F5F5F5] border border-[var(--border-strong)] text-[#141A16] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Gamepad2 className="w-4 h-4 text-[#21A038]" />
                  <span>Открыть игру-пример</span>
                </button>
              )}
            </div>
          )}

          {(step.checklist?.length ?? 0) > 0 && (
            <div className="space-y-2">
              <div className="text-[12.5px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Чек-лист выполнения
              </div>
              {(step.checklist ?? []).map((item, idx) => {
                const checked = Boolean(checkedItems[idx]);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setCheckedItems((prev) => {
                        const next = [...prev];
                        next[idx] = !next[idx];
                        return next;
                      });
                    }}
                    className={`w-full text-left p-3 rounded-[12px] border-2 flex items-center gap-3 transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[#E9F7EC] border-[#21A038] text-[#141A16]'
                        : 'bg-white border-[var(--border-subtle)] hover:border-[#9AC9AB] text-[#262626]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-[6px] border-2 flex items-center justify-center shrink-0 text-[12px] font-bold ${
                        checked
                          ? 'border-[#21A038] bg-[#21A038] text-white'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {checked && '✓'}
                    </span>
                    <span className="text-[13.5px] font-medium">{item}</span>
                  </button>
                );
              })}
            </div>
          )}

          {step.practiceTip && (
            <div className="rounded-[12px] bg-[#FFFBEB] border border-[#FDE68A] p-3 text-[13px] text-[#78350F]">
              <span className="font-bold">Совет: </span>
              {step.practiceTip}
            </div>
          )}

          {!previewMode && (
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!allChecklistDone}
                onClick={() => {
                  soundFx.win();
                  onCompleteStep({
                    status: 'correct',
                    checkedItems,
                    attempts: 1,
                  });
                  if (hasNextStep && onNextStep) {
                    onNextStep();
                  }
                }}
                className="btn-primary h-10 px-5 text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isCompleted
                    ? hasNextStep
                      ? 'Засчитано · Следующий шаг →'
                      : 'Практика засчитана ✓'
                    : 'Засчитать практику (+XP и монеты)'}
                </span>
              </button>
              {!allChecklistDone && (
                <span className="text-[12px] text-[var(--text-muted)]">
                  Отметь все пункты чек-листа, чтобы завершить задание
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
