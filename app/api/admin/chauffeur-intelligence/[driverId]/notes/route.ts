import { NextRequest, NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { addQuestionnaireAdminNote } from "@/lib/chauffeur-profile/service";
import { getProfileStore } from "@/lib/chauffeur-profile/store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ driverId: string }> }
) {
  const admin = await requireAdminAccess();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { driverId } = await params;
  const store = getProfileStore();
  if (!(await store.schemaReady())) {
    return NextResponse.json({ notes: [] });
  }

  const notes = await store.listAdminNotes(driverId);
  return NextResponse.json({ notes });
}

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
  let note = "";
  try {
    const body = (await request.json()) as { note?: string };
    note = typeof body.note === "string" ? body.note : "";
  } catch {
    note = "";
  }

  try {
    const created = await addQuestionnaireAdminNote({
      driverId,
      note,
      adminUserId: admin.user.id,
    });
    return NextResponse.json({ ok: true, note: created });
  } catch {
    return NextResponse.json({ error: "Unable to save note" }, { status: 400 });
  }
}