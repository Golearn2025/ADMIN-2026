import { requireComplianceStaff } from "@/lib/compliance/auth";
import { rangeFor, readListParams, sanitizeSearch } from "@/lib/compliance/list";
import { loadFleetDriverStatuses } from "@/lib/compliance/fleet-driver-status";
import { validatedAuthority } from "@/lib/compliance/sql-overlay";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { searchParams } = new URL(request.url);
  const params = readListParams(searchParams);
  const { from, to } = rangeFor(params.page, params.pageSize);

  let query = staffResult.staff.supabase
    .from("admin_vehicle_register_v1")
    .select("*", { count: "exact" })
    .eq("organization_id", staffResult.staff.organizationId)
    .order("registration_number", { ascending: true })
    .range(from, to);

  const q = sanitizeSearch(params.q);
  if (q) {
    query = query.or(
      `registration_number.ilike.%${q}%,make.ilike.%${q}%,model.ilike.%${q}%,driver_name.ilike.%${q}%,phv_licence_number.ilike.%${q}%`
    );
  }

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    rows: await (async () => {
      const fleet = new Map((await loadFleetDriverStatuses({ allowStale: true }).catch(() => [])).map((row) => [row.vehicleId, row]));
      return ((data || []) as Array<Record<string, unknown>>).map((row) => {
        const status = fleet.get(String(row.vehicle_id));
        return {
          ...row,
          phv_issuing_authority: status ? status.vehicleAuthority : validatedAuthority(row.phv_issuing_authority as string | null),
          ...(status?.motExempt ? { mot_exempt: true } : {}),
        };
      });
    })(),
    total: count || 0,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export async function PATCH(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  const vehicleId = String(body.vehicle_id || "");
  if (!vehicleId) return NextResponse.json({ error: "vehicle_id required" }, { status: 400 });

  const { data: vehicle } = await staffResult.staff.supabase
    .from("vehicles")
    .select("id, organization_id")
    .eq("id", vehicleId)
    .maybeSingle();
  if (!vehicle || vehicle.organization_id !== staffResult.staff.organizationId) {
    return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
  }

  const { error } = await staffResult.staff.supabase.from("compliance_vehicle_register").upsert(
    {
      vehicle_id: vehicleId,
      organization_id: staffResult.staff.organizationId,
      colour: body.colour || null,
      keeper_name: body.keeper_name || null,
      keeper_address: body.keeper_address || null,
      notes: body.notes || null,
      updated_by: staffResult.staff.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "vehicle_id" }
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (body.started_on) {
    await staffResult.staff.supabase.from("compliance_vehicle_availability_periods").insert({
      organization_id: staffResult.staff.organizationId,
      vehicle_id: vehicleId,
      started_on: body.started_on,
      ceased_on: body.ceased_on || null,
      created_by: staffResult.staff.userId,
    });
  }

  return NextResponse.json({ ok: true });
}
