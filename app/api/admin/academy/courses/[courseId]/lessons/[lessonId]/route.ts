import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { duplicateLesson, removeDraftLesson } from "@/lib/academy/services/courses";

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
      return NextResponse.json(duplicateLesson(courseId, lessonId, gate.access.user.id), { status: 201 });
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
    return NextResponse.json(removeDraftLesson(courseId, lessonId, gate.access.user.id));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
