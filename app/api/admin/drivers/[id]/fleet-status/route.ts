import { NextResponse } from "next/server";
import { requireDriverDocumentScope } from "@/lib/auth/document-staff";
import { loadDriverFleetStatus } from "@/lib/compliance/fleet-driver-status";
import { toIndividualDriverStatus } from "@/lib/compliance/fleet-payload";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const scope = await requireDriverDocumentScope(id);
  if (!scope.ok) return scope.response;
  const status = await loadDriverFleetStatus(id);
  if (!status) return NextResponse.json({ error: "Driver not found" }, { status: 404 });
  return NextResponse.json({ source: status.eligibilitySource || "fleet-driver-status", status: toIndividualDriverStatus(status) });
}
