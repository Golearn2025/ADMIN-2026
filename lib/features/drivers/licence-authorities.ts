export const LICENCE_AUTHORITIES = [
  "TfL",
  "Castle Point",
  "Hertsmere",
  "Other",
] as const;

export type LicenceAuthorityOption = (typeof LICENCE_AUTHORITIES)[number];

export function isKnownLicenceAuthority(
  value: string | null | undefined
): value is Exclude<LicenceAuthorityOption, "Other"> {
  return value === "TfL" || value === "Castle Point" || value === "Hertsmere";
}

export function formatLicenceLine(
  authority: string | null | undefined,
  number: string | null | undefined
): string | null {
  const a = authority?.trim() || "";
  const n = number?.trim() || "";
  if (!a && !n) return null;
  if (a && n) return `${a} · ${n}`;
  return a || n;
}
