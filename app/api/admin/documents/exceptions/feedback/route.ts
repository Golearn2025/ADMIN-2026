import { NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";

export const runtime = "nodejs";

export async function GET() {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  return NextResponse.json({
    corrections: 0,
    recurringCorrections: [],
    openExtractionProblems: [],
    unknownLayouts: [],
    uniqueUnknownLayouts: 0,
    unknownDocuments: 0,
  });
}
