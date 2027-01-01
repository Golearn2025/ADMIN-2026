import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyEnrol, academyRecertify } from "@/lib/academy/facade";

export async function POST(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const body = await request.json();
    const ctx = academyAccessContext(gate);
    if (body?.action === "recertify") {
      return NextResponse.json(await academyRecertify(ctx, body), { status: 201 });
    }
    return NextResponse.json(await academyEnrol(ctx, body), { status: 201 });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
