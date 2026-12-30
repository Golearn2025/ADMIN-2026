import { NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { loadFleetDriverStatuses, summarizeFleet } from "@/lib/compliance/fleet-driver-status";

export const runtime = "nodejs";

export async function GET() {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  const drivers = await loadFleetDriverStatuses();
  return NextResponse.json({
    source: "fleet-driver-status",
    summary: summarizeFleet(drivers),
    drivers,
    queue: drivers.filter((row) => row.nextAction !== "No administrator action"),
  });
}
