import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyPublishSnapshot } from "@/lib/academy/facade";

export async function POST(_: NextRequest, context: { params: Promise<{ courseId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const { courseId } = await context.params;
    return NextResponse.json(await academyPublishSnapshot(academyAccessContext(gate), courseId));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
