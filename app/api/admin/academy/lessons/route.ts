import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { listLessons } from "@/lib/academy/services/lessons";

export async function GET(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const params = request.nextUrl.searchParams;
    return NextResponse.json(
      listLessons({
        q: params.get("q") ?? undefined,
        page: Number(params.get("page") ?? "1"),
        pageSize: Number(params.get("pageSize") ?? "20"),
      })
    );
  } catch (error) {
    return academyErrorResponse(error);
  }
}
