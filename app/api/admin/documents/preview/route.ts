import { requireDocumentAccess } from "@/lib/auth/document-staff";
import { createSignedDocumentUrl } from "@/lib/document-intelligence/ocr/download-document";
import { parsePreviewSize } from "@/lib/document-intelligence/preview";
import { ensureStoredPreviews } from "@/lib/document-intelligence/preview-ensure";
import { getCachedSignedStoredPreviewUrl } from "@/lib/document-intelligence/preview-store";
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

    const requestedType = entityType === "driver_document" ? "driver" : "vehicle";
    let access = await requireDocumentAccess(requestedType, documentId);
    if (!access.ok && access.response.status === 404) {
      access = await requireDocumentAccess(requestedType === "driver" ? "vehicle" : "driver", documentId);
    }
    if (!access.ok) return access.response;

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Document preview is unavailable" }, { status: 500 });
    }

    const table = entityType === "driver_document" ? "driver_documents" : "vehicle_documents";
    const fallbackTable = table === "driver_documents" ? "vehicle_documents" : "driver_documents";
    const primary = await admin.from(table).select("file_url, mime_type").eq("id", documentId).maybeSingle();
    const fallback =
      primary.data?.file_url
        ? primary
        : await admin.from(fallbackTable).select("file_url, mime_type").eq("id", documentId).maybeSingle();
    const data = fallback.data;
    const error = primary.error || fallback.error;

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

    let signedPreview = await getCachedSignedStoredPreviewUrl(data.file_url, size);
    if (!signedPreview) {
      await ensureStoredPreviews(data.file_url, data.mime_type);
      signedPreview = await getCachedSignedStoredPreviewUrl(data.file_url, size);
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
