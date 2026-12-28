import { pickReportingValue } from "../comparison";
import type {
  StructuredFields,
  TflWeeklyDriverRecord,
  TflWeeklyVehicleRecord,
} from "../types";

export const TFL_WEEKLY_DRIVER_FIELDS = [
  { key: "licence_number", label: "Private Hire Driver Licence Number" },
  { key: "forenames", label: "Forename" },
  { key: "surname", label: "Surname" },
] as const;

export const TFL_WEEKLY_VEHICLE_FIELDS = [
  { key: "vehicle_registration", label: "Vehicle Registration Mark" },
  { key: "vehicle_make", label: "Vehicle Make" },
  { key: "licence_number", label: "Private Hire Vehicle Licence Number" },
] as const;

export function buildTflWeeklyDriverRecord(input: {
  driverId: string;
  confirmed: StructuredFields;
  declared: StructuredFields;
  official?: StructuredFields;
}): TflWeeklyDriverRecord {
  const fields = TFL_WEEKLY_DRIVER_FIELDS.map((field) => {
    const value = pickReportingValue(
      input.confirmed[field.key] ?? null,
      input.declared[field.key] ?? null,
      input.official?.[field.key] ?? null
    );
    return {
      key: field.key,
      label: field.label,
      value,
      missing: !value,
    };
  });

  return {
    driverId: input.driverId,
    included: true,
    fields,
    errors: fields
      .filter((field) => field.missing)
      .map((field) => `Missing ${field.label}`),
  };
}

export function buildTflWeeklyVehicleRecord(input: {
  vehicleId: string;
  driverId: string;
  confirmed: StructuredFields;
  declared: StructuredFields;
  official?: StructuredFields;
}): TflWeeklyVehicleRecord {
  const fields = TFL_WEEKLY_VEHICLE_FIELDS.map((field) => {
    const value = pickReportingValue(
      input.confirmed[field.key] ?? null,
      input.declared[field.key] ?? null,
      input.official?.[field.key] ?? null
    );
    return {
      key: field.key,
      label: field.label,
      value,
      missing: !value,
    };
  });

  return {
    vehicleId: input.vehicleId,
    driverId: input.driverId,
    included: true,
    fields,
    errors: fields
      .filter((field) => field.missing)
      .map((field) => `Missing ${field.label}`),
  };
}
