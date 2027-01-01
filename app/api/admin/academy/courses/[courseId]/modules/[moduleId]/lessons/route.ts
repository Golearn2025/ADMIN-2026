import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { findPreparedLesson, findSavedPreparedLesson } from "@/lib/academy/content/prepared-lessons";
import { academyAddLesson, academyGetCourse, academyReorderLessons } from "@/lib/academy/facade";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ courseId: string; moduleId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, moduleId } = await context.params;
    const body = await request.json();
    const ctx = academyAccessContext(gate);
    const prepared = findPreparedLesson(body?.preparedKey, courseId, moduleId);
    if (prepared) {
      const course = await academyGetCourse(ctx, courseId);
      const lessons = course.modules.find((item) => item.id === moduleId)?.lessons ?? [];
      if (findSavedPreparedLesson(prepared, lessons, body.title)) {
        return NextResponse.json({ error: "This lesson has already been saved. Refresh the page to open it." }, { status: 409 });
      }
    }
    return NextResponse.json(await academyAddLesson(ctx, courseId, moduleId, body));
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
