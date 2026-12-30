import { NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { loadFleetDriverStatuses, summarizeFleet } from "@/lib/compliance/fleet-driver-status";

export const runtime = "nodejs";

export async function GET() {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  const drivers = await loadFleetDriverStatuses();
  const source = drivers[0]?.eligibilitySource || "fleet-driver-status";
  return NextResponse.json({
    source,
    enforcementEnabled: false,
    liveEligibilityUsesLegacyRules: true,
    summary: summarizeFleet(drivers),
    drivers,
    queue: drivers.filter((row) => row.workQueueBucket !== "No Action Required"),
    groups: {
      adminReview: drivers.filter((row) => row.workQueueBucket === "Admin Review Required"),
      driverAction: drivers.filter((row) => row.workQueueBucket === "Driver Action Required"),
      officialVerification: drivers.filter((row) => row.workQueueBucket === "Official Verification Required"),
      systemIssues: drivers.filter((row) => row.workQueueBucket === "System Issues"),
      noAction: drivers.filter((row) => row.workQueueBucket === "No Action Required"),
    },
  });
}
