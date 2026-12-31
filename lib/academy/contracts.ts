/**
 * Shared Academy contracts for Admin, the future Driver App, and a future web portal.
 * Presentation components consume these DTOs. They do not own business rules.
 */

import type { CourseAudience, CourseLanguage, CourseStatus, CourseVersionStatus, LessonProgressStatus } from "./statuses";
import type { LessonTemplateId } from "./templates";
import type { InstructionBlock, PracticeDefinition } from "./domain";

export type MediaView = {
  id: string;
  alt: string;
  src: string | null;
  webpSrc: string | null;
  missing: boolean;
};

export type CourseListItem = {
  id: string;
  code: string;
  title: string;
  category: string;
  audience: CourseAudience;
  required: boolean;
  language: CourseLanguage;
  status: CourseStatus;
  versionNumber: number;
  versionStatus: CourseVersionStatus;
  estimatedDurationMinutes: number;
  lessonCount: number;
  updatedAt: string;
};

export type CourseBuilderView = {
  course: CourseListItem & {
    description: string;
    coverMediaId: string | null;
    cover: MediaView | null;
    draftVersionId: string | null;
    publishedVersionId: string | null;
  };
  modules: Array<{
    id: string;
    title: string;
    summary: string;
    sortOrder: number;
    lessons: LessonSummaryView[];
  }>;
  mediaLibrary: MediaView[];
  canEdit: boolean;
};

export type LessonSummaryView = {
  id: string;
  moduleId: string;
  title: string;
  template: LessonTemplateId;
  minutes: number;
  sortOrder: number;
  hasMedia: boolean;
  hasPractice: boolean;
};

export type LessonBuilderView = {
  lesson: LessonSummaryView & {
    icon: string;
    mediaId: string | null;
    media: MediaView | null;
    content: {
      statement: string | null;
      body: string | null;
      instructions: InstructionBlock[];
      comparison: {
        doItems: Array<{ id: string; title: string; body: string }>;
        dontItems: Array<{ id: string; title: string; body: string }>;
      } | null;
      practice: PracticeDefinition | null;
    };
    courseId: string;
    courseTitle: string;
    versionStatus: CourseVersionStatus;
  };
  templates: Array<{ id: LessonTemplateId; number: string; title: string; implemented: boolean }>;
  mediaLibrary: MediaView[];
  canEdit: boolean;
};

export type PlayerPracticeView = {
  id: string;
  label: string;
  heading: string;
  quote: string | null;
  prompt: string;
  answers: Array<{ id: string; label: string }>;
};

export type PlayerLessonView = {
  id: string;
  courseId: string;
  courseTitle: string;
  moduleTitle: string;
  number: number;
  totalLessons: number;
  title: string;
  template: LessonTemplateId;
  minutes: number;
  icon: string;
  statement: string | null;
  body: string | null;
  instructions: InstructionBlock[];
  comparison: {
    doItems: Array<{ id: string; title: string; body: string }>;
    dontItems: Array<{ id: string; title: string; body: string }>;
  } | null;
  media: MediaView | null;
  practice: PlayerPracticeView | null;
  progress: CourseProgressView;
};

export type PlayerCourseView = {
  courseId: string;
  title: string;
  description: string;
  cover: MediaView | null;
  progress: CourseProgressView;
  modules: Array<{
    id: string;
    title: string;
    lessons: Array<{
      id: string;
      title: string;
      minutes: number;
      icon: string;
      status: LessonProgressStatus;
    }>;
  }>;
};

export type CourseProgressView = {
  completed: number;
  total: number;
  percent: number;
  label: string;
};

export type PracticeFeedbackView = {
  correct: boolean;
  title: string;
  body: string;
  approvedReply: string | null;
};

export type OverviewView = {
  localOnly: true;
  courseCount: number;
  draftCount: number;
  lessonCount: number;
  templateImplementedCount: number;
  templateTotalCount: number;
  courses: CourseListItem[];
  deferred: Array<{ id: string; title: string; reason: string }>;
};

export type CourseWriteInput = {
  title?: unknown;
  description?: unknown;
  coverMediaId?: unknown;
  category?: unknown;
  audience?: unknown;
  estimatedDurationMinutes?: unknown;
  required?: unknown;
  language?: unknown;
};

export type LessonWriteInput = {
  title?: unknown;
  template?: unknown;
  minutes?: unknown;
  icon?: unknown;
  mediaId?: unknown;
  statement?: unknown;
  body?: unknown;
  instructions?: unknown;
  comparison?: unknown;
  practice?: unknown;
};

export type ModuleWriteInput = {
  title?: unknown;
  summary?: unknown;
};

export type ReorderInput = {
  orderedIds?: unknown;
};
