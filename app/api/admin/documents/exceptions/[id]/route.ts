import { NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { loadProductionExceptionDocument } from "@/lib/document-intelligence/production-exceptions";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  const { id } = await context.params;
  const payload = await loadProductionExceptionDocument(id);
  if (!payload) return NextResponse.json({ error: "Exception document not found" }, { status: 404 });
  return NextResponse.json(payload);
}
