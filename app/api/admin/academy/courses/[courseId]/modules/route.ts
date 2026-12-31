import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { addModule } from "@/lib/academy/services/courses";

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
