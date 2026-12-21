import { QUESTIONS } from "../questionnaire/questions";
import type { QuestionnaireAnswers } from "../questionnaire/types";
import { validateDraft } from "../questionnaire/validation";
import { computeInternalScores, type ScoreBreakdown } from "./v1";

export type LanguageProjection = {
  languageCode: string;
  proficiency: string | null;
};

export type LocationProjection = {
  areaCode: string;
  score: number;
};

export type RateProjection = {
  vehicleCategoryId: string;
  rateType: string;
  amountGbp: number;
  vatRegistered: boolean | null;
};

export type IntelligenceSnapshot = {
  languages: LanguageProjection[];
  locationScores: LocationProjection[];
  rates: RateProjection[];
  scores: ScoreBreakdown;
};

export function buildIntelligenceSnapshot(
  rawAnswers: unknown,
  completionPct = 100
): IntelligenceSnapshot {
  const answers = validateDraft(rawAnswers ?? {}).answers as QuestionnaireAnswers;
  const languages = (answers.q05?.languages ?? [])
    .filter((item) => item.code)
    .map((item) => ({
      languageCode:
        item.code === "other" && item.customName
          ? `other:${item.customName.trim().toLowerCase().slice(0, 60)}`
          : item.code,
      proficiency: item.proficiency || null,
    }));

  const locationScores = Object.entries(answers.q08?.ratings ?? {})
    .filter(([, score]) => typeof score === "number" && score >= 1 && score <= 5)
    .map(([areaCode, score]) => ({ areaCode, score }));

  const rateFields = QUESTIONS.find((question) => question.id === "q17")?.rateFields ?? [];
  const rates: RateProjection[] = [];
  for (const categoryId of answers.q17?.vehicleCategoryIds ?? []) {
    for (const field of rateFields) {
      const pence = answers.q17?.ratesByCategory?.[categoryId]?.[field.id];
      if (typeof pence !== "number") continue;
      rates.push({
        vehicleCategoryId: categoryId,
        rateType: field.id,
        amountGbp: Math.round(pence) / 100,
        vatRegistered:
          answers.q17?.vatRegistered === true
            ? true
            : answers.q17?.vatRegistered === false
              ? false
              : null,
      });
    }
  }

  return {
    languages,
    locationScores,
    rates,
    scores: computeInternalScores(answers, completionPct),
  };
}
