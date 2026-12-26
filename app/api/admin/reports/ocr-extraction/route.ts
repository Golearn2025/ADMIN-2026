import { requireDocumentStaff } from "@/lib/auth/document-staff";
import {
  getOrgDriverReviewQueue,
  getOrgOcrExtractionPage,
} from "@/lib/document-intelligence/service";
import {
  getOrgScanJobStatus,
  startOrgScanJob,
} from "@/lib/document-intelligence/ocr/org-scan-job";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

function readListParams(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  return {
    page: Number(searchParams.get("page") || 1),
    pageSize: Number(searchParams.get("pageSize") || 20),
    filter: searchParams.get("filter") || "all",
    documentType: searchParams.get("documentType") || "all",
    q: searchParams.get("q") || "",
    queue: searchParams.get("queue") || "check",
    authority: searchParams.get("authority") || "all",
    driverId: searchParams.get("driverId") || "",
    queuePage: Number(searchParams.get("queuePage") || 1),
    queuePageSize: Number(searchParams.get("queuePageSize") || 20),
  };
}

async function loadReport(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  params: ReturnType<typeof readListParams>
) {
  const queue = await getOrgDriverReviewQueue(supabase, {
    organizationId,
    page: params.queuePage,
    pageSize: params.queuePageSize,
    queue: params.queue,
    authority: params.authority,
    q: params.q,
  });

  const report = await getOrgOcrExtractionPage(supabase, {
    organizationId,
    page: params.page,
    pageSize: params.pageSize,
    filter: params.filter,
    documentType: params.documentType,
    q: params.driverId ? "" : params.q,
    driverId: params.driverId || undefined,
    driverIds: params.driverId ? undefined : queue.driverIds,
  });

  return { ...report, queue, scanJob: getOrgScanJobStatus() };
}

export async function GET(request: NextRequest) {
  try {
    const staffResult = await requireDocumentStaff();
    if (!staffResult.ok) return staffResult.response;

    const organizationId = staffResult.staff.currentOrgId;
    if (!organizationId) {
      return NextResponse.json({ error: "No organization context found" }, { status: 400 });
    }

    const supabase = await createClient();
    const report = await loadReport(supabase, organizationId, readListParams(request));
    return NextResponse.json(report);
  } catch (error) {
    console.error("OCR extraction report error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const staffResult = await requireDocumentStaff();
    if (!staffResult.ok) return staffResult.response;

    const organizationId = staffResult.staff.currentOrgId;
    if (!organizationId) {
      return NextResponse.json({ error: "No organization context found" }, { status: 400 });
    }

    const scanJob = startOrgScanJob({
      organizationId,
      actorId: staffResult.staff.userId,
    });
    const supabase = await createClient();
    const report = await loadReport(supabase, organizationId, readListParams(request));
    return NextResponse.json({ ...report, scanJob });
  } catch (error) {
    console.error("OCR extraction scan error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
