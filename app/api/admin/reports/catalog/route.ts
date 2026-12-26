import { requireComplianceStaff } from "@/lib/compliance/auth";
import { REPORT_CATALOG } from "@/lib/compliance/reports/catalog";
import { NextResponse } from "next/server";

export async function GET() {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  return NextResponse.json({ reports: REPORT_CATALOG });
}
