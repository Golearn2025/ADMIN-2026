export type WorkQueueHrefRow = {
  driverId: string;
  photosOnly?: boolean;
  needsPhotoUpload?: boolean;
  needsOfficialVerification?: boolean;
  needsAdminIntervention?: boolean;
  needsDriverUpload?: boolean;
  workQueueBucket?: string;
  restrictionReasons?: string[];
};

export function prioritizeRestrictionReasons(reasons: string[]): string[] {
  const rank = (reason: string) => {
    const text = reason.toLowerCase();
    if (text.includes("account is not approved")) return 0;
    if (text.includes("classification does not match") || text.includes("wrong document")) return 1;
    if (text.includes("photograph") || text.includes("photo")) return 8;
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
      text.includes("could not be normalised")
    ) {
      return 4;
    }
    if (text.includes("official driving licence")) return 7;
    if (text.includes("assessment") || text.includes("profile")) return 9;
    return 5;
  };
  return [...reasons].sort((left, right) => rank(left) - rank(right) || left.localeCompare(right));
}

export function workQueueHref(row: WorkQueueHrefRow): string {
  const driverQuery = `driver=${row.driverId}`;
  if (row.workQueueBucket === "Admin Review Required" || (row.needsAdminIntervention && row.workQueueBucket !== "Driver Action Required")) {
    return `/documents?filter=exceptions&${driverQuery}`;
  }
  if (row.photosOnly || (row.needsPhotoUpload && !row.needsDriverUpload && row.workQueueBucket !== "Driver Action Required")) {
    return `/documents?filter=photos&${driverQuery}`;
  }
  if (row.workQueueBucket === "Driver Action Required" || row.needsDriverUpload) {
    return `/documents?${driverQuery}`;
  }
  if (row.workQueueBucket === "Official Verification Required" || row.needsOfficialVerification) {
    return `/drivers?${driverQuery}`;
  }
  if (row.needsPhotoUpload) return `/documents?filter=photos&${driverQuery}`;
  return `/drivers?${driverQuery}`;
}
