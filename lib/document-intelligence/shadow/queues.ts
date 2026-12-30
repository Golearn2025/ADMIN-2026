import type { ExceptionCategory, ShadowException } from "./types";

export const ADMIN_QUEUES = [
  "SYSTEM_ISSUE",
  "DRIVER_ACTION_REQUIRED",
  "OFFICIAL_VERIFICATION_REQUIRED",
  "ADMIN_REVIEW_REQUIRED",
] as const;

export const PHASE5_WORK_QUEUES = [
  "AUTO_APPROVED",
  "ADMIN_REVIEW",
  "DRIVER_ACTION",
  "OFFICIAL_VERIFICATION",
  "SYSTEM_ISSUES",
  "PHOTO_APPROVAL",
  "OPTIONAL_OR_OCR_LIMITATION",
] as const;

export type AdminQueue = (typeof ADMIN_QUEUES)[number];

const CATEGORY_QUEUE: Record<ExceptionCategory, AdminQueue> = {
  processing_failure: "SYSTEM_ISSUE",
  unreadable_document: "SYSTEM_ISSUE",
  unknown_template: "SYSTEM_ISSUE",
  missing_page: "DRIVER_ACTION_REQUIRED",
  wrong_document: "DRIVER_ACTION_REQUIRED",
  optional_supporting_document: "DRIVER_ACTION_REQUIRED",
  external_verification_required: "OFFICIAL_VERIFICATION_REQUIRED",
  insurance_coverage_unclear: "OFFICIAL_VERIFICATION_REQUIRED",
  missing_required_information: "ADMIN_REVIEW_REQUIRED",
  critical_field_mismatch: "ADMIN_REVIEW_REQUIRED",
  contradiction_with_confirmed_value: "ADMIN_REVIEW_REQUIRED",
};

export function queueForCategory(category: ExceptionCategory): AdminQueue {
  return CATEGORY_QUEUE[category];
}

export function queuesForExceptions(exceptions: ShadowException[]): AdminQueue[] {
  return [...new Set(exceptions.map((item) => queueForCategory(item.category)))];
}

export function primaryQueue(exceptions: ShadowException[]): AdminQueue | null {
  const queues = queuesForExceptions(exceptions);
  for (const queue of ADMIN_QUEUES) {
    if (queues.includes(queue)) return queue;
  }
  return null;
}

export function dataCheckStatus(input: {
  extractionStatus: string;
  exceptions: ShadowException[];
  adminConfirmed: boolean;
}): string {
  if (input.extractionStatus === "UNREADABLE" || input.extractionStatus === "PROCESSING_ERROR") {
    return "System issue";
  }
  if (input.exceptions.some((item) => item.category === "wrong_document")) return "Wrong document";
  if (input.exceptions.some((item) => item.category === "optional_supporting_document")) {
    return "Optional supporting document";
  }
  if (input.exceptions.some((item) => item.category === "contradiction_with_confirmed_value")) {
    return "Confirmed value conflict";
  }
  if (input.exceptions.some((item) => item.category === "missing_required_information")) {
    return "Missing required";
  }
  if (input.exceptions.some((item) => item.category === "critical_field_mismatch")) return "Mismatch";
  if (input.exceptions.some((item) => item.category === "external_verification_required")) {
    return input.extractionStatus === "EXTRACTED" ? "OCR extracted · DVLA pending" : "Official verification";
  }
  if (input.extractionStatus === "EXTRACTED") return "OCR extracted";
  return "Needs review";
}
