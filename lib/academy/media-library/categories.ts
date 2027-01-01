/** Starting categories. Administrators manage their own list afterwards. */
export const ACADEMY_MEDIA_CATEGORIES = [
  "Brand Assets",
  "Chauffeurs",
  "Fleet",
  "Vehicle Interior",
  "Airports",
  "Hotels & Hospitality",
  "VIP & Corporate",
  "Training Scenarios",
  "Course Covers",
  "Certificates",
  "General",
] as const;

export type AcademyMediaCategory = string;

export type AcademyMediaCategoryRecord = { id: string; name: string; isDefault: boolean; archived: boolean };

export function isAcademyMediaCategory(value: unknown): value is AcademyMediaCategory {
  return typeof value === "string" && (ACADEMY_MEDIA_CATEGORIES as readonly string[]).includes(value);
}

export function normaliseCategoryName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  return name.length >= 2 && name.length <= 60 ? name : null;
}

export function defaultCategories(): AcademyMediaCategoryRecord[] {
  return ACADEMY_MEDIA_CATEGORIES.map((name) => ({ id: name, name, isDefault: name === "General", archived: false }));
}
