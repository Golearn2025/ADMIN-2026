import { requireDocumentAccess } from "@/lib/auth/document-staff";
import {
  createSignedDocumentUrl,
  downloadDocumentBytes,
} from "@/lib/document-intelligence/ocr/download-document";
import { parsePreviewSize } from "@/lib/document-intelligence/preview";
import {
  previewCacheKey,
  readPreviewCache,
  writePreviewCache,
} from "@/lib/document-intelligence/preview-cache";
import { generateBrowserPreview } from "@/lib/document-intelligence/preview-generate";
import { withPreviewSlot } from "@/lib/document-intelligence/preview-queue";
import {
  readStoredPreview,
  writeStoredPreview,
} from "@/lib/document-intelligence/preview-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const ENTITY_TYPES = ["driver_document", "vehicle_document"] as const;

function previewResponse(bytes: Buffer, contentType: string) {
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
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
      return NextResponse.redirect(signedUrl, 302);
    }

    const cacheKey = previewCacheKey({
      entityType: entityType as string,
      documentId,
      fileUrl: data.file_url,
      size,
    });
    const cached = readPreviewCache(cacheKey);
    if (cached) return previewResponse(cached.bytes, cached.contentType);

    const stored = await readStoredPreview(data.file_url, size);
    if (stored) {
      writePreviewCache(cacheKey, stored);
      return previewResponse(stored.bytes, stored.contentType);
    }

    const preview = await withPreviewSlot(async () => {
      const again = readPreviewCache(cacheKey);
      if (again) return again;
      const storedAgain = await readStoredPreview(data.file_url, size);
      if (storedAgain) {
        writePreviewCache(cacheKey, storedAgain);
        return storedAgain;
      }

      const bytes = await downloadDocumentBytes(data.file_url);
      const converted = await generateBrowserPreview(bytes, data.mime_type, size);
      writePreviewCache(cacheKey, converted);
      await writeStoredPreview(data.file_url, size, converted.bytes);
      return converted;
    });

    return previewResponse(preview.bytes, preview.contentType);
  } catch {
    return NextResponse.json({ error: "Document preview failed" }, { status: 500 });
  }
}
