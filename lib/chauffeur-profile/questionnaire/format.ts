import { LANGUAGE_OPTIONS, LANGUAGE_PROFICIENCY } from "./languages";
import { QUESTIONS } from "./questions";
import { CANONICAL_VEHICLE_CATEGORIES } from "./vehicle-categories";
import type { LanguageAnswer, QuestionnaireAnswers } from "./types";

function optionLabel(questionId: string, optionId: string): string {
  const question = QUESTIONS.find((item) => item.id === questionId);
  return question?.options?.find((option) => option.id === optionId)?.label ?? optionId;
}

function languageLabel(entry: LanguageAnswer): string {
  if (entry.code === "other") return entry.customName || "Other language";
  return LANGUAGE_OPTIONS.find((item) => item.id === entry.code)?.label ?? entry.code;
}

function proficiencyLabel(id: string): string {
  return LANGUAGE_PROFICIENCY.find((item) => item.id === id)?.label ?? id;
}

export function formatGbpFromPence(pence: number, unit?: string): string {
  const amount = `£${(pence / 100).toFixed(2)}`;
  if (unit === "gbp_per_hour") return `${amount}/hour`;
  if (unit === "gbp_per_mile") return `${amount}/mile`;
  return amount;
}

export function formatQuestionAnswer(
  questionId: string,
  answers: QuestionnaireAnswers
): string[] {
  const question = QUESTIONS.find((item) => item.id === questionId);
  if (!question) return [];
  const raw = (answers as Record<string, unknown>)[questionId] as Record<string, unknown> | undefined;
  if (!raw) return ["Not answered"];

  if (question.type === "single") {
    return [typeof raw.value === "string" ? optionLabel(questionId, raw.value) : "Not answered"];
  }

  if (question.type === "multiple" || question.type === "max_three") {
    const values = Array.isArray(raw.values) ? (raw.values as string[]) : [];
    const labels = values.map((value) => optionLabel(questionId, value));
    if (typeof raw.other === "string" && raw.other) labels.push(`Other: ${raw.other}`);
    return labels.length ? labels : ["Not answered"];
  }

  if (question.type === "languages") {
    const languages = Array.isArray(raw.languages) ? (raw.languages as LanguageAnswer[]) : [];
    return languages.length
      ? languages.map((item) => `${languageLabel(item)} — ${proficiencyLabel(item.proficiency)}`)
      : ["Not answered"];
  }

  if (question.type === "ratings") {
    const ratings = (raw.ratings ?? {}) as Record<string, number>;
    return (question.categories ?? []).map(
      (category) => `${category.label}: ${ratings[category.id] ?? "—"}/5`
    );
  }

  if (question.type === "text") {
    return [typeof raw.text === "string" && raw.text ? raw.text : "Not answered"];
  }

  if (question.type === "location") {
    return [
      `Town / City: ${typeof raw.town === "string" && raw.town ? raw.town : "—"}`,
      `Postcode District: ${
        typeof raw.postcodeDistrict === "string" && raw.postcodeDistrict ? raw.postcodeDistrict : "—"
      }`,
    ];
  }

  if (question.type === "rates") {
    const lines: string[] = [];
    if (raw.ratePreference === "industry") {
      lines.push("Accepted industry rates");
      lines.push("The chauffeur may still decline any job that does not suit them.");
    } else if (raw.ratePreference === "own") {
      lines.push("Entered own preferred rates");
    }
    const categoryIds = Array.isArray(raw.vehicleCategoryIds)
      ? (raw.vehicleCategoryIds as string[])
      : [];
    const ratesByCategory = (raw.ratesByCategory ?? {}) as Record<string, Record<string, number | null>>;
    for (const categoryId of categoryIds) {
      const categoryName =
        CANONICAL_VEHICLE_CATEGORIES.find((item) => item.id === categoryId)?.name ?? categoryId;
      lines.push(categoryName);
      if (raw.ratePreference === "industry") continue;
      for (const field of question.rateFields ?? []) {
        const value = ratesByCategory[categoryId]?.[field.id];
        lines.push(
          `${field.label}: ${
            typeof value === "number" ? formatGbpFromPence(value, field.unit) : "Not provided"
          }`
        );
      }
    }
    lines.push(
      `VAT registered: ${
        raw.vatRegistered === true ? "Yes" : raw.vatRegistered === false ? "No" : "Not answered"
      }`
    );
    return lines;
  }

  if (question.type === "ranking") {
    const ranked = Array.isArray(raw.ranked) ? (raw.ranked as string[]) : [];
    return ranked.length
      ? ranked.map((value, index) => `0${index + 1} — ${optionLabel(questionId, value)}`)
      : ["Not answered"];
  }

  return ["Not answered"];
}
