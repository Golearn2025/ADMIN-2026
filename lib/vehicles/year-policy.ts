export const VEHICLE_AGE_POLICY_TIMEZONE = "Europe/London";
export const LEGACY_MAX_AGE_YEARS_THROUGH_2026 = 3;
export const FOUR_CALENDAR_YEAR_POLICY_START_YEAR = 2027;
export const FOUR_CALENDAR_YEAR_LOOKBACK = 4;

export type VehicleAgePolicyName = "legacy-3-year" | "four-calendar-year";

export interface VehicleYearBounds {
  asOfYear: number;
  minYear: number;
  maxYear: number;
  lookbackYears: number;
  policy: VehicleAgePolicyName;
}

export function londonCalendarYear(asOf: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: VEHICLE_AGE_POLICY_TIMEZONE,
      year: "numeric",
    }).format(asOf)
  );
}

export function vehicleYearLookback(asOfYear: number): number {
  return asOfYear >= FOUR_CALENDAR_YEAR_POLICY_START_YEAR
    ? FOUR_CALENDAR_YEAR_LOOKBACK
    : LEGACY_MAX_AGE_YEARS_THROUGH_2026;
}

export function acceptedVehicleYearBounds(asOf: Date = new Date()): VehicleYearBounds {
  const asOfYear = londonCalendarYear(asOf);
  const lookbackYears = vehicleYearLookback(asOfYear);
  return {
    asOfYear,
    minYear: asOfYear - lookbackYears,
    maxYear: asOfYear,
    lookbackYears,
    policy: asOfYear >= FOUR_CALENDAR_YEAR_POLICY_START_YEAR ? "four-calendar-year" : "legacy-3-year",
  };
}

export function acceptedVehicleYears(asOf: Date = new Date()): number[] {
  const { minYear, maxYear } = acceptedVehicleYearBounds(asOf);
  const years: number[] = [];
  for (let year = maxYear; year >= minYear; year -= 1) {
    years.push(year);
  }
  return years;
}

export function isAcceptedVehicleYear(year: number, asOf: Date = new Date()): boolean {
  if (!Number.isInteger(year)) return false;
  const { minYear, maxYear } = acceptedVehicleYearBounds(asOf);
  return year >= minYear && year <= maxYear;
}

export function vehicleYearValidationMessage(asOf: Date = new Date()): string {
  const { minYear, maxYear, policy } = acceptedVehicleYearBounds(asOf);
  if (policy === "legacy-3-year") {
    return `Year must be between ${minYear} and ${maxYear}`;
  }
  return `Year must be between ${minYear} and ${maxYear} under the four-calendar-year policy`;
}

export function yearsForVehicleEdit(existingYear: number | null | undefined, asOf: Date = new Date()): number[] {
  const years = acceptedVehicleYears(asOf);
  if (typeof existingYear === "number" && Number.isInteger(existingYear) && !years.includes(existingYear)) {
    return [existingYear, ...years];
  }
  return years;
}

export function canKeepExistingVehicleYear(
  nextYear: number,
  existingYear: number | null | undefined,
  asOf: Date = new Date()
): boolean {
  if (isAcceptedVehicleYear(nextYear, asOf)) return true;
  return typeof existingYear === "number" && nextYear === existingYear;
}
