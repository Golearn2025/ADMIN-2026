import { formatUkDate } from "@/lib/utils/uk-date";
type MotDisplayInput = {
  rule?: string | null;
  operatorDue?: string | null;
  exempt?: boolean;
  needsRuleReview?: boolean;
  needsDateCheck?: boolean;
  firstRegistrationDate?: string | null;
  exemptionReason?: string | null;
};

function pendingDeadline(mot: MotDisplayInput) {
  return Boolean(
    mot.needsRuleReview ||
      mot.needsDateCheck ||
      mot.rule === "needs_rule_review" ||
      mot.rule === "needs_date_check"
  );
}

export function motOperatorDeadlineUnknown(mot: MotDisplayInput | null | undefined) {
  if (!mot) return false;
  if (mot.exempt) return false;
  return mot.operatorDue == null && pendingDeadline(mot);
}

export function formatMotOperatorDeadline(mot: MotDisplayInput | null | undefined) {
  if (!mot) return "—";
  if (mot.exempt) {
    return mot.operatorDue ? formatUkDate(mot.operatorDue) : "MOT currently not required";
  }
  if (mot.operatorDue) return formatUkDate(mot.operatorDue);
  if (pendingDeadline(mot)) return "Pending verification";
  return "—";
}

export function motOperatorDeadlineReason(mot: MotDisplayInput | null | undefined) {
  if (!mot) return null;
  if (mot.exemptionReason) return mot.exemptionReason;
  if (mot.needsRuleReview || mot.rule === "needs_rule_review") {
    return "Current PHV licence grant date is missing or unconfirmed";
  }
  if (mot.needsDateCheck || mot.rule === "needs_date_check") {
    return "The MOT operator deadline cannot be calculated from the confirmed dates";
  }
  return null;
}

export function motRequiredAction(mot: MotDisplayInput | null | undefined) {
  if (!mot) return null;
  if (mot.needsRuleReview || mot.rule === "needs_rule_review") return "Review PHV grant date";
  if ((mot.needsDateCheck || mot.rule === "needs_date_check") && !mot.firstRegistrationDate) {
    return "Review V5C first registration date";
  }
  if (mot.needsDateCheck || mot.rule === "needs_date_check") return "Review MOT dates";
  return null;
}
