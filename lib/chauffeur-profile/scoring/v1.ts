import { QUESTIONS } from "../questionnaire/questions";
import type { LanguageAnswer, QuestionnaireAnswers } from "../questionnaire/types";
import { validateDraft } from "../questionnaire/validation";

export const SCORE_VERSION_CODE = "v1";

export const COMPATIBILITY_SCORE_CODES = [
  "vip_uhnw",
  "private_aviation",
  "corporate_travel",
  "luxury_hospitality",
  "events_delegations",
  "london_knowledge",
  "service_expertise",
  "operational_flexibility",
] as const;

export const INDEPENDENT_SCORE_CODES = [
  "experience",
  "commercial_profile",
  "profile_completion",
  "overall_compatibility",
] as const;

export type CompatibilityScoreCode = (typeof COMPATIBILITY_SCORE_CODES)[number];
export type IndependentScoreCode = (typeof INDEPENDENT_SCORE_CODES)[number];
export type ScoreCode = CompatibilityScoreCode | IndependentScoreCode;

export const SCORE_LABELS: Record<ScoreCode, string> = {
  vip_uhnw: "VIP & UHNW Compatibility",
  private_aviation: "Private Aviation Compatibility",
  corporate_travel: "Corporate Travel Compatibility",
  luxury_hospitality: "Luxury Hospitality Compatibility",
  events_delegations: "Events & Delegations Compatibility",
  london_knowledge: "London Knowledge",
  service_expertise: "Service Expertise",
  operational_flexibility: "Operational Flexibility",
  experience: "Self-declared experience",
  commercial_profile: "Commercial profile completeness",
  profile_completion: "Profile completion",
  overall_compatibility: "Overall compatibility",
};

export const SCORE_WEIGHTS: Record<CompatibilityScoreCode, number> = {
  vip_uhnw: 0.18,
  private_aviation: 0.12,
  corporate_travel: 0.14,
  luxury_hospitality: 0.12,
  events_delegations: 0.1,
  london_knowledge: 0.14,
  service_expertise: 0.12,
  operational_flexibility: 0.08,
};

export type ScoreBreakdown = {
  version: typeof SCORE_VERSION_CODE;
  evidenceLevel: "self_declared";
  scores: Record<ScoreCode, number>;
  notes: string[];
};

const EXPERIENCE_POINTS: Record<string, number> = {
  less_than_1: 20,
  years_1_2: 35,
  years_3_4: 50,
  years_5_9: 70,
  years_10_14: 85,
  years_15_plus: 100,
};

const LANGUAGE_POINTS: Record<string, number> = {
  basic: 8,
  conversational: 14,
  professional: 20,
  fluent: 24,
  native: 28,
};

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function asAnswers(raw: unknown): QuestionnaireAnswers {
  return validateDraft(raw ?? {}).answers as QuestionnaireAnswers;
}

function valuesOf(answers: QuestionnaireAnswers, questionId: string): string[] {
  const raw = (answers as unknown as Record<string, { values?: string[] } | undefined>)[questionId];
  return Array.isArray(raw?.values) ? raw.values : [];
}

function hasAny(selected: string[], ids: string[]): boolean {
  return ids.some((id) => selected.includes(id));
}

function countHits(selected: string[], ids: string[]): number {
  return ids.filter((id) => selected.includes(id)).length;
}

function ratingOf(answers: QuestionnaireAnswers, area: string): number {
  const value = answers.q08?.ratings?.[area];
  return typeof value === "number" ? value : 0;
}

function ratingScore(answers: QuestionnaireAnswers, areas: string[]): number {
  if (!areas.length) return 0;
  const total = areas.reduce((sum, area) => sum + ratingOf(answers, area), 0);
  return (total / (areas.length * 5)) * 100;
}

function languageScore(languages: LanguageAnswer[] | undefined): number {
  if (!languages?.length) return 0;
  const professional = languages.filter((item) =>
    ["professional", "fluent", "native"].includes(item.proficiency)
  );
  const extra = Math.max(0, professional.length - 1) * 12;
  const best = Math.max(
    0,
    ...languages.map((item) => LANGUAGE_POINTS[item.proficiency] ?? 0)
  );
  return clamp(best + extra + Math.min(20, languages.length * 4));
}

function commercialCompleteness(answers: QuestionnaireAnswers): number {
  const vatAnswered = answers.q17?.vatRegistered === true || answers.q17?.vatRegistered === false;
  if (answers.q17?.ratePreference === "industry") {
    return clamp(85 + (vatAnswered ? 15 : 0));
  }
  const categoryIds = answers.q17?.vehicleCategoryIds ?? [];
  const rateFields = QUESTIONS.find((question) => question.id === "q17")?.rateFields ?? [];
  if (!categoryIds.length || !rateFields.length) return 0;
  let filled = 0;
  let total = 0;
  for (const categoryId of categoryIds) {
    for (const field of rateFields) {
      total += 1;
      const amount = answers.q17?.ratesByCategory?.[categoryId]?.[field.id];
      if (typeof amount === "number") filled += 1;
    }
  }
  const ratePct = total ? (filled / total) * 85 : 0;
  return clamp(ratePct + (vatAnswered ? 15 : 0));
}

export function computeInternalScores(rawAnswers: unknown, completionPct = 100): ScoreBreakdown {
  const answers = asAnswers(rawAnswers);
  const clients = valuesOf(answers, "q03");
  const expertise = valuesOf(answers, "q04");
  const qualifications = valuesOf(answers, "q06").filter((id) => id !== "none");
  const styles = valuesOf(answers, "q07");
  const services = valuesOf(answers, "q09");
  const sources = valuesOf(answers, "q12");
  const assignments = valuesOf(answers, "q15");
  const languages = answers.q05?.languages ?? [];

  const vip = clamp(
    countHits(clients, ["uhnwi", "royal_families", "celebrities", "diplomats_government", "hnwi"]) * 10 +
      countHits(styles, ["quiet_discreet", "formal_traditional", "calm_reassuring"]) * 8 +
      countHits(qualifications, ["close_protection", "etiquette_protocol", "luxury_hospitality", "security_protective"]) * 8 +
      ratingScore(answers, ["luxury_hotels", "private_members_clubs", "fine_dining"]) * 0.25 +
      languageScore(languages) * 0.2
  );

  const aviation = clamp(
    (hasAny(clients, ["private_aviation"]) ? 22 : 0) +
      (hasAny(expertise, ["private_aviation_fbo"]) ? 24 : 0) +
      ratingOf(answers, "private_aviation_fbo") * 8 +
      (hasAny(sources, ["private_aviation_companies"]) ? 12 : 0) +
      (hasAny(services, ["pa_coordination", "security_coordination"]) ? 8 : 0)
  );

  const corporate = clamp(
    countHits(clients, ["corporate_executives", "business_delegations"]) * 14 +
      countHits(expertise, ["corporate_travel", "financial_roadshows", "airport_transfers"]) * 10 +
      ratingScore(answers, ["financial_districts", "commercial_airports", "central_london"]) * 0.28 +
      (hasAny(sources, ["corporate_contracts", "chauffeur_companies"]) ? 10 : 0) +
      (hasAny(assignments, ["long_term_corporate", "early_morning"]) ? 8 : 0)
  );

  const hospitality = clamp(
    countHits(qualifications, ["luxury_hospitality", "etiquette_protocol", "customer_service"]) * 12 +
      countHits(expertise, ["hotel_chauffeur", "luxury_shopping", "personal_chauffeuring"]) * 10 +
      ratingScore(answers, ["luxury_hotels", "fine_dining", "luxury_shopping"]) * 0.3 +
      countHits(services, ["meet_greet", "local_recommendations", "shopping_luggage"]) * 6
  );

  const events = clamp(
    countHits(clients, ["business_delegations", "athletes", "celebrities"]) * 10 +
      countHits(expertise, ["vip_red_carpet", "sporting_events", "vip_convoys", "weddings", "multi_day"]) * 10 +
      ratingOf(answers, "sporting_entertainment") * 8 +
      countHits(services, ["multi_vehicle", "security_coordination", "special_occasions"]) * 8 +
      (hasAny(sources, ["event_management"]) ? 8 : 0)
  );

  const london = clamp(ratingScore(answers, [
    "central_london",
    "luxury_hotels",
    "private_members_clubs",
    "fine_dining",
    "luxury_shopping",
    "commercial_airports",
    "private_aviation_fbo",
    "financial_districts",
    "sporting_entertainment",
    "tourist_landmarks",
    "countryside",
  ]));

  const service = clamp(
    Math.min(40, qualifications.length * 8) +
      Math.min(18, styles.length * 6) +
      Math.min(30, services.length * 3) +
      (typeof answers.q10?.text === "string" && answers.q10.text.trim().length >= 40 ? 12 : 0)
  );

  const flexibility = clamp(
    Math.min(70, assignments.length * 6) +
      ({
        miles_5: 8,
        miles_10: 12,
        miles_15: 16,
        miles_20: 20,
        miles_30: 24,
        miles_50: 28,
        miles_50_plus: 30,
        depends_on_value: 14,
      }[answers.q16?.value ?? ""] ?? 0)
  );

  const experience = clamp(EXPERIENCE_POINTS[answers.q01?.value ?? ""] ?? 0);
  const commercial = commercialCompleteness(answers);
  const completion = clamp(completionPct);

  const overall = clamp(
    COMPATIBILITY_SCORE_CODES.reduce(
      (sum, code) => sum + SCORE_WEIGHTS[code] * (
        {
          vip_uhnw: vip,
          private_aviation: aviation,
          corporate_travel: corporate,
          luxury_hospitality: hospitality,
          events_delegations: events,
          london_knowledge: london,
          service_expertise: service,
          operational_flexibility: flexibility,
        }[code] ?? 0
      ),
      0
    )
  );

  return {
    version: SCORE_VERSION_CODE,
    evidenceLevel: "self_declared",
    scores: {
      vip_uhnw: vip,
      private_aviation: aviation,
      corporate_travel: corporate,
      luxury_hospitality: hospitality,
      events_delegations: events,
      london_knowledge: london,
      service_expertise: service,
      operational_flexibility: flexibility,
      experience,
      commercial_profile: commercial,
      profile_completion: completion,
      overall_compatibility: overall,
    },
    notes: [
      "Scores are based on self-declared questionnaire answers.",
      "They are not verified operational performance.",
      "Higher requested rates do not reduce any score.",
      "Scores must not be used for automatic exclusion or booking allocation.",
    ],
  };
}

export function emptyScoreMap(): Record<ScoreCode, number | null> {
  return {
    vip_uhnw: null,
    private_aviation: null,
    corporate_travel: null,
    luxury_hospitality: null,
    events_delegations: null,
    london_knowledge: null,
    service_expertise: null,
    operational_flexibility: null,
    experience: null,
    commercial_profile: null,
    profile_completion: null,
    overall_compatibility: null,
  };
}
