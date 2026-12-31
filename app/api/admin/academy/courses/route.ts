import { NextRequest, NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { createCourse, listCourses } from "@/lib/academy/services/courses";

export async function GET(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const params = request.nextUrl.searchParams;
    return NextResponse.json(
      listCourses({
        q: params.get("q") ?? undefined,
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
    return NextResponse.json(createCourse(body, gate.access.user.id), { status: 201 });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
