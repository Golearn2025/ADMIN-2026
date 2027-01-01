import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyAddLesson, academyReorderLessons } from "@/lib/academy/facade";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ courseId: string; moduleId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, moduleId } = await context.params;
    const body = await request.json();
    return NextResponse.json(await academyAddLesson(academyAccessContext(gate), courseId, moduleId, body));
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ courseId: string; moduleId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, moduleId } = await context.params;
    const body = await request.json();
    return NextResponse.json(await academyReorderLessons(academyAccessContext(gate), courseId, moduleId, body.orderedIds));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
