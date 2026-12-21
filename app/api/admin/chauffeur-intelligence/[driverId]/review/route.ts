import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { markQuestionnaireReviewed } from "@/lib/chauffeur-profile/service";
import { getProfileStore } from "@/lib/chauffeur-profile/store";

export async function POST(
  _request: Request,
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
  try {
    await markQuestionnaireReviewed({
      driverId,
      adminUserId: admin.user.id,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to mark as reviewed" }, { status: 409 });
  }
}
