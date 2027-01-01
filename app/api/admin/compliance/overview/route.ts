import { requireComplianceStaff } from "@/lib/compliance/auth";
import { loadFleetDriverStatuses, summarizeFleet } from "@/lib/compliance/fleet-driver-status";
import { isEligibilityEnforcementEnabled } from "@/lib/eligibility/enforcement";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { staff } = staffResult;

  const [overview, capacity, fleet] = await Promise.all([
    staff.supabase
      .from("admin_compliance_overview_v1")
      .select("*")
      .eq("organization_id", staff.organizationId)
      .maybeSingle(),
    staff.supabase
      .from("admin_fleet_capacity_v1")
      .select("*")
      .eq("organization_id", staff.organizationId)
      .maybeSingle(),
    loadFleetDriverStatuses({ allowStale: true }),
  ]);

  if (overview.error) {
    return NextResponse.json({ error: overview.error.message }, { status: 500 });
  }

  const summary = summarizeFleet(fleet);
  const liveOverview = overview.data || {};
  const liveCapacity = capacity.data || {};

  return NextResponse.json({
    overview: {
      ...liveOverview,
      drivers: summary.drivers,
      ready_drivers: summary.jobReady,
      job_ready_drivers: summary.jobReady,
      live_ready_legacy: summary.liveCanReceiveJobs,
      currently_compliant: summary.currentlyCompliant,
      non_compliant_drivers: summary.nonCompliant,
      needs_review_drivers: summary.needsReview,
      expired_drivers_legacy: liveOverview.expired_drivers,
      verification_open: liveOverview.verification_open,
      verification_open_unit: "licence_rows",
    },
    capacity: {
      ...liveCapacity,
      eligible_drivers: summary.jobReady,
      live_eligible_legacy: liveCapacity.eligible_drivers,
    },
    source: fleet[0]?.eligibilitySource || "fleet-driver-status",
    enforcementEnabled: isEligibilityEnforcementEnabled(),
    liveEligibilityUsesLegacyRules: !isEligibilityEnforcementEnabled(),
    generatedAt: new Date().toISOString(),
  });
}
