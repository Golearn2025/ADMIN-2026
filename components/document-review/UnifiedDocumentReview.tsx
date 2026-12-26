"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DocumentPreview } from "@/components/document-intelligence/DocumentPreview";
import { WhatsAppMessageModal, type WhatsAppIssue } from "./WhatsAppMessageModal";
import type { DocumentComplianceRecord, FieldComparison } from "@/lib/document-intelligence/types";
import { DRIVER_DOC_LABELS, VEHICLE_DOC_LABELS } from "@/lib/features/drivers/compliance.utils";
import { formatUkDate, looksLikeIsoDate } from "@/lib/utils/uk-date";

function labelFor(type: string) {
  return DRIVER_DOC_LABELS[type] || VEHICLE_DOC_LABELS[type] || type.replace(/_/g, " ");
}

function displayValue(value: string | null) {
  if (!value) return "";
  return looksLikeIsoDate(value) ? formatUkDate(value) : value;
}

function fieldStatus(field: FieldComparison) {
  if (field.confirmed) return "Verified";
  if (field.matchStatus === "mismatch") return "Different";
  if (field.matchStatus === "missing") return "Extracted";
  if (!field.extracted && !field.declared) return "Missing";
  if (field.matchStatus === "not_checked" && !field.extracted) return "Unreadable";
  if (field.matchStatus === "match" || field.matchStatus === "accepted") return "Verified";
  return "Extracted";
}

export function UnifiedDocumentReview({
  driverId,
  driverName,
  phone,
  record,
  queue,
  onClose,
  onApprovedNext,
}: {
  driverId: string;
  driverName: string | null;
  phone?: string | null;
  record: DocumentComplianceRecord;
  queue: DocumentComplianceRecord[];
  onClose: () => void;
  onApprovedNext?: (next: DocumentComplianceRecord | null) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [issuesOnly, setIssuesOnly] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const field of record.fields) {
      next[field.key] = field.confirmed || field.declared || field.extracted || "";
    }
    setValues(next);
    setDirty(false);
    setError(null);
  }, [record]);

  const visibleFields = useMemo(() => {
    if (!issuesOnly) return record.fields;
    return record.fields.filter(
      (field) =>
        field.matchStatus === "mismatch" ||
        field.matchStatus === "missing" ||
        (!field.extracted && !field.declared && !field.confirmed)
    );
  }, [issuesOnly, record.fields]);

  const whatsappIssues: WhatsAppIssue[] = [];
  if (!record.fileUrl) {
    whatsappIssues.push({ key: "missing", label: `${labelFor(record.documentType)} is missing`, kind: "missing" });
  }
  if (record.classificationMismatch) {
    whatsappIssues.push({
      key: "incorrect",
      label: `${labelFor(record.documentType)} appears to be the wrong document`,
      kind: "incorrect",
    });
  }

  async function saveChanges() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/drivers/${driverId}/document-compliance/fields`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: record.entityType,
          documentId: record.documentId,
          documentType: record.documentType,
          fields: values,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Save failed");
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function approveAndNext() {
    if (!record.documentId) return;
    setBusy(true);
    setError(null);
    try {
      if (dirty) await saveChanges();
      const path =
        record.entityType === "vehicle_document"
          ? `/api/admin/drivers/documents/vehicle/${record.documentId}/approve`
          : `/api/admin/drivers/documents/driver/${record.documentId}/approve`;
      const response = await fetch(path, { method: "POST" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Approve failed");
      const remaining = queue.filter(
        (item) => item.documentId && item.documentId !== record.documentId && item.status !== "approved"
      );
      onApprovedNext?.(remaining[0] || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(false);
    }
  }

  async function rejectDocument() {
    if (!record.documentId) return;
    const reason = window.prompt("Reason for rejection");
    if (!reason) return;
    const path =
      record.entityType === "vehicle_document"
        ? `/api/admin/drivers/documents/vehicle/${record.documentId}/reject`
        : `/api/admin/drivers/documents/driver/${record.documentId}/reject`;
    await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    onClose();
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-40 flex bg-background">
      <div className="flex h-dvh min-h-0 w-full flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-border px-3 py-3 sm:items-center sm:px-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold sm:text-lg">{labelFor(record.documentType)}</h2>
            <p className="truncate text-sm text-muted-foreground">{driverName || "Driver"}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="shrink-0"
            onClick={() => {
              if (dirty && !window.confirm("You have unsaved changes. Close anyway?")) return;
              onClose();
            }}
          >
            Close
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-2">
          <div className="max-h-[34dvh] min-h-0 shrink-0 overflow-auto border-b border-border p-3 lg:max-h-none lg:border-b-0 lg:border-r lg:p-4">
            <DocumentPreview
              fileUrl={record.fileUrl}
              mimeType={record.mimeType}
              title={labelFor(record.documentType)}
              documentId={record.documentId}
              entityType={record.entityType}
            />
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex flex-col gap-2 border-b border-border px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge variant="outline">{record.status || "pending"}</Badge>
                {record.classificationMismatch && <Badge variant="destructive">Wrong document</Badge>}
                {record.officialStatus && <Badge variant="outline">Official: {record.officialStatus}</Badge>}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button type="button" size="sm" variant={issuesOnly ? "default" : "outline"} onClick={() => setIssuesOnly(true)}>
                  Show issues only
                </Button>
                <Button type="button" size="sm" variant={!issuesOnly ? "default" : "outline"} onClick={() => setIssuesOnly(false)}>
                  Show all fields
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-3 py-3 sm:px-4">
              <div className="space-y-3">
                {visibleFields.map((field) => (
                  <div key={field.key} className="grid gap-1 rounded-lg border border-border p-3 sm:grid-cols-[minmax(7rem,140px)_minmax(0,1fr)_auto] sm:items-start sm:gap-2 sm:rounded-none sm:border-0 sm:p-0">
                    <div className="flex items-start justify-between gap-2 sm:block">
                      <label className="min-w-0 break-words text-xs font-medium uppercase tracking-wide text-muted-foreground sm:pt-2">
                        {field.label}
                      </label>
                      <span className="shrink-0 text-xs text-muted-foreground sm:hidden">{fieldStatus(field)}</span>
                    </div>
                    <div className="min-w-0">
                      <Input
                        value={displayValue(values[field.key] || "")}
                        onChange={(event) => {
                          setValues((current) => ({ ...current, [field.key]: event.target.value }));
                          setDirty(true);
                        }}
                      />
                      {field.matchStatus === "mismatch" && (
                        <div className="mt-2 rounded-md border border-border bg-muted/30 p-2 text-xs">
                          <p className="break-words">Driver value: {displayValue(field.declared) || "—"}</p>
                          <p className="break-words">OCR value: {displayValue(field.extracted) || "—"}</p>
                          <div className="mt-2 flex flex-wrap gap-1">
                            <Button type="button" size="sm" variant="outline" onClick={() => { setValues((c) => ({ ...c, [field.key]: field.declared || "" })); setDirty(true); }}>
                              Use driver value
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => { setValues((c) => ({ ...c, [field.key]: field.extracted || "" })); setDirty(true); }}>
                              Use OCR value
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                    <span className="hidden pt-2 text-xs text-muted-foreground sm:block">{fieldStatus(field)}</span>
                  </div>
                ))}
              </div>
              {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
            </div>
            <div className="border-t border-border bg-background px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <Button type="button" className="bg-emerald-500 text-white hover:bg-emerald-600" onClick={() => setWhatsappOpen(true)}>
                  WhatsApp
                </Button>
                <Button type="button" variant="destructive" onClick={() => void rejectDocument()}>
                  Reject
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => void saveChanges()}>
                  Save changes
                </Button>
                <Button type="button" disabled={busy} onClick={() => void approveAndNext()}>
                  Approve & Next
                </Button>
                <div className="relative col-span-2 sm:col-span-1 sm:ml-auto">
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setMenuOpen((value) => !value)}>
                    More
                  </Button>
                  {menuOpen && (
                    <div className="absolute bottom-12 right-0 z-10 w-56 max-w-[calc(100vw-1.5rem)] rounded-md border border-border bg-card p-2 text-sm shadow">
                      <button
                        type="button"
                        className="block w-full rounded px-2 py-1 text-left hover:bg-muted"
                        onClick={async () => {
                          await fetch(`/api/admin/drivers/${driverId}/document-compliance/ocr`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              entityType: record.entityType,
                              documentId: record.documentId,
                              documentType: record.documentType,
                            }),
                          });
                          setMenuOpen(false);
                        }}
                      >
                        Rescan document
                      </button>
                      <p className="px-2 py-1 text-muted-foreground">
                        OCR confidence: {record.ocrConfidence == null ? "—" : `${Math.round(record.ocrConfidence * 100)}%`}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <WhatsAppMessageModal
        open={whatsappOpen}
        onOpenChange={setWhatsappOpen}
        driverName={driverName}
        phone={phone}
        issues={whatsappIssues}
      />
    </div>,
    document.body
  );
}
