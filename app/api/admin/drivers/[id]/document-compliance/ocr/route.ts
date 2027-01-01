import { requireDriverDocumentScope } from "@/lib/auth/document-staff";
import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import {
  getDriverCompliancePayload,
  scanDocumentOcr,
  scanDriverDocumentsOcr,
} from "@/lib/document-intelligence/service";
import type { DocumentEntityType } from "@/lib/document-intelligence/types";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 180;

const ENTITY_TYPES: DocumentEntityType[] = [
  "driver_document",
  "vehicle_document",
  "operator_licence",
];

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const scope = await requireDriverDocumentScope(id);
    if (!scope.ok) return scope.response;

    const body = await request.json().catch(() => ({}));
    const supabase = await createClient();

    if (body.scanAll === true) {
      const payload = await scanDriverDocumentsOcr(supabase, {
        driverId: id,
        actorId: scope.staff.userId,
      });
      invalidateFleetDriverStatusCache();
      return NextResponse.json({ ...(await getDriverCompliancePayload(supabase, id, { withReview: true })), scanFailures: (payload as { scanFailures?: string[] }).scanFailures });
    }

    if (!ENTITY_TYPES.includes(body.entityType)) {
      return NextResponse.json({ error: "entityType is invalid" }, { status: 400 });
    }

    await scanDocumentOcr(supabase, {
      driverId: id,
      actorId: scope.staff.userId,
      entityType: body.entityType,
      documentId: typeof body.documentId === "string" ? body.documentId : null,
      documentType: typeof body.documentType === "string" ? body.documentType : "",
    });
    invalidateFleetDriverStatusCache();
    return NextResponse.json(await getDriverCompliancePayload(supabase, id, { withReview: true }));
  } catch (error) {
    console.error("Document OCR error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 400 }
    );
  }
}
