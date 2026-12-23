const LONDON = "Europe/London";

function londonYmd(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: LONDON,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDaysYmd(ymd: string, days: number): string {
  const [year, month, day] = ymd.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function londonOffsetMs(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: LONDON,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hour = value.hour === "24" ? 0 : Number(value.hour);
  const asUtc = Date.UTC(
    Number(value.year),
    Number(value.month) - 1,
    Number(value.day),
    hour,
    Number(value.minute),
    Number(value.second)
  );
  return asUtc - date.getTime();
}

function londonMidnightUtc(ymd: string): Date {
  const utcMidnight = new Date(`${ymd}T00:00:00Z`);
  const first = new Date(utcMidnight.getTime() - londonOffsetMs(utcMidnight));
  return new Date(utcMidnight.getTime() - londonOffsetMs(first));
}

export function londonDayBounds(now = new Date()): { startIso: string; endIso: string } {
  const today = londonYmd(now);
  return {
    startIso: londonMidnightUtc(today).toISOString(),
    endIso: londonMidnightUtc(addDaysYmd(today, 1)).toISOString(),
  };
}
