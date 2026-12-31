import { NextRequest, NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { loadProductionExceptionWorkspace } from "@/lib/document-intelligence/production-exceptions";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  const { searchParams } = new URL(request.url);
  const payload = await loadProductionExceptionWorkspace({
    documentType: searchParams.get("documentType") || undefined,
    severity: searchParams.get("severity") || undefined,
    reviewStatus: searchParams.get("reviewStatus") || undefined,
    confirmation: searchParams.get("confirmation") || undefined,
    category: searchParams.get("category") || undefined,
    queue: searchParams.get("queue") || undefined,
    driverId: searchParams.get("driver") || searchParams.get("driverId") || undefined,
    documentId: searchParams.get("document") || searchParams.get("documentId") || undefined,
    page: Number(searchParams.get("page") || "1"),
    pageSize: Number(searchParams.get("pageSize") || "25"),
  });
  return NextResponse.json(payload);
}
