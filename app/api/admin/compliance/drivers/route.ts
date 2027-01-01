import { requireComplianceStaff } from "@/lib/compliance/auth";
import { rangeFor, readListParams, sanitizeSearch } from "@/lib/compliance/list";
import {
  compactNationalInsuranceNumber,
  isValidNationalInsuranceNumber,
  maskNationalInsuranceNumber,
} from "@/lib/features/drivers/national-insurance";
import { loadFleetDriverStatuses } from "@/lib/compliance/fleet-driver-status";
import { validatedAuthority } from "@/lib/compliance/sql-overlay";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { searchParams } = new URL(request.url);
  const params = readListParams(searchParams);
  const authority = searchParams.get("authority") || "all";
  const { from, to } = rangeFor(params.page, params.pageSize);

  let query = staffResult.staff.supabase
    .from("admin_driver_register_v1")
    .select("*", { count: "exact" })
    .eq("organization_id", staffResult.staff.organizationId)
    .order("surname", { ascending: true })
    .range(from, to);

  const q = sanitizeSearch(params.q);
  if (q) {
    query = query.or(
      `driver_name.ilike.%${q}%,phv_licence_number.ilike.%${q}%,call_sign.ilike.%${q}%,surname.ilike.%${q}%`
    );
  }
  if (authority !== "all") {
    query = query.ilike("phv_issuing_authority", `%${authority}%`);
  }

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const fleet = new Map((await loadFleetDriverStatuses({ allowStale: true }).catch(() => [])).map((row) => [row.driverId, row]));
  const rows = (data || []).map((row) => {
    const record = row as Record<string, unknown>;
    const status = fleet.get(String(record.driver_id));
    const masked = maskNationalInsuranceNumber(
      typeof record.national_insurance_number === "string" ? record.national_insurance_number : null
    );
    return {
      ...record,
      phv_issuing_authority: status ? status.driverAuthority : validatedAuthority(record.phv_issuing_authority as string | null),
      ...(status ? { compliance_status: status.complianceStatus, can_receive_jobs: status.jobEligibility === "Ready", job_eligibility: status.jobEligibility } : {}),
      national_insurance_number: masked,
      national_insurance_masked: masked,
    };
  });
  return NextResponse.json({
    rows,
    total: count || 0,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export async function PATCH(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  const driverId = String(body.driver_id || "");
  if (!driverId) return NextResponse.json({ error: "driver_id required" }, { status: 400 });

  const { data: driver } = await staffResult.staff.supabase
    .from("drivers")
    .select("id, organization_id")
    .eq("id", driverId)
    .maybeSingle();
  if (!driver || driver.organization_id !== staffResult.staff.organizationId) {
    return NextResponse.json({ error: "Driver not found" }, { status: 404 });
  }

  const compactNino = compactNationalInsuranceNumber(body.national_insurance_number);
  if (compactNino && !isValidNationalInsuranceNumber(compactNino) && !String(body.national_insurance_number || "").includes("*")) {
    return NextResponse.json({ error: "Invalid National Insurance Number format" }, { status: 400 });
  }

  const payload: Record<string, unknown> = {
    driver_id: driverId,
    organization_id: staffResult.staff.organizationId,
    address: body.address || null,
    postcode: body.postcode || null,
    date_of_birth: body.date_of_birth || null,
    call_sign: body.call_sign || null,
    right_to_work_status: body.right_to_work_status || null,
    right_to_work_checked_on: body.right_to_work_checked_on || null,
    notes: body.notes || null,
    updated_by: staffResult.staff.userId,
    updated_at: new Date().toISOString(),
  };
  if (!String(body.national_insurance_number || "").includes("*")) {
    payload.national_insurance_number = compactNino || null;
  }

  const { error } = await staffResult.staff.supabase
    .from("compliance_driver_register")
    .upsert(payload, { onConflict: "driver_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (body.started_on) {
    await staffResult.staff.supabase.from("compliance_driver_availability_periods").insert({
      organization_id: staffResult.staff.organizationId,
      driver_id: driverId,
      started_on: body.started_on,
      ended_on: body.ended_on || null,
      restart_on: body.restart_on || null,
      finish_on: body.finish_on || null,
      created_by: staffResult.staff.userId,
    });
  }

  return NextResponse.json({ ok: true });
}
