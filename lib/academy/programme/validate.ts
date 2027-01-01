import { isObjectPosition } from "../media-library/framing";
import { asOptionalString, asTrimmedString, type FieldError } from "../validation/shared";
import { temporaryAsset } from "./photos";
import type { AssessmentConfig, AssessmentProgramme, BankQuestion, CertificateSettings, LessonMeta, ReviewItem } from "./types";

export const DEFAULT_ASSESSMENT_CONFIG: AssessmentConfig = {
  questionCount: 40,
  passMarkPercent: 90,
  timeLimitMinutes: 45,
  maxAttempts: 3,
  retryDelayHours: 24,
  criticalCount: 4,
  requireAllCritical: true,
  randomiseQuestions: true,
  randomiseAnswers: true,
  balanceModules: true,
};

export const CONFIG_LIMITS: Record<"questionCount" | "passMarkPercent" | "timeLimitMinutes" | "maxAttempts" | "retryDelayHours" | "criticalCount", [number, number, string]> = {
  questionCount: [1, 200, "Number of questions"],
  passMarkPercent: [1, 100, "Pass mark (%)"],
  timeLimitMinutes: [1, 180, "Time limit (minutes)"],
  maxAttempts: [1, 20, "Maximum attempts"],
  retryDelayHours: [0, 2160, "Hours before a retry"],
  criticalCount: [0, 50, "Critical questions per exam"],
};

export const CONTENT_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/;

export const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

function int(value: unknown, min: number, max: number, field: string, label: string, errors: FieldError[]) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    errors.push({ field, message: `${label} must be a whole number from ${min} to ${max}.` });
    return min;
  }
  return value;
}

export function parseConfig(value: unknown, errors: FieldError[]): AssessmentConfig {
  const raw = record(value);
  const config = { ...DEFAULT_ASSESSMENT_CONFIG };
  for (const key of Object.keys(CONFIG_LIMITS) as Array<keyof typeof CONFIG_LIMITS>) {
    const [min, max, label] = CONFIG_LIMITS[key];
    config[key] = int(raw[key], min, max, `config.${key}`, label, errors);
  }
  for (const key of ["requireAllCritical", "randomiseQuestions", "randomiseAnswers", "balanceModules"] as const) {
    if (typeof raw[key] === "boolean") config[key] = raw[key] as boolean;
  }
  if (config.criticalCount > config.questionCount) {
    errors.push({ field: "config.criticalCount", message: "Critical questions cannot exceed the number of questions." });
  }
  return config;
}

export function parseQuestion(value: unknown, errors: FieldError[]): BankQuestion {
  const raw = record(value);
  const id = asTrimmedString(raw.id);
  const field = `question.${id || "new"}`;
  const fail = (message: string) => errors.push({ field, message: `${id || "Question"}: ${message}` });
  const options = (Array.isArray(raw.options) ? raw.options : []).map((item) => {
    const feedback = asOptionalString(record(item).feedback);
    return { id: asTrimmedString(record(item).id), label: asTrimmedString(record(item).label), ...(feedback ? { feedback } : {}) };
  });
  const display: NonNullable<BankQuestion["display"]> = {};
  for (const key of ["label", "heading", "quote", "feedbackCorrectTitle", "feedbackReviewTitle", "feedbackReviewBody", "approvedReply"] as const) {
    const text = asOptionalString(record(raw.display)[key]);
    if (text) display[key] = text;
  }
  const question: BankQuestion = {
    id,
    moduleKey: asTrimmedString(raw.moduleKey),
    moduleTitle: asTrimmedString(raw.moduleTitle),
    lessonContentId: asTrimmedString(raw.lessonContentId),
    lessonTitle: asTrimmedString(raw.lessonTitle),
    text: asTrimmedString(raw.text),
    options,
    correctOptionId: asTrimmedString(raw.correctOptionId),
    explanation: asTrimmedString(raw.explanation),
    difficulty: raw.difficulty === "easy" || raw.difficulty === "hard" ? raw.difficulty : "medium",
    critical: raw.critical === true,
    status: raw.status === "approved" ? "approved" : "draft",
    version: Number.isInteger(raw.version) && (raw.version as number) > 0 ? (raw.version as number) : 1,
    practice: raw.practice === true,
    ...(Object.keys(display).length ? { display } : {}),
  };
  if (!CONTENT_ID.test(id)) fail("invalid ID.");
  if (!question.moduleKey || !question.moduleTitle) fail("choose a module.");
  if (!question.text) fail("enter the question.");
  if (!question.explanation) fail("enter an explanation.");
  if (options.length < 2 || options.length > 6 || options.some((o) => !o.id || !o.label)) fail("provide 2 to 6 completed answers.");
  if (new Set(options.map((o) => o.id)).size !== options.length) fail("answer IDs must be unique.");
  if (new Set(options.map((o) => o.label.toLowerCase())).size !== options.length) fail("answers must be different.");
  if (!options.some((o) => o.id === question.correctOptionId)) fail("mark one answer as correct.");
  return question;
}

export function parseAssessment(value: unknown, errors: FieldError[]): AssessmentProgramme {
  const raw = record(value);
  const list = Array.isArray(raw.questions) ? raw.questions : [];
  if (list.length > 1000) errors.push({ field: "questions", message: "A question bank can hold up to 1000 questions." });
  const questions = list.slice(0, 1000).map((item) => parseQuestion(item, errors));
  if (new Set(questions.map((q) => q.id)).size !== questions.length) {
    errors.push({ field: "questions", message: "Question IDs must be unique." });
  }
  return { config: parseConfig(raw.config, errors), questions };
}

export function parseCertificate(value: unknown, errors: FieldError[]): CertificateSettings {
  const raw = record(value);
  const settings: CertificateSettings = {
    programmeTitle: asTrimmedString(raw.programmeTitle),
    programmeVersion: asTrimmedString(raw.programmeVersion),
    validityMonths: int(raw.validityMonths, 0, 120, "certificate.validityMonths", "Validity in months", errors),
    signatoryTitle: asTrimmedString(raw.signatoryTitle),
    approved: raw.approved === true,
  };
  if (!settings.programmeTitle || settings.programmeTitle.length > 80) {
    errors.push({ field: "certificate.programmeTitle", message: "Enter a programme title of up to 80 characters." });
  }
  if (!settings.programmeVersion || settings.programmeVersion.length > 20) {
    errors.push({ field: "certificate.programmeVersion", message: "Enter a version of up to 20 characters." });
  }
  if (!settings.signatoryTitle || settings.signatoryTitle.length > 60) {
    errors.push({ field: "certificate.signatoryTitle", message: "Enter a signatory title of up to 60 characters." });
  }
  return settings;
}

export function parseMeta(value: unknown, errors: FieldError[]): LessonMeta {
  const raw = record(value);
  const meta: LessonMeta = {};
  for (const key of ["contentId", "packageId", "packageVersion", "importHash", "photoSuggestion"] as const) {
    const text = asOptionalString(raw[key]);
    if (text) meta[key] = text.slice(0, 600);
  }
  if (raw.temporaryPhoto != null) {
    const temp = record(raw.temporaryPhoto);
    const asset = temporaryAsset(temp.asset);
    if (!asset) errors.push({ field: "temporaryPhoto", message: "Unknown temporary photograph." });
    else meta.temporaryPhoto = { asset: asset.key, objectPosition: isObjectPosition(temp.objectPosition) ? temp.objectPosition : asset.objectPosition };
  }
  if (Array.isArray(raw.review) && raw.review.length) {
    meta.review = raw.review.slice(0, 20).map((item, index): ReviewItem => {
      const row = record(item);
      const note = asTrimmedString(row.note);
      if (!note) errors.push({ field: "review", message: "Each review note needs text." });
      const resolution = asOptionalString(row.resolution);
      return {
        id: asTrimmedString(row.id) || `review-${index + 1}`,
        kind: row.kind === "legal" || row.kind === "operational" ? row.kind : "policy",
        note,
        status: row.status === "confirmed" ? "confirmed" : "open",
        ...(resolution ? { resolution } : {}),
      };
    });
  }
  return meta;
}
