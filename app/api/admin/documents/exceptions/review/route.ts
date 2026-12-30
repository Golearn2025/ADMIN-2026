import { NextRequest, NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  const body = (await request.json()) as { documentId?: string; action?: string };
  if (!body.documentId || !body.action) {
    return NextResponse.json({ error: "Invalid exception review action" }, { status: 400 });
  }

  const supabase = createAdminClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 500 });

  const { data: fieldSet } = await supabase
    .from("document_field_sets")
    .select("organization_id, driver_id, document_id, entity_type, document_type")
    .eq("document_id", body.documentId)
    .eq("layer", "ocr_extracted")
    .maybeSingle();

  if (fieldSet) {
    await supabase.from("document_field_audit").insert({
      organization_id: fieldSet.organization_id,
      driver_id: fieldSet.driver_id,
      document_id: fieldSet.document_id,
      entity_type: fieldSet.entity_type,
      document_type: fieldSet.document_type,
      layer: "ocr_extracted",
      field_key: "*",
      old_value: null,
      new_value: `exception_review:${body.action}`,
      actor_id: staff.staff.userId,
    });
  }

  return NextResponse.json({
    stored: "audit_only",
    overwrittenConfirmed: false,
    nextExceptionId: null,
  });
}
