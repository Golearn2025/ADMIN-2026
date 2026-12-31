import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { addModule, reorderModules } from "@/lib/academy/services/courses";

export async function POST(request: NextRequest, context: { params: Promise<{ courseId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId } = await context.params;
    const body = await request.json();
    return NextResponse.json(addModule(courseId, body, gate.access.user.id));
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
    return NextResponse.json(reorderModules(courseId, body.orderedIds, gate.access.user.id));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
