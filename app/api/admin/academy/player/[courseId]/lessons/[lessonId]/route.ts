import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { completePlayerLesson, getPlayerLesson, submitPlayerAnswer } from "@/lib/academy/services/player";

export async function GET(
  _: NextRequest,
  context: { params: Promise<{ courseId: string; lessonId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, lessonId } = await context.params;
    return NextResponse.json(getPlayerLesson(courseId, lessonId));
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ courseId: string; lessonId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, lessonId } = await context.params;
    const body = await request.json();
    if (body?.action === "complete") {
      return NextResponse.json(completePlayerLesson(courseId, lessonId, body?.checkedItemIds));
    }
    return NextResponse.json(submitPlayerAnswer(courseId, lessonId, body?.answerId));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
