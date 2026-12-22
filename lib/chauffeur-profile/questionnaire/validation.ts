import { LANGUAGE_OPTIONS, LANGUAGE_PROFICIENCY } from "./languages";
import { QUESTIONS } from "./questions";
import { CANONICAL_VEHICLE_CATEGORIES } from "./vehicle-categories";
import {
  QUESTIONNAIRE_VERSION,
  type LanguageAnswer,
  type QuestionDefinition,
  type QuestionnaireAnswers,
} from "./types";

const LANGUAGE_IDS = new Set(LANGUAGE_OPTIONS.map((item) => item.id));
const PROFICIENCY_IDS = new Set(LANGUAGE_PROFICIENCY.map((item) => item.id));
const CATEGORY_IDS = new Set(CANONICAL_VEHICLE_CATEGORIES.map((item) => item.id));
const POSTCODE_DISTRICT = /^[A-Z]{1,2}[0-9][A-Z0-9]?$/;
const FULL_UK_POSTCODE = /^([A-Z]{1,2}[0-9][A-Z0-9]?)[ ]?([0-9][A-Z]{2})$/;

/** Accepts a district (HA8) or a full postcode (HA8 5QR / HA85QR) and returns the district. */
export function normalisePostcodeDistrict(input: unknown): string {
  const cleaned = asString(input).toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  if (POSTCODE_DISTRICT.test(cleaned)) return cleaned;
  const full = FULL_UK_POSTCODE.exec(cleaned);
  if (full?.[1] && POSTCODE_DISTRICT.test(full[1])) return full[1];
  return cleaned;
}

export type ValidationResult = {
  ok: boolean;
  errors: string[];
  answers: QuestionnaireAnswers;
  completionPct: number;
};

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function uniqueStrings(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value): value is string => typeof value === "string"))];
}

function optionIds(question: QuestionDefinition): Set<string> {
  return new Set((question.options ?? []).map((option) => option.id));
}

function exclusiveIds(question: QuestionDefinition): Set<string> {
  return new Set((question.options ?? []).filter((option) => option.exclusive).map((option) => option.id));
}

function otherSelected(question: QuestionDefinition, values: string[]): boolean {
  return (question.options ?? []).some((option) => option.other && values.includes(option.id));
}

export function emptyAnswers(): QuestionnaireAnswers {
  return {
    version: QUESTIONNAIRE_VERSION,
    revision: 0,
    currentQuestion: 1,
  };
}

export function sanitiseDraft(input: unknown): QuestionnaireAnswers {
  const source = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const answers = emptyAnswers();
  answers.revision = typeof source.revision === "number" ? source.revision : 0;
  answers.currentQuestion =
    typeof source.currentQuestion === "number"
      ? Math.min(20, Math.max(1, Math.round(source.currentQuestion)))
      : 1;
  answers.reviewMode = source.reviewMode === true;

  for (const question of QUESTIONS) {
    const raw = source[question.id];
    if (!raw || typeof raw !== "object") continue;
    const record = raw as Record<string, unknown>;

    if (question.type === "single") {
      const value = asString(record.value);
      answers[question.id as "q01"] = optionIds(question).has(value) ? { value } : {};
    }

    if (question.type === "multiple" || question.type === "max_three") {
      let values = uniqueStrings(record.values).filter((value) => optionIds(question).has(value));
      const exclusive = exclusiveIds(question);
      if (values.some((value) => exclusive.has(value))) {
        values = values.filter((value) => exclusive.has(value)).slice(0, 1);
      }
      if (question.maxSelections) values = values.slice(0, question.maxSelections);
      const other = otherSelected(question, values) ? asString(record.other).slice(0, 200) : "";
      (answers as Record<string, unknown>)[question.id] = other ? { values, other } : { values };
    }

    if (question.type === "languages") {
      const languages = Array.isArray(record.languages) ? record.languages : [];
      const cleaned: LanguageAnswer[] = [];
      const seen = new Set<string>();
      for (const item of languages) {
        if (!item || typeof item !== "object") continue;
        const row = item as Record<string, unknown>;
        const code = asString(row.code);
        const customName = asString(row.customName).slice(0, 80);
        const proficiency = asString(row.proficiency);
        if (code && !LANGUAGE_IDS.has(code as (typeof LANGUAGE_OPTIONS)[number]["id"])) continue;
        const key = !code
          ? `draft:${cleaned.length}`
          : code === "other"
            ? `other:${customName.toLowerCase() || `pending-${cleaned.length}`}`
            : code;
        if (seen.has(key)) continue;
        seen.add(key);
        cleaned.push({
          code,
          ...(code === "other" ? { customName } : {}),
          proficiency: PROFICIENCY_IDS.has(proficiency as (typeof LANGUAGE_PROFICIENCY)[number]["id"])
            ? proficiency
            : "",
        });
      }
      answers.q05 = { languages: cleaned };
    }

    if (question.type === "ratings") {
      const ratings: Record<string, number> = {};
      const sourceRatings =
        record.ratings && typeof record.ratings === "object"
          ? (record.ratings as Record<string, unknown>)
          : {};
      for (const category of question.categories ?? []) {
        const value = sourceRatings[category.id];
        if (typeof value === "number" && value >= 1 && value <= 5) {
          ratings[category.id] = Math.round(value);
        }
      }
      answers.q08 = { ratings };
    }

    if (question.type === "text") {
      answers.q10 = { text: asString(record.text).slice(0, question.maxLength ?? 1500) };
    }

    if (question.type === "location") {
      answers.q11 = {
        town: asString(record.town).slice(0, 80),
        postcodeDistrict: normalisePostcodeDistrict(record.postcodeDistrict),
      };
    }

    if (question.type === "rates") {
      const vehicleCategoryIds = uniqueStrings(record.vehicleCategoryIds).filter((id) =>
        CATEGORY_IDS.has(id as (typeof CANONICAL_VEHICLE_CATEGORIES)[number]["id"])
      );
      const ratesByCategory: Record<string, Record<string, number | null>> = {};
      const sourceRates =
        record.ratesByCategory && typeof record.ratesByCategory === "object"
          ? (record.ratesByCategory as Record<string, unknown>)
          : {};
      for (const categoryId of vehicleCategoryIds) {
        const categoryRates =
          sourceRates[categoryId] && typeof sourceRates[categoryId] === "object"
            ? (sourceRates[categoryId] as Record<string, unknown>)
            : {};
        const cleaned: Record<string, number | null> = {};
        for (const field of question.rateFields ?? []) {
          const value = categoryRates[field.id];
          if (value === null || value === undefined || value === "") {
            cleaned[field.id] = null;
          } else if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
            cleaned[field.id] = value;
          }
        }
        ratesByCategory[categoryId] = cleaned;
      }
      const ratePreference =
        record.ratePreference === "industry" || record.ratePreference === "own"
          ? record.ratePreference
          : vehicleCategoryIds.length > 0
            ? "own"
            : null;
      answers.q17 = {
        ratePreference,
        vehicleCategoryIds,
        ratesByCategory,
        vatRegistered:
          record.vatRegistered === true ? true : record.vatRegistered === false ? false : null,
      };
    }

    if (question.type === "ranking") {
      const ranked = uniqueStrings(record.ranked)
        .filter((value) => optionIds(question).has(value))
        .slice(0, 3);
      answers.q20 = { ranked };
    }
  }

  return answers;
}

export function isQuestionComplete(question: QuestionDefinition, answers: QuestionnaireAnswers): boolean {
  const raw = (answers as Record<string, unknown>)[question.id] as Record<string, unknown> | undefined;
  if (!raw) return false;

  if (question.type === "single") {
    return typeof raw.value === "string" && optionIds(question).has(raw.value);
  }

  if (question.type === "multiple" || question.type === "max_three") {
    const values = uniqueStrings(raw.values);
    if (values.length === 0) return false;
    if (question.maxSelections && values.length > question.maxSelections) return false;
    if (otherSelected(question, values) && !asString(raw.other)) return false;
    return values.every((value) => optionIds(question).has(value));
  }

  if (question.type === "languages") {
    const languages = Array.isArray(raw.languages) ? (raw.languages as LanguageAnswer[]) : [];
    return (
      languages.length > 0 &&
      languages.every((item) => {
        if (!item.proficiency || !PROFICIENCY_IDS.has(item.proficiency as never)) return false;
        if (item.code === "other") return Boolean(item.customName?.trim());
        return LANGUAGE_IDS.has(item.code as never);
      })
    );
  }

  if (question.type === "ratings") {
    const ratings = (raw.ratings ?? {}) as Record<string, number>;
    return (question.categories ?? []).every((category) => {
      const value = ratings[category.id];
      return typeof value === "number" && value >= 1 && value <= 5;
    });
  }

  if (question.type === "text") {
    const text = asString(raw.text);
    const minLength = question.minLength ?? 20;
    return text.length >= minLength && text.length <= (question.maxLength ?? 1500);
  }

  if (question.type === "location") {
    return Boolean(asString(raw.town)) && POSTCODE_DISTRICT.test(asString(raw.postcodeDistrict));
  }

  if (question.type === "rates") {
    const preference =
      raw.ratePreference === "industry" || raw.ratePreference === "own" ? raw.ratePreference : null;
    const categoryIds = uniqueStrings(raw.vehicleCategoryIds);
    if (raw.vatRegistered !== true && raw.vatRegistered !== false) return false;
    if (preference === "industry") return true;
    if (categoryIds.length === 0) return false;
    const ratesByCategory = (raw.ratesByCategory ?? {}) as Record<string, Record<string, number | null>>;
    return categoryIds.some((categoryId) =>
      Object.values(ratesByCategory[categoryId] ?? {}).some(
        (value) => typeof value === "number" && value > 0
      )
    );
  }

  if (question.type === "ranking") {
    const ranked = uniqueStrings(raw.ranked);
    return ranked.length === 3 && ranked.every((value) => optionIds(question).has(value));
  }

  return false;
}

export function completionPercent(answers: QuestionnaireAnswers): number {
  const complete = QUESTIONS.filter((question) => isQuestionComplete(question, answers)).length;
  return Math.round((complete / QUESTIONS.length) * 100);
}

export function validateDraft(input: unknown): ValidationResult {
  const answers = sanitiseDraft(input);
  return {
    ok: true,
    errors: [],
    answers,
    completionPct: completionPercent(answers),
  };
}

export function validateSubmission(input: unknown): ValidationResult {
  const answers = sanitiseDraft(input);
  const errors: string[] = [];

  if (answers.version !== QUESTIONNAIRE_VERSION) {
    errors.push("Unsupported questionnaire version.");
  }

  for (const question of QUESTIONS) {
    if (!isQuestionComplete(question, answers)) {
      errors.push(`Question ${String(question.number).padStart(2, "0")} is incomplete.`);
    }
  }

  if (answers.q11?.postcodeDistrict && !POSTCODE_DISTRICT.test(answers.q11.postcodeDistrict)) {
    errors.push("Postcode district is invalid.");
  }

  return {
    ok: errors.length === 0,
    errors,
    answers,
    completionPct: completionPercent(answers),
  };
}

export function isPhase1Placeholder(input: unknown): boolean {
  if (!input || typeof input !== "object") return true;
  const record = input as Record<string, unknown>;
  if (record.phase === 1 || record.foundation === true) return true;
  return !QUESTIONS.some((question) => question.id in record);
}
