import { requireComplianceStaff } from "@/lib/compliance/auth";
import { runReport } from "@/lib/compliance/reports/query";
import { NextRequest, NextResponse } from "next/server";

function readQuery(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  return {
    reportId: searchParams.get("reportId") || "",
    page: Math.max(1, Number(searchParams.get("page") || 1) || 1),
    pageSize: Math.min(100, Math.max(5, Number(searchParams.get("pageSize") || 20) || 20)),
    q: searchParams.get("q") || "",
    preset: searchParams.get("preset"),
    from: searchParams.get("from"),
    to: searchParams.get("to"),
    status: searchParams.get("status"),
    authority: searchParams.get("authority"),
    driverId: searchParams.get("driverId"),
    vehicleId: searchParams.get("vehicleId"),
  };
}

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  try {
    const result = await runReport(staffResult.staff, readQuery(request));
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not run report" },
      { status: 400 }
    );
  }
}
