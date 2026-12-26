import type { FieldValue } from "./types";

const PLATE_KEYS = new Set([
  "vehicle_registration",
  "covered_vehicle_registrations",
]);

const DATE_KEYS = new Set([
  "expiry_date",
  "issue_date",
  "date_of_birth",
  "test_date",
  "first_registration_date",
  "policy_start_date",
  "licence_start_date",
]);

export function collapseText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeRegistration(value: string): string {
  return collapseText(value).toUpperCase().replace(/[\s-]+/g, "");
}

export function normalizeDateValue(value: string): string | null {
  const raw = collapseText(value);
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const uk = raw.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (!uk) return null;
  const day = uk[1].padStart(2, "0");
  const month = uk[2].padStart(2, "0");
  return `${uk[3]}-${month}-${day}`;
}

export function normalizeMakeModel(value: string): string {
  return collapseText(value)
    .toUpperCase()
    .replace(/[-_/]+/g, " ")
    .replace(/\s+/g, " ");
}

export function normaliseComparable(
  value: FieldValue,
  key?: string
): string | null {
  if (!value) return null;
  const raw = collapseText(value);
  if (!raw) return null;
  if (key && PLATE_KEYS.has(key)) return normalizeRegistration(raw);
  if (key && DATE_KEYS.has(key)) return normalizeDateValue(raw) || raw.toUpperCase();
  if (key === "vehicle_make" || key === "vehicle_model") return normalizeMakeModel(raw);
  return raw.toUpperCase();
}

export function looksUnreadable(value: FieldValue): boolean {
  const raw = String(value || "").trim();
  if (!raw) return false;
  if (raw.length <= 2) return true;
  return /^(please note|the holder|further|to|n\/a|unknown|unreadable)$/i.test(raw);
}
