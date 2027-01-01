import { getDriverAccountStatus, type DriverAccountStatus } from "./account-status";
import type { Driver } from "./drivers.types";

export const DRIVER_PAGE_SIZES = [10, 20, 50, 100] as const;
export type DriverPageSize = (typeof DRIVER_PAGE_SIZES)[number];

export type DriverListSecondaryFilter =
  | "ready"
  | "cannot_work"
  | "missing_docs"
  | "expired"
  | null;

export type DriverListQuery = {
  page: number;
  pageSize: DriverPageSize;
  search: string;
  filter: "all" | DriverAccountStatus | "active_ready" | "active_not_ready";
  secondary: DriverListSecondaryFilter;
  category: string[];
  make: string[];
  color: string[];
  year: number[];
};

export type DriverListCounts = {
  all: number;
  pending: number;
  approved: number;
  incomplete: number;
  suspended: number;
  inactive: number;
  ready: number;
  cannot_work: number;
  active_ready: number;
  active_not_ready: number;
  missing_docs: number;
  expired: number;
};

function normalize(value: string | null | undefined): string {
  return (value || "").trim().toLowerCase();
}

function compact(value: string | null | undefined): string {
  return normalize(value).replace(/\s+/g, "");
}

export function driverMatchesSearch(driver: Driver, search: string): boolean {
  const query = normalize(search);
  if (!query) return true;
  const compactQuery = compact(search);
  const fullName = `${driver.first_name || ""} ${driver.last_name || ""}`.trim();
  const haystacks = [
    driver.first_name,
    driver.last_name,
    fullName,
    driver.email,
    driver.phone,
    driver.vehicle_registration,
    driver.licence_number,
    driver.vehicle_make,
    driver.vehicle_model,
    driver.vehicle_model_label,
    driver.driver_code,
    [driver.vehicle_make, driver.vehicle_model].filter(Boolean).join(" "),
  ];
  return haystacks.some((value) => {
    const text = normalize(value);
    return text.includes(query) || compact(value).includes(compactQuery);
  });
}

export function driverMatchesSecondary(
  driver: Driver,
  secondary: DriverListSecondaryFilter
): boolean {
  if (!secondary) return true;
  if (secondary === "ready") return driver.eligibility_label === "Ready";
  if (secondary === "cannot_work") {
    return getDriverAccountStatus(driver) === "approved" && driver.eligibility_label !== "Ready";
  }
  if (secondary === "missing_docs") return driver.compliance_status === "missing";
  if (secondary === "expired") return driver.compliance_status === "expired";
  return true;
}

export type DriverListSort =
  | "name"
  | "registration"
  | "authority"
  | "account"
  | "documents"
  | "eligibility"
  | "activity";

export type DriverListDirection = "asc" | "desc";

export function parseDriverListDirection(value: string | null): DriverListDirection {
  return value === "desc" ? "desc" : "asc";
}

function stableName(left: Driver, right: Driver): number {
  const last = (left.last_name || "").localeCompare(right.last_name || "", "en", { sensitivity: "base" });
  if (last !== 0) return last;
  const first = (left.first_name || "").localeCompare(right.first_name || "", "en", { sensitivity: "base" });
  if (first !== 0) return first;
  return left.id.localeCompare(right.id);
}

export function sortDriversForList(
  drivers: Driver[],
  filter: DriverListQuery["filter"],
  sort: DriverListSort = "name",
  direction: DriverListDirection = "asc"
): Driver[] {
  const factor = direction === "desc" ? -1 : 1;
  return drivers.slice().sort((left, right) => {
    let result = 0;
    if (sort === "registration") {
      result = (left.vehicle_registration || "").localeCompare(right.vehicle_registration || "");
    } else if (sort === "authority") {
      result = (left.driver_authority || left.licensing_authority || "").localeCompare(
        right.driver_authority || right.licensing_authority || ""
      );
    } else if (sort === "account") {
      result = getDriverAccountStatus(left).localeCompare(getDriverAccountStatus(right));
    } else if (sort === "documents") {
      result = (left.documents_missing_count || 0) - (right.documents_missing_count || 0);
    } else if (sort === "eligibility") {
      result = Number(right.eligibility_label === "Ready") - Number(left.eligibility_label === "Ready");
    } else if (sort === "activity") {
      result = (left.completed_jobs || 0) - (right.completed_jobs || 0);
    } else if (filter === "pending" && sort === "name") {
      const leftTime = Date.parse(left.created_at || "") || 0;
      const rightTime = Date.parse(right.created_at || "") || 0;
      result = rightTime - leftTime;
    } else {
      result = stableName(left, right) * factor;
      return result;
    }
    if (result !== 0) return result * factor;
    return stableName(left, right);
  });
}

export function countDriverList(drivers: Driver[]): DriverListCounts {
  const counts: DriverListCounts = {
    all: drivers.length,
    pending: 0,
    approved: 0,
    incomplete: 0,
    suspended: 0,
    inactive: 0,
    ready: 0,
    cannot_work: 0,
    active_ready: 0,
    active_not_ready: 0,
    missing_docs: 0,
    expired: 0,
  };
  for (const driver of drivers) {
    const lifecycle = driver.fleet_lifecycle;
    if (lifecycle === "active_ready" || lifecycle === "active_not_ready") counts.approved += 1;
    else if (lifecycle === "pending_approval") counts.pending += 1;
    else if (lifecycle === "incomplete") counts.incomplete += 1;
    else if (lifecycle === "inactive") counts.inactive += 1;
    else if (lifecycle === "suspended") counts.suspended += 1;
    else counts[getDriverAccountStatus(driver)] += 1;
    const ready = (driver.fleet_job_eligibility || driver.eligibility_label) === "Ready";
    if (ready) counts.ready += 1;
    if (lifecycle === "active_ready" || (!lifecycle && getDriverAccountStatus(driver) === "approved" && ready)) {
      counts.active_ready += 1;
    }
    if (lifecycle === "active_not_ready" || (!lifecycle && getDriverAccountStatus(driver) === "approved" && !ready)) {
      counts.cannot_work += 1;
      counts.active_not_ready += 1;
    }
    if (driver.compliance_status === "missing") counts.missing_docs += 1;
    if (driver.compliance_status === "expired") counts.expired += 1;
  }
  return counts;
}

export function parsePageSize(value: string | null): DriverPageSize {
  const parsed = Number(value);
  return DRIVER_PAGE_SIZES.includes(parsed as DriverPageSize)
    ? (parsed as DriverPageSize)
    : 20;
}
