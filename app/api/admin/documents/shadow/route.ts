import { NextRequest, NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { loadShadowWorkspace } from "@/lib/document-intelligence/shadow/workspace";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Shadow audit is available only in the local workspace" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const payload = await loadShadowWorkspace({
    documentType: searchParams.get("documentType") || undefined,
    authority: searchParams.get("authority") || undefined,
    insurer: searchParams.get("insurer") || undefined,
    template: searchParams.get("template") || undefined,
    severity: searchParams.get("severity") || undefined,
    reviewStatus: searchParams.get("reviewStatus") || undefined,
    confirmation: searchParams.get("confirmation") || undefined,
    category: searchParams.get("category") || undefined,
    queue: searchParams.get("queue") || undefined,
    correctionReason: searchParams.get("correctionReason") || undefined,
    page: Number(searchParams.get("page") || "1"),
    pageSize: Number(searchParams.get("pageSize") || "25"),
  });
  return NextResponse.json(payload);
}
