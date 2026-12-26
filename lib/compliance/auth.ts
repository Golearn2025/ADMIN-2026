import { NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { createAdminClient } from "@/lib/supabase/admin";

export type ComplianceStaff = {
  userId: string;
  userName: string;
  organizationId: string;
  supabase: NonNullable<ReturnType<typeof createAdminClient>>;
};

export async function requireComplianceStaff(): Promise<
  { ok: true; staff: ComplianceStaff } | { ok: false; response: NextResponse }
> {
  const staffResult = await requireDocumentStaff();
  if (!staffResult.ok) return staffResult;

  const organizationId = staffResult.staff.currentOrgId;
  if (!organizationId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "No organization context found" }, { status: 400 }),
    };
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Admin database client unavailable" }, { status: 500 }),
    };
  }

  const {
    data: { user },
  } = await staffResult.staff.supabase.auth.getUser();

  const userName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email ||
    "Admin";

  return {
    ok: true,
    staff: {
      userId: staffResult.staff.userId,
      userName: String(userName),
      organizationId,
      supabase,
    },
  };
}
