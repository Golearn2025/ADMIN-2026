export const BOOKING_VIEWS = ["today", "upcoming", "all"] as const;
export type BookingView = (typeof BOOKING_VIEWS)[number];

export const LIVE_TRIP_STATUSES = [
  "EN_ROUTE",
  "ARRIVED",
  "STARTED",
  "ONBOARD",
  "IN_PROGRESS",
] as const;

export const SORT_COLUMNS = {
  reference: "reference",
  type: "scheduled_at",
  customer: "customer_last_name",
  driver: "driver_name",
  status: "status",
  payment: "latest_payment_status",
  scheduled_at: "scheduled_at",
  created_at: "created_at",
} as const;

export type BookingSortKey = keyof typeof SORT_COLUMNS;

export function readBookingView(value: string | null): BookingView {
  return BOOKING_VIEWS.includes(value as BookingView) ? (value as BookingView) : "today";
}

export function readSortKey(value: string | null): BookingSortKey | "" {
  if (!value) return "";
  return value in SORT_COLUMNS ? (value as BookingSortKey) : "";
}

export function defaultSort(view: BookingView): { key: BookingSortKey; dir: "asc" | "desc" } {
  if (view === "all") return { key: "scheduled_at", dir: "desc" };
  return { key: "scheduled_at", dir: "asc" };
}
