"use client";

import { useEffect, useState } from "react";
import { Maximize2, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [page, setPage] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const previewUrl = documentPreviewHref({
    entityType,
    documentId,
    fileUrl,
    size: "preview",
  });
  const fullUrl =
    documentPreviewHref({
      entityType,
      documentId,
      fileUrl,
      size: "full",
    }) || fileUrl;

  useEffect(() => {
    setFailed(false);
    setZoom(1);
    setRotation(0);
    setPage(1);
    setFullscreen(false);
  }, [previewUrl]);

  if (!fileUrl || !previewUrl) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
        No document file is available.
      </div>
    );
  }

  const pdf = isPdfPreview(fileUrl, mimeType);
  const pdfSrc = `${fullUrl || fileUrl}#page=${page}`;

  const pane = (
    <div className={`flex h-full min-h-[180px] flex-col gap-2 ${fullscreen ? "" : "lg:min-h-[420px]"}`}>
      <div className="flex flex-wrap items-center gap-1">
        <Button type="button" size="sm" variant="outline" onClick={() => setZoom((value) => Math.min(3, value + 0.2))}>
          <ZoomIn className="h-4 w-4" />
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setZoom((value) => Math.max(0.5, value - 0.2))}>
          <ZoomOut className="h-4 w-4" />
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setRotation((value) => (value + 90) % 360)}>
          <RotateCw className="h-4 w-4" />
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => { setZoom(1); setRotation(0); }}>
          Fit
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setFullscreen((value) => !value)}>
          <Maximize2 className="h-4 w-4" />
        </Button>
        {pdf && (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => setPage((value) => Math.max(1, value - 1))}>
              Previous page
            </Button>
            <span className="px-1 text-xs text-muted-foreground">Page {page}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => setPage((value) => value + 1)}>
              Next page
            </Button>
          </>
        )}
      </div>
      <div className="flex min-h-[140px] flex-1 items-center justify-center overflow-auto rounded-lg border border-border bg-muted/20 lg:min-h-[360px]">
        {pdf ? (
          <iframe title={title} src={pdfSrc} className={`w-full bg-background ${fullscreen ? "h-[85vh]" : "h-[26dvh] lg:h-[70vh]"}`} />
        ) : failed ? (
          <div className="p-4 text-sm text-muted-foreground">
            This photo could not be shown in the review pane.
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt={title}
            className={`w-full object-contain ${fullscreen ? "max-h-[85vh]" : "max-h-[26dvh] lg:max-h-[70vh]"}`}
            style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
            onError={() => setFailed(true)}
          />
        )}
      </div>
    </div>
  );

  if (!fullscreen) return pane;

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-background p-4">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium">{title}</p>
        <Button type="button" variant="outline" onClick={() => setFullscreen(false)}>
          Close fullscreen
        </Button>
      </div>
      <div className="min-h-0 flex-1">{pane}</div>
    </div>
  );
}
