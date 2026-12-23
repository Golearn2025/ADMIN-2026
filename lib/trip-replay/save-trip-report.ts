import { createAdminClient } from "@/lib/supabase/admin";
import { buildTripReportPdf } from "./build-trip-report-pdf";
import { fillMissingPinStreets } from "./fill-pin-streets";
import { loadTripReplay } from "./load-trip-replay";
import { fetchTripStaticMap } from "./static-map";

export async function saveTripReport(bookingId: string): Promise<{
  reportId: string;
  createdAt: string;
  downloadUrl: string;
} | null> {
  const admin = createAdminClient();
  if (!admin) return null;

  const payload = await loadTripReplay(bookingId);
  if (!payload) return null;

  const pins = await fillMissingPinStreets(payload.pins, payload.pins.length);
  const { data: booking } = await admin
    .from("admin_booking_list")
    .select("customer_first_name, customer_last_name, vehicle_plate, driver_name")
    .eq("id", bookingId)
    .maybeSingle();

  const customerName = [booking?.customer_first_name, booking?.customer_last_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  const trip = {
    ...payload.trip,
    plate_number: payload.trip.plate_number || booking?.vehicle_plate || null,
    driver_name: payload.trip.driver_name || booking?.driver_name || null,
  };

  const mapImage = await fetchTripStaticMap(trip, pins);
  const pdf = await buildTripReportPdf({ trip, pins, customerName, mapImage });
  const createdAt = new Date().toISOString();
  const storagePath = `${bookingId}/${createdAt.replace(/[:.]/g, "-")}.pdf`;

  const { error: uploadError } = await admin.storage
    .from("trip-reports")
    .upload(storagePath, pdf, { contentType: "application/pdf", upsert: false });
  if (uploadError) return null;

  const { data: report, error: insertError } = await admin
    .from("trip_reports")
    .insert({
      booking_id: bookingId,
      storage_path: storagePath,
      pin_count: pins.length,
    })
    .select("id, created_at")
    .single();
  if (insertError || !report) return null;

  const { data: signed } = await admin.storage
    .from("trip-reports")
    .createSignedUrl(storagePath, 60 * 10);

  if (!signed?.signedUrl) return null;
  return { reportId: report.id, createdAt: report.created_at, downloadUrl: signed.signedUrl };
}

export async function getLatestTripReport(bookingId: string): Promise<{
  createdAt: string;
  downloadUrl: string;
} | null> {
  const admin = createAdminClient();
  if (!admin) return null;

  const { data } = await admin
    .from("admin_trip_reports_v1")
    .select("storage_path, created_at")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data?.storage_path) return null;
  const { data: signed } = await admin.storage
    .from("trip-reports")
    .createSignedUrl(data.storage_path, 60 * 10);
  if (!signed?.signedUrl) return null;
  return { createdAt: data.created_at, downloadUrl: signed.signedUrl };
}
