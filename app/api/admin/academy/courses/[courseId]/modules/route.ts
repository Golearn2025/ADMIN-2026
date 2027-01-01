import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyAddModule, academyReorderModules } from "@/lib/academy/facade";

export async function POST(request: NextRequest, context: { params: Promise<{ courseId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId } = await context.params;
    const body = await request.json();
    return NextResponse.json(await academyAddModule(academyAccessContext(gate), courseId, body));
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ courseId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId } = await context.params;
    const body = await request.json();
    return NextResponse.json(await academyReorderModules(academyAccessContext(gate), courseId, body.orderedIds));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
