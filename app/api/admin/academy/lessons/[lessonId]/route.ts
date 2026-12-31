import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { getLessonBuilder, updateLesson } from "@/lib/academy/services/lessons";

export async function GET(_: NextRequest, context: { params: Promise<{ lessonId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { lessonId } = await context.params;
    return NextResponse.json(getLessonBuilder(lessonId));
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ lessonId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { lessonId } = await context.params;
    const body = await request.json();
    return NextResponse.json(updateLesson(lessonId, body, gate.access.user.id));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
