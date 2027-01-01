import { NextRequest, NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { loadDriverFleetStatus, loadFleetDriverStatuses, summarizeFleet } from "@/lib/compliance/fleet-driver-status";
import { nextQueueDriver } from "@/lib/compliance/work-queue";
import { compactFleetApiPayload, toIndividualDriverStatus } from "@/lib/compliance/fleet-payload";
import { isEligibilityEnforcementEnabled } from "@/lib/eligibility/enforcement";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  const params = request.nextUrl.searchParams;
  const after = params.get("nextAfter");
  if (after) return NextResponse.json({ nextDriverId: nextQueueDriver(await loadFleetDriverStatuses({ allowStale: true }), after) });
  const driverId = params.get("driver");
  if (params.get("summary") === "1") {
    const drivers = await loadFleetDriverStatuses({ allowStale: true });
    return NextResponse.json({
      source: drivers[0]?.eligibilitySource || "fleet-driver-status",
      enforcementEnabled: isEligibilityEnforcementEnabled(),
      liveEligibilityUsesLegacyRules: !isEligibilityEnforcementEnabled(),
      summary: summarizeFleet(drivers),
      cached: true,
    });
  }
  if (driverId) {
    const driver = await loadDriverFleetStatus(driverId);
    return NextResponse.json({
      source: driver?.eligibilitySource || "fleet-driver-status",
      enforcementEnabled: isEligibilityEnforcementEnabled(),
      liveEligibilityUsesLegacyRules: !isEligibilityEnforcementEnabled(),
      driver: driver ? toIndividualDriverStatus(driver) : null,
    });
  }
  const drivers = await loadFleetDriverStatuses({ allowStale: true });
  const compactAll = params.get("all") === "1";
  return NextResponse.json(
    compactFleetApiPayload({
      source: drivers[0]?.eligibilitySource || "fleet-driver-status",
      summary: summarizeFleet(drivers),
      drivers,
      page: Number(params.get("page") || "1"),
      pageSize: Number(params.get("pageSize") || "25"),
      unpaged: compactAll,
      filters: {
        bucket: params.get("bucket") || undefined,
        search: params.get("search") || undefined,
        jobEligibility: params.get("jobEligibility") || undefined,
        complianceStatus: params.get("complianceStatus") || undefined,
        authority: params.get("authority") || undefined,
        documentType: params.get("documentType") || undefined,
        problemType: params.get("problemType") || undefined,
        severity: params.get("severity") || undefined,
        actionOwner: params.get("actionOwner") || undefined,
        historicalConflict: params.get("historicalConflict") || undefined,
        blockerCount: params.get("blockerCount") || undefined,
        quick: params.get("quick") || undefined,
      },
    })
  );
}
