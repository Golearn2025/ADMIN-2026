import type { LessonContent, PracticeDefinition } from "../domain";
import type { LessonTemplateId } from "../templates";

export type ReviewKind = "policy" | "legal" | "operational";

export type ReviewItem = {
  id: string;
  kind: ReviewKind;
  note: string;
  status: "open" | "confirmed";
  resolution?: string;
};

/** Temporary preview photograph from the bundled Academy assets. Never a Media Library asset. */
export type TemporaryPhoto = { asset: string; objectPosition: string };

export type LessonMeta = {
  contentId?: string;
  packageId?: string;
  packageVersion?: string;
  /** Fingerprint of the lesson as imported, used to detect later manual edits. */
  importHash?: string;
  temporaryPhoto?: TemporaryPhoto;
  photoSuggestion?: string;
  review?: ReviewItem[];
};

export type QuestionDifficulty = "easy" | "medium" | "hard";

export type BankQuestion = {
  id: string;
  moduleKey: string;
  moduleTitle: string;
  lessonContentId: string;
  lessonTitle: string;
  text: string;
  options: Array<{ id: string; label: string; feedback?: string }>;
  correctOptionId: string;
  explanation: string;
  difficulty: QuestionDifficulty;
  critical: boolean;
  status: "draft" | "approved";
  version: number;
  /** Also used in a practice knowledge check, so excluded from official exams. */
  practice: boolean;
  /** Non-default presentation used when the question appears in a knowledge check. */
  display?: Partial<Pick<PracticeDefinition, "label" | "heading" | "quote" | "feedbackCorrectTitle" | "feedbackReviewTitle" | "feedbackReviewBody" | "approvedReply">>;
};

export type AssessmentConfig = {
  questionCount: number;
  passMarkPercent: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  retryDelayHours: number;
  criticalCount: number;
  requireAllCritical: boolean;
  randomiseQuestions: boolean;
  randomiseAnswers: boolean;
  balanceModules: boolean;
};

export type AssessmentProgramme = { config: AssessmentConfig; questions: BankQuestion[] };

export type CertificateSettings = {
  programmeTitle: string;
  programmeVersion: string;
  /** 0 means no expiry. */
  validityMonths: number;
  signatoryTitle: string;
  approved: boolean;
};

export type PackageLesson = {
  contentId: string;
  title: string;
  template: LessonTemplateId;
  minutes: number;
  mediaId: string | null;
  mediaObjectPosition?: string | null;
  content: LessonContent;
};

export type PackageModule = {
  key: string;
  title: string;
  summary: string;
  /** Position in the course, used to match a renamed module of the same course. */
  position?: number;
  /** An outdated summary that import may replace when it is still unchanged. */
  replacesSummary?: string;
  lessons: PackageLesson[];
};

export const PACKAGE_FORMAT = "vantage-academy-content";

export type ContentPackage = {
  format: typeof PACKAGE_FORMAT;
  schemaVersion: 1;
  id: string;
  name: string;
  version: string;
  course: { code: string | null; title: string; description?: string } | null;
  modules: PackageModule[];
};
