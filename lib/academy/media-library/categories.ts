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

export type AcademyMediaCategory = (typeof ACADEMY_MEDIA_CATEGORIES)[number];

export function isAcademyMediaCategory(value: unknown): value is AcademyMediaCategory {
  return typeof value === "string" && (ACADEMY_MEDIA_CATEGORIES as readonly string[]).includes(value);
}
