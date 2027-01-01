import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyConvertLearner } from "@/lib/academy/facade";

export async function POST(request: NextRequest, context: { params: Promise<{ learnerId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { learnerId } = await context.params;
    const body = await request.json();
    return NextResponse.json(await academyConvertLearner(academyAccessContext(gate), learnerId, body?.driverId));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
