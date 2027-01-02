import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { academyEnrol, academyRecertify } from "@/lib/academy/facade";
import { readBody } from "@/lib/academy/programme/route";
import { changeEnrolments, getLearnerProfile, getLearning } from "@/lib/academy/services/learning";

export async function GET(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const person = request.nextUrl.searchParams.get("person");
    return NextResponse.json(person ? await getLearnerProfile(ctx, person) : await getLearning(ctx), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const body = await readBody(request);
    const ctx = academyAccessContext(gate);
    if (body.action === "enrol" || body.action === "withdraw" || body.personIds !== undefined) {
      return NextResponse.json(await changeEnrolments(ctx, body));
    }
    if (body.action === "recertify") {
      return NextResponse.json(await academyRecertify(ctx, body), { status: 201 });
    }
    return NextResponse.json(await academyEnrol(ctx, body), { status: 201 });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
