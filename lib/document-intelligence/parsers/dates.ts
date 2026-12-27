const MONTHS: Record<string, string> = {
  january: "01",
  jan: "01",
  february: "02",
  feb: "02",
  march: "03",
  mar: "03",
  april: "04",
  apr: "04",
  may: "05",
  june: "06",
  jun: "06",
  july: "07",
  jul: "07",
  august: "08",
  aug: "08",
  september: "09",
  sep: "09",
  sept: "09",
  october: "10",
  oct: "10",
  november: "11",
  nov: "11",
  december: "12",
  dec: "12",
};

const MONTH_NAME =
  "(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)";
const DATE_TOKEN =
  `(\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[\\/.\\-]\\d{1,2}[\\/.\\-]\\d{4}|\\d{1,2}\\s+\\d{1,2}\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH_NAME}\\s+\\d{4}|${MONTH_NAME}\\s+\\d{1,2}(?:st|nd|rd|th)?\\s+\\d{4})`;

function pad(value: string) {
  return value.padStart(2, "0");
}

function isoDate(year: string, month: string, day: string) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function parseUkDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value
    .replace(/,/g, " ")
    .replace(/\b(\d{1,2})(st|nd|rd|th)\b/gi, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return isoDate(iso[1], iso[2], iso[3]);

  const numeric = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/.exec(text);
  if (numeric) return isoDate(numeric[3], numeric[2], numeric[1]);

  const spaced = /^(\d{1,2})\s+(\d{1,2})\s+(\d{4})$/.exec(text);
  if (spaced) return isoDate(spaced[3], spaced[2], spaced[1]);

  const dayMonth = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/.exec(text);
  if (dayMonth) {
    const month = MONTHS[dayMonth[2].toLowerCase()];
    return month ? isoDate(dayMonth[3], month, dayMonth[1]) : null;
  }

  const monthDay = /^([A-Za-z]{3,9})\s+(\d{1,2})\s+(\d{4})/.exec(text);
  if (monthDay) {
    const month = MONTHS[monthDay[1].toLowerCase()];
    return month ? isoDate(monthDay[3], month, monthDay[2]) : null;
  }

  return null;
}

export function findDates(text: string): string[] {
  const dates: string[] = [];
  const pattern = new RegExp(DATE_TOKEN, "gi");
  let match = pattern.exec(text);
  while (match) {
    const parsed = parseUkDate(match[1]);
    if (parsed) dates.push(parsed);
    if (!match[0]) pattern.lastIndex += 1;
    match = pattern.exec(text);
  }
  return dates;
}

export function firstDateAfter(text: string, label: RegExp): string | null {
  const match = label.exec(text);
  if (!match || match.index == null) return null;
  const after = text.slice(match.index + match[0].length, match.index + match[0].length + 80);
  const foundAfter = findDates(after)[0];
  if (foundAfter) return foundAfter;
  const before = text.slice(Math.max(0, match.index - 48), match.index);
  const foundBefore = findDates(before);
  return foundBefore[foundBefore.length - 1] ?? null;
}

export function datesAfter(text: string, label: RegExp, limit = 2): string[] {
  const match = label.exec(text);
  if (!match || match.index == null) return [];
  const window = text.slice(match.index + match[0].length, match.index + match[0].length + 120);
  return findDates(window).slice(0, limit);
}
