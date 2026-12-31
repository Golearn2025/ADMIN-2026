import {
  QUESTIONS, INTEGRITY_SCENARIOS, LANGUAGE_OPTIONS, LANGUAGE_PROFICIENCY,
  AIRPORT_LOCATIONS, AIRPORT_LEVELS, VEHICLE_CATEGORIES, WEEK_DAYS, DAY_PERIODS,
} from "./definitions.mjs";
import { formatRequestedRate } from "./presentation.mjs";

const STATUS = {
  not_started: "Not started",
  in_progress: "In progress",
  submitted: "Submitted",
  reviewed: "Reviewed",
  requires_review: "Requires review",
  not_submitted: "Not submitted",
  clear: "Clear",
  operator: "Operator rates",
  own: "Own rates",
  industry: "Operator rates",
  years_1_2: "1–2 years",
  years_3_4: "3–4 years",
  years_5_9: "5–9 years",
  years_10_14: "10–14 years",
  years_15_plus: "15+ years",
  executive: "Executive",
  luxury: "Luxury",
  elite: "Elite",
  suv: "SUV",
  elite_suv: "Elite SUV",
  mpv: "MPV",
  sprinter: "Sprinter",
  jet: "Jet Class",
  en: "English",
  fr: "French",
  ro: "Romanian",
  airport_transfers: "Airport transfers",
  corporate_travel: "Corporate travel",
  vip_red_carpet: "VIP and red carpet",
};

export function humanLabel(value) {
  if (value == null || value === "") return "Unavailable";
  if (STATUS[value]) return STATUS[value];
  const language = LANGUAGE_OPTIONS.find((item) => item.id === value);
  if (language) return language.label;
  const vehicle = VEHICLE_CATEGORIES.find((item) => item.id === value);
  if (vehicle) return vehicle.name;
  return String(value).replaceAll("_", " ");
}

export function optionLabel(questionId, optionId) {
  const question = QUESTIONS.find((item) => item.id === questionId);
  const option = question?.options?.find((item) => item.id === optionId);
  return option?.label ?? humanLabel(optionId);
}

export function formatAnswer(questionId, answers) {
  const question = QUESTIONS.find((item) => item.id === questionId);
  const value = answers?.[questionId];
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) return "Unavailable";
  if (!question) return "Declared";
  if (question.type === "single") return optionLabel(questionId, value);
  if (["multiple", "max_three", "ranking"].includes(question.type)) {
    const labels = value.map((id) => optionLabel(questionId, id));
    if (value.includes("other") && answers[`${questionId}_other`]) labels.push(answers[`${questionId}_other`]);
    return question.type === "ranking" ? labels.join(" → ") : labels.join(", ");
  }
  if (question.type === "text") return String(value);
  if (question.type === "languages") {
    return value.map((item) => {
      const language = LANGUAGE_OPTIONS.find((entry) => entry.id === item.id)?.label ?? humanLabel(item.id);
      const level = LANGUAGE_PROFICIENCY.find((entry) => entry.id === item.proficiency)?.label ?? "Level not stated";
      return `${language} · ${level}`;
    }).join("; ");
  }
  if (question.type === "ratings") {
    return question.categories.map((category) => `${category.label}: ${value[category.id] ?? "Unavailable"}`).join("; ");
  }
  if (question.type === "airports") {
    return AIRPORT_LOCATIONS.map((location) => {
      const level = AIRPORT_LEVELS.find((item) => item.id === value[location.id])?.label ?? "Unavailable";
      return `${location.label}: ${level}`;
    }).join("; ");
  }
  if (question.type === "location") return `${value.town || "Town unavailable"} · ${value.district || "District unavailable"}`;
  if (question.type === "availability") {
    if (value.flexible) return "Flexible — any day and period";
    return WEEK_DAYS.map((day) => {
      const periods = (value.days?.[day.id] ?? []).map((id) => DAY_PERIODS.find((item) => item.id === id)?.label ?? id);
      return periods.length ? `${day.label}: ${periods.join(", ")}` : null;
    }).filter(Boolean).join("; ") || "Unavailable";
  }
  if (question.type === "qualifications") {
    const selected = value.selected ?? [];
    if (!selected.length) return "Unavailable";
    return selected.map((id) => optionLabel("q06", id)).join(", ");
  }
  if (question.type === "rates") {
    if (value.ratePreference === "operator" || value.ratePreference === "industry") return "Operator-provided rates";
    if (value.ratePreference === "own") {
      const cats = (value.vehicleCategoryIds ?? []).map(humanLabel).join(", ") || "No vehicle category";
      return `Own requested rates · ${cats}`;
    }
    return "In progress";
  }
  return "Declared";
}

export function integrityChoiceLabel(scenarioId, choice) {
  const scenario = INTEGRITY_SCENARIOS.find((item) => item.id === scenarioId);
  return scenario?.options.find((item) => item.id === choice)?.label ?? "Unavailable";
}

export function rateLines(rates, categoryId) {
  const categoryRates = rates?.ratesByCategory?.[categoryId] ?? {};
  return Object.entries(categoryRates)
    .filter(([, amount]) => typeof amount === "number")
    .map(([fieldId, amount]) => ({ fieldId, label: fieldId, display: formatRequestedRate(fieldId, amount) }));
}
