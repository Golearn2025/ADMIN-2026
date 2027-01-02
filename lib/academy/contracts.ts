/**
 * Shared Academy contracts for Admin, the future Driver App, and a future web portal.
 * Presentation components consume these DTOs. They do not own business rules.
 */

import type { CourseAudience, CourseLanguage, CourseStatus, CourseVersionStatus, LessonProgressStatus } from "./statuses";
import type { LessonTemplateId } from "./templates";
import type { LessonMeta } from "./programme/types";
import type {
  ChecklistItem,
  ConversationTurn,
  InstructionBlock,
  PolicyRule,
  PracticeDefinition,
  TimelineStep,
} from "./domain";

export type MediaView = {
  id: string;
  alt: string;
  src: string | null;
  webpSrc: string | null;
  missing: boolean;
  objectPosition?: string;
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
  moduleCount: number;
  updatedAt: string;
  cover: MediaView | null;
};

export type CourseBuilderView = {
  course: CourseListItem & {
    description: string;
    coverMediaId: string | null;
    cover: MediaView | null;
    draftVersionId: string | null;
    publishedVersionId: string | null;
    revision?: string;
  };
  modules: Array<{
    id: string;
    title: string;
    summary: string;
    sortOrder: number;
    revision?: string;
    lessons: LessonSummaryView[];
  }>;
  versions: Array<{
    id: string;
    versionNumber: number;
    status: CourseVersionStatus;
    title: string;
    contentHash: string | null;
    publishedAt: string | null;
    lessonCount: number;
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
  contentId?: string;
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
      conversation: { setting: string; turns: ConversationTurn[] } | null;
      checklist: { items: ChecklistItem[] } | null;
      timeline: { steps: TimelineStep[] } | null;
      policy: { rules: PolicyRule[]; closing: string | null } | null;
      questions?: PracticeDefinition[];
      objective?: string;
      meta?: LessonMeta;
    };
    courseId: string;
    courseTitle: string;
    versionStatus: CourseVersionStatus;
    revision?: string;
    /** Questions are shared with the question bank of this course version. */
    bankLinked?: boolean;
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
  conversation: { setting: string; turns: ConversationTurn[] } | null;
  checklist: { items: ChecklistItem[] } | null;
  timeline: { steps: TimelineStep[] } | null;
  policy: { rules: PolicyRule[]; closing: string | null } | null;
  media: MediaView | null;
  practice: PlayerPracticeView | null;
  questions?: PlayerPracticeView[];
  objective?: string;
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
  enrolmentCount: number;
  learnerCount: number;
  templateImplementedCount: number;
  templateTotalCount: number;
  courses: CourseListItem[];
  deferred: Array<{ id: string; title: string; reason: string }>;
  recentActivity: Array<{ id: string; label: string; createdAt: string }>;
  learning?: { enrolled: number; started: number; progressing: number; material: number; exam: number };
  publication?: Array<{ courseId: string; title: string; versionNumber: number; blockers: Array<{ label: string; href: string }> }>;
};

export type CourseWriteInput = {
  expectedRevision?: unknown;
  title?: unknown;
  description?: unknown;
  coverMediaId?: unknown;
  coverObjectPosition?: unknown;
  category?: unknown;
  audience?: unknown;
  estimatedDurationMinutes?: unknown;
  required?: unknown;
  language?: unknown;
  code?: unknown;
  moduleTitle?: unknown;
};

export type LessonWriteInput = {
  expectedRevision?: unknown;
  title?: unknown;
  template?: unknown;
  minutes?: unknown;
  icon?: unknown;
  mediaId?: unknown;
  mediaObjectPosition?: unknown;
  statement?: unknown;
  body?: unknown;
  instructions?: unknown;
  comparison?: unknown;
  practice?: unknown;
  conversation?: unknown;
  checklist?: unknown;
  timeline?: unknown;
  policy?: unknown;
  questions?: unknown;
  objective?: unknown;
  /** Only the suggested replacement text is editable here. */
  photoSuggestion?: unknown;
  /** Client-side draft validation only. The server ignores it. */
  meta?: unknown;
};

export type ModuleWriteInput = {
  expectedRevision?: unknown;
  title?: unknown;
  summary?: unknown;
};

export type ReorderInput = {
  orderedIds?: unknown;
};
