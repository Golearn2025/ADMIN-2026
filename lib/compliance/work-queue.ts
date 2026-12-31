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

export function pickPrimaryProblemDocument(input: {
  reasons: string[];
  driverDocs: ProblemDocumentRef[];
  vehicleDocs: ProblemDocumentRef[];
}): { documentId: string | null; documentType: string | null } {
  const reason = (input.reasons[0] || "").toLowerCase();
  let documentType: string | null = null;
  if (reason.includes("mot") && !reason.includes("cannot be calculated")) {
    documentType = "mot_certificate";
  } else if (reason.includes("cannot be calculated") || reason.includes("first registration")) {
    documentType = "v5c_logbook";
  } else if (reason.includes("driving licence") || reason.includes("official driving")) {
    documentType = "driving_licence";
  } else if (reason.includes("pco")) {
    documentType = "pco_licence";
  } else if (reason.includes("insurance")) {
    documentType = "insurance_certificate";
  } else if (reason.includes("phv")) {
    documentType = "phv_licence";
  } else if (reason.includes("counterpart")) {
    documentType = "electronic_counterpart";
  } else if (reason.includes("v5c")) {
    documentType = "v5c_logbook";
  } else if (reason.includes("identity")) {
    documentType = "proof_of_identity";
  } else if (reason.includes("address")) {
    documentType = "proof_of_address";
  } else if (reason.includes("bank")) {
    documentType = "bank_statement";
  } else if (reason.includes("photo")) {
    const photos = [...input.driverDocs, ...input.vehicleDocs].filter(
      (doc) => String(doc.document_type || "").includes("photo") && doc.file_url
    );
    const pending = photos.find((doc) => String(doc.status || "") === "pending");
    const photo = pending || photos[0];
    return {
      documentId: photo?.id ? String(photo.id) : null,
      documentType: photo?.document_type ? String(photo.document_type) : "vehicle_photo_exterior_front",
    };
  }
  return {
    documentId: documentType ? documentIdForType(input.driverDocs, input.vehicleDocs, documentType) : null,
    documentType,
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
  if (row.primaryProblemDocumentId) params.set("document", row.primaryProblemDocumentId);
  if (row.primaryReasonCode) params.set("reason", row.primaryReasonCode);
  else if (row.restrictionReasons?.[0]) params.set("reason", row.restrictionReasons[0]);
  const reason = String(row.primaryReasonCode || row.restrictionReasons?.[0] || "").toLowerCase();
  if (reason.includes("first registration") || reason.includes("cannot be calculated")) {
    params.set("field", "first_registration_date");
  } else if (reason.includes("grant")) {
    params.set("field", "grant_date");
  } else if (reason.includes("expir")) {
    params.set("field", "expiry_date");
  } else if (reason.includes("hire and reward") || reason.includes("hire & reward")) {
    params.set("field", "hire_and_reward");
  }
  return `${base}?${params.toString()}`;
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
    blockingActionCount(left) - blockingActionCount(right) ||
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
