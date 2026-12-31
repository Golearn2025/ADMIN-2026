export function parsePoundsToPence(raw) {
  const trimmed = String(raw ?? "").trim().replace(/[£,\s]/g, "");
  if (!trimmed) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * 100);
}

export function penceToGbpInput(value) {
  return typeof value === "number" ? (value / 100).toFixed(2) : "";
}

export function formatGbpFromPence(value) {
  if (typeof value !== "number") return "—";
  return `£${(value / 100).toFixed(2)}`;
}

export function deriveFromHourly(current, hourlyPence) {
  const next = { ...(current ?? {}) };
  if (hourlyPence === null) return next;
  const fillIfEmpty = (fieldId, value) => {
    if (next[fieldId] === null || next[fieldId] === undefined) next[fieldId] = value;
  };
  fillIfEmpty("additional_hour", hourlyPence);
  fillIfEmpty("half_day_5_hours", hourlyPence * 5);
  fillIfEmpty("full_day_10_hours", hourlyPence * 10);
  return next;
}

export function ratesStatus(answer) {
  if (!answer) return "Not started";
  if (answer.ratePreference === "operator" || answer.ratePreference === "industry") return "Operator rates";
  if (answer.ratePreference === "own") {
    const cats = answer.vehicleCategoryIds ?? [];
    const hasAny = cats.some((cat) =>
      Object.values(answer.ratesByCategory?.[cat] ?? {}).some((value) => typeof value === "number" && value > 0)
    );
    return hasAny ? "Own rates entered" : "Categories selected";
  }
  return "In progress";
}
