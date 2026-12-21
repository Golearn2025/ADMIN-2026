import { QUESTIONS } from "../questionnaire/questions";
import { CANONICAL_VEHICLE_CATEGORIES } from "../questionnaire/vehicle-categories";
import type { QuestionnaireAnswers } from "../questionnaire/types";
import { validateDraft } from "../questionnaire/validation";

export type RateInsightRow = {
  vehicleCategoryId: string;
  vehicleCategoryName: string;
  rateType: string;
  rateLabel: string;
  count: number;
  minGbp: number | null;
  medianGbp: number | null;
  maxGbp: number | null;
  meanGbp: number | null;
};

export type IntelligenceFacets = {
  languageCodes: string[];
  locationDistrict: string | null;
  locationTown: string | null;
  vehicleCategoryIds: string[];
  experienceId: string | null;
};

function median(sorted: number[]): number | null {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  const left = sorted[mid - 1];
  const right = sorted[mid];
  if (left == null || right == null) return null;
  return Math.round(((left + right) / 2) * 100) / 100;
}

function penceToGbp(pence: number): number {
  return Math.round(pence) / 100;
}

export function extractIntelligenceFacets(rawAnswers: unknown): IntelligenceFacets {
  const answers = validateDraft(rawAnswers ?? {}).answers as QuestionnaireAnswers;
  return {
    languageCodes: (answers.q05?.languages ?? [])
      .map((item) => item.code)
      .filter((code): code is string => Boolean(code)),
    locationDistrict: answers.q11?.postcodeDistrict?.trim() || null,
    locationTown: answers.q11?.town?.trim() || null,
    vehicleCategoryIds: answers.q17?.vehicleCategoryIds ?? [],
    experienceId: answers.q01?.value ?? null,
  };
}

export function collectRateSamples(rawAnswersList: unknown[]): RateInsightRow[] {
  const rateFields = QUESTIONS.find((question) => question.id === "q17")?.rateFields ?? [];
  const buckets = new Map<string, number[]>();

  for (const raw of rawAnswersList) {
    const answers = validateDraft(raw ?? {}).answers as QuestionnaireAnswers;
    const categoryIds = answers.q17?.vehicleCategoryIds ?? [];
    for (const categoryId of categoryIds) {
      for (const field of rateFields) {
        const pence = answers.q17?.ratesByCategory?.[categoryId]?.[field.id];
        if (typeof pence !== "number") continue;
        const key = `${categoryId}::${field.id}`;
        const list = buckets.get(key) ?? [];
        list.push(penceToGbp(pence));
        buckets.set(key, list);
      }
    }
  }

  const rows: RateInsightRow[] = [];
  for (const category of CANONICAL_VEHICLE_CATEGORIES) {
    for (const field of rateFields) {
      const values = (buckets.get(`${category.id}::${field.id}`) ?? []).slice().sort((a, b) => a - b);
      if (!values.length) continue;
      const sum = values.reduce((total, value) => total + value, 0);
      rows.push({
        vehicleCategoryId: category.id,
        vehicleCategoryName: category.name,
        rateType: field.id,
        rateLabel: field.label,
        count: values.length,
        minGbp: values[0] ?? null,
        medianGbp: median(values),
        maxGbp: values[values.length - 1] ?? null,
        meanGbp: Math.round((sum / values.length) * 100) / 100,
      });
    }
  }
  return rows;
}

export const FEATURED_RATE_TYPES = [
  "heathrow_central_london",
  "gatwick_central_london",
  "hourly_rate",
  "half_day_5_hours",
  "full_day_10_hours",
  "additional_mileage",
] as const;
