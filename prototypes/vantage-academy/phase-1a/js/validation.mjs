import { AIRPORT_LOCATIONS } from "./definitions.mjs";
import { isQuestionVisible } from "./conditions.mjs";

function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function normalisePostcodeDistrict(input) {
  const cleaned = asString(input).toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  if (/^[A-Z]{1,2}[0-9][A-Z0-9]?$/.test(cleaned)) return cleaned;
  const full = /^([A-Z]{1,2}[0-9][A-Z0-9]?)[ ]?([0-9][A-Z]{2})$/.exec(cleaned);
  if (full?.[1]) return full[1];
  return cleaned;
}

function filledArray(value) {
  return Array.isArray(value) && value.length > 0;
}

export function isAnswerComplete(question, answers) {
  if (!isQuestionVisible(question, answers)) return true;
  const value = answers?.[question.id];
  if (!question.required && (value == null || value === "" || (Array.isArray(value) && value.length === 0))) {
    return true;
  }
  switch (question.type) {
    case "single":
      return typeof value === "string" && value.length > 0;
    case "multiple":
    case "max_three":
    case "ranking": {
      if (!filledArray(value)) return false;
      if (question.maxSelections && value.length > question.maxSelections) return false;
      if (question.type === "ranking" && value.length !== 3) return false;
      if (value.includes("other") && !asString(answers?.[`${question.id}_other`])) return false;
      return true;
    }
    case "text": {
      const text = asString(value);
      if (!question.required) return text.length === 0 || (text.length >= (question.minLength ?? 0) && text.length <= (question.maxLength ?? 1500));
      return text.length >= (question.minLength ?? 1) && text.length <= (question.maxLength ?? 1500);
    }
    case "languages":
      return Array.isArray(value) && value.length > 0 && value.every((item) => item?.id && item?.proficiency);
    case "ratings":
      return question.categories.every((category) => {
        const score = value?.[category.id];
        return Number.isInteger(score) && score >= 1 && score <= 5;
      });
    case "airports":
      return AIRPORT_LOCATIONS.every((location) => typeof value?.[location.id] === "string" && value[location.id]);
    case "location":
      return Boolean(asString(value?.town) && normalisePostcodeDistrict(value?.district));
    case "availability":
      return Boolean(value?.flexible) || Object.values(value?.days ?? {}).some((periods) => Array.isArray(periods) && periods.length > 0);
    case "qualifications": {
      const selected = value?.selected;
      if (!filledArray(selected)) return false;
      if (selected.includes("other") && !asString(value?.otherText)) return false;
      return true;
    }
    case "rates": {
      if (!value?.vatRegistered && value?.vatRegistered !== false) return false;
      if (value.ratePreference === "operator" || value.ratePreference === "industry") return true;
      if (value.ratePreference !== "own") return false;
      if (!filledArray(value.vehicleCategoryIds)) return false;
      return value.vehicleCategoryIds.some((categoryId) =>
        Object.values(value.ratesByCategory?.[categoryId] ?? {}).some((amount) => typeof amount === "number" && amount > 0)
      );
    }
    default:
      return value != null;
  }
}

export function sectionComplete(questions, answers) {
  return questions.filter((question) => isQuestionVisible(question, answers)).every((question) => isAnswerComplete(question, answers));
}

export function integrityComplete(scenarios, integrityAnswers) {
  return scenarios.every((scenario) => {
    const answer = integrityAnswers?.[scenario.id];
    const choice = answer?.choice ?? answer;
    return typeof choice === "string" && choice.length > 0;
  });
}

export function missingRequired(questions, answers) {
  return questions.filter((question) => question.required && isQuestionVisible(question, answers) && !isAnswerComplete(question, answers));
}
