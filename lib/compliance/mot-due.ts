import { driverAuthorityBucket, type AuthorityBucket } from "@/lib/document-intelligence/authority";

export type MotRule =
  | "tfl_6_months"
  | "tfl_new_exempt"
  | "hertsmere_annual"
  | "hertsmere_6_months"
  | "castle_point_annual"
  | "castle_point_6_months"
  | "castle_point_4_months"
  | "certificate_annual"
  | "needs_date_check";

export type MotDueInput = {
  driverAuthority?: string | null;
  vehicleAuthority?: string | null;
  testDate?: string | null;
  certificateExpiry?: string | null;
  firstRegistrationDate?: string | null;
  licenceGrantDate?: string | null;
  today?: string;
};

export type MotDueResult = {
  authority: AuthorityBucket;
  rule: MotRule;
  testDate: string | null;
  certificateExpiry: string | null;
  firstRegistrationDate: string | null;
  operatorDue: string | null;
  complianceDue: string | null;
  exempt: boolean;
  needsDateCheck: boolean;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function londonToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function asIsoDate(value: string | null | undefined): string | null {
  const day = String(value || "").trim().slice(0, 10);
  return ISO_DATE.test(day) ? day : null;
}

export function addMonthsIso(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate();
  const nextDay = Math.min(day, lastDay);
  return `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}`;
}

export function earlierIsoDate(left: string | null, right: string | null): string | null {
  if (left && right) return left <= right ? left : right;
  return left || right;
}

function yearsCompleted(from: string, today: string): number {
  let years = Number(today.slice(0, 4)) - Number(from.slice(0, 4));
  if (today.slice(5) < from.slice(5)) years -= 1;
  return years;
}

function intervalDue(testDate: string | null, months: number): string | null {
  return testDate ? addMonthsIso(testDate, months) : null;
}

export function resolveMotOperatorDue(input: MotDueInput): MotDueResult {
  const today = asIsoDate(input.today) || londonToday();
  const testDate = asIsoDate(input.testDate);
  const certificateExpiry = asIsoDate(input.certificateExpiry);
  const firstRegistrationDate = asIsoDate(input.firstRegistrationDate);
  const licenceGrantDate = asIsoDate(input.licenceGrantDate);
  const authority = driverAuthorityBucket(input.driverAuthority, input.vehicleAuthority);

  let rule: MotRule = "certificate_annual";
  let operatorDue: string | null = certificateExpiry;
  let exempt = false;
  let needsDateCheck = false;

  if (authority === "TfL") {
    const exemptionEnds = firstRegistrationDate ? addMonthsIso(firstRegistrationDate, 12) : null;
    if (exemptionEnds && today < exemptionEnds) {
      rule = "tfl_new_exempt";
      operatorDue = exemptionEnds;
      exempt = true;
    } else if (testDate) {
      rule = "tfl_6_months";
      operatorDue = addMonthsIso(testDate, 6);
    } else {
      rule = "needs_date_check";
      operatorDue = null;
      needsDateCheck = true;
    }
  } else if (authority === "Hertsmere") {
    if (!firstRegistrationDate) {
      rule = "needs_date_check";
      operatorDue = null;
      needsDateCheck = true;
    } else if (yearsCompleted(firstRegistrationDate, today) < 6) {
      rule = "hertsmere_annual";
      operatorDue = intervalDue(testDate, 12) || certificateExpiry;
      needsDateCheck = !operatorDue;
    } else {
      rule = "hertsmere_6_months";
      operatorDue = intervalDue(testDate, 6);
      needsDateCheck = !operatorDue;
    }
  } else if (authority === "Castle Point") {
    if (!firstRegistrationDate) {
      rule = "needs_date_check";
      operatorDue = null;
      needsDateCheck = true;
    } else {
      const age = yearsCompleted(firstRegistrationDate, today);
      if (age <= 7) {
        rule = "castle_point_annual";
        operatorDue = intervalDue(testDate, 12) || certificateExpiry;
      } else if (age <= 10) {
        rule = "castle_point_6_months";
        operatorDue = intervalDue(testDate, 6);
      } else {
        rule = "castle_point_4_months";
        operatorDue = intervalDue(testDate, 4);
      }
      needsDateCheck = !operatorDue;
    }
  } else if (!certificateExpiry) {
    rule = "needs_date_check";
    needsDateCheck = true;
  }

  const complianceDue = exempt
    ? operatorDue
    : earlierIsoDate(certificateExpiry, operatorDue);

  return {
    authority,
    rule,
    testDate,
    certificateExpiry,
    firstRegistrationDate,
    operatorDue,
    complianceDue,
    exempt,
    needsDateCheck,
  };
}

export function bestRecordField(
  record: { fields: Array<{ key: string; operational?: string | null; official?: string | null; confirmed: string | null; declared: string | null; extracted: string | null; staleOfficial?: boolean }> } | undefined,
  key: string
): string | null {
  const field = record?.fields.find((item) => item.key === key);
  if (!field) return null;
  if (field.operational) return field.operational;
  const official = field.staleOfficial ? null : field.official;
  return official || field.confirmed || field.declared || null;
}

export function formatMotRule(rule: MotRule | string | null | undefined): string {
  switch (rule) {
    case "tfl_6_months":
      return "TfL 6 months";
    case "tfl_new_exempt":
      return "TfL new vehicle exempt";
    case "hertsmere_annual":
      return "Hertsmere 12 months";
    case "hertsmere_6_months":
      return "Hertsmere 6 months";
    case "castle_point_annual":
      return "Castle Point 12 months";
    case "castle_point_6_months":
      return "Castle Point 6 months";
    case "castle_point_4_months":
      return "Castle Point 4 months";
    case "certificate_annual":
      return "Certificate expiry";
    case "needs_date_check":
      return "Needs date check";
    default:
      return "—";
  }
}
