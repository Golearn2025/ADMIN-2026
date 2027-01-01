import { requireDriverDocumentScope } from "@/lib/auth/document-staff";
import { loadDriverFleetStatus } from "@/lib/compliance/fleet-driver-status";
import { buildEligibilityDisplay } from "@/lib/features/drivers/fleet-table";
import type { Driver } from "@/lib/features/drivers/drivers.types";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

type ExtraDriverRow = {
  driver_code?: string | null;
  chauffeur_level?: string | null;
  last_online_at?: string | null;
  last_device_login_at?: string | null;
  location_updated_at?: string | null;
};

function moneyPence(
  pence: number | null | undefined,
  gbp: number | null | undefined
): number | null {
  if (pence != null && Number.isFinite(Number(pence))) return Number(pence);
  if (gbp != null && Number.isFinite(Number(gbp))) return Math.round(Number(gbp) * 100);
  return null;
}

async function loadDriverEarnings(
  db: NonNullable<ReturnType<typeof createAdminClient>> | Awaited<ReturnType<typeof createClient>>,
  driverId: string
) {
  const summary = await db
    .from("driver_app_earnings_summary")
    .select("total_earnings, total_earnings_pence, trip_count")
    .eq("driver_id", driverId)
    .maybeSingle();

  if (!summary.error && summary.data) {
    const pence = moneyPence(summary.data.total_earnings_pence, summary.data.total_earnings);
    if (pence != null) {
      return {
        earnings_available: true,
        earnings_pence: pence,
        earnings_trip_count: summary.data.trip_count ?? null,
      };
    }
  }

  const completed = await db
    .from("driver_jobs_completed_v1")
    .select("driver_payout_pence, driver_total_pence")
    .eq("driver_id", driverId);

  const completedRows = completed.data || [];
  const completedWithMoney = completedRows.filter(
    (row) => row.driver_total_pence != null || row.driver_payout_pence != null
  );
  if (!completed.error && completedWithMoney.length > 0) {
    return {
      earnings_available: true,
      earnings_pence: completedWithMoney.reduce(
        (sum, row) => sum + Number(row.driver_total_pence ?? row.driver_payout_pence ?? 0),
        0
      ),
      earnings_trip_count: completedRows.length,
    };
  }

  const payoutJobs = await db
    .from("admin_driver_payout_jobs_v1")
    .select("driver_owed_pence")
    .eq("driver_id", driverId);
  const payoutRows = payoutJobs.data || [];
  const payoutWithMoney = payoutRows.filter((row) => row.driver_owed_pence != null);
  if (!payoutJobs.error && payoutWithMoney.length > 0) {
    return {
      earnings_available: true,
      earnings_pence: payoutWithMoney.reduce(
        (sum, row) => sum + Number(row.driver_owed_pence || 0),
        0
      ),
      earnings_trip_count: payoutRows.length,
    };
  }

  return {
    earnings_available: false,
    earnings_pence: null,
    earnings_trip_count: null,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  console.log("🔥 API DRIVER DETAILS - V4 MODULAR");

  try {
    const { id } = await params;
    const scope = await requireDriverDocumentScope(id);
    if (!scope.ok) return scope.response;

    const supabase = await createClient();
    const db = createAdminClient() ?? supabase;

    console.log("Fetching driver:", id);

    const [
      profileResult,
      vehiclesResult,
      driverDocsResult,
      vehicleDocsResult,
      extraResult,
      jobsResult,
    ] = await Promise.all([
      supabase.from("admin_drivers_list_v4").select("*").eq("id", id).single(),
      supabase.from("admin_driver_vehicles_v4").select("*").eq("driver_id", id),
      supabase.from("admin_driver_documents_with_reviewer_v4_fix").select("*").eq("driver_id", id).eq("entity_type", "driver"),
      supabase.from("admin_driver_documents_with_reviewer_v4_fix").select("*").eq("driver_id", id).eq("entity_type", "vehicle"),
      db
        .from("drivers")
        .select("driver_code, chauffeur_level, last_online_at, last_device_login_at, location_updated_at")
        .eq("id", id)
        .maybeSingle(),
      db.from("driver_jobs_completed_v1").select("driver_id").eq("driver_id", id),
    ]);

    if (profileResult.error) {
      console.error("Driver not found:", profileResult.error);
      return NextResponse.json({ error: "Driver not found" }, { status: 404 });
    }

    let extra = (extraResult.data || null) as ExtraDriverRow | null;
    if (extraResult.error) {
      const fallback = await db
        .from("drivers")
        .select("last_online_at, last_device_login_at, location_updated_at")
        .eq("id", id)
        .maybeSingle();
      extra = (fallback.data || null) as ExtraDriverRow | null;
    }

    const organizationId = profileResult.data.organization_id as string | null;
    const organizationResult = organizationId
      ? await db.from("organizations").select("name").eq("id", organizationId).maybeSingle()
      : { data: null };

    const earnings = await loadDriverEarnings(db, id);
    const completedJobs = jobsResult.error ? null : (jobsResult.data || []).length;
    const fleet = await loadDriverFleetStatus(id);
    const display = buildEligibilityDisplay({
      ...(profileResult.data as Driver),
      fleet_currently_compliant: fleet?.currentlyCompliant,
      fleet_activation_ready: fleet?.activationReady,
      fleet_identity_reviewed: fleet?.identityReviewed,
      fleet_officially_verified: fleet?.officiallyVerified,
      fleet_documents_approved: fleet?.documentsApproved,
      fleet_next_action: fleet?.nextAction,
      fleet_restriction_reasons: fleet?.restrictionReasons,
      fleet_job_eligibility: fleet?.jobEligibility,
      fleet_compliance_status: fleet?.complianceStatus,
      fleet_account_status: fleet?.accountStatus,
      fleet_assessment_accepted: fleet?.assessmentAccepted,
      driver_authority: fleet?.driverAuthority,
      vehicle_authority: fleet?.vehicleAuthority,
    });

    console.log("✅ Driver loaded from V4 modular views");
    console.log("   vehicles:", vehiclesResult.data?.length || 0);
    console.log("   driver_documents:", driverDocsResult.data?.length || 0);
    console.log("   vehicle_documents:", vehicleDocsResult.data?.length || 0);

    return NextResponse.json({
      ...profileResult.data,
      driver_code: extra?.driver_code ?? profileResult.data.driver_code ?? null,
      chauffeur_level: extra?.chauffeur_level ?? null,
      last_online_at: extra?.last_online_at ?? null,
      last_device_login_at: extra?.last_device_login_at ?? null,
      location_updated_at: extra?.location_updated_at ?? null,
      organization_name: organizationResult.data?.name ?? null,
      completed_jobs: completedJobs,
      ...earnings,
      full_name: `${profileResult.data.first_name} ${profileResult.data.last_name}`,
      documents_completed: profileResult.data.total_approved_docs || 0,
      documents_expired: (profileResult.data.expired_driver_docs || 0) + (profileResult.data.expired_vehicle_docs || 0),
      documents_required: profileResult.data.total_required_docs || 0,
      member_since: profileResult.data.created_at,
      vehicles: vehiclesResult.data || [],
      driver_documents: driverDocsResult.data || [],
      vehicle_documents: vehicleDocsResult.data || [],
      ...display,
      ...fleet?.dossierSummary,
      can_receive_jobs: fleet?.jobEligibility === "Ready",
      fleet_currently_compliant: fleet?.currentlyCompliant,
      fleet_activation_ready: fleet?.activationReady,
      fleet_identity_reviewed: fleet?.identityReviewed,
      fleet_officially_verified: fleet?.officiallyVerified,
      fleet_documents_approved: fleet?.documentsApproved,
      fleet_next_action: fleet?.nextAction,
      fleet_restriction_reasons: fleet?.restrictionReasons,
      fleet_job_eligibility: fleet?.jobEligibility,
      fleet_compliance_status: fleet?.complianceStatus,
      fleet_account_status: fleet?.accountStatus,
      fleet_assessment_accepted: fleet?.assessmentAccepted,
      driver_authority: fleet?.driverAuthority ?? null,
      vehicle_authority: fleet?.vehicleAuthority ?? null,
    });
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
