import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { getUserRole } from "@/lib/auth/roles";
import { applyAdminCorrection } from "@/lib/document-intelligence/service";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

function parseOptionalText(value: unknown): string | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseExpiryDate(value: unknown): string | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return "invalid";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "invalid";
  return value;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { hasAccess } = await getUserRole();
    if (!hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const authority = parseOptionalText(body.operator_licence_authority);
    const number = parseOptionalText(body.operator_licence_number);
    const expiry = parseExpiryDate(body.operator_licence_expiry);
    const holderName = parseOptionalText(body.operator_licence_holder_name);
    const operatingAddress = parseOptionalText(body.operator_licence_operating_address);
    const issueDate = parseExpiryDate(body.operator_licence_issue_date);

    if (
      authority === "invalid" ||
      number === "invalid" ||
      expiry === "invalid" ||
      holderName === "invalid" ||
      operatingAddress === "invalid" ||
      issueDate === "invalid"
    ) {
      return NextResponse.json(
        { error: "Invalid operator licence fields" },
        { status: 400 }
      );
    }

    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await applyAdminCorrection(supabase, {
      driverId: id,
      actorId: user.id,
      entityType: "operator_licence",
      documentId: null,
      documentType: "operator_licence",
      fields: {
        licence_number: number,
        issuing_authority: authority,
        holder_name: holderName,
        operating_address: operatingAddress,
        issue_date: issueDate,
        expiry_date: expiry,
      },
      partial: true,
    });

    const { data: driver, error } = await supabase
      .from("drivers")
      .select(
        "id, operator_licence_authority, operator_licence_number, operator_licence_expiry, operator_licence_holder_name, operator_licence_operating_address, operator_licence_issue_date"
      )
      .eq("id", id)
      .is("deleted_at", null)
      .single();

    if (error) {
      console.error("Operator licence update error:", error);
      return NextResponse.json(
        { error: "Failed to update operator licence" },
        { status: 500 }
      );
    }

    invalidateFleetDriverStatusCache();

    return NextResponse.json({ driver });
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
