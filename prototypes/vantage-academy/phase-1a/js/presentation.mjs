import { QUESTIONS, INTEGRITY_SCENARIOS, SECTIONS, RATE_GROUPS } from "./definitions.mjs";
import { visibleQuestions } from "./conditions.mjs";
import { isAnswerComplete, integrityComplete } from "./validation.mjs";
import { formatGbpFromPence } from "./rates.mjs";

export const PROFILE_SECTIONS = SECTIONS.filter((section) => section.id !== "integrity");

export const RATE_PRESENTATION = [
  { id: "airport", label: "Airport Transfers", groupIds: ["airport"] },
  { id: "hourly", label: "Hourly Services", fieldIds: ["hourly_rate", "minimum_hourly_booking", "additional_hour"] },
  { id: "day", label: "Half Day & Full Day", fieldIds: ["half_day_5_hours", "full_day_10_hours"] },
  { id: "mileage", label: "Mileage", groupIds: ["mileage"] },
  { id: "additional", label: "Additional Charges", groupIds: ["waiting", "surcharges"] },
  { id: "special", label: "Special Conditions", groupIds: ["overnight"] },
];

export const AIRPORT_GROUPS = [
  { id: "heathrow", label: "Heathrow", locationIds: ["lhr_t2", "lhr_t3", "lhr_t4", "lhr_t5"] },
  { id: "gatwick", label: "Gatwick", locationIds: ["lgw_n", "lgw_s"] },
  { id: "london", label: "Other London airports", locationIds: ["lcy", "ltn", "stn"] },
  { id: "private", label: "Private aviation and FBOs", locationIds: ["fab", "bq_biggin", "nht", "other_fbo"] },
];

export const RATE_UNITS = {
  gbp: "",
  gbp_per_hour: "/ hour",
  gbp_per_mile: "/ mile",
};

export function fieldMeta(fieldId) {
  for (const group of RATE_GROUPS) {
    const field = (group.fields ?? []).find((item) => item.id === fieldId);
    if (field) return field;
  }
  return { id: fieldId, label: fieldId, unit: "gbp" };
}

export function presentationFields(block) {
  if (block.fieldIds) return block.fieldIds.map(fieldMeta);
  return (block.groupIds ?? []).flatMap((groupId) => {
    const group = RATE_GROUPS.find((item) => item.id === groupId);
    return [...(group?.fields ?? []), ...(group?.textFields ?? []).map((field) => ({ ...field, unit: "text" }))];
  });
}

export function formatRequestedRate(fieldId, pence) {
  const field = fieldMeta(fieldId);
  const amount = formatGbpFromPence(pence);
  if (amount === "—") return "Not entered";
  if (fieldId === "half_day_5_hours") return `${amount} / 5 hours`;
  if (fieldId === "full_day_10_hours") return `${amount} / 10 hours`;
  const unit = RATE_UNITS[field.unit] ?? "";
  return unit ? `${amount} ${unit}` : amount;
}

export function profileProgress(session) {
  const required = QUESTIONS.filter((question) => question.required);
  const done = required.filter((question) => isAnswerComplete(question, session.answers)).length;
  const integrityDone = integrityComplete(INTEGRITY_SCENARIOS, session.integrity) ? 1 : 0;
  const total = required.length + 1;
  return {
    done: done + integrityDone,
    total,
    percent: Math.round(((done + integrityDone) / total) * 100),
    remainingItems: total - (done + integrityDone),
  };
}

export function estimatedMinutes(session) {
  const remaining = profileProgress(session).remainingItems;
  if (remaining <= 0) return 0;
  return Math.max(4, remaining * 2);
}

export function sectionQuestionProgress(sectionId, answers, questionId) {
  const questions = visibleQuestions(QUESTIONS.filter((question) => question.sectionId === sectionId), answers);
  const index = Math.max(0, questions.findIndex((question) => question.id === questionId));
  return { index: index + 1, total: questions.length, questions };
}

export function greetingForHour(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
