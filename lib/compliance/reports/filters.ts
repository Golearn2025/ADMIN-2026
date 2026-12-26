import { REPORT_TIMEZONE } from "../company";

export type DatePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom"
  | "all";

function londonYmd(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: REPORT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

function addDays(ymd: string, days: number) {
  const date = new Date(`${ymd}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekdayMondayBased(ymd: string) {
  const date = new Date(`${ymd}T12:00:00Z`);
  const day = date.getUTCDay();
  return day === 0 ? 6 : day - 1;
}

export function resolveDateRange(input: {
  preset?: string | null;
  from?: string | null;
  to?: string | null;
}): { preset: DatePreset; from: string | null; to: string | null } {
  const preset = (input.preset || "all") as DatePreset;
  const today = londonYmd();

  if (preset === "custom") {
    return { preset, from: input.from || null, to: input.to || null };
  }
  if (preset === "today") return { preset, from: today, to: today };
  if (preset === "yesterday") {
    const yesterday = addDays(today, -1);
    return { preset, from: yesterday, to: yesterday };
  }
  if (preset === "this_week") {
    const start = addDays(today, -weekdayMondayBased(today));
    return { preset, from: start, to: today };
  }
  if (preset === "last_week") {
    const thisMonday = addDays(today, -weekdayMondayBased(today));
    const lastMonday = addDays(thisMonday, -7);
    const lastSunday = addDays(thisMonday, -1);
    return { preset, from: lastMonday, to: lastSunday };
  }
  if (preset === "this_month") {
    return { preset, from: `${today.slice(0, 8)}01`, to: today };
  }
  if (preset === "last_month") {
    const firstThis = `${today.slice(0, 8)}01`;
    const lastPrev = addDays(firstThis, -1);
    return { preset, from: `${lastPrev.slice(0, 8)}01`, to: lastPrev };
  }
  if (preset === "this_year") {
    return { preset, from: `${today.slice(0, 4)}-01-01`, to: today };
  }
  return { preset: "all", from: null, to: null };
}

export function inDateRange(value: string | null | undefined, from: string | null, to: string | null) {
  if (!from && !to) return true;
  if (!value) return false;
  const ymd = value.slice(0, 10);
  if (from && ymd < from) return false;
  if (to && ymd > to) return false;
  return true;
}
