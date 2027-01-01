import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { isAcademyLocalEnabled } from "./gate";
import { isUuid } from "./identity";
import { academyUsesDatabase } from "./runtime";
import { AcademyServiceError } from "./services/helpers";

export async function requireAcademyAdmin() {
  if (!isAcademyLocalEnabled()) {
    return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  }
  const access = await requireAdminAccess();
  if (!access) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (academyUsesDatabase()) {
    const organizationId = access.role.orgId;
    if (!organizationId || !isUuid(organizationId)) {
      return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
    }
    return { access, organizationId };
  }
  return { access, organizationId: access.role.orgId ?? "local-dev-org" };
}

export function academyAccessContext(gate: {
  access?: { user: { id: string } };
  organizationId?: string;
  error?: NextResponse;
}) {
  if (!gate.access || !gate.organizationId) {
    throw new AcademyServiceError("Academy access is incomplete.", 401);
  }
  return { organizationId: gate.organizationId, actorUserId: gate.access.user.id };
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
