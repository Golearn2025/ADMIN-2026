import type { ReviewIssue, WorkQueueGroup } from "./review-engine";
import { classifyBlocker, listKnownBlockerCodes } from "@/lib/eligibility/blocker-catalog";

export type WorkQueueHrefRow = {
  driverId: string;
  vehicleId?: string | null;
  photosOnly?: boolean;
  needsPhotoUpload?: boolean;
  needsOfficialVerification?: boolean;
  needsAdminIntervention?: boolean;
  needsDriverUpload?: boolean;
  workQueueBucket?: string;
  restrictionReasons?: string[];
  primaryProblemDocumentId?: string | null;
  primaryProblemDocumentType?: string | null;
  primaryReasonCode?: string | null;
};

export type FleetIdentitySearchRow = {
  driverCode?: string | null;
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
  vehicleRegistration?: string | null;
  vehicleMakeModel?: string | null;
};

export type ProblemDocumentRef = {
  id?: string | null;
  document_type?: string | null;
  file_url?: string | null;
  status?: string | null;
};

function documentIdForType(
  driverDocs: ProblemDocumentRef[],
  vehicleDocs: ProblemDocumentRef[],
  type: string
): string | null {
  const match = [...driverDocs, ...vehicleDocs].find((doc) => doc.document_type === type && doc.file_url);
  return match?.id ? String(match.id) : null;
}

export type ProblemMapping = {
  documentId: string | null;
  documentType: string | null;
  field: string | null;
  compareDocumentTypes: string[];
  mapped: boolean;
};

export function mapProblemToDocument(reason: string): Omit<ProblemMapping, "documentId"> {
  const knownCode = listKnownBlockerCodes().some((code) => code.toLowerCase() === reason.trim().toLowerCase());
  if (knownCode) {
    const code = classifyBlocker(reason).code.toLowerCase();
    if (code.includes("authority")) {
      return { documentType: "pco_licence", field: "issuing_authority", compareDocumentTypes: ["pco_licence", "phv_licence"], mapped: true };
    }
    if (code.includes("mot_needs_date") || code.includes("first_registration")) {
      return { documentType: "v5c_logbook", field: "first_registration_date", compareDocumentTypes: ["v5c_logbook"], mapped: true };
    }
    if (code.includes("mot_needs_rule") || code.includes("grant")) {
      return { documentType: "phv_licence", field: "grant_date", compareDocumentTypes: ["phv_licence", "mot_certificate"], mapped: true };
    }
    if (code.includes("hire_and_reward")) {
      return { documentType: "insurance_certificate", field: "permitted_use", compareDocumentTypes: ["insurance_certificate"], mapped: true };
    }
    if (code.includes("insurance")) {
      return { documentType: "insurance_certificate", field: code.includes("expir") ? "expiry_date" : null, compareDocumentTypes: ["insurance_certificate"], mapped: true };
    }
    if (code.includes("profile_photo")) {
      return { documentType: "profile_photo", field: null, compareDocumentTypes: ["profile_photo", "driving_licence", "pco_licence"], mapped: true };
    }
    if (code.includes("mot")) {
      return { documentType: "mot_certificate", field: code.includes("expir") || code.includes("overdue") ? "expiry_date" : "test_date", compareDocumentTypes: ["mot_certificate"], mapped: true };
    }
    if (code.includes("driving_licence")) {
      return { documentType: "driving_licence", field: code.includes("expir") ? "expiry_date" : null, compareDocumentTypes: ["driving_licence"], mapped: true };
    }
    if (code.includes("pco_licence")) {
      return { documentType: "pco_licence", field: code.includes("expir") ? "expiry_date" : null, compareDocumentTypes: ["pco_licence"], mapped: true };
    }
    if (code.includes("phv_licence")) {
      return { documentType: "phv_licence", field: code.includes("expir") ? "expiry_date" : null, compareDocumentTypes: ["phv_licence"], mapped: true };
    }
    if (code.includes("v5c")) {
      return { documentType: "v5c_logbook", field: null, compareDocumentTypes: ["v5c_logbook"], mapped: true };
    }
    if (code.includes("photo")) {
      return { documentType: "vehicle_photo_exterior_front", field: null, compareDocumentTypes: ["vehicle_photo_exterior_front", "vehicle_photo_exterior_rear", "vehicle_photo_interior_front", "vehicle_photo_interior_rear"], mapped: true };
    }
    if (code.includes("vehicle_year") || code.includes("no_vehicle")) {
      return { documentType: null, field: null, compareDocumentTypes: [], mapped: false };
    }
  }
  const text = reason.toLowerCase();
  if (
    (text.includes("authority") || text.includes("authorities")) &&
    (text.includes("conflict") || text.includes("must be verified") || text.includes("licensing") || text.includes("do not match") || text.includes("normalis"))
  ) {
    return { documentType: "pco_licence", field: "issuing_authority", compareDocumentTypes: ["pco_licence", "phv_licence"], mapped: true };
  }
  if (text.includes("registration") && (text.includes("mismatch") || text.includes("does not match") || text.includes("conflict"))) {
    return { documentType: "v5c_logbook", field: "vehicle_registration", compareDocumentTypes: ["v5c_logbook", "phv_licence", "mot_certificate", "insurance_certificate"], mapped: true };
  }
  if (text.includes("mot") && (text.includes("exempt") || text.includes("not required"))) {
    return { documentType: "mot_certificate", field: "first_registration_date", compareDocumentTypes: ["mot_certificate", "v5c_logbook"], mapped: true };
  }
  if (text.includes("first registration") || (text.includes("cannot be calculated") && text.includes("mot"))) {
    return { documentType: "v5c_logbook", field: "first_registration_date", compareDocumentTypes: ["v5c_logbook"], mapped: true };
  }
  if (text.includes("grant")) {
    return { documentType: "phv_licence", field: "grant_date", compareDocumentTypes: ["phv_licence", "mot_certificate"], mapped: true };
  }
  if (text.includes("hire and reward") || text.includes("hire & reward") || text.includes("permitted use")) {
    return { documentType: "insurance_certificate", field: "permitted_use", compareDocumentTypes: ["insurance_certificate"], mapped: true };
  }
  if (text.includes("profile photo") || text.includes("profile photograph")) {
    return { documentType: "profile_photo", field: null, compareDocumentTypes: ["profile_photo", "driving_licence", "pco_licence"], mapped: true };
  }
  if (text.includes("mot") && !text.includes("cannot be calculated")) {
    return { documentType: "mot_certificate", field: text.includes("expir") ? "expiry_date" : "test_date", compareDocumentTypes: ["mot_certificate"], mapped: true };
  }
  if (text.includes("driving licence") || text.includes("official driving")) {
    return { documentType: "driving_licence", field: text.includes("expir") ? "expiry_date" : null, compareDocumentTypes: ["driving_licence"], mapped: true };
  }
  if (text.includes("pco")) {
    return { documentType: "pco_licence", field: text.includes("expir") ? "expiry_date" : null, compareDocumentTypes: ["pco_licence"], mapped: true };
  }
  if (text.includes("insurance")) {
    return { documentType: "insurance_certificate", field: text.includes("expir") ? "expiry_date" : null, compareDocumentTypes: ["insurance_certificate"], mapped: true };
  }
  if (text.includes("phv")) {
    return { documentType: "phv_licence", field: text.includes("expir") ? "expiry_date" : null, compareDocumentTypes: ["phv_licence"], mapped: true };
  }
  if (text.includes("counterpart")) {
    return { documentType: "electronic_counterpart", field: null, compareDocumentTypes: ["electronic_counterpart"], mapped: true };
  }
  if (text.includes("v5c")) {
    return { documentType: "v5c_logbook", field: null, compareDocumentTypes: ["v5c_logbook"], mapped: true };
  }
  if (text.includes("identity")) {
    return { documentType: "proof_of_identity", field: null, compareDocumentTypes: ["proof_of_identity", "driving_licence"], mapped: true };
  }
  if (text.includes("address")) {
    return { documentType: "proof_of_address", field: null, compareDocumentTypes: ["proof_of_address"], mapped: true };
  }
  if (text.includes("bank")) {
    return { documentType: "bank_statement", field: null, compareDocumentTypes: ["bank_statement"], mapped: true };
  }
  if (text.includes("photo")) {
    return { documentType: "vehicle_photo_exterior_front", field: null, compareDocumentTypes: ["vehicle_photo_exterior_front", "vehicle_photo_exterior_rear", "vehicle_photo_interior_front", "vehicle_photo_interior_rear"], mapped: true };
  }
  return { documentType: null, field: null, compareDocumentTypes: [], mapped: false };
}

export function pickPrimaryProblemDocument(input: {
  reasons: string[];
  driverDocs: ProblemDocumentRef[];
  vehicleDocs: ProblemDocumentRef[];
}): { documentId: string | null; documentType: string | null } {
  const mapped = mapProblemToDocument(input.reasons[0] || "");
  if (!mapped.mapped) {
    return { documentId: null, documentType: null };
  }
  if ((input.reasons[0] || "").toLowerCase().includes("photo") && !(input.reasons[0] || "").toLowerCase().includes("profile")) {
    const photos = [...input.driverDocs, ...input.vehicleDocs].filter(
      (doc) => String(doc.document_type || "").includes("photo") && doc.file_url
    );
    const pending = photos.find((doc) => String(doc.status || "") === "pending");
    const photo = pending || photos[0];
    return {
      documentId: photo?.id ? String(photo.id) : null,
      documentType: photo?.document_type ? String(photo.document_type) : mapped.documentType,
    };
  }
  return {
    documentId: mapped.documentType ? documentIdForType(input.driverDocs, input.vehicleDocs, mapped.documentType) : null,
    documentType: mapped.documentType,
  };
}

function withDocumentQuery(path: string, row: WorkQueueHrefRow): string {
  const params = new URLSearchParams();
  const [base, existing] = path.split("?");
  if (existing) {
    for (const [key, value] of new URLSearchParams(existing)) params.set(key, value);
  }
  params.set("driver", row.driverId);
  if (row.vehicleId) params.set("vehicle", row.vehicleId);
  const mapped = mapProblemToDocument(String(row.primaryReasonCode || row.restrictionReasons?.[0] || ""));
  const mappedType = mapped.documentType;
  const storedType = row.primaryProblemDocumentType || null;
  const typeMatches = !mappedType || !storedType || storedType === mappedType;
  if (row.primaryProblemDocumentId && typeMatches) params.set("document", row.primaryProblemDocumentId);
  if (row.primaryReasonCode) params.set("reason", row.primaryReasonCode);
  else if (row.restrictionReasons?.[0]) params.set("reason", row.restrictionReasons[0]);
  if (mappedType) params.set("documentType", mappedType);
  else if (storedType) params.set("documentType", storedType);
  if (mapped.field) params.set("field", mapped.field);
  if (mapped.compareDocumentTypes.length > 1) params.set("compare", mapped.compareDocumentTypes.join(","));
  if (!mapped.mapped) params.set("unmapped", "1");
  return `${base}?${params.toString()}`;
}

export function prioritizeRestrictionPairs(
  pairs: Array<{ code: string; message: string }>
): Array<{ code: string; message: string }> {
  const rank = (code: string) => {
    const classified = classifyBlocker(code);
    if (classified.category === "LEGAL" && classified.severity === "block") return 1;
    if (classified.category === "ADMIN_REVIEW") return 2;
    if (classified.category === "OPERATIONAL") return 3;
    if (classified.category === "COMMERCIAL") return 4;
    if (classified.category === "INTERNAL") return 5;
    if (classified.category === "INFORMATIONAL") return 6;
    return 7;
  };
  return [...pairs].sort(
    (left, right) => rank(left.code) - rank(right.code) || left.code.localeCompare(right.code) || left.message.localeCompare(right.message)
  );
}

export function prioritizeRestrictionReasons(reasons: string[]): string[] {
  const rank = (reason: string) => {
    const text = reason.toLowerCase();
    if (text.includes("account is not approved")) return 0;
    if (text.includes("classification does not match") || text.includes("wrong document")) return 1;
    if (text.includes("photograph") || text.includes("photo")) return 5;
    if (
      text.includes("expired") ||
      text.includes("overdue") ||
      text.includes(" is missing") ||
      text.includes("no vehicle") ||
      text.includes("outside the accepted")
    ) {
      return 2;
    }
    if (text.includes("pending review") || text.includes("not approved") || text.includes("not currently compliant")) {
      return 3;
    }
    if (
      text.includes("cannot be calculated") ||
      text.includes("must be verified") ||
      text.includes("conflict") ||
      text.includes("could not be normalised") ||
      text.includes("classification needs administrator review")
    ) {
      return 4;
    }
    if (text.includes("administrator review is required")) return 6;
    if (text.includes("official driving licence")) return 7;
    if (text.includes("assessment") || text.includes("profile")) return 9;
    return 5;
  };
  return [...reasons].sort((left, right) => rank(left) - rank(right) || left.localeCompare(right));
}

export function workQueueHref(row: WorkQueueHrefRow): string {
  return withDocumentQuery("/documents/review", row);
}

export function remainingActionCount(row: {
  remainingAdminItems?: number;
  remainingDriverItems?: number;
  remainingPhotoItems?: number;
  remainingOfficialItems?: number;
}): number {
  return (
    (row.remainingAdminItems || 0) +
    (row.remainingDriverItems || 0) +
    (row.remainingPhotoItems || 0) +
    (row.remainingOfficialItems || 0)
  );
}

export function blockingActionCount(row: {
  remainingAdminItems?: number;
  remainingDriverItems?: number;
  remainingPhotoItems?: number;
}): number {
  return (row.remainingAdminItems || 0) + (row.remainingDriverItems || 0) + (row.remainingPhotoItems || 0);
}

export function compareWorkQueueRows(
  left: {
    accountStatus?: string;
    jobEligibility?: string;
    liveCanReceiveJobs?: boolean;
    remainingAdminItems?: number;
    remainingDriverItems?: number;
    remainingPhotoItems?: number;
    remainingOfficialItems?: number;
    remainingOperationalBlockers?: number;
    activationDistance?: number;
    driverCode?: string | null;
    workQueueBucket?: string;
  },
  right: {
    accountStatus?: string;
    jobEligibility?: string;
    liveCanReceiveJobs?: boolean;
    remainingAdminItems?: number;
    remainingDriverItems?: number;
    remainingPhotoItems?: number;
    remainingOfficialItems?: number;
    remainingOperationalBlockers?: number;
    activationDistance?: number;
    driverCode?: string | null;
    workQueueBucket?: string;
  }
): number {
  const liveRisk = (row: { liveCanReceiveJobs?: boolean; jobEligibility?: string }) =>
    row.liveCanReceiveJobs === true && row.jobEligibility !== "Ready" ? 0 : 1;
  const approved = (status?: string) => (status === "Approved / Active" ? 0 : 1);
  const correctionRank = (row: { remainingAdminItems?: number; remainingDriverItems?: number; workQueueBucket?: string }) => {
    const admin = row.remainingAdminItems || 0;
    if (admin === 1 && (row.remainingDriverItems || 0) === 0) return 1;
    if (admin === 2 || admin === 3) return 2;
    if (row.workQueueBucket === "Driver Action Required") return 3;
    if (row.workQueueBucket === "Official Verification Required") return 4;
    if (row.workQueueBucket === "System Issues") return 5;
    return 6;
  };
  return (
    liveRisk(left) - liveRisk(right) ||
    approved(left.accountStatus) - approved(right.accountStatus) ||
    correctionRank(left) - correctionRank(right) ||
    (left.remainingOperationalBlockers ?? blockingActionCount(left)) -
      (right.remainingOperationalBlockers ?? blockingActionCount(right)) ||
    (left.remainingOfficialItems || 0) - (right.remainingOfficialItems || 0) ||
    (left.activationDistance || 0) - (right.activationDistance || 0) ||
    String(left.driverCode || "").localeCompare(String(right.driverCode || ""))
  );
}

export function fleetIdentityMatchesSearch(row: FleetIdentitySearchRow, search: string): boolean {
  const query = search.trim().toLowerCase();
  if (!query) return true;
  const compactQuery = query.replace(/\s+/g, "");
  const haystacks = [
    row.driverCode,
    row.fullName,
    row.phone,
    row.email,
    row.vehicleRegistration,
    row.vehicleMakeModel,
  ];
  return haystacks.some((value) => {
    const text = String(value || "")
      .trim()
      .toLowerCase();
    return text.includes(query) || text.replace(/\s+/g, "").includes(compactQuery);
  });
}

export function officialVerificationOnlyReady(row: {
  jobEligibility?: string;
  currentlyCompliant?: boolean;
  needsOfficialVerification?: boolean;
  needsAdminIntervention?: boolean;
  needsDriverUpload?: boolean;
  needsPhotoUpload?: boolean;
  remainingAdminItems?: number;
  remainingDriverItems?: number;
  remainingPhotoItems?: number;
}): boolean {
  return (
    row.jobEligibility === "Ready" &&
    row.currentlyCompliant === true &&
    row.needsOfficialVerification === true &&
    row.needsAdminIntervention !== true &&
    row.needsDriverUpload !== true &&
    row.needsPhotoUpload !== true &&
    (row.remainingAdminItems || 0) === 0 &&
    (row.remainingDriverItems || 0) === 0 &&
    (row.remainingPhotoItems || 0) === 0
  );
}

export const OPERATIONAL_QUEUE_GROUPS: WorkQueueGroup[] = ["Ready after one fix", "Admin Action Required", "Both", "Driver Upload Required", "Expired Documents"];
export const INFORMATIONAL_QUEUE_GROUPS: WorkQueueGroup[] = ["Genuine Data Conflicts", "OCR Technical Exceptions", "Internal Follow-up"];

export type GroupedQueueRow = {
  driverId: string;
  driverCode?: string | null;
  lifecycleCategory?: string;
  blockers?: ReviewIssue[];
  qualityIssues?: ReviewIssue[];
  workQueueGroups?: WorkQueueGroup[];
};

/** Active drivers and applicants waiting for approval. */
export function inWorkQueue(row: GroupedQueueRow) {
  return ["active_ready", "active_not_ready", "pending_approval"].includes(row.lifecycleCategory || "");
}

/** The issue to show first for the selected group. */
export function leadQueueIssue(row: GroupedQueueRow, group?: string): ReviewIssue | null {
  const blockers = row.blockers || [];
  const all = [...blockers, ...(row.qualityIssues || [])];
  const match: Partial<Record<string, (issue: ReviewIssue) => boolean>> = {
    "Expired Documents": (issue) => issue.kind === "expired",
    "Genuine Data Conflicts": (issue) => issue.kind === "conflict",
    "OCR Technical Exceptions": (issue) => issue.kind === "ocr" || issue.kind === "classification",
    "Internal Follow-up": (issue) => issue.scope === "quality",
    "Driver Upload Required": (issue) => issue.owner === "Driver",
  };
  const test = group ? match[group] : undefined;
  return (test && all.find(test)) || all[0] || null;
}

function queueRank(row: GroupedQueueRow) {
  const groups = row.workQueueGroups || [];
  const blockers = row.blockers || [];
  const adminOnly = blockers.length > 0 && blockers.every((issue) => issue.owner === "Admin");
  if (groups.includes("Ready after one fix") && adminOnly) return 0;
  if (adminOnly) return 1;
  if (groups.includes("Ready after one fix")) return 2;
  if (groups.includes("Both")) return 3;
  if (blockers.length) return 4;
  return 5;
}

/** Admin-solvable drivers first, then the fewest blockers. */
export function compareGroupedQueueRows(a: GroupedQueueRow, b: GroupedQueueRow) {
  return (
    queueRank(a) - queueRank(b) ||
    (a.blockers?.length || 0) - (b.blockers?.length || 0) ||
    (b.qualityIssues?.length || 0) - (a.qualityIssues?.length || 0) ||
    String(a.driverCode || "").localeCompare(String(b.driverCode || ""))
  );
}

export function nextQueueDriver(rows: GroupedQueueRow[], current: string): string | null {
  const queue = rows.filter((row) => inWorkQueue(row) && (row.workQueueGroups || []).length).sort(compareGroupedQueueRows);
  const index = queue.findIndex((row) => row.driverId === current);
  return (queue[index + 1] || (index < 0 ? queue[0] : undefined))?.driverId || null;
}

export function reviewIssueHref(driverId: string, issue: ReviewIssue | null) {
  if (issue && issue.target !== "document") {
    const tab = issue.target === "vehicles" ? "vehicles" : issue.target === "upload" ? "documents" : "details";
    return `/drivers?driver=${encodeURIComponent(driverId)}&tab=${tab}`;
  }
  const params = new URLSearchParams({ driver: driverId });
  if (issue?.documentId) params.set("document", issue.documentId);
  if (issue?.documentType) params.set("documentType", issue.documentType);
  if (issue?.vehicleId) params.set("vehicle", issue.vehicleId);
  if (issue?.fieldKey) params.set("field", issue.fieldKey);
  return `/documents/review?${params.toString()}`;
}
