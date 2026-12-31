import { AUDIENCES, COURSE_LANGUAGES, type CourseAudience, type CourseLanguage } from "../statuses";
import type { CourseWriteInput } from "../contracts";
import { asBoolean, asOptionalString, asPositiveInt, asTrimmedString, type ValidationResult } from "./shared";

export type ValidCourseWrite = {
  title: string;
  description: string;
  coverMediaId: string | null;
  category: string;
  audience: CourseAudience;
  estimatedDurationMinutes: number;
  required: boolean;
  language: CourseLanguage;
};

export function validateCourseWrite(input: CourseWriteInput, current?: ValidCourseWrite): ValidationResult<ValidCourseWrite> {
  const errors = [];
  const title = input.title === undefined && current ? current.title : asTrimmedString(input.title);
  const description =
    input.description === undefined && current ? current.description : asTrimmedString(input.description);
  const category = input.category === undefined && current ? current.category : asTrimmedString(input.category);
  const audienceRaw = input.audience === undefined && current ? current.audience : asTrimmedString(input.audience);
  const languageRaw = input.language === undefined && current ? current.language : asTrimmedString(input.language);
  const coverMediaId =
    input.coverMediaId === undefined && current ? current.coverMediaId : asOptionalString(input.coverMediaId);
  const estimatedDurationMinutes =
    input.estimatedDurationMinutes === undefined && current
      ? current.estimatedDurationMinutes
      : asPositiveInt(input.estimatedDurationMinutes, 0, 24 * 60);
  const required = input.required === undefined && current ? current.required : asBoolean(input.required, false);

  if (title.length < 3 || title.length > 120) {
    errors.push({ field: "title", message: "Enter a course title between 3 and 120 characters." });
  }
  if (description.length > 2000) {
    errors.push({ field: "description", message: "Keep the description under 2000 characters." });
  }
  if (!category) {
    errors.push({ field: "category", message: "Enter a category." });
  }
  if (!(AUDIENCES as readonly string[]).includes(audienceRaw)) {
    errors.push({ field: "audience", message: "Choose a supported audience." });
  }
  if (!(COURSE_LANGUAGES as readonly string[]).includes(languageRaw)) {
    errors.push({ field: "language", message: "Choose a supported language." });
  }
  if (estimatedDurationMinutes < 1) {
    errors.push({ field: "estimatedDurationMinutes", message: "Enter an estimated duration of at least 1 minute." });
  }

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      description,
      coverMediaId,
      category,
      audience: audienceRaw as CourseAudience,
      estimatedDurationMinutes,
      required,
      language: languageRaw as CourseLanguage,
    },
  };
}

export function validateModuleWrite(input: { title?: unknown; summary?: unknown }): ValidationResult<{ title: string; summary: string }> {
  const title = asTrimmedString(input.title);
  const summary = asTrimmedString(input.summary);
  if (title.length < 2 || title.length > 120) {
    return { ok: false, errors: [{ field: "title", message: "Enter a module title between 2 and 120 characters." }] };
  }
  return { ok: true, value: { title, summary } };
}

export function validateReorder(input: { orderedIds?: unknown }): ValidationResult<string[]> {
  if (!Array.isArray(input.orderedIds) || input.orderedIds.some((id) => typeof id !== "string" || !id.trim())) {
    return { ok: false, errors: [{ field: "orderedIds", message: "Provide the full ordered list of identifiers." }] };
  }
  const orderedIds = input.orderedIds.map((id) => String(id));
  if (new Set(orderedIds).size !== orderedIds.length) {
    return { ok: false, errors: [{ field: "orderedIds", message: "The ordered list contains duplicates." }] };
  }
  return { ok: true, value: orderedIds };
}
