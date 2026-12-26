"use client";

import { useEffect, useState } from "react";
import {
  documentPreviewHref,
  isPdfPreview,
} from "@/lib/document-intelligence/preview-url";
import type { DocumentEntityType } from "@/lib/document-intelligence/types";

export function DocumentPreview({
  fileUrl,
  mimeType,
  title,
  documentId,
  entityType,
}: {
  fileUrl: string | null;
  mimeType?: string | null;
  title: string;
  documentId?: string | null;
  entityType?: DocumentEntityType | null;
}) {
  const [failed, setFailed] = useState(false);
  const previewUrl = documentPreviewHref({
    entityType,
    documentId,
    fileUrl,
    size: "preview",
  });

  useEffect(() => {
    setFailed(false);
  }, [previewUrl]);

  if (!fileUrl || !previewUrl) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
        No document file is available for preview.
      </div>
    );
  }

  if (isPdfPreview(fileUrl, mimeType)) {
    return (
      <div className="flex h-full min-h-[420px] flex-col gap-2">
        <iframe
          title={title}
          src={fileUrl}
          className="h-[70vh] w-full rounded-lg border border-border bg-background"
        />
        <a
          href={fileUrl}
          target="_blank"
          rel="noreferrer"
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          Open document in a new tab
        </a>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[320px] flex-col gap-2">
      {failed ? (
        <div className="flex min-h-[320px] items-center justify-center rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
          This photo could not be shown in the review pane. Open it in a new tab.
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={previewUrl}
          alt={title}
          className="max-h-[70vh] w-full rounded-lg border border-border bg-muted/20 object-contain"
          onError={() => setFailed(true)}
        />
      )}
      <a
        href={previewUrl}
        target="_blank"
        rel="noreferrer"
        className="text-sm text-primary underline-offset-4 hover:underline"
      >
        Open document in a new tab
      </a>
    </div>
  );
}
