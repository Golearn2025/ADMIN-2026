import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academySimulate } from "@/lib/academy/facade";

export async function POST(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const body = await request.json();
    return NextResponse.json(
      await academySimulate(academyAccessContext(gate), {
        enrolmentId: String(body?.enrolmentId ?? ""),
        lessonId: String(body?.lessonId ?? ""),
        action: body?.action === "answer" || body?.action === "complete" ? body.action : "open",
        answerId: body?.answerId,
        checkedItemIds: body?.checkedItemIds,
      })
    );
  } catch (error) {
    return academyErrorResponse(error);
  }
}
