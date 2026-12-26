export type ExpiryState = "expired" | "expiring" | "valid" | "missing";

export const EXPIRING_SOON_DAYS = 30;

export function todayIsoDate(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function addDaysIso(days: number, now = new Date()) {
  const next = new Date(now);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function expiryState(
  expiryDate: string | null | undefined,
  status?: string | null,
  now = new Date()
): ExpiryState {
  if (status === "expired") return "expired";
  const day = expiryDate ? String(expiryDate).slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "missing";
  const today = todayIsoDate(now);
  if (day < today) return "expired";
  if (day <= addDaysIso(EXPIRING_SOON_DAYS, now)) return "expiring";
  return "valid";
}
