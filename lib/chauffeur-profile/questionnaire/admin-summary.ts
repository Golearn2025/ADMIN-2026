import { LANGUAGE_OPTIONS, LANGUAGE_PROFICIENCY } from "./languages";
import { QUESTIONS } from "./questions";
import { CANONICAL_VEHICLE_CATEGORIES } from "./vehicle-categories";
import { formatGbpFromPence } from "./format";
import type { LanguageAnswer, QuestionnaireAnswers } from "./types";
import { validateDraft } from "./validation";

export type AdminAnswerPreview = {
  experienceLabel: string | null;
  languagesLabel: string | null;
  locationLabel: string | null;
  vehicleCategoriesLabel: string | null;
  weeklyVolumeLabel: string | null;
  heathrowLuxuryLabel: string | null;
  vatRegistered: boolean | null;
};

function optionLabel(questionId: string, optionId: string): string | null {
  const question = QUESTIONS.find((item) => item.id === questionId);
  return question?.options?.find((option) => option.id === optionId)?.label ?? null;
}

function languageLabel(entry: LanguageAnswer): string {
  if (entry.code === "other") return entry.customName || "Other";
  const language = LANGUAGE_OPTIONS.find((item) => item.id === entry.code)?.label ?? entry.code;
  const proficiency =
    LANGUAGE_PROFICIENCY.find((item) => item.id === entry.proficiency)?.label ?? entry.proficiency;
  return `${language} (${proficiency})`;
}

export function buildAdminAnswerPreview(rawAnswers: unknown): AdminAnswerPreview {
  const answers = validateDraft(rawAnswers ?? {}).answers as QuestionnaireAnswers;
  const experienceLabel =
    typeof answers.q01?.value === "string" ? optionLabel("q01", answers.q01.value) : null;

  const languages = answers.q05?.languages ?? [];
  const languagesLabel = languages.length
    ? languages.map((item) => languageLabel(item)).join(", ")
    : null;

  const town = answers.q11?.town?.trim();
  const district = answers.q11?.postcodeDistrict?.trim();
  const locationLabel = town || district ? [town, district].filter(Boolean).join(" · ") : null;

  const categoryIds = answers.q17?.vehicleCategoryIds ?? [];
  const vehicleCategoriesLabel = categoryIds.length
    ? categoryIds
        .map(
          (id) =>
            CANONICAL_VEHICLE_CATEGORIES.find((item) => item.id === id)?.name ?? id
        )
        .join(", ")
    : null;

  const weeklyVolumeLabel =
    typeof answers.q19?.value === "string" ? optionLabel("q19", answers.q19.value) : null;

  const luxuryHeathrow = answers.q17?.ratesByCategory?.luxury?.heathrow_central_london;
  const heathrowLuxuryLabel =
    answers.q17?.ratePreference === "industry"
      ? "Industry rates"
      : typeof luxuryHeathrow === "number"
        ? formatGbpFromPence(luxuryHeathrow)
        : null;

  return {
    experienceLabel,
    languagesLabel,
    locationLabel,
    vehicleCategoriesLabel,
    weeklyVolumeLabel,
    heathrowLuxuryLabel,
    vatRegistered:
      answers.q17?.vatRegistered === true
        ? true
        : answers.q17?.vatRegistered === false
          ? false
          : null,
  };
}
