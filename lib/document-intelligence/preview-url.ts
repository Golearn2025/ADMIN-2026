import type { DocumentEntityType } from "./types";

export function previewSessionKey(documentId?: string | null, fileUrl?: string | null) {
  return `${documentId || "none"}:${fileUrl || "none"}`;
}

export function documentEntityType(doc: {
  driver_id?: string | null;
  vehicle_id?: string | null;
}): DocumentEntityType {
  return doc.vehicle_id ? "vehicle_document" : "driver_document";
}

export function documentPreviewHref(input: {
  entityType?: DocumentEntityType | null;
  documentId?: string | null;
  fileUrl?: string | null;
  size?: "thumb" | "preview" | "full" | null;
}): string | null {
  if (
    input.documentId &&
    (input.entityType === "driver_document" || input.entityType === "vehicle_document")
  ) {
    const params = new URLSearchParams({
      entityType: input.entityType,
      documentId: input.documentId,
    });
    const size = input.size === "thumb" || input.size === "full" ? input.size : "preview";
    params.set("size", size);
    if (input.fileUrl) {
      const version = input.fileUrl.split("/").pop()?.split("?")[0];
      if (version) params.set("v", version);
    }
    return `/api/admin/documents/preview?${params.toString()}`;
  }
  return input.fileUrl ?? null;
}

export function isPdfPreview(fileUrl: string | null | undefined, mimeType?: string | null) {
  if (mimeType?.toLowerCase().includes("pdf")) return true;
  return Boolean(fileUrl && /\.pdf($|\?)/i.test(fileUrl));
}
