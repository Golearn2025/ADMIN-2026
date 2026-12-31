import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { kickDocumentAutoReview } from "@/lib/document-intelligence/auto-review-runner";
import { kickDocumentOcrWorker } from "@/lib/document-intelligence/ocr-worker";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET() {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Review queue unavailable" }, { status: 500 });

  const { data, error } = await admin
    .from("document_auto_review_jobs")
    .select("status");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const counts = { queued: 0, processing: 0, approved: 0, manual: 0, skipped: 0, failed: 0 };
  for (const row of data ?? []) {
    const status = row.status as keyof typeof counts;
    if (status in counts) counts[status] += 1;
  }
  return NextResponse.json({ counts });
}

export async function POST() {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  kickDocumentOcrWorker();
  kickDocumentAutoReview();
  return NextResponse.json({ queued: true });
}
