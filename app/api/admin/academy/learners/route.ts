import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyCreateLearner, academyListLearners } from "@/lib/academy/facade";

export async function GET(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const params = request.nextUrl.searchParams;
    return NextResponse.json(
      await academyListLearners(academyAccessContext(gate), {
        q: params.get("q") ?? undefined,
        kind: params.get("kind") ?? undefined,
        status: params.get("status") ?? undefined,
        page: Number(params.get("page") ?? "1"),
        pageSize: Number(params.get("pageSize") ?? "20"),
      })
    );
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const body = await request.json();
    return NextResponse.json(await academyCreateLearner(academyAccessContext(gate), body), { status: 201 });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
