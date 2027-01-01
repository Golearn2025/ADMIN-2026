import type { Driver } from "./drivers.types";
import { getDriverAccountStatus } from "./account-status";

export type DriverFilterTab =
  | "all"
  | "pending"
  | "approved"
  | "incomplete"
  | "ready"
  | "cannot_work"
  | "active_ready"
  | "active_not_ready"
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
  return getDriverAccountStatus(driver) === "approved";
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
  return getDriverAccountStatus(driver) === "pending";
}

export function isIncompleteDriver(driver: Driver): boolean {
  return getDriverAccountStatus(driver) === "incomplete";
}

export function isMissingDocuments(driver: Driver): boolean {
  if (driver.fleet_job_eligibility && driver.documents_missing_count != null) return driver.documents_missing_count > 0;
  return driver.compliance_status === "missing";
}

export function isExpiredDocuments(driver: Driver): boolean {
  if (driver.fleet_job_eligibility && driver.documents_expired_count != null) return driver.documents_expired_count > 0;
  return driver.compliance_status === "expired";
}

/** Approved and documents/vehicle currently allow jobs */
export function isReadyToWork(driver: Driver): boolean {
  return isApprovedDriver(driver) && (driver.fleet_job_eligibility || driver.eligibility_label) === "Ready";
}

/** Approved account, but cannot take jobs today */
export function isCannotWork(driver: Driver): boolean {
  return isApprovedDriver(driver) && (driver.fleet_job_eligibility || driver.eligibility_label) !== "Ready";
}

export function isActiveReadyDriver(driver: Driver): boolean {
  if (driver.fleet_lifecycle) return driver.fleet_lifecycle === "active_ready";
  return isReadyToWork(driver);
}

export function isActiveNotReadyDriver(driver: Driver): boolean {
  if (driver.fleet_lifecycle) return driver.fleet_lifecycle === "active_not_ready";
  return isCannotWork(driver);
}

export function getDriverWorkStatus(driver: Driver): DriverWorkStatus {
  if (driver.eligibility_label === "Ready") {
    return {
      label: "Ready",
      className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    };
  }
  if (driver.eligibility_label === "Restricted") {
    return {
      label: "Restricted",
      className: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    };
  }
  if (driver.eligibility_label === "Not Eligible") {
    return {
      label: "Not Eligible",
      className: "bg-red-500/10 text-red-600 border-red-500/20",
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
    case "active_ready":
      return drivers.filter(isActiveReadyDriver);
    case "cannot_work":
    case "active_not_ready":
      return drivers.filter(isActiveNotReadyDriver);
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
    active_ready: drivers.filter(isActiveReadyDriver).length,
    active_not_ready: drivers.filter(isActiveNotReadyDriver).length,
    suspended: drivers.filter(isSuspendedDriver).length,
    inactive: drivers.filter(isInactiveDriver).length,
    missing_docs: drivers.filter(isMissingDocuments).length,
    expired: drivers.filter(isExpiredDocuments).length,
    no_docs: drivers.filter(isNoDocuments).length,
    expiring: drivers.filter(isExpiringSoon).length,
  };
}
