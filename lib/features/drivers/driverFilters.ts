import type { Driver } from "./drivers.types";

export type DriverFilterTab =
  | "all"
  | "pending"
  | "approved"
  | "incomplete"
  | "ready"
  | "cannot_work"
  | "suspended"
  | "inactive"
  | "missing_docs"
  | "expired"
  | "no_docs"
  | "expiring";

export type DriverWorkStatus = {
  label: string;
  className: string;
};

const TERMINAL_STATUSES = new Set(["suspended", "inactive"]);

/** Suspendat — nu primește curse */
export function isSuspendedDriver(driver: Driver): boolean {
  return driver.status === "suspended";
}

/** Dezactivat */
export function isInactiveDriver(driver: Driver): boolean {
  return driver.status === "inactive";
}

/**
 * Aprobat / activ operațional — poate fi activat sau deja activ.
 * Sursă: is_approved + status (nu onboarding_status).
 */
export function isApprovedDriver(driver: Driver): boolean {
  if (TERMINAL_STATUSES.has(driver.status)) return false;
  return (
    driver.is_approved === true &&
    (driver.status === "approved" ||
      driver.status === "active" ||
      driver.status === "pending_review")
  );
}

/**
 * Pending Review — șoferi neactivați / în așteptarea deciziei admin.
 * NU include șoferi deja is_approved (chiar dacă onboarding_status e încă „review”).
 */
export function isDraftApplication(driver: Driver): boolean {
  if (TERMINAL_STATUSES.has(driver.status) || isApprovedDriver(driver)) return false;
  return driver.status === "draft" || driver.onboarding_status === "draft";
}

export function isPendingReview(driver: Driver): boolean {
  if (TERMINAL_STATUSES.has(driver.status)) return false;
  if (isApprovedDriver(driver) || isDraftApplication(driver)) return false;

  return (
    driver.status === "pending_review" ||
    driver.status === "pending_approval" ||
    driver.onboarding_status === "review" ||
    driver.onboarding_status === "submitted"
  );
}

export function isIncompleteDriver(driver: Driver): boolean {
  if (TERMINAL_STATUSES.has(driver.status)) return false;
  return (
    isDraftApplication(driver) ||
    isCannotWork(driver) ||
    isMissingDocuments(driver) ||
    isExpiredDocuments(driver) ||
    driver.compliance_status === "no_vehicle"
  );
}

export function isMissingDocuments(driver: Driver): boolean {
  return driver.compliance_status === "missing";
}

export function isExpiredDocuments(driver: Driver): boolean {
  return driver.compliance_status === "expired";
}

/** Approved and documents/vehicle currently allow jobs */
export function isReadyToWork(driver: Driver): boolean {
  return isApprovedDriver(driver) && driver.can_receive_jobs === true;
}

/** Approved account, but cannot take jobs today */
export function isCannotWork(driver: Driver): boolean {
  return isApprovedDriver(driver) && driver.can_receive_jobs !== true;
}

export function getDriverWorkStatus(driver: Driver): DriverWorkStatus {
  if (driver.can_receive_jobs) {
    return {
      label: "Ready",
      className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    };
  }
  if (driver.compliance_status === "expired") {
    return {
      label: "Expired",
      className: "bg-red-500/10 text-red-600 border-red-500/20",
    };
  }
  if (driver.compliance_status === "missing") {
    return {
      label: "Missing docs",
      className: "bg-orange-500/10 text-orange-600 border-orange-500/20",
    };
  }
  if (driver.compliance_status === "no_vehicle") {
    return {
      label: "No vehicle",
      className: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    };
  }
  return {
    label: "Cannot work",
    className: "bg-red-500/10 text-red-600 border-red-500/20",
  };
}

/** Niciun document încărcat (driver + vehicle) — pending/approved/rejected = 0 */
export function isNoDocuments(driver: Driver): boolean {
  return (driver.documents_uploaded ?? 0) === 0;
}

/** Documente care expiră în următoarele 30 zile */
export function isExpiringSoon(driver: Driver): boolean {
  return (driver.documents_expiring_soon ?? 0) > 0;
}

export function filterDriversByTab(
  drivers: Driver[],
  tab: DriverFilterTab
): Driver[] {
  switch (tab) {
    case "pending":
      return drivers.filter(isPendingReview);
    case "approved":
      return drivers.filter(isApprovedDriver);
    case "incomplete":
      return drivers.filter(isIncompleteDriver);
    case "ready":
      return drivers.filter(isReadyToWork);
    case "cannot_work":
      return drivers.filter(isCannotWork);
    case "suspended":
      return drivers.filter(isSuspendedDriver);
    case "inactive":
      return drivers.filter(isInactiveDriver);
    case "missing_docs":
      return drivers.filter(isMissingDocuments);
    case "expired":
      return drivers.filter(isExpiredDocuments);
    case "no_docs":
      return drivers.filter(isNoDocuments);
    case "expiring":
      return drivers.filter(isExpiringSoon);
    default:
      return drivers;
  }
}

export function countDriversByTab(drivers: Driver[]) {
  return {
    all: drivers.length,
    pending: drivers.filter(isPendingReview).length,
    approved: drivers.filter(isApprovedDriver).length,
    incomplete: drivers.filter(isIncompleteDriver).length,
    ready: drivers.filter(isReadyToWork).length,
    cannot_work: drivers.filter(isCannotWork).length,
    suspended: drivers.filter(isSuspendedDriver).length,
    inactive: drivers.filter(isInactiveDriver).length,
    missing_docs: drivers.filter(isMissingDocuments).length,
    expired: drivers.filter(isExpiredDocuments).length,
    no_docs: drivers.filter(isNoDocuments).length,
    expiring: drivers.filter(isExpiringSoon).length,
  };
}
