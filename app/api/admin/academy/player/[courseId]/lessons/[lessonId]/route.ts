import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyPreviewAnswer, academyPreviewComplete, academyPreviewLesson } from "@/lib/academy/facade";

export async function GET(
  _: NextRequest,
  context: { params: Promise<{ courseId: string; lessonId: string }> }
) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId, lessonId } = await context.params;
    return NextResponse.json(await academyPreviewLesson(academyAccessContext(gate), courseId, lessonId));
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
    const ctx = academyAccessContext(gate);
    if (body?.action === "complete") {
      return NextResponse.json(await academyPreviewComplete(ctx, courseId, lessonId, body?.checkedItemIds));
    }
    return NextResponse.json(await academyPreviewAnswer(ctx, courseId, lessonId, body?.answerId));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
