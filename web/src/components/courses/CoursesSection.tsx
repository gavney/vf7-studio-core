import React from 'react';
import { Route, Routes, useNavigate, useParams } from 'react-router-dom';
import type {
  Course,
  CourseProgress,
  CourseStep,
  StepSubmissionRecord,
} from '../../types/course';
import type { CatalogGame, UserRole } from '../../types/game';
import { createBlankCourse } from '../../data/mockCourses';
import { canDeleteGame } from '../../utils/roles';
import { CoursesView } from './CoursesView';
import { CoursePlayerView } from './CoursePlayerView';
import { CourseConstructorView } from './CourseConstructorView';

interface CoursesSectionProps {
  courses: Course[];
  progressMap: Record<string, CourseProgress>;
  currentNick: string;
  currentRole: UserRole;
  extraBannedWords: string[];
  games: CatalogGame[];
  onSaveCourse: (course: Course) => void;
  onDeleteCourse: (courseId: string) => void;
  onCompleteStep: (
    course: Course,
    step: CourseStep,
    lessonId: string,
    submission?: StepSubmissionRecord
  ) => { coinsEarned: number; courseJustCompleted: boolean };
  onPlaySampleGame: (game: CatalogGame) => void;
}

const CoursePlayerRoute: React.FC<{
  courses: Course[];
  progressMap: Record<string, CourseProgress>;
  currentNick: string;
  currentRole: UserRole;
  games: CatalogGame[];
  onCompleteStep: CoursesSectionProps['onCompleteStep'];
  onRemixCourse: (course: Course) => void;
  onPlaySampleGame: (game: CatalogGame) => void;
}> = ({
  courses,
  progressMap,
  currentNick,
  currentRole,
  games,
  onCompleteStep,
  onRemixCourse,
  onPlaySampleGame,
}) => {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const course = courses.find((c) => c.id === courseId);

  if (!course) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <div className="surface-panel p-8 text-center space-y-3">
          <div className="text-[18px] font-bold">Курс не найден</div>
          <button
            type="button"
            onClick={() => navigate('/courses')}
            className="btn-primary h-9 px-4 text-[13px] font-semibold cursor-pointer"
          >
            Вернуться к Сбер Курсам
          </button>
        </div>
      </div>
    );
  }

  const canEdit = canDeleteGame(currentRole, course.authorNick, currentNick);

  return (
    <CoursePlayerView
      course={course}
      progress={progressMap[course.id]}
      currentNick={currentNick}
      canEdit={canEdit}
      onBackToCatalog={() => navigate('/courses')}
      onEditCourse={(c) => navigate(`/courses/${encodeURIComponent(c.id)}/edit`)}
      onRemixCourse={onRemixCourse}
      onCompleteStep={onCompleteStep}
      onOpenTemplate={() => navigate('/profile?tab=studio')}
      onPlaySampleGame={(gameId) => {
        const g = games.find((item) => item.id === gameId) ?? games[0];
        if (g) onPlaySampleGame(g);
      }}
    />
  );
};

const CourseEditRoute: React.FC<{
  courses: Course[];
  currentNick: string;
  extraBannedWords: string[];
  onSaveCourse: (course: Course) => void;
}> = ({ courses, currentNick, extraBannedWords, onSaveCourse }) => {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const existing = courses.find((c) => c.id === courseId);
  const initialCourse = existing ?? createBlankCourse(currentNick);

  return (
    <CourseConstructorView
      initialCourse={initialCourse}
      extraBannedWords={extraBannedWords}
      onCancel={() =>
        navigate(existing ? `/courses/${encodeURIComponent(existing.id)}` : '/courses')
      }
      onSaveCourse={(saved) => {
        onSaveCourse(saved);
        navigate(`/courses/${encodeURIComponent(saved.id)}`);
      }}
    />
  );
};

export const CoursesSection: React.FC<CoursesSectionProps> = ({
  courses,
  progressMap,
  currentNick,
  currentRole,
  extraBannedWords,
  games,
  onSaveCourse,
  onDeleteCourse,
  onCompleteStep,
  onPlaySampleGame,
}) => {
  const navigate = useNavigate();

  const handleRemixCourse = (source: Course) => {
    const cloned: Course = {
      ...structuredClone(source),
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${source.title} (Ремикс)`,
      authorNick: currentNick,
      isOfficial: false,
      status: 'draft',
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    onSaveCourse(cloned);
    navigate(`/courses/${encodeURIComponent(cloned.id)}/edit`);
  };

  return (
    <Routes>
      <Route
        index
        element={
          <CoursesView
            courses={courses}
            progressMap={progressMap}
            currentNick={currentNick}
            currentRole={currentRole}
            onOpenCourse={(id) => navigate(`/courses/${encodeURIComponent(id)}`)}
            onCreateCourse={() => navigate('/courses/new')}
            onEditCourse={(c) => navigate(`/courses/${encodeURIComponent(c.id)}/edit`)}
            onRemixCourse={handleRemixCourse}
            onDeleteCourse={onDeleteCourse}
          />
        }
      />
      <Route
        path="new"
        element={
          <CourseConstructorView
            initialCourse={createBlankCourse(currentNick)}
            extraBannedWords={extraBannedWords}
            onCancel={() => navigate('/courses')}
            onSaveCourse={(saved) => {
              onSaveCourse(saved);
              navigate(`/courses/${encodeURIComponent(saved.id)}`);
            }}
          />
        }
      />
      <Route
        path=":courseId/edit"
        element={
          <CourseEditRoute
            courses={courses}
            currentNick={currentNick}
            extraBannedWords={extraBannedWords}
            onSaveCourse={onSaveCourse}
          />
        }
      />
      <Route
        path=":courseId"
        element={
          <CoursePlayerRoute
            courses={courses}
            progressMap={progressMap}
            currentNick={currentNick}
            currentRole={currentRole}
            games={games}
            onCompleteStep={onCompleteStep}
            onRemixCourse={handleRemixCourse}
            onPlaySampleGame={onPlaySampleGame}
          />
        }
      />
    </Routes>
  );
};
