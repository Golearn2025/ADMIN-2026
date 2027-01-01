import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyGetLearner, academyUpdateLearner } from "@/lib/academy/facade";

export async function GET(_: NextRequest, context: { params: Promise<{ learnerId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { learnerId } = await context.params;
    return NextResponse.json(await academyGetLearner(academyAccessContext(gate), learnerId));
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ learnerId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { learnerId } = await context.params;
    const body = await request.json();
    return NextResponse.json(await academyUpdateLearner(academyAccessContext(gate), learnerId, body));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
