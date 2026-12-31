import { QUESTIONS_V2, INTEGRITY_SCENARIOS_V2, PROFILING_QUESTION_COUNT } from "./definitions";
import { AIRPORT_LEVELS_V2, AIRPORT_LOCATIONS_V2, DAY_PERIODS_V2, WEEK_DAYS_V2 } from "./types";
import { QUESTIONNAIRE_V2_ACTIVE_IN_PRODUCTION, QUESTIONNAIRE_V2_VERSION } from "./types";

export type V2ValidationResult = {
  ok: boolean;
  errors: string[];
  version: typeof QUESTIONNAIRE_V2_VERSION;
  productionActive: false;
};

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function optionIds(questionId: string): Set<string> {
  const question = QUESTIONS_V2.find((item) => item.id === questionId);
  return new Set((question?.options ?? []).map((option) => option.id));
}

function isVisible(questionId: string, answers: Record<string, unknown>): boolean {
  const question = QUESTIONS_V2.find((item) => item.id === questionId);
  if (!question?.visibleWhen) return true;
  const parent = asRecord(answers[question.visibleWhen.questionId]);
  const value = asString(parent.value);
  if (question.visibleWhen.notEquals) return value !== question.visibleWhen.notEquals && Boolean(value);
  if (question.visibleWhen.equals) return value === question.visibleWhen.equals;
  return true;
}

export function validateV2Draft(input: unknown): V2ValidationResult {
  const answers = asRecord(input);
  const errors: string[] = [];

  if (PROFILING_QUESTION_COUNT !== 30) {
    errors.push("V2 profiling definition must contain 30 questions.");
  }
  if (INTEGRITY_SCENARIOS_V2.length !== 5) {
    errors.push("V2 integrity definition must contain five scenarios.");
  }

  for (const question of QUESTIONS_V2) {
    if (!isVisible(question.id, answers)) continue;
    const raw = answers[question.id];
    if (!question.required && (raw == null || raw === "")) continue;
    if (question.required && (raw == null || raw === "")) {
      errors.push(`${question.number} is required.`);
      continue;
    }
    const record = asRecord(raw);

    if (question.type === "single") {
      const value = asString(record.value);
      if (question.required && !optionIds(question.id).has(value)) {
        errors.push(`${question.number} has an invalid selection.`);
      }
    }

    if (question.type === "multiple" || question.type === "max_three" || question.type === "qualifications") {
      const values = Array.isArray(record.values) ? record.values.filter((item) => typeof item === "string") : [];
      if (question.required && values.length === 0) errors.push(`${question.number} requires at least one selection.`);
      if (question.maxSelections && values.length > question.maxSelections) {
        errors.push(`${question.number} allows at most ${question.maxSelections} selections.`);
      }
      const allowed = optionIds(question.id);
      if (values.some((value) => !allowed.has(value))) errors.push(`${question.number} contains an unknown option.`);
    }

    if (question.type === "text") {
      const value = asString(record.value);
      if (question.required && question.minLength && value.length < question.minLength) {
        errors.push(`${question.number} is shorter than the minimum length.`);
      }
      if (question.maxLength && value.length > question.maxLength) {
        errors.push(`${question.number} exceeds the maximum length.`);
      }
    }

    if (question.type === "ratings") {
      const values = asRecord(record.values);
      for (const category of question.categories ?? []) {
        const score = Number(values[category.id]);
        if (!Number.isInteger(score) || score < 1 || score > 5) {
          errors.push(`${question.number} requires a 1–5 rating for ${category.label}.`);
        }
      }
    }

    if (question.type === "airports") {
      const values = asRecord(record.values);
      const allowed = new Set(AIRPORT_LEVELS_V2.map((item) => item.id));
      for (const location of AIRPORT_LOCATIONS_V2) {
        if (!allowed.has(asString(values[location.id]) as (typeof AIRPORT_LEVELS_V2)[number]["id"])) {
          errors.push(`${question.number} requires a familiarity level for ${location.label}.`);
        }
      }
    }

    if (question.type === "availability") {
      const days = Array.isArray(record.days) ? record.days : [];
      const periods = Array.isArray(record.periods) ? record.periods : [];
      const dayIds = new Set(WEEK_DAYS_V2.map((item) => item.id));
      const periodIds = new Set(DAY_PERIODS_V2.map((item) => item.id));
      if (days.length === 0 || periods.length === 0) errors.push(`${question.number} requires days and periods.`);
      if (days.some((day) => typeof day !== "string" || !dayIds.has(day as (typeof WEEK_DAYS_V2)[number]["id"]))) {
        errors.push(`${question.number} contains an unknown day.`);
      }
      if (periods.some((period) => typeof period !== "string" || !periodIds.has(period as (typeof DAY_PERIODS_V2)[number]["id"]))) {
        errors.push(`${question.number} contains an unknown period.`);
      }
    }

    if (question.type === "rates") {
      if (record.determinesPayout === true) {
        errors.push("Requested rates must not determine payout.");
      }
    }

    if (question.type === "location") {
      if (!asString(record.town) || !asString(record.postcodeDistrict)) {
        errors.push(`${question.number} requires a town and postcode district.`);
      }
    }

    if (question.type === "languages") {
      const values = Array.isArray(record.values) ? record.values : [];
      if (values.length === 0) errors.push(`${question.number} requires at least one language.`);
    }

    if (question.type === "ranking") {
      const values = Array.isArray(record.values) ? record.values : [];
      if (values.length !== 3) errors.push(`${question.number} requires exactly three ranked priorities.`);
    }
  }

  const integrity = asRecord(answers.integrity);
  for (const scenario of INTEGRITY_SCENARIOS_V2) {
    const record = asRecord(integrity[scenario.id]);
    const value = asString(record.value);
    if (!scenario.options.some((option) => option.id === value)) {
      errors.push(`${scenario.id} requires a listed response.`);
    }
  }

  if (answers.autoApproveFromSelfDeclaredScore === true) {
    errors.push("Self-declared scores must not automatically approve, reject or restrict chauffeurs.");
  }

  return {
    ok: errors.length === 0,
    errors,
    version: QUESTIONNAIRE_V2_VERSION,
    productionActive: QUESTIONNAIRE_V2_ACTIVE_IN_PRODUCTION,
  };
}

export function v2DoesNotActivateProduction(): false {
  return QUESTIONNAIRE_V2_ACTIVE_IN_PRODUCTION;
}

export function requestedRatesDeterminePayout(): false {
  return false;
}

export function selfDeclaredScoresAffectEligibility(): false {
  return false;
}
