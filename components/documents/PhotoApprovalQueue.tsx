"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DocumentPreview } from "@/components/document-intelligence/DocumentPreview";
import type { DocumentEntityType } from "@/lib/document-intelligence/types";

type PhotoRow = {
  documentId: string;
  driverId: string | null;
  driverCode: string | null;
  documentType: string;
  entityType: "driver_document" | "vehicle_document" | "profile_photo";
  fileUrl: string | null;
  mimeType: string | null;
};

export function PhotoApprovalQueue({
  driverId,
  documentId,
}: {
  driverId?: string | null;
  documentId?: string | null;
}) {
  const [photos, setPhotos] = useState<PhotoRow[]>([]);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  async function reload() {
    const response = await fetch("/api/admin/documents/photos");
    if (!response.ok) throw new Error("Photo queue could not be loaded");
    const payload = await response.json();
    const rows = (payload.photos || []) as PhotoRow[];
    setPhotos(rows);
    const focusedDocument = documentId ? rows.findIndex((row) => row.documentId === documentId) : -1;
    const focusedDriver = driverId ? rows.findIndex((row) => row.driverId === driverId) : 0;
    const focused = focusedDocument >= 0 ? focusedDocument : focusedDriver;
    setIndex(focused >= 0 ? focused : 0);
  }

  useEffect(() => {
    void reload().catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : "Photo queue could not be loaded");
    });
  }, [driverId, documentId]);

  const current = photos[index] || null;
  const previewEntity: DocumentEntityType | null =
    current?.entityType === "vehicle_document" ? "vehicle_document" : current?.entityType === "driver_document" ? "driver_document" : null;

  const label = useMemo(() => {
    if (!current) return "";
    return `${current.driverCode || "Driver"} · ${current.documentType.replace(/_/g, " ")} · ${index + 1}/${photos.length}`;
  }, [current, index, photos.length]);

  async function approve() {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      const response =
        current.entityType === "profile_photo"
          ? await fetch(`/api/admin/drivers/${current.driverId}/profile-photo/approve`, { method: "POST" })
          : await fetch(
              `/api/admin/drivers/documents/${current.entityType === "vehicle_document" ? "vehicle" : "driver"}/${current.documentId}/approve`,
              { method: "POST" }
            );
      if (!response.ok) throw new Error("The photograph could not be approved");
      const next = photos.filter((item) => item.documentId !== current.documentId);
      setPhotos(next);
      setIndex((value) => Math.min(value, Math.max(0, next.length - 1)));
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The photograph could not be approved");
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!current || !rejectReason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response =
        current.entityType === "profile_photo"
          ? await fetch(`/api/admin/drivers/${current.driverId}/profile-photo/reject`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ reason: rejectReason.trim() }),
            })
          : await fetch(
              `/api/admin/drivers/documents/${current.entityType === "vehicle_document" ? "vehicle" : "driver"}/${current.documentId}/reject`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reason: rejectReason.trim() }),
              }
            );
      if (!response.ok) throw new Error("The photograph could not be rejected");
      const next = photos.filter((item) => item.documentId !== current.documentId);
      setPhotos(next);
      setRejectReason("");
      setIndex((value) => Math.min(value, Math.max(0, next.length - 1)));
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The photograph could not be rejected");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") setIndex((value) => Math.min(photos.length - 1, value + 1));
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(0, value - 1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photos.length]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-base font-semibold">Photo approval</h2>
        <p className="text-sm text-muted-foreground">
          Photographs stay on a visual queue. Use Left and Right to move quickly. OCR is not used to approve photos.
        </p>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {!current ? (
        <p className="text-sm text-muted-foreground">No photographs are waiting for approval.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="rounded-lg border border-border bg-card p-3">
            <p className="mb-2 text-sm font-medium">{label}</p>
            <DocumentPreview
              fileUrl={current.fileUrl}
              mimeType={current.mimeType}
              title={label}
              documentId={previewEntity ? current.documentId : null}
              entityType={previewEntity}
            />
          </div>
          <div className="space-y-3 rounded-lg border border-border bg-card p-4">
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={index <= 0} onClick={() => setIndex((value) => value - 1)}>
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={index >= photos.length - 1}
                onClick={() => setIndex((value) => value + 1)}
              >
                Next
              </Button>
            </div>
            <Button type="button" className="w-full" disabled={busy} onClick={() => void approve()}>
              Approve and next
            </Button>
            <textarea
              className="min-h-20 w-full rounded-md border border-border bg-background p-2 text-sm"
              placeholder="Rejection reason"
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
            />
            <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void reject()}>
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
