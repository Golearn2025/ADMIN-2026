import { NextRequest, NextResponse } from "next/server";
import { requireComplianceStaff } from "@/lib/compliance/auth";
import { rangeFor, readListParams } from "@/lib/compliance/list";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { searchParams } = new URL(request.url);
  const params = readListParams(searchParams);
  const status = searchParams.get("status") || "open";
  const { from, to } = rangeFor(params.page, params.pageSize);
  const supabase = staffResult.staff.supabase;
  const organizationId = staffResult.staff.organizationId;

  let query = supabase
    .from("job_eligibility_incidents")
    .select("*", { count: "exact" })
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .range(from, to);
  if (status !== "all") query = query.eq("status", status);

  const { data, error, count } = await query;
  if (error) {
    const missing = /does not exist|schema cache|could not find/i.test(error.message);
    return NextResponse.json(
      {
        error: missing
          ? "Job eligibility incidents are not available until the Phase 6F RC SQL is applied."
          : error.message,
        rows: [],
        total: 0,
        unavailable: missing,
      },
      { status: missing ? 503 : 500 }
    );
  }

  const incidents = data || [];
  const orgLegIds = [...new Set(incidents.map((row) => String(row.booking_leg_id)).filter(Boolean))];
  const { data: legs, error: legsError } = orgLegIds.length
    ? await supabase
        .from("booking_legs")
        .select("id, booking_id, organization_id, status, assigned_driver_id, assigned_vehicle_id")
        .eq("organization_id", organizationId)
        .in("id", orgLegIds)
    : { data: [], error: null };
  if (legsError) return NextResponse.json({ error: legsError.message }, { status: 500 });

  const driverIds = [...new Set(incidents.map((row) => row.driver_id).filter(Boolean))] as string[];
  const vehicleIds = [...new Set(incidents.map((row) => row.vehicle_id).filter(Boolean))] as string[];
  const bookingIds = [...new Set((legs || []).map((leg) => String(leg.booking_id)).filter(Boolean))];

  const [{ data: drivers }, { data: vehicles }, { data: bookings }] = await Promise.all([
    driverIds.length
      ? supabase.from("drivers").select("id, driver_code, first_name, last_name, organization_id").in("id", driverIds).eq("organization_id", organizationId)
      : Promise.resolve({ data: [] }),
    vehicleIds.length
      ? supabase.from("vehicles").select("id, license_plate, make, model, year, organization_id").in("id", vehicleIds).eq("organization_id", organizationId)
      : Promise.resolve({ data: [] }),
    bookingIds.length
      ? supabase.from("bookings").select("id, reference, organization_id").in("id", bookingIds).eq("organization_id", organizationId)
      : Promise.resolve({ data: [] }),
  ]);

  const legById = new Map((legs || []).map((leg) => [String(leg.id), leg]));
  const driverById = new Map((drivers || []).map((row) => [String(row.id), row]));
  const vehicleById = new Map((vehicles || []).map((row) => [String(row.id), row]));
  const bookingById = new Map((bookings || []).map((row) => [String(row.id), row]));

  const rows = incidents
    .filter((incident) => {
      const leg = legById.get(String(incident.booking_leg_id));
      return Boolean(leg) && String(leg?.organization_id) === organizationId;
    })
    .map((incident) => {
      const leg = legById.get(String(incident.booking_leg_id));
      const driver = incident.driver_id ? driverById.get(String(incident.driver_id)) : null;
      const vehicle = incident.vehicle_id ? vehicleById.get(String(incident.vehicle_id)) : null;
      const booking = leg?.booking_id ? bookingById.get(String(leg.booking_id)) : null;
      return {
        id: incident.id,
        bookingLegId: incident.booking_leg_id,
        bookingReference: booking?.reference || null,
        driverId: incident.driver_id,
        driverCode: driver?.driver_code || null,
        driverName: driver ? `${driver.first_name || ""} ${driver.last_name || ""}`.trim() : null,
        vehicleId: incident.vehicle_id,
        vehicleRegistration: vehicle?.license_plate || null,
        vehicleLabel: vehicle ? `${vehicle.make || ""} ${vehicle.model || ""}`.trim() : null,
        severity: incident.severity,
        incidentReason: incident.incident_reason,
        timestamp: incident.created_at,
        currentStatus: incident.current_booking_status || leg?.status || null,
        escalation: incident.escalated === true,
        resolution: incident.resolution,
        resolvedBy: incident.resolved_by_name || incident.resolved_by,
        resolvedAt: incident.resolved_at,
        status: incident.status,
        tripPhase: incident.trip_phase,
        attemptedStatus: incident.attempted_status,
        legalBlocker: incident.legal_blocker,
        commercialBlocker: incident.commercial_blocker,
      };
    });

  return NextResponse.json({
    rows,
    total: count || rows.length,
    page: params.page,
    pageSize: params.pageSize,
  });
}
