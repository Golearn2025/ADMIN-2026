import { NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { groupCorrectionFeedback, groupOpenExtractionProblems, groupUnknownLayouts } from "@/lib/document-intelligence/shadow/feedback";
import { readCorrections, readResults } from "@/lib/document-intelligence/shadow/store";

export const runtime = "nodejs";

export async function GET() {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Shadow audit is available only in the local workspace" }, { status: 404 });
  }

  const [results, corrections] = await Promise.all([readResults(), readCorrections()]);
  const unknownLayouts = groupUnknownLayouts(results);
  return NextResponse.json({
    corrections: corrections.length,
    recurringCorrections: groupCorrectionFeedback(corrections, results),
    openExtractionProblems: groupOpenExtractionProblems(results).slice(0, 40),
    unknownLayouts,
    uniqueUnknownLayouts: unknownLayouts.length,
    unknownDocuments: unknownLayouts.reduce((sum, item) => sum + item.documents, 0),
  });
}
