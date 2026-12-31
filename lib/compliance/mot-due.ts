import { driverAuthorityBucket, type AuthorityBucket } from "@/lib/document-intelligence/authority";

export type MotRule =
  | "tfl_6_months"
  | "tfl_grant_6_months"
  | "tfl_second_mot_complete"
  | "tfl_first_mot_after_exemption"
  | "tfl_new_exempt"
  | "hertsmere_annual"
  | "hertsmere_6_months"
  | "castle_point_annual"
  | "castle_point_6_months"
  | "castle_point_4_months"
  | "certificate_annual"
  | "needs_date_check"
  | "needs_rule_review";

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
  licenceGrantDate: string | null;
  operatorDue: string | null;
  complianceDue: string | null;
  exemptionUntil: string | null;
  exemptionReason: string | null;
  evidenceSource: string | null;
  secondMotDue: string | null;
  secondMotCompleted: boolean;
  exempt: boolean;
  needsDateCheck: boolean;
  needsRuleReview: boolean;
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

function emptyResult(partial: Partial<MotDueResult> & Pick<MotDueResult, "authority" | "rule">): MotDueResult {
  return {
    testDate: null,
    certificateExpiry: null,
    firstRegistrationDate: null,
    licenceGrantDate: null,
    operatorDue: null,
    complianceDue: null,
    exemptionUntil: null,
    exemptionReason: null,
    evidenceSource: null,
    secondMotDue: null,
    secondMotCompleted: false,
    exempt: false,
    needsDateCheck: false,
    needsRuleReview: false,
    ...partial,
  };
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
  let needsRuleReview = false;
  let exemptionUntil: string | null = null;
  let exemptionReason: string | null = null;
  let evidenceSource: string | null = null;
  let secondMotDue: string | null = null;
  let secondMotCompleted = false;

  if (authority === "TfL") {
    exemptionUntil = firstRegistrationDate ? addMonthsIso(firstRegistrationDate, 12) : null;
    evidenceSource = "Private Hire Vehicles (London PHV Licences) Regulations 2004, Schedule 1 paragraph 2; TfL inspection manual V20 March 2026";
    if (!firstRegistrationDate) {
      rule = "needs_date_check";
      operatorDue = null;
      needsDateCheck = true;
      exemptionReason = "First registration date is missing. Manufacture year is not used as first registration.";
    } else if (exemptionUntil && today < exemptionUntil) {
      rule = "tfl_new_exempt";
      operatorDue = exemptionUntil;
      exempt = true;
      exemptionReason =
        "London PHV: first MOT is not required while the vehicle was first registered within the 12 months ending with the evaluation date. Official sources also mention manufacture; first registration is the PHV regulatory date.";
    } else if (!licenceGrantDate) {
      rule = "needs_rule_review";
      operatorDue = null;
      needsDateCheck = true;
      needsRuleReview = true;
      exemptionReason =
        "MOT is required, but the current PHV grant date is missing. Issue date and start date are not treated as grant date.";
    } else {
      const motRequiredAtGrant = licenceGrantDate >= exemptionUntil!;
      if (motRequiredAtGrant) {
        secondMotDue = addMonthsIso(licenceGrantDate, 6);
        rule = "tfl_grant_6_months";
        if (testDate && testDate >= secondMotDue) {
          secondMotCompleted = true;
          rule = "tfl_second_mot_complete";
          operatorDue = certificateExpiry;
        } else {
          operatorDue = secondMotDue;
          needsDateCheck = !testDate;
        }
      } else {
        rule = "tfl_first_mot_after_exemption";
        exemptionReason =
          "The current licence was granted while MOT was not required. PHV licence condition 8(2) does not impose the rolling six-month MOT condition for that licence. The TfL inspection manual still requires MOT once the vehicle is more than 12 months old. Official inspection evidence or a current MOT is required before treating the vehicle as exempt or overdue.";
        if (testDate && exemptionUntil && testDate >= exemptionUntil && certificateExpiry && today <= certificateExpiry) {
          operatorDue = certificateExpiry;
        } else {
          rule = "needs_rule_review";
          operatorDue = null;
          needsDateCheck = true;
          needsRuleReview = true;
        }
      }
    }
  } else if (authority === "Hertsmere") {
    evidenceSource = "Hertsmere Hackney Carriage and Private Hire Licensing Policy 2025-2030, section 5.5";
    if (!firstRegistrationDate) {
      rule = "needs_date_check";
      operatorDue = null;
      needsDateCheck = true;
    } else if (yearsCompleted(firstRegistrationDate, today) < 6) {
      rule = "hertsmere_annual";
      operatorDue = intervalDue(testDate, 12) || certificateExpiry;
      needsDateCheck = !operatorDue;
    } else if (!licenceGrantDate) {
      rule = "needs_rule_review";
      operatorDue = null;
      needsDateCheck = true;
      needsRuleReview = true;
    } else {
      rule = "hertsmere_6_months";
      secondMotDue = addMonthsIso(licenceGrantDate, 6);
      if (testDate && testDate >= secondMotDue) {
        secondMotCompleted = true;
        operatorDue = certificateExpiry;
      } else {
        operatorDue = secondMotDue;
        needsDateCheck = !testDate;
      }
    }
  } else if (authority === "Castle Point") {
    evidenceSource = "Castle Point Hackney Carriage and Private Hire Licensing Policy 2022-2027, conditions 8.10-8.12";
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

  const complianceDue =
    needsRuleReview || needsDateCheck
      ? null
      : exempt
        ? operatorDue
        : earlierIsoDate(certificateExpiry, operatorDue);

  return emptyResult({
    authority,
    rule,
    testDate,
    certificateExpiry,
    firstRegistrationDate,
    licenceGrantDate,
    operatorDue,
    complianceDue,
    exemptionUntil,
    exemptionReason,
    evidenceSource,
    secondMotDue,
    secondMotCompleted,
    exempt,
    needsDateCheck,
    needsRuleReview,
  });
}

export function bestRecordField(
  record: { fields: Array<{ key: string; operational?: string | null; official?: string | null; confirmed: string | null; declared: string | null; extracted: string | null; staleOfficial?: boolean }> } | undefined,
  key: string
): string | null {
  const field = record?.fields.find((item) => item.key === key);
  if (!field) return null;
  if (field.operational) return field.operational;
  const official = field.staleOfficial ? null : field.official;
  return official || field.confirmed || field.declared || field.extracted || null;
}

export function formatMotRule(rule: MotRule | string | null | undefined): string {
  switch (rule) {
    case "tfl_6_months":
      return "TfL 6 months";
    case "tfl_grant_6_months":
      return "TfL second MOT 6 months from grant";
    case "tfl_second_mot_complete":
      return "TfL second MOT completed for this licence cycle";
    case "tfl_first_mot_after_exemption":
      return "TfL first MOT required after the 12-month exemption";
    case "tfl_new_exempt":
      return "TfL new vehicle exempt";
    case "hertsmere_annual":
      return "Hertsmere 12 months";
    case "hertsmere_6_months":
      return "Hertsmere second MOT 6 months from grant";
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
    case "needs_rule_review":
      return "Needs rule review";
    default:
      return "—";
  }
}
