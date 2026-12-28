import { NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { loadShadowDocument } from "@/lib/document-intelligence/shadow/workspace";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Shadow audit is available only in the local workspace" }, { status: 404 });
  }
  const { id } = await context.params;
  const payload = await loadShadowDocument(id);
  if (!payload) return NextResponse.json({ error: "Shadow document not found" }, { status: 404 });
  return NextResponse.json(payload);
}
