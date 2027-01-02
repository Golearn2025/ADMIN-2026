import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyListLessons } from "@/lib/academy/facade";

export async function GET(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const params = request.nextUrl.searchParams;
    return NextResponse.json(
      await academyListLessons(academyAccessContext(gate), {
        q: params.get("q") ?? undefined,
        page: Number(params.get("page") ?? "1"),
        pageSize: Number(params.get("pageSize") ?? "20"),
        all: params.get("all") === "1",
      })
    );
  } catch (error) {
    return academyErrorResponse(error);
  }
}
