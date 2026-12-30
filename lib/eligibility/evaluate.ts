import type { DriverJobEligibility, EligibilityReason } from "./types";
import { isEligibilityEnforcementEnabled } from "./enforcement";

type QueryClient = {
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  from?: (table: string) => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string
      ) => {
        maybeSingle: () => PromiseLike<{
          data: { can_receive_jobs?: boolean | null } | null;
          error: { message: string } | null;
        }>;
      };
    };
  };
};

function asEligibility(data: unknown): DriverJobEligibility {
  const row = (data || {}) as Record<string, unknown>;
  const reasons = Array.isArray(row.reasons) ? (row.reasons as EligibilityReason[]) : [];
  return {
    ok: row.ok === true,
    blocking: row.blocking === true || row.ok !== true,
    driver_id: typeof row.driver_id === "string" ? row.driver_id : null,
    vehicle_id: typeof row.vehicle_id === "string" ? row.vehicle_id : null,
    leg_id: typeof row.leg_id === "string" ? row.leg_id : null,
    reasons,
  };
}

export async function evaluateDriverJobEligibility(
  supabaseClient: unknown,
  input: { driverId: string; vehicleId?: string | null; legId?: string | null }
): Promise<DriverJobEligibility> {
  const client = supabaseClient as QueryClient;
  if (!isEligibilityEnforcementEnabled()) {
    return liveProductionDecision(client, input);
  }
  const { data, error } = await client.rpc("driver_job_eligibility", {
    p_driver_id: input.driverId,
    p_vehicle_id: input.vehicleId ?? null,
    p_leg_id: input.legId ?? null,
  });
  if (error) {
    const missingRpc = /driver_job_eligibility|Could not find the function|PGRST202/i.test(
      error.message || ""
    );
    if (missingRpc) {
      return unifiedAdminDecision(input);
    }
    return {
      ok: false,
      blocking: true,
      driver_id: input.driverId,
      vehicle_id: input.vehicleId ?? null,
      leg_id: input.legId ?? null,
      reasons: [
        {
          code: "ELIGIBILITY_UNAVAILABLE",
          severity: "block",
          message: "Eligibility could not be confirmed.",
        },
      ],
    };
  }
  return asEligibility(data);
}

async function liveProductionDecision(
  client: QueryClient,
  input: { driverId: string; vehicleId?: string | null; legId?: string | null }
): Promise<DriverJobEligibility> {
  if (!client.from) {
    return {
      ok: false,
      blocking: true,
      driver_id: input.driverId,
      vehicle_id: input.vehicleId ?? null,
      leg_id: input.legId ?? null,
      reasons: [
        {
          code: "ELIGIBILITY_UNAVAILABLE",
          severity: "block",
          message: "Live job access could not be confirmed.",
        },
      ],
    };
  }
  const { data, error } = await client
    .from("driver_compliance_v3")
    .select("can_receive_jobs")
    .eq("driver_id", input.driverId)
    .maybeSingle();
  const ok = !error && data?.can_receive_jobs === true;
  return {
    ok,
    blocking: !ok,
    driver_id: input.driverId,
    vehicle_id: input.vehicleId ?? null,
    leg_id: input.legId ?? null,
    reasons: ok
      ? []
      : [
          {
            code: "LIVE_JOB_ACCESS",
            severity: "block",
            message: "Live production jobs still follow the current access rule until enforcement is authorised.",
          },
        ],
  };
}

async function unifiedAdminDecision(input: {
  driverId: string;
  vehicleId?: string | null;
  legId?: string | null;
}): Promise<DriverJobEligibility> {
  const { loadDriverFleetStatus } = await import("@/lib/compliance/fleet-driver-status");
  const status = await loadDriverFleetStatus(input.driverId);
  const ok = status?.jobEligibility === "Ready";
  return {
    ok,
    blocking: !ok,
    driver_id: input.driverId,
    vehicle_id: input.vehicleId ?? null,
    leg_id: input.legId ?? null,
    reasons: ok
      ? []
      : (status?.restrictionReasons || ["Driver cannot receive jobs."]).map((message) => ({
          code: "UNIFIED_ELIGIBILITY",
          severity: "block" as const,
          message,
        })),
  };
}

export function firstBlockingReason(result: DriverJobEligibility): string {
  return (
    result.reasons.find((reason) => reason.severity === "block")?.message ||
    "Driver is not eligible for this job."
  );
}
