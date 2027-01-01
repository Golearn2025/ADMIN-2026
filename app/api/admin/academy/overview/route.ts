import { NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyOverview } from "@/lib/academy/facade";

export async function GET() {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    return NextResponse.json(await academyOverview(academyAccessContext(gate)));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
