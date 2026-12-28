import type { Driver } from "./drivers.types";

export type DriverAccountStatus =
  | "approved"
  | "pending"
  | "incomplete"
  | "suspended"
  | "inactive";

const TERMINAL_STATUSES = new Set(["suspended", "inactive"]);

export function getDriverAccountStatus(
  driver: Pick<Driver, "status" | "is_approved" | "onboarding_status">
): DriverAccountStatus {
  if (driver.status === "suspended") return "suspended";
  if (driver.status === "inactive") return "inactive";
  if (
    driver.is_approved === true &&
    (driver.status === "approved" || driver.status === "active")
  ) {
    return "approved";
  }
  if (driver.status === "pending_approval" || driver.status === "pending_review") {
    return "pending";
  }
  return "incomplete";
}

export function accountStatusLabel(status: DriverAccountStatus): string {
  switch (status) {
    case "approved":
      return "Approved";
    case "pending":
      return "Pending Review";
    case "incomplete":
      return "Incomplete";
    case "suspended":
      return "Suspended";
    case "inactive":
      return "Inactive";
  }
}

export function isTerminalAccount(driver: Pick<Driver, "status">): boolean {
  return TERMINAL_STATUSES.has(driver.status);
}
