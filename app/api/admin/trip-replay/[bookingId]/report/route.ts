import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { getLatestTripReport, saveTripReport } from "@/lib/trip-replay/save-trip-report";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const admin = await requireAdminAccess();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { bookingId } = await params;
  const report = await getLatestTripReport(bookingId);
  return NextResponse.json({ report });
}

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const admin = await requireAdminAccess();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { bookingId } = await params;
  const report = await saveTripReport(bookingId);
  if (!report) {
    return NextResponse.json({ error: "Unable to generate trip report" }, { status: 500 });
  }
  return NextResponse.json({ report });
}
