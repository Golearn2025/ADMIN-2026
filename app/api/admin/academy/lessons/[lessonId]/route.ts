import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyGetLesson, academyUpdateLesson } from "@/lib/academy/facade";

export async function GET(_: NextRequest, context: { params: Promise<{ lessonId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { lessonId } = await context.params;
    return NextResponse.json(await academyGetLesson(academyAccessContext(gate), lessonId));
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
    return NextResponse.json(await academyUpdateLesson(academyAccessContext(gate), lessonId, body));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
