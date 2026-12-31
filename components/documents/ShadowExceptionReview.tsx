"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DocumentPreview } from "@/components/document-intelligence/DocumentPreview";
import type { DocumentEntityType } from "@/lib/document-intelligence/types";
import { fieldsForDocumentType } from "@/lib/document-intelligence/field-catalog";
import { CORRECTION_REASONS, type CorrectionReason, type ShadowReviewAction } from "@/lib/document-intelligence/shadow/types";

type ShadowDetail = {
  documentId: string;
  entityType: string;
  driverId?: string | null;
  driverCode?: string | null;
  driverName?: string | null;
  profilePhotoUrl?: string | null;
  vehicleRegistration?: string | null;
  vehicleMakeModel?: string | null;
  driverAuthority?: string | null;
  vehicleAuthority?: string | null;
  phone?: string | null;
  email?: string | null;
  accountStatus?: string | null;
  complianceStatus?: string | null;
  jobEligibility?: string | null;
  restrictionReason?: string | null;
  adminAction?: string | null;
  blocksJobs?: boolean | null;
  expectedDocumentType: string;
  actualDocumentType: string | null;
  template: string | null;
  extractionStatus: string;
  dataCheckStatus?: string;
  documentReviewStatus: string;
  externalVerificationStatus: string;
  operationalComplianceStatus: string;
  fileUrl: string | null;
  mimeType: string | null;
  exceptions: Array<{ category: string; severity: string; fieldKey: string | null; reason: string; recommendedAction: string }>;
  decisions?: Array<{ action: string; decidedAt: string; fieldKey: string | null }>;
  extractedFields: Record<string, string | null>;
  previousOcrFields: Record<string, string | null>;
  declaredFields: Record<string, string | null>;
  confirmedFields: Record<string, string | null>;
  fieldEvidence: Record<string, { evidenceText?: string | null; sourcePage?: number | null; status?: string }>;
};

const ACTIONS: Array<[ShadowReviewAction, string]> = [
  ["confirm_value", "Confirm unresolved fields"],
  ["correct_value", "Save corrections"],
  ["confirm_legitimate_difference", "Confirm legitimate difference"],
  ["request_replacement", "Request replacement document"],
  ["request_missing_page", "Request missing page"],
  ["request_supporting_document", "Request supporting document"],
  ["mark_official_verification", "Mark for official verification"],
  ["rescan", "Record rescan request"],
  ["save_and_next", "Save and next in this batch"],
  ["undo_last", "Undo last decision"],
];

export function ShadowExceptionReview({
  documentId,
  documentType,
  template,
  driverId,
  queue,
  reviewStatus,
  onClose,
  onNext,
}: {
  documentId: string;
  documentType?: string;
  template?: string;
  driverId?: string;
  queue?: string;
  reviewStatus?: string;
  onClose: () => void;
  onNext: (nextId: string | null) => void;
}) {
  const [detail, setDetail] = useState<ShadowDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<CorrectionReason | "">("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDetail(null);
    setMissing(false);
    void fetch(`/api/admin/documents/exceptions/${documentId}`)
      .then(async (response) => {
        const payload = (await response.json()) as ShadowDetail & { error?: string };
        if (!response.ok || !payload?.documentId || !Array.isArray(payload.exceptions)) {
          setMissing(true);
          return;
        }
        setDetail(payload);
        const nextValues: Record<string, string> = {};
        const catalogKeys = fieldsForDocumentType(documentType || payload.expectedDocumentType).map((field) => field.key);
        const keys = catalogKeys.length
          ? catalogKeys
          : [...new Set((payload.exceptions || []).map((item) => item.fieldKey).filter(Boolean))] as string[];
        for (const key of keys) {
          nextValues[key] =
            payload.confirmedFields?.[key] || payload.declaredFields?.[key] || payload.extractedFields?.[key] || "";
        }
        setValues(nextValues);
      })
      .catch(() => {
        setMissing(true);
      });
  }, [documentId, documentType]);

  const fieldKeys = useMemo(() => {
    if (!detail) return [];
    const catalogKeys = fieldsForDocumentType(documentType || detail.expectedDocumentType).map((field) => field.key);
    if (catalogKeys.length) return catalogKeys;
    return [...new Set(detail.exceptions.map((item) => item.fieldKey).filter(Boolean))] as string[];
  }, [detail, documentType]);

  async function submit(action: ShadowReviewAction) {
    if (!detail) return;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/documents/exceptions/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: detail.documentId,
          action,
          correctionReason: reason || null,
          documentType: documentType || detail.expectedDocumentType,
          template: template || detail.template || undefined,
          driverId: driverId || detail.driverId || undefined,
          queue: queue || undefined,
          reviewStatus: reviewStatus || undefined,
          fields: fieldKeys.map((fieldKey) => ({
            fieldKey,
            value: action === "correct_value" || action === "save_and_next" ? values[fieldKey] || null : detail.extractedFields[fieldKey] || null,
            correctionReason: reason || null,
          })),
        }),
      });
      const payload = await response.json();
      if (action === "save_and_next" || action === "confirm_value" || action === "correct_value") {
        onNext(payload.nextExceptionId || null);
        return;
      }
      if (action === "undo_last") {
        const refreshed = await fetch(`/api/admin/documents/exceptions/${detail.documentId}`).then((item) => item.json());
        setDetail(refreshed);
      }
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <div className="rounded-lg border border-border p-4 text-sm text-muted-foreground">
        This document is not in the exception queue. Open the driver document review for the same file.
      </div>
    );
  }

  if (!detail) {
    return <div className="rounded-lg border border-border p-4 text-sm text-muted-foreground">Loading exception…</div>;
  }

  const entityType: DocumentEntityType =
    detail.entityType === "vehicle_document" ? "vehicle_document" : "driver_document";

  return (
    <div className="grid gap-4 rounded-lg border border-border bg-card p-4 lg:grid-cols-2">
      <DocumentPreview
        fileUrl={detail.fileUrl}
        mimeType={detail.mimeType}
        title={detail.expectedDocumentType}
        documentId={detail.documentId}
        entityType={entityType}
      />
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold">Exception review</h3>
            <p className="text-sm font-medium">
              {[detail.driverName, detail.driverCode, detail.vehicleMakeModel, detail.vehicleRegistration]
                .filter(Boolean)
                .join(" · ") || "Driver context unavailable"}
            </p>
            <p className="text-xs text-muted-foreground">
              {[detail.phone, detail.email, detail.driverAuthority, detail.vehicleAuthority, detail.accountStatus, detail.complianceStatus, detail.jobEligibility]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-xs text-muted-foreground">
              This panel records corrections and decisions. It does not approve, reject or activate documents. {detail.expectedDocumentType} ·{" "}
              {detail.template || "unknown template"} · Extraction {detail.extractionStatus} · Official verification{" "}
              {detail.externalVerificationStatus} · Operational compliance unchanged · Review {detail.documentReviewStatus}
            </p>
            <p className="mt-1 text-sm">
              Problem: {detail.exceptions[0]?.reason || detail.restrictionReason || "Review the compared values."}
            </p>
            <p className="text-sm">
              Administrator action: {detail.exceptions[0]?.recommendedAction || detail.adminAction || "Confirm or correct the unresolved fields."}
            </p>
            <p className="text-sm">
              Blocks jobs: {detail.blocksJobs ? "Yes" : "No"} · Official verification outstanding does not by itself block Job Ready.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
        {detail.decisions?.length ? (
          <p className="text-xs text-muted-foreground">
            Previous decisions: {detail.decisions.length}. Reopen this document to correct an earlier review.
          </p>
        ) : null}
        <div className="space-y-2">
          {detail.exceptions.map((item, index) => (
            <div key={`${item.category}-${item.fieldKey}-${index}`} className="rounded-md border border-border p-2 text-sm">
              <div className="font-medium">
                {item.category.replace(/_/g, " ")} · {item.severity}
                {item.fieldKey ? ` · ${item.fieldKey}` : ""}
              </div>
              <div>{item.reason}</div>
              <div className="text-xs text-muted-foreground">{item.recommendedAction}</div>
            </div>
          ))}
        </div>
        {fieldKeys.length ? (
          <div className="space-y-3">
            {fieldKeys.map((key) => (
              <div key={key} className="rounded-md border border-border p-2">
                <div className="mb-2 text-sm font-medium">{key}</div>
                <div className="grid gap-2 text-sm sm:grid-cols-2">
                  <Value label="Declared" value={detail.declaredFields[key]} />
                  <Value label="Previous OCR" value={detail.previousOcrFields[key]} />
                  <Value label="New OCR" value={detail.extractedFields[key]} />
                  <Value label="Administrator confirmed" value={detail.confirmedFields[key]} />
                  <Value label="Evidence" value={detail.fieldEvidence[key]?.evidenceText || null} />
                  <Value label="Evidence page" value={detail.fieldEvidence[key]?.sourcePage?.toString() || null} />
                </div>
                <Input
                  className="mt-2"
                  value={values[key] || ""}
                  onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
                  placeholder="Corrected value"
                />
              </div>
            ))}
          </div>
        ) : null}
        <label className="block text-sm">
          Correction reason (optional)
          <select
            className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={reason}
            onChange={(event) => setReason(event.target.value as CorrectionReason | "")}
          >
            <option value="">No reason selected</option>
            {CORRECTION_REASONS.map((item) => (
              <option key={item} value={item}>
                {item.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          {ACTIONS.map(([action, label]) => (
            <Button key={action} type="button" size="sm" variant={action === "save_and_next" ? "default" : "outline"} disabled={busy} onClick={() => void submit(action)}>
              {label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Value({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="rounded-md border border-border p-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="break-words">{value || "—"}</div>
    </div>
  );
}
