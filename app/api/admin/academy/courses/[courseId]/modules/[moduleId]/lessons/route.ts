import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { addLesson, reorderLessons } from "@/lib/academy/services/courses";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ courseId: string; moduleId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, moduleId } = await context.params;
    const body = await request.json();
    return NextResponse.json(addLesson(courseId, moduleId, body, gate.access.user.id));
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
    return NextResponse.json(reorderLessons(courseId, moduleId, body.orderedIds, gate.access.user.id));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
