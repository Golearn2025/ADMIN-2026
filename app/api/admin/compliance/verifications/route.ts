import { requireComplianceStaff } from "@/lib/compliance/auth";
import { rangeFor, readListParams, sanitizeSearch } from "@/lib/compliance/list";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { searchParams } = new URL(request.url);
  const params = readListParams(searchParams);
  const state = searchParams.get("state") || "all";
  const entityType = searchParams.get("entityType") || "all";
  const { from, to } = rangeFor(params.page, params.pageSize);

  let query = staffResult.staff.supabase
    .from("admin_licence_verification_v1")
    .select("*", { count: "exact" })
    .eq("organization_id", staffResult.staff.organizationId)
    .order("subject_name", { ascending: true })
    .range(from, to);
  if (state !== "all") query = query.eq("verification_state", state);
  if (entityType !== "all") query = query.eq("entity_type", entityType);
  const q = sanitizeSearch(params.q);
  if (q) query = query.or(`subject_name.ilike.%${q}%,licence_number.ilike.%${q}%`);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ rows: data || [], total: count || 0, page: params.page, pageSize: params.pageSize });
}

export async function POST(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  if (!body.entity_type || !body.entity_id || !body.result) {
    return NextResponse.json({ error: "entity_type, entity_id and result are required" }, { status: 400 });
  }
  const { data, error } = await staffResult.staff.supabase
    .from("licence_verifications")
    .insert({
      organization_id: staffResult.staff.organizationId,
      entity_type: body.entity_type,
      entity_id: body.entity_id,
      driver_id: body.driver_id || null,
      vehicle_id: body.vehicle_id || null,
      licence_number: body.licence_number || null,
      issuing_authority: body.issuing_authority || null,
      method: body.method || "manual",
      result: body.result,
      evidence: body.evidence || null,
      notes: body.notes || null,
      checked_by: staffResult.staff.userId,
      checked_by_name: staffResult.staff.userName,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ row: data });
}
