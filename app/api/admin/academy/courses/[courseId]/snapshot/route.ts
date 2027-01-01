import { NextResponse } from "next/server";
import { requireAcademyAdmin } from "@/lib/academy/http";

/** Closed. Publishing returns only with the validated publication step. */
export async function POST() {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  return NextResponse.json({ error: "This publishing route has been closed." }, { status: 410 });
}
