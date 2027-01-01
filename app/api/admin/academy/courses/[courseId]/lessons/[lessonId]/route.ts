import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyDuplicateLesson, academyRemoveDraftLesson } from "@/lib/academy/facade";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ courseId: string; lessonId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, lessonId } = await context.params;
    const body = await request.json().catch(() => ({}));
    if (body?.action === "duplicate") {
      return NextResponse.json(await academyDuplicateLesson(academyAccessContext(gate), courseId, lessonId), { status: 201 });
    }
    return NextResponse.json({ error: "Unsupported lesson action." }, { status: 400 });
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function DELETE(
  _: NextRequest,
  context: { params: Promise<{ courseId: string; lessonId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, lessonId } = await context.params;
    return NextResponse.json(await academyRemoveDraftLesson(academyAccessContext(gate), courseId, lessonId));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
