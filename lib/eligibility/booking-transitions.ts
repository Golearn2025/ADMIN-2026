export const BOOKING_LEG_STATUSES = [
  "PENDING",
  "ASSIGNED",
  "ACCEPTED",
  "EN_ROUTE",
  "STARTED",
  "ARRIVED",
  "ONBOARD",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;

export type BookingLegStatus = (typeof BOOKING_LEG_STATUSES)[number];

const TERMINAL = new Set(["COMPLETED", "CANCELLED"]);

// Driver App contract: ASSIGNED/ACCEPTED -> EN_ROUTE -> ARRIVED -> ONBOARD -> COMPLETED.
// STARTED is the installed alternative for EN_ROUTE. IN_PROGRESS is the in-trip alias after ONBOARD.
const ALLOWED: Record<string, readonly string[]> = {
  PENDING: [],
  ASSIGNED: ["EN_ROUTE", "STARTED"],
  ACCEPTED: ["EN_ROUTE", "STARTED"],
  EN_ROUTE: ["ARRIVED"],
  STARTED: ["ARRIVED"],
  ARRIVED: ["ONBOARD"],
  ONBOARD: ["IN_PROGRESS", "COMPLETED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function normalizeBookingLegStatus(status: string | null | undefined) {
  return String(status || "").trim().toUpperCase();
}

export function isTerminalBookingStatus(status: string | null | undefined) {
  return TERMINAL.has(normalizeBookingLegStatus(status));
}

export function isIdempotentBookingRetry(current: string | null | undefined, requested: string | null | undefined) {
  const from = normalizeBookingLegStatus(current);
  const to = normalizeBookingLegStatus(requested);
  return Boolean(from) && from === to;
}

export function canTransitionBookingStatus(current: string | null | undefined, requested: string | null | undefined) {
  const from = normalizeBookingLegStatus(current);
  const to = normalizeBookingLegStatus(requested);
  if (!from || !to) return false;
  if (from === to) return true;
  if (TERMINAL.has(from)) return false;
  return (ALLOWED[from] || []).includes(to);
}

export function bookingTransitionError(current: string | null | undefined, requested: string | null | undefined) {
  const from = normalizeBookingLegStatus(current);
  const to = normalizeBookingLegStatus(requested);
  if (!BOOKING_LEG_STATUSES.includes(to as BookingLegStatus)) {
    return `Invalid status: ${requested}`;
  }
  if (isTerminalBookingStatus(from) && from !== to) {
    return `Status ${from} is terminal and cannot change.`;
  }
  if (!canTransitionBookingStatus(from, to)) {
    return `Transition from ${from || "unknown"} to ${to} is not allowed.`;
  }
  return null;
}
