import { requireDocumentAccess } from "@/lib/auth/document-staff";
import { isStructuredDocumentType } from "@/lib/document-intelligence/field-catalog";
import { applyAdminCorrection, lookupDocumentCorrectionTarget } from "@/lib/document-intelligence/service";
import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

function parseOptionalText(value: unknown): string | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await requireDocumentAccess("vehicle", id);
    if (!access.ok) return access.response;

    const body = await request.json();
    const issuingAuthority = parseOptionalText(body.issuing_authority);
    const licenceNumber = parseOptionalText(body.licence_number);

    if (issuingAuthority === "invalid" || licenceNumber === "invalid") {
      return NextResponse.json(
        { error: "issuing_authority and licence_number must be strings or null" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const target = await lookupDocumentCorrectionTarget(supabase, "vehicle_document", id);
    if (isStructuredDocumentType(target.documentType)) {
      await applyAdminCorrection(supabase, {
        driverId: target.driverId,
        actorId: user.id,
        entityType: "vehicle_document",
        documentId: id,
        documentType: target.documentType,
        fields: {
          licence_number: licenceNumber,
          issuing_authority: issuingAuthority,
        },
        partial: true,
      });
    } else {
      const { error } = await supabase
        .from("vehicle_documents")
        .update({
          issuing_authority: issuingAuthority,
          licence_number: licenceNumber,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) {
        console.error("Vehicle licence update error:", error);
        return NextResponse.json({ error: "Failed to update licence details" }, { status: 500 });
      }
    }

    const { data: document, error } = await supabase
      .from("vehicle_documents")
      .select()
      .eq("id", id)
      .single();

    if (error) {
      console.error("Vehicle licence update error:", error);
      return NextResponse.json(
        { error: "Failed to update licence details" },
        { status: 500 }
      );
    }

    invalidateFleetDriverStatusCache();
    return NextResponse.json({ document });
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
