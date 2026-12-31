"use client";

import { useEffect, useState } from "react";
import { Maximize2, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  documentPreviewHref,
  isPdfPreview,
  previewSessionKey,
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
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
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
  const sessionKey = previewSessionKey(documentId, previewUrl);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    setZoom(1);
    setRotation(0);
    setPage(1);
    setFullscreen(false);
    setLoadedKey(null);
    setShowOriginal(false);
    return () => {
      controller.abort();
    };
  }, [sessionKey]);

  if (!fileUrl || !previewUrl) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
        No document file is available.
      </div>
    );
  }

  const pdf = isPdfPreview(fileUrl, mimeType);
  const pdfSrc = `${fullUrl || fileUrl}#page=${page}`;
  const displayUrl = pdf && !showOriginal ? previewUrl : pdf && showOriginal ? pdfSrc : previewUrl;
  const loading = loadedKey !== sessionKey && !failed;

  const pane = (
    <div className={`flex h-full min-h-[240px] flex-col gap-2 ${fullscreen ? "" : "lg:min-h-[520px]"}`}>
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
        {pdf ? (
          <Button type="button" size="sm" variant="outline" onClick={() => { setShowOriginal((value) => !value); setLoadedKey(null); }}>
            {showOriginal ? "Show review preview" : "Open original PDF"}
          </Button>
        ) : null}
        {pdf && showOriginal ? (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => setPage((value) => Math.max(1, value - 1))}>
              Previous page
            </Button>
            <span className="px-1 text-xs text-muted-foreground">Page {page}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => setPage((value) => value + 1)}>
              Next page
            </Button>
          </>
        ) : null}
      </div>
      <div className="relative flex min-h-[220px] flex-1 items-center justify-center overflow-auto rounded-lg border border-border bg-muted/20 lg:min-h-[480px]">
        {loading ? (
          <div className="absolute inset-0 z-[1] flex items-center justify-center bg-background/80 text-sm text-muted-foreground">
            Loading preview…
          </div>
        ) : null}
        {pdf && showOriginal ? (
          <iframe
            key={`${sessionKey}:original:${page}`}
            title={title}
            src={pdfSrc}
            className={`w-full bg-background ${fullscreen ? "h-[85vh]" : "h-[42dvh] lg:h-[78vh]"}`}
            onLoad={() => setLoadedKey(sessionKey)}
          />
        ) : failed ? (
          <div className="p-4 text-sm text-muted-foreground">
            This document could not be shown in the review pane.
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={sessionKey}
            src={displayUrl || previewUrl}
            alt={title}
            className={`w-full object-contain ${fullscreen ? "max-h-[85vh]" : "max-h-[42dvh] lg:max-h-[78vh]"} ${loading ? "opacity-0" : "opacity-100"}`}
            style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
            onLoad={() => setLoadedKey(sessionKey)}
            onError={() => {
              setFailed(true);
              setLoadedKey(sessionKey);
            }}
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
