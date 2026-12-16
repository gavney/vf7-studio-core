import type { GameTemplate } from './game';

export type CourseDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type CourseAgeGroup = '6-9' | '10-13' | '8-14';
export type CourseCategory = 'construct' | 'gamedesign' | 'coding' | '3d' | 'art';

export type CourseStepType =
  | 'theory'
  | 'quiz_single'
  | 'quiz_multi'
  | 'quiz_text'
  | 'quiz_order'
  | 'practice';

export type TheoryDiagramKind =
  | 'none'
  | 'coordinates'
  | 'game_loop'
  | 'event_rule'
  | 'axes_3d'
  | 'level_curve';

export interface CourseQuizOption {
  id: string;
  text: string;
}

export interface CourseOrderItem {
  id: string;
  text: string;
}

export interface CourseStep {
  id: string;
  title: string;
  type: CourseStepType;
  xp: number;
  coinsReward?: number;

  // Theory fields
  theoryParagraphs?: string[];
  keyRule?: string;
  codeExample?: string;
  mascotTip?: string;
  diagram?: TheoryDiagramKind;

  // Quiz common fields
  question?: string;
  hint?: string;
  explanation?: string;

  // quiz_single / quiz_multi
  options?: CourseQuizOption[];
  correctOptionId?: string;
  correctOptionIds?: string[];

  // quiz_text
  placeholder?: string;
  acceptedAnswers?: string[];

  // quiz_order (stored in the canonical correct order)
  orderItems?: CourseOrderItem[];

  // practice
  taskDescription?: string;
  checklist?: string[];
  targetTemplate?: GameTemplate;
  sampleGameId?: string;
  practiceTip?: string;
}

export interface CourseLesson {
  id: string;
  title: string;
  durationMin: number;
  steps: CourseStep[];
}

export interface CourseModule {
  id: string;
  title: string;
  description?: string;
  lessons: CourseLesson[];
}

export interface Course {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  authorNick: string;
  ageGroup: CourseAgeGroup;
  difficulty: CourseDifficulty;
  category: CourseCategory;
  coverGradient: string;
  coverEmoji: string;
  tags: string[];
  rewardCoins: number;
  status: 'published' | 'draft';
  isOfficial?: boolean;
  updatedAt: string;
  modules: CourseModule[];
}

export interface StepSubmissionRecord {
  status: 'correct' | 'wrong';
  selectedIds?: string[];
  textAnswer?: string;
  orderIds?: string[];
  checkedItems?: boolean[];
  attempts: number;
}

export interface CourseProgress {
  completedStepIds: string[];
  submissions: Record<string, StepSubmissionRecord>;
  earnedXp: number;
  completionRewardClaimed?: boolean;
  lastLessonId?: string;
  lastStepId?: string;
  enrolledAt: string;
  completedAt?: string;
}
