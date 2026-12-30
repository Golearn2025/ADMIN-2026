import { requireDriverDocumentScope } from "@/lib/auth/document-staff";
import { requireComplianceStaff } from "@/lib/compliance/auth";
import {
  compactNationalInsuranceNumber,
  formatNationalInsuranceNumber,
  isValidNationalInsuranceNumber,
  maskNationalInsuranceNumber,
  nationalInsuranceStatus,
} from "@/lib/features/drivers/national-insurance";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const scope = await requireDriverDocumentScope(id);
  if (!scope.ok) return scope.response;

  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;

  const reveal = request.nextUrl.searchParams.get("reveal") === "1";
  let query = await staffResult.staff.supabase
    .from("compliance_driver_register")
    .select("national_insurance_number, national_insurance_status, national_insurance_review_reason, updated_at")
    .eq("driver_id", id)
    .maybeSingle();

  if (query.error && /national_insurance_status|national_insurance_review_reason|column/i.test(query.error.message)) {
    query = await staffResult.staff.supabase
      .from("compliance_driver_register")
      .select("national_insurance_number, updated_at")
      .eq("driver_id", id)
      .maybeSingle();
  }

  if (query.error) {
    return NextResponse.json({ error: "Unable to load National Insurance Number" }, { status: 500 });
  }

  const data = query.data as {
    national_insurance_number?: string | null;
    national_insurance_status?: string | null;
    national_insurance_review_reason?: string | null;
    updated_at?: string | null;
  } | null;
  const number = data?.national_insurance_number || null;
  const status = nationalInsuranceStatus({
    number,
    reviewRequired: data?.national_insurance_status === "review_required",
  });

  return NextResponse.json({
    status,
    masked: maskNationalInsuranceNumber(number),
    review_reason: data?.national_insurance_review_reason || null,
    updated_at: data?.updated_at || null,
    national_insurance_number: reveal ? formatNationalInsuranceNumber(number) || null : undefined,
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const scope = await requireDriverDocumentScope(id);
  if (!scope.ok) return scope.response;

  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;

  const body = await request.json().catch(() => ({}));
  const cannotProvide = Boolean(body.cannot_provide);
  const compact = compactNationalInsuranceNumber(body.national_insurance_number);

  if (!cannotProvide && compact && !isValidNationalInsuranceNumber(compact)) {
    return NextResponse.json({ error: "Invalid National Insurance Number format" }, { status: 400 });
  }

  const { data: driver } = await staffResult.staff.supabase
    .from("drivers")
    .select("id, organization_id")
    .eq("id", id)
    .maybeSingle();
  if (!driver || driver.organization_id !== staffResult.staff.organizationId) {
    return NextResponse.json({ error: "Driver not found" }, { status: 404 });
  }

  const status = cannotProvide ? "review_required" : compact ? "declared" : "missing";
  const payload = {
    driver_id: id,
    organization_id: staffResult.staff.organizationId,
    national_insurance_number: cannotProvide ? null : compact || null,
    national_insurance_status: status,
    national_insurance_review_reason: cannotProvide
      ? "Administrator recorded that the driver cannot provide a National Insurance Number"
      : null,
    updated_by: staffResult.staff.userId,
    updated_at: new Date().toISOString(),
  };

  const { error } = await staffResult.staff.supabase
    .from("compliance_driver_register")
    .upsert(payload, { onConflict: "driver_id" });
  if (error) {
    return NextResponse.json({ error: "Unable to save National Insurance Number" }, { status: 500 });
  }

  await staffResult.staff.supabase.from("driver_national_insurance_audit").insert({
    driver_id: id,
    organization_id: staffResult.staff.organizationId,
    actor_id: staffResult.staff.userId,
    actor_role: "admin",
    action: cannotProvide ? "review_requested" : "corrected",
    masked_value: maskNationalInsuranceNumber(compact),
  });

  return NextResponse.json({
    ok: true,
    status,
    masked: maskNationalInsuranceNumber(compact),
  });
}
