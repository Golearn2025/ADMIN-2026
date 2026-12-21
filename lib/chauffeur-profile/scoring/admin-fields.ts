import { buildAdminAnswerPreview } from "../questionnaire/admin-summary";
import { isPhase1Placeholder } from "../questionnaire/validation";
import { extractIntelligenceFacets } from "./insights";
import { computeInternalScores, emptyScoreMap } from "./v1";

export function buildAdminIntelligenceFields(
  rawAnswers: unknown,
  completionPct: number
) {
  const preview = buildAdminAnswerPreview(rawAnswers ?? {});
  const facets = extractIntelligenceFacets(rawAnswers ?? {});
  const scored =
    rawAnswers && !isPhase1Placeholder(rawAnswers)
      ? computeInternalScores(rawAnswers, completionPct)
      : null;

  return {
    ...preview,
    languageCodes: facets.languageCodes,
    locationDistrict: facets.locationDistrict,
    vehicleCategoryIds: facets.vehicleCategoryIds,
    overallScore: scored?.scores.overall_compatibility ?? null,
    experienceScore: scored?.scores.experience ?? null,
    commercialScore: scored?.scores.commercial_profile ?? null,
    scores: scored?.scores ?? emptyScoreMap(),
    scoreNotes: scored?.notes ?? [],
    evidenceLevel: scored?.evidenceLevel ?? null,
    scoresReady: Boolean(scored),
  };
}
