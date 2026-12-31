import { NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { getAcademyOverview } from "@/lib/academy/services/overview";

export async function GET() {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    return NextResponse.json(getAcademyOverview());
  } catch (error) {
    return academyErrorResponse(error);
  }
}
