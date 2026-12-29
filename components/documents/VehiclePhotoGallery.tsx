"use client";

import { DocumentStatusBadge } from "@/components/documents/DocumentStatusBadge";
import { dataCheckLabel, documentLabel } from "@/lib/features/documents/document-display";
import { documentPreviewHref } from "@/lib/document-intelligence/preview-url";
import type { SharedDocumentRow } from "@/components/documents/SharedDocumentTable";

export function VehiclePhotoGallery({
  rows,
  onReview,
}: {
  rows: SharedDocumentRow[];
  onReview: (row: SharedDocumentRow) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 p-3 md:grid-cols-4">
      {rows.map((row) => {
        const preview =
          row.fileUrl && row.id && !row.id.startsWith("missing-")
            ? documentPreviewHref({
                entityType: "vehicle_document",
                documentId: row.id,
                fileUrl: row.fileUrl,
                size: "preview",
              })
            : null;
        return (
          <button
            key={row.id}
            type="button"
            onClick={() => onReview(row)}
            className="overflow-hidden rounded-lg border border-border bg-card text-left hover:border-[#D6B25E]/60"
          >
            <div className="relative aspect-square w-full bg-muted/30">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt={documentLabel(row.documentType)}
                  className="absolute inset-0 h-full w-full object-contain"
                />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center px-2 text-center text-xs text-muted-foreground">
                  {dataCheckLabel({
                    documentType: row.documentType,
                    status: row.status,
                    fileUrl: row.fileUrl,
                    expiryDate: row.expiryDate,
                    fields: row.fields,
                  })}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 py-2">
              <span className="min-w-0 text-xs font-medium leading-4">{documentLabel(row.documentType)}</span>
              <DocumentStatusBadge status={row.status} />
            </div>
          </button>
        );
      })}
    </div>
  );
}
