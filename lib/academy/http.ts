import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { isAcademyLocalEnabled } from "./gate";
import { AcademyServiceError } from "./services/helpers";

export async function requireAcademyAdmin() {
  if (!isAcademyLocalEnabled()) {
    return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  }
  const access = await requireAdminAccess();
  if (!access) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { access };
}

export function academyErrorResponse(error: unknown) {
  if (error instanceof AcademyServiceError) {
    return NextResponse.json(
      { error: error.message, errors: error.errors ?? [] },
      { status: error.status }
    );
  }
  return NextResponse.json({ error: "Academy request failed." }, { status: 500 });
}
