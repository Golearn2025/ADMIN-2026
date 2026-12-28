"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DocumentPreview } from "@/components/document-intelligence/DocumentPreview";
import { UkDateField } from "@/components/documents/UkDateField";
import { DocumentStatusBadge } from "@/components/documents/DocumentStatusBadge";
import { WhatsAppMessageModal, type WhatsAppIssue } from "./WhatsAppMessageModal";
import { fieldsForDocumentType } from "@/lib/document-intelligence/field-catalog";
import { isStructuredDocumentType } from "@/lib/document-intelligence/field-catalog";
import { displayFieldDraft } from "@/lib/document-intelligence/field-resolver";
import type { DocumentComplianceRecord, FieldComparison } from "@/lib/document-intelligence/types";
import { LICENCE_AUTHORITIES } from "@/lib/features/drivers/licence-authorities";
import { documentLabel, documentHasExpiry } from "@/lib/features/documents/document-display";
import { formatUkDate, looksLikeIsoDate, parseUkDateInput } from "@/lib/utils/uk-date";

const REGISTRATION_KEYS = new Set(["vehicle_registration", "covered_vehicle_registrations"]);

function fieldKind(documentType: string, key: string) {
  return fieldsForDocumentType(documentType).find((field) => field.key === key)?.kind || "text";
}

function fieldLabel(documentType: string, field: FieldComparison) {
  if (documentType === "mot_certificate" && field.key === "expiry_date") return "Certificate expiry";
  return field.label;
}

function toStoredValue(documentType: string, key: string, value: string) {
  const kind = fieldKind(documentType, key);
  if (kind === "date") return parseUkDateInput(value) || (looksLikeIsoDate(value) ? value.slice(0, 10) : "");
  if (REGISTRATION_KEYS.has(key)) return value.toUpperCase();
  return value;
}

function displayInput(value: string) {
  return looksLikeIsoDate(value) ? formatUkDate(value, "") : value;
}

function needsReviewRecord(record: DocumentComplianceRecord) {
  if (!record.documentId && record.documentType !== "profile_photo") return false;
  const status = record.status || "";
  return status !== "approved";
}

export function UnifiedDocumentReview({
  driverId,
  driverName,
  driverCode,
  vehicleRegistration,
  phone,
  record,
  queue,
  onClose,
  onApprovedNext,
  onNavigate,
  onDownload,
  onReplace,
  onHistory,
  onSaved,
}: {
  driverId: string;
  driverName: string | null;
  driverCode?: string | null;
  vehicleRegistration?: string | null;
  phone?: string | null;
  record: DocumentComplianceRecord;
  queue: DocumentComplianceRecord[];
  onClose: () => void;
  onApprovedNext?: (next: DocumentComplianceRecord | null) => void;
  onNavigate?: (next: DocumentComplianceRecord) => void;
  onDownload?: () => void;
  onReplace?: () => void;
  onHistory?: () => void;
  onSaved?: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const structured = isStructuredDocumentType(record.documentType);
  const index = queue.findIndex(
    (item) =>
      item.documentType === record.documentType &&
      item.documentId === record.documentId &&
      item.vehicleId === record.vehicleId
  );

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const field of record.fields) {
      next[field.key] = displayFieldDraft(field);
    }
    setValues(next);
    setDirty(false);
    setError(null);
    setRejectOpen(false);
    setRejectReason("");
    setIssuesOnly(false);
    setMenuOpen(false);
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
    whatsappIssues.push({
      key: "missing",
      label: `${documentLabel(record.documentType)} is missing`,
      kind: "missing",
    });
  }
  if (record.status === "rejected") {
    whatsappIssues.push({
      key: "replacement",
      label: `${documentLabel(record.documentType)} needs a replacement`,
      kind: "replacement",
    });
  }
  if (record.classificationMismatch) {
    whatsappIssues.push({
      key: "incorrect",
      label: `${documentLabel(record.documentType)} appears to be the wrong document`,
      kind: "incorrect",
    });
  }

  const authorityOptions =
    record.documentType === "driving_licence" ? ["DVLA", "Other"] : [...LICENCE_AUTHORITIES];

  async function saveChanges() {
    if (!structured) return true;
    setBusy(true);
    setError(null);
    try {
      const fields: Record<string, string> = {};
      for (const field of record.fields) {
        const stored = toStoredValue(record.documentType, field.key, values[field.key] || "");
        if (fieldKind(record.documentType, field.key) === "date" && (values[field.key] || "").trim() && !stored) {
          throw new Error(`${fieldLabel(record.documentType, field)} must be DD/MM/YYYY`);
        }
        fields[field.key] = stored;
      }
      const response = await fetch(`/api/admin/drivers/${driverId}/document-compliance/fields`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: record.entityType,
          documentId: record.documentId,
          documentType: record.documentType,
          fields,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Save failed");
      setDirty(false);
      onSaved?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function nextReview(afterApprove: boolean) {
    const start = index < 0 ? 0 : index + 1;
    const ordered = [...queue.slice(start), ...queue.slice(0, Math.max(index, 0))];
    return (
      ordered.find((item) => {
        if (item.documentId === record.documentId && item.documentType === record.documentType) return false;
        if (afterApprove) return needsReviewRecord(item);
        return true;
      }) || null
    );
  }

  async function approveAndNext() {
    setBusy(true);
    setError(null);
    try {
      if (dirty) {
        const saved = await saveChanges();
        if (!saved) return;
      }
      if (record.documentType === "profile_photo") {
        const response = await fetch(`/api/admin/drivers/${driverId}/profile-photo/approve`, { method: "POST" });
        if (!response.ok) throw new Error("Approve failed");
      } else if (record.documentId) {
        const path =
          record.entityType === "vehicle_document"
            ? `/api/admin/drivers/documents/vehicle/${record.documentId}/approve`
            : `/api/admin/drivers/documents/driver/${record.documentId}/approve`;
        const response = await fetch(path, { method: "POST" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Approve failed");
      }
      onApprovedNext?.(nextReview(true));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(false);
    }
  }

  async function rejectDocument() {
    if (!rejectReason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (record.documentType === "profile_photo") {
        const response = await fetch(`/api/admin/drivers/${driverId}/profile-photo/reject`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        });
        if (!response.ok) throw new Error("Reject failed");
      } else if (record.documentId) {
        const path =
          record.entityType === "vehicle_document"
            ? `/api/admin/drivers/documents/vehicle/${record.documentId}/reject`
            : `/api/admin/drivers/documents/driver/${record.documentId}/reject`;
        const response = await fetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: rejectReason.trim() }),
        });
        if (!response.ok) throw new Error("Reject failed");
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reject failed");
    } finally {
      setBusy(false);
    }
  }

  if (typeof document === "undefined") return null;

  const previous = index > 0 ? queue[index - 1] : null;
  const next = index >= 0 && index < queue.length - 1 ? queue[index + 1] : null;
  const showVehicle = Boolean(
    vehicleRegistration &&
      (record.entityType === "vehicle_document" ||
        record.documentType.startsWith("vehicle_photo") ||
        ["phv_licence", "mot_certificate", "insurance_certificate", "v5c_logbook", "hire_agreement"].includes(
          record.documentType
        ))
  );

  return createPortal(
    <div className="fixed inset-0 z-40 flex bg-background">
      <div className="flex h-dvh min-h-0 w-full flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-border px-3 py-3 sm:items-center sm:px-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold sm:text-lg">{documentLabel(record.documentType)}</h2>
            <p className="truncate text-sm text-muted-foreground">
              {[driverName || "Driver", driverCode, showVehicle ? vehicleRegistration : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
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
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-[55%_45%]">
          <div className="max-h-[34dvh] min-h-0 shrink-0 overflow-auto border-b border-border p-3 lg:max-h-none lg:border-b-0 lg:border-r lg:p-4">
            <DocumentPreview
              fileUrl={record.fileUrl}
              mimeType={record.mimeType}
              title={documentLabel(record.documentType)}
              documentId={record.documentType === "profile_photo" ? null : record.documentId}
              entityType={record.documentType === "profile_photo" ? null : record.entityType}
            />
          </div>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex flex-col gap-2 border-b border-border px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <DocumentStatusBadge status={record.status} expiryDate={record.declaredExpiry} />
                {record.classificationMismatch ? (
                  <span className="text-xs text-destructive">Wrong document</span>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button type="button" size="sm" variant={!issuesOnly ? "default" : "outline"} onClick={() => setIssuesOnly(false)}>
                  Show all fields
                </Button>
                <Button type="button" size="sm" variant={issuesOnly ? "default" : "outline"} onClick={() => setIssuesOnly(true)}>
                  Show issues only
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-3 py-3 sm:px-4">
              <div className="space-y-3">
                {record.documentType === "mot_certificate" ? (
                  <div className="grid gap-1 sm:grid-cols-[minmax(8rem,160px)_minmax(0,1fr)] sm:items-start">
                    <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground sm:pt-2">
                      Compliance due
                    </label>
                    <p className="pt-2 text-sm">
                      {record.motDue?.complianceDue
                        ? formatUkDate(record.motDue.complianceDue)
                        : record.motDue?.operatorDue
                          ? formatUkDate(record.motDue.operatorDue)
                          : "—"}
                    </p>
                  </div>
                ) : null}
                {visibleFields.map((field) => {
                  const kind = fieldKind(record.documentType, field.key);
                  const ocrDiffers =
                    Boolean(field.extracted) &&
                    (field.extracted || "") !== (values[field.key] || "") &&
                    field.matchStatus === "mismatch";
                  return (
                    <div key={field.key} className="grid gap-1 sm:grid-cols-[minmax(8rem,160px)_minmax(0,1fr)] sm:items-start">
                      <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground sm:pt-2">
                        {fieldLabel(record.documentType, field)}
                      </label>
                      <div className="min-w-0">
                        {kind === "date" ? (
                          <UkDateField
                            value={looksLikeIsoDate(values[field.key]) ? values[field.key] : parseUkDateInput(values[field.key] || "") || ""}
                            onChange={(iso) => {
                              setValues((current) => ({ ...current, [field.key]: iso }));
                              setDirty(true);
                            }}
                          />
                        ) : kind === "authority" ? (
                          <select
                            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                            value={values[field.key] || ""}
                            onChange={(event) => {
                              setValues((current) => ({ ...current, [field.key]: event.target.value }));
                              setDirty(true);
                            }}
                          >
                            <option value="">Select authority</option>
                            {authorityOptions.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                            {values[field.key] && !authorityOptions.includes(values[field.key]) ? (
                              <option value={values[field.key]}>{values[field.key]}</option>
                            ) : null}
                          </select>
                        ) : kind === "boolean" ? (
                          <select
                            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                            value={values[field.key] || ""}
                            onChange={(event) => {
                              setValues((current) => ({ ...current, [field.key]: event.target.value }));
                              setDirty(true);
                            }}
                          >
                            <option value="">Select</option>
                            <option value="yes">Yes</option>
                            <option value="no">No</option>
                          </select>
                        ) : (
                          <Input
                            value={displayInput(values[field.key] || "")}
                            onChange={(event) => {
                              const nextValue = REGISTRATION_KEYS.has(field.key)
                                ? event.target.value.toUpperCase()
                                : event.target.value;
                              setValues((current) => ({ ...current, [field.key]: nextValue }));
                              setDirty(true);
                            }}
                          />
                        )}
                        {ocrDiffers ? (
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span>OCR: {displayInput(field.extracted || "")}</span>
                            <button
                              type="button"
                              className="text-[#D6B25E] underline-offset-2 hover:underline"
                              onClick={() => {
                                setValues((current) => ({ ...current, [field.key]: field.extracted || "" }));
                                setDirty(true);
                              }}
                            >
                              Use OCR value
                            </button>
                          </div>
                        ) : field.extracted && !field.confirmed && field.extracted !== (field.declared || field.confirmed) ? (
                          <p className="mt-1 text-xs text-muted-foreground">OCR alternative: {displayInput(field.extracted)}</p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {!structured && record.fields.length === 0 && documentHasExpiry(record.documentType) && record.declaredExpiry ? (
                  <p className="pt-1 text-sm text-muted-foreground">
                    Expiry: {formatUkDate(record.declaredExpiry)}
                  </p>
                ) : null}
                {rejectOpen ? (
                  <div className="rounded-md border border-border p-3">
                    <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Rejection reason</label>
                    <Input
                      className="mt-2"
                      value={rejectReason}
                      onChange={(event) => setRejectReason(event.target.value)}
                      placeholder="Reason required"
                    />
                    <div className="mt-2 flex gap-2">
                      <Button type="button" variant="destructive" disabled={busy} onClick={() => void rejectDocument()}>
                        Confirm reject
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setRejectOpen(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
              {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
            </div>
            <div className="border-t border-border bg-background px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <Button type="button" variant="outline" disabled={!previous} onClick={() => previous && onNavigate?.(previous)}>
                  Previous
                </Button>
                <Button type="button" variant="outline" disabled={!next} onClick={() => next && onNavigate?.(next)}>
                  Next
                </Button>
                <Button type="button" className="bg-emerald-500 text-white hover:bg-emerald-600" onClick={() => setWhatsappOpen(true)}>
                  WhatsApp
                </Button>
                <Button type="button" variant="destructive" onClick={() => setRejectOpen(true)}>
                  Reject
                </Button>
                <Button type="button" variant="outline" disabled={busy || !structured} onClick={() => void saveChanges()}>
                  Save changes
                </Button>
                <Button type="button" disabled={busy || (!record.documentId && record.documentType !== "profile_photo")} onClick={() => void approveAndNext()}>
                  Approve & Next
                </Button>
                <div className="relative col-span-2 sm:col-span-1 sm:ml-auto">
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setMenuOpen((value) => !value)}>
                    More Actions
                  </Button>
                  {menuOpen && (
                    <div className="absolute bottom-12 right-0 z-10 w-48 rounded-md border border-border bg-card p-2 text-sm shadow">
                      {onDownload ? (
                        <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onDownload(); }}>
                          Download
                        </button>
                      ) : null}
                      {onReplace ? (
                        <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onReplace(); }}>
                          Replace
                        </button>
                      ) : null}
                      {onHistory ? (
                        <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onHistory(); }}>
                          History
                        </button>
                      ) : null}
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
