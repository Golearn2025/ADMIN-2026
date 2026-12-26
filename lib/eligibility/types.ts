export type EligibilitySeverity = "block" | "review" | "info";

export type EligibilityReason = {
  code: string;
  severity: EligibilitySeverity;
  message: string;
};

export type DriverJobEligibility = {
  ok: boolean;
  blocking: boolean;
  driver_id?: string | null;
  vehicle_id?: string | null;
  leg_id?: string | null;
  reasons: EligibilityReason[];
};

export const ELIGIBILITY_REASON_LABELS: Record<string, string> = {
  DRIVER_REQUIRED: "A driver is required.",
  DRIVER_NOT_FOUND: "Driver account was not found.",
  ACCOUNT_INACTIVE: "Driver account is not active.",
  DRIVER_NOT_APPROVED: "Driver is not approved.",
  DRIVER_SUSPENDED_OR_INACTIVE: "Driver is suspended or inactive.",
  NO_ACTIVE_VEHICLE: "Driver has no active vehicle.",
  VEHICLE_NOT_ASSOCIATED: "Selected vehicle is not associated with this driver.",
  VEHICLE_INACTIVE: "Selected vehicle is not active.",
  MISSING_REQUIRED_DOCUMENTS: "Required documents are missing or not approved.",
  EXPIRED_REQUIRED_DOCUMENTS: "A required document has expired.",
  AUTHORITY_MISMATCH: "Driver and vehicle licensing authorities do not match.",
  MOT_EXEMPT: "MOT exemption applies.",
  MOT_OPERATOR_DUE_EXPIRED: "Operator MOT due date has passed.",
  INSURANCE_NOT_HIRE_AND_REWARD: "Insurance is confirmed without hire and reward cover.",
  INSURANCE_COVER_UNVERIFIED: "Hire and reward insurance cover is not yet verified.",
  VEHICLE_MODEL_MISMATCH: "Selected vehicle does not match the booking model.",
  VEHICLE_CATEGORY_MISMATCH: "Selected vehicle does not match the booking category.",
  DRIVER_ID_MISMATCH: "Driver identity cannot be substituted.",
};
