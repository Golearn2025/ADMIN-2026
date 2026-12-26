import { requireDocumentAccess } from "@/lib/auth/document-staff";
import { createSignedDocumentUrl } from "@/lib/document-intelligence/ocr/download-document";
import { parsePreviewSize } from "@/lib/document-intelligence/preview";
import { ensureStoredPreviews } from "@/lib/document-intelligence/preview-ensure";
import { createSignedStoredPreviewUrl } from "@/lib/document-intelligence/preview-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const ENTITY_TYPES = ["driver_document", "vehicle_document"] as const;

function redirectToSignedUrl(url: string) {
  const response = NextResponse.redirect(url, 302);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const entityType = searchParams.get("entityType");
    const documentId = searchParams.get("documentId");
    const size = parsePreviewSize(searchParams.get("size"));

    if (!ENTITY_TYPES.includes(entityType as (typeof ENTITY_TYPES)[number]) || !documentId) {
      return NextResponse.json({ error: "Document preview is invalid" }, { status: 400 });
    }

    const access = await requireDocumentAccess(
      entityType === "driver_document" ? "driver" : "vehicle",
      documentId
    );
    if (!access.ok) return access.response;

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Document preview is unavailable" }, { status: 500 });
    }

    const table = entityType === "driver_document" ? "driver_documents" : "vehicle_documents";
    const { data, error } = await admin
      .from(table)
      .select("file_url, mime_type")
      .eq("id", documentId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: "Document preview failed" }, { status: 500 });
    }
    if (!data?.file_url) {
      return NextResponse.json({ error: "Document file is missing" }, { status: 404 });
    }

    if (size === "full") {
      const signedUrl = await createSignedDocumentUrl(data.file_url, 60);
      if (!signedUrl) {
        return NextResponse.json({ error: "Document preview failed" }, { status: 500 });
      }
      return redirectToSignedUrl(signedUrl);
    }

    let signedPreview = await createSignedStoredPreviewUrl(data.file_url, size);
    if (!signedPreview) {
      await ensureStoredPreviews(data.file_url, data.mime_type);
      signedPreview = await createSignedStoredPreviewUrl(data.file_url, size);
    }
    if (!signedPreview) {
      const signedOriginal = await createSignedDocumentUrl(data.file_url, 60);
      if (signedOriginal) return redirectToSignedUrl(signedOriginal);
      return NextResponse.json({ error: "Document preview failed" }, { status: 500 });
    }
    return redirectToSignedUrl(signedPreview);
  } catch {
    return NextResponse.json({ error: "Document preview failed" }, { status: 500 });
  }
}
