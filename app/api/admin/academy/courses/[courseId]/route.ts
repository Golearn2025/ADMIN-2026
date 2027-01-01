import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyGetCourse, academyUpdateCourse } from "@/lib/academy/facade";

export async function GET(_: NextRequest, context: { params: Promise<{ courseId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId } = await context.params;
    return NextResponse.json(await academyGetCourse(academyAccessContext(gate), courseId));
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
    return NextResponse.json(await academyUpdateCourse(academyAccessContext(gate), courseId, body));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
