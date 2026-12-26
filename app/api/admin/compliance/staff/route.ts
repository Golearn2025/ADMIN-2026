import { requireComplianceStaff } from "@/lib/compliance/auth";
import { rangeFor, readListParams, sanitizeSearch } from "@/lib/compliance/list";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const params = readListParams(new URL(request.url).searchParams);
  const { from, to } = rangeFor(params.page, params.pageSize);
  let query = staffResult.staff.supabase
    .from("admin_staff_register_v1")
    .select("*", { count: "exact" })
    .eq("organization_id", staffResult.staff.organizationId)
    .order("date_of_entry", { ascending: false })
    .range(from, to);
  const q = sanitizeSearch(params.q);
  if (q) query = query.or(`full_name.ilike.%${q}%,dbs_certificate_number.ilike.%${q}%`);
  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ rows: data || [], total: count || 0, page: params.page, pageSize: params.pageSize });
}

export async function POST(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  if (!body.full_name || !body.date_of_entry) {
    return NextResponse.json({ error: "Full name and date of entry are required" }, { status: 400 });
  }
  if (!body.accepts_bookings && !body.dispatches_vehicles) {
    return NextResponse.json(
      { error: "Only staff who accept bookings or dispatch vehicles belong on this register" },
      { status: 400 }
    );
  }
  const { data, error } = await staffResult.staff.supabase
    .from("compliance_staff_register")
    .insert({
      organization_id: staffResult.staff.organizationId,
      member_user_id: body.member_user_id || null,
      full_name: body.full_name,
      date_of_birth: body.date_of_birth || null,
      date_of_entry: body.date_of_entry,
      dbs_certificate_number: body.dbs_certificate_number || null,
      dbs_issued_on: body.dbs_issued_on || null,
      dbs_seen_on: body.dbs_seen_on || null,
      ceased_on: body.ceased_on || null,
      role_label: body.role_label || null,
      accepts_bookings: Boolean(body.accepts_bookings),
      dispatches_vehicles: Boolean(body.dispatches_vehicles),
      operating_centre: body.operating_centre || null,
      dbs_checked_by: staffResult.staff.userId,
      created_by: staffResult.staff.userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ row: data });
}
