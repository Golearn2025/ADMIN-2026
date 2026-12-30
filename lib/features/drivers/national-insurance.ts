/**
 * UK National Insurance Number helpers.
 * Format validation does not prove ownership or official verification.
 * Canonical storage remains compliance_driver_register.national_insurance_number.
 */

const DISALLOWED_FIRST = new Set(["D", "F", "I", "Q", "U", "V"]);
const DISALLOWED_SECOND = new Set(["D", "F", "I", "O", "Q", "U", "V"]);
const DISALLOWED_PREFIXES = new Set(["BG", "GB", "NK", "KN", "TN", "NT", "ZZ"]);
const SUFFIXES = new Set(["A", "B", "C", "D"]);

export type NationalInsuranceStatus = "missing" | "declared" | "review_required";

export function compactNationalInsuranceNumber(value: string | null | undefined): string {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function formatNationalInsuranceNumber(value: string | null | undefined): string {
  const compact = compactNationalInsuranceNumber(value);
  if (compact.length !== 9) return compact;
  return `${compact.slice(0, 2)} ${compact.slice(2, 4)} ${compact.slice(4, 6)} ${compact.slice(6, 8)} ${compact.slice(8)}`;
}

export function isValidNationalInsuranceNumber(value: string | null | undefined): boolean {
  const compact = compactNationalInsuranceNumber(value);
  if (!/^[A-Z]{2}\d{6}[A-Z]$/.test(compact)) return false;
  const first = compact[0];
  const second = compact[1];
  const prefix = compact.slice(0, 2);
  const suffix = compact[8];
  if (DISALLOWED_FIRST.has(first) || DISALLOWED_SECOND.has(second)) return false;
  if (DISALLOWED_PREFIXES.has(prefix)) return false;
  return SUFFIXES.has(suffix);
}

export function maskNationalInsuranceNumber(value: string | null | undefined): string | null {
  const compact = compactNationalInsuranceNumber(value);
  if (!compact) return null;
  if (compact.length < 3) return "** ** ** ** *";
  return `${compact.slice(0, 2)} ** ** ** ${compact.slice(-1)}`;
}

export function nationalInsuranceStatus(input: {
  number?: string | null;
  reviewRequired?: boolean | null;
}): NationalInsuranceStatus {
  if (input.reviewRequired) return "review_required";
  if (compactNationalInsuranceNumber(input.number)) return "declared";
  return "missing";
}

export function sanitizeNationalInsuranceForLogs(value: unknown): string {
  if (value == null || value === "") return "[nino:empty]";
  return "[nino:redacted]";
}
