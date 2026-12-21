import { NextRequest, NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { reopenQuestionnaire } from "@/lib/chauffeur-profile/service";
import { getProfileStore } from "@/lib/chauffeur-profile/store";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ driverId: string }> }
) {
  const admin = await requireAdminAccess();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getProfileStore();
  if (!(await store.schemaReady())) {
    return NextResponse.json(
      { error: "Questionnaire storage is not available yet" },
      { status: 409 }
    );
  }

  const { driverId } = await params;
  let reason: string | undefined;
  try {
    const body = (await request.json()) as { reason?: string };
    reason = body.reason;
  } catch {
    reason = undefined;
  }

  try {
    await reopenQuestionnaire({
      driverId,
      adminUserId: admin.user.id,
      reason,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to reopen questionnaire" }, { status: 409 });
  }
}
