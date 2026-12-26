export function protectSpreadsheetCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  if (/^[=+\-@]/.test(text)) return `'${text}`;
  return text;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const encode = (value: unknown) => {
    const text = protectSpreadsheetCell(value);
    if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  };
  return [headers.map(encode).join(","), ...rows.map((row) => row.map(encode).join(","))].join("\n");
}

export const TFL_WEEKLY_DRIVER_CSV_HEADERS = [
  "Private Hire Licence Number",
  "Forename",
  "Surname",
] as const;

export const TFL_WEEKLY_VEHICLE_CSV_HEADERS = [
  "Vehicle Registration Mark",
  "Vehicle Make",
  "Vehicle Licence Number",
] as const;
