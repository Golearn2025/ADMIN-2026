import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { duplicateCourse } from "@/lib/academy/services/courses";

export async function POST(_: NextRequest, context: { params: Promise<{ courseId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId } = await context.params;
    return NextResponse.json(duplicateCourse(courseId, gate.access.user.id), { status: 201 });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
