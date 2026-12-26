const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatUkDate(value: string | null | undefined, empty = "—"): string {
  if (!value) return empty;
  const iso = ISO_DATE_ONLY.exec(String(value).trim());
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/London",
  });
}

export function formatUkDateTime(value: string | null | undefined, empty = "—"): string {
  if (!value) return empty;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/London",
  });
}

export function looksLikeIsoDate(value: string | null | undefined): boolean {
  return Boolean(value && ISO_DATE.test(String(value).trim()));
}

export function londonTodayIso(base = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(base);
}

export function londonDatePlusDays(days: number, base = new Date()): string {
  const today = londonTodayIso(base);
  const [year, month, day] = today.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}

/** Accepts DD/MM/YYYY or YYYY-MM-DD and returns YYYY-MM-DD, or null if invalid. */
export function parseUkDateInput(value: string): string | null {
  const trimmed = value.trim();
  const uk = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (uk) {
    const day = uk[1].padStart(2, "0");
    const month = uk[2].padStart(2, "0");
    const year = uk[3];
    const iso = `${year}-${month}-${day}`;
    const date = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return null;
    if (date.getUTCDate() !== Number(day) || date.getUTCMonth() + 1 !== Number(month)) {
      return null;
    }
    return iso;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return null;
}
