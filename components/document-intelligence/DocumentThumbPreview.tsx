"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileText } from "lucide-react";
import {
  documentPreviewHref,
  isPdfPreview,
} from "@/lib/document-intelligence/preview-url";
import type { DocumentEntityType } from "@/lib/document-intelligence/types";

type HoverBox = {
  top: number;
  left: number;
};

export function DocumentThumbPreview({
  documentId,
  entityType,
  fileUrl,
  mimeType,
  label,
}: {
  documentId: string;
  entityType: DocumentEntityType;
  fileUrl: string;
  mimeType?: string | null;
  label: string;
}) {
  const thumbUrl = documentPreviewHref({
    entityType,
    documentId,
    fileUrl,
    size: "thumb",
  });
  const hoverUrl = documentPreviewHref({
    entityType,
    documentId,
    fileUrl,
    size: "preview",
  });
  const pdf = isPdfPreview(fileUrl, mimeType);
  const pdfUrl =
    documentPreviewHref({
      entityType,
      documentId,
      fileUrl,
      size: "full",
    }) || fileUrl;
  const thumbRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<HoverBox>({ top: 0, left: 0 });

  useEffect(() => {
    setFailed(false);
    setOpen(false);
  }, [thumbUrl]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    };
  }, []);

  const placePreview = () => {
    const rect = thumbRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(520, window.innerWidth - 24);
    const height = Math.min(window.innerHeight * 0.7 + 16, window.innerHeight - 24);
    let left = rect.right + 12;
    if (left + width > window.innerWidth - 12) left = rect.left - width - 12;
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
    const top = Math.max(12, Math.min(rect.top - 40, window.innerHeight - height - 12));
    setBox({ top, left });
  };

  const show = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    placePreview();
    setOpen(true);
  };

  const hide = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), 120);
  };

  return (
    <>
      <div
        ref={thumbRef}
        className="relative h-12 w-12 overflow-hidden rounded-lg border-2 border-border bg-muted"
        onMouseEnter={show}
        onMouseLeave={hide}
      >
        {failed || !thumbUrl ? (
          <div className="flex h-full w-full items-center justify-center">
            {pdf ? (
              <span className="text-[10px] font-semibold text-muted-foreground">PDF</span>
            ) : (
              <FileText className="h-5 w-5 text-muted-foreground" />
            )}
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbUrl}
            alt={label}
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
        )}
      </div>
      {open && (pdf ? pdfUrl : hoverUrl)
        ? createPortal(
            <div
              className="fixed z-[80] w-[min(520px,calc(100vw-24px))] rounded-lg border border-border bg-card p-2 shadow-xl"
              style={{ top: box.top, left: box.left }}
              onMouseEnter={show}
              onMouseLeave={hide}
            >
              {pdf ? (
                <iframe
                  title={label}
                  src={pdfUrl}
                  className="h-[70vh] w-full rounded-md border border-border bg-background"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={hoverUrl || undefined}
                  alt={label}
                  className="max-h-[70vh] w-full rounded-md bg-muted/20 object-contain"
                />
              )}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
