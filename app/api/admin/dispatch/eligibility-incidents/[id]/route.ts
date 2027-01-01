import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireComplianceStaff } from "@/lib/compliance/auth";

async function loadOrgIncident(id: string, organizationId: string, supabase: SupabaseClient) {
  const { data: incident, error } = await supabase.from("job_eligibility_incidents").select("*").eq("id", id).maybeSingle();
  if (error) {
    const missing = /does not exist|schema cache|could not find/i.test(error.message);
    return {
      error: missing
        ? "Job eligibility incidents are not available until the Phase 6F RC SQL is applied."
        : error.message,
      status: missing ? (503 as const) : (500 as const),
    };
  }
  if (!incident) return { error: "Incident not found", status: 404 as const };
  const { data: leg } = await supabase
    .from("booking_legs")
    .select("id, booking_id, organization_id, status, assigned_driver_id, assigned_vehicle_id")
    .eq("id", incident.booking_leg_id)
    .maybeSingle();
  if (!leg || String(leg.organization_id) !== organizationId) {
    return { error: "Incident not found", status: 404 as const };
  }
  return { incident, leg };
}

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { id } = await context.params;
  const loaded = await loadOrgIncident(id, staffResult.staff.organizationId, staffResult.staff.supabase);
  if ("error" in loaded && loaded.error) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }
  const { incident, leg } = loaded as { incident: Record<string, unknown>; leg: Record<string, unknown> };
  const supabase = staffResult.staff.supabase;
  const [{ data: driver }, { data: vehicle }, { data: booking }, { data: audit }] = await Promise.all([
    incident.driver_id
      ? supabase.from("drivers").select("id, driver_code, first_name, last_name, organization_id").eq("id", incident.driver_id).eq("organization_id", staffResult.staff.organizationId).maybeSingle()
      : Promise.resolve({ data: null }),
    incident.vehicle_id
      ? supabase.from("vehicles").select("id, license_plate, make, model, year, organization_id").eq("id", incident.vehicle_id).eq("organization_id", staffResult.staff.organizationId).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("bookings").select("id, reference, organization_id").eq("id", leg.booking_id).eq("organization_id", staffResult.staff.organizationId).maybeSingle(),
    supabase
      .from("audit_logs")
      .select("id, action, created_at, new_value, performed_by")
      .eq("entity_type", "booking_leg")
      .eq("entity_id", String(incident.booking_leg_id))
      .in("action", ["job_eligibility_incident", "job_eligibility_incident_resolved", "booking_status_updated", "booking_completed"])
      .order("created_at", { ascending: true }),
  ]);

  return NextResponse.json({
    incident: {
      ...incident,
      bookingReference: booking?.reference || null,
      driverCode: driver?.driver_code || null,
      driverName: driver ? `${driver.first_name || ""} ${driver.last_name || ""}`.trim() : null,
      vehicleRegistration: vehicle?.license_plate || null,
      currentStatus: incident.current_booking_status || leg.status,
    },
    auditHistory: audit || [],
  });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { resolution?: string };
  const resolution = String(body.resolution || "").trim();
  if (!resolution) return NextResponse.json({ error: "Resolution is required" }, { status: 400 });

  const loaded = await loadOrgIncident(id, staffResult.staff.organizationId, staffResult.staff.supabase);
  if ("error" in loaded && loaded.error) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }
  const { incident } = loaded as { incident: Record<string, unknown> };
  const { data, error } = await staffResult.staff.supabase.rpc("resolve_job_eligibility_incident", {
    p_incident_id: id,
    p_resolution: resolution,
    p_organization_id: staffResult.staff.organizationId,
    p_staff_user_id: staffResult.staff.userId,
    p_staff_name: staffResult.staff.userName,
  });
  if (error) {
    const missing = /does not exist|schema cache|could not find/i.test(error.message);
    return NextResponse.json(
      {
        error: missing
          ? "Atomic incident resolution is not available until the Phase 6F RC SQL is applied."
          : error.message,
      },
      { status: missing ? 503 : 500 }
    );
  }
  const result = (data || {}) as { ok?: boolean; error?: string; idempotent?: boolean; incident?: Record<string, unknown> };
  if (result.ok !== true) {
    return NextResponse.json({ error: result.error || "Failed to resolve incident" }, { status: 409 });
  }
  return NextResponse.json({
    ok: true,
    idempotent: result.idempotent === true,
    incident: result.incident || incident,
  });
}
