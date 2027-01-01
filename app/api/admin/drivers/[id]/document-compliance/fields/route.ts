import { requireDriverDocumentScope } from "@/lib/auth/document-staff";
import { applyAdminCorrection, getDriverCompliancePayload } from "@/lib/document-intelligence/service";
import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import type { DocumentEntityType } from "@/lib/document-intelligence/types";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

const ENTITY_TYPES: DocumentEntityType[] = [
  "driver_document",
  "vehicle_document",
  "operator_licence",
];

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const scope = await requireDriverDocumentScope(id);
    if (!scope.ok) return scope.response;

    const body = await request.json();
    if (!ENTITY_TYPES.includes(body.entityType)) {
      return NextResponse.json({ error: "entityType is invalid" }, { status: 400 });
    }

    const supabase = await createClient();
    await applyAdminCorrection(supabase, {
      driverId: id,
      actorId: scope.staff.userId,
      entityType: body.entityType,
      documentId: typeof body.documentId === "string" ? body.documentId : null,
      documentType: typeof body.documentType === "string" ? body.documentType : "",
      fields: body.fields,
      partial: body.partial === true,
      onlyIncoming: body.onlyIncoming === true,
    });

    invalidateFleetDriverStatusCache();
    return NextResponse.json(await getDriverCompliancePayload(supabase, id, { withReview: true }));
  } catch (error) {
    console.error("Document compliance PATCH error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 400 }
    );
  }
}
