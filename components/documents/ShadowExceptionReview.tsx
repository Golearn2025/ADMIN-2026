"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DocumentPreview } from "@/components/document-intelligence/DocumentPreview";
import type { DocumentEntityType } from "@/lib/document-intelligence/types";
import type { ShadowReviewAction } from "@/lib/document-intelligence/shadow/types";

type ShadowDetail = {
  documentId: string;
  entityType: string;
  expectedDocumentType: string;
  actualDocumentType: string | null;
  extractionStatus: string;
  dataCheckStatus?: string;
  documentReviewStatus: string;
  externalVerificationStatus: string;
  operationalComplianceStatus: string;
  fileUrl: string | null;
  mimeType: string | null;
  exceptions: Array<{ category: string; severity: string; fieldKey: string | null; reason: string; recommendedAction: string }>;
  extractedFields: Record<string, string | null>;
  previousOcrFields: Record<string, string | null>;
  declaredFields: Record<string, string | null>;
  confirmedFields: Record<string, string | null>;
  fieldEvidence: Record<string, { evidenceText?: string | null; sourcePage?: number | null; status?: string }>;
};

const ACTIONS: Array<[ShadowReviewAction, string]> = [
  ["confirm_value", "Confirm value"],
  ["correct_value", "Correct value"],
  ["confirm_legitimate_difference", "Confirm legitimate difference"],
  ["request_replacement", "Request replacement document"],
  ["request_missing_page", "Request missing page"],
  ["request_supporting_document", "Request supporting document"],
  ["mark_official_verification", "Mark for official verification"],
  ["rescan", "Rescan"],
  ["save_and_next", "Save and open next exception"],
];

export function ShadowExceptionReview({
  documentId,
  onClose,
  onNext,
}: {
  documentId: string;
  onClose: () => void;
  onNext: (nextId: string | null) => void;
}) {
  const [detail, setDetail] = useState<ShadowDetail | null>(null);
  const [fieldKey, setFieldKey] = useState<string>("");
  const [corrected, setCorrected] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch(`/api/admin/documents/shadow/${documentId}`)
      .then((response) => response.json())
      .then((payload) => {
        setDetail(payload);
        const firstField = payload.exceptions?.find((item: { fieldKey: string | null }) => item.fieldKey)?.fieldKey || "";
        setFieldKey(firstField);
        setCorrected(payload.extractedFields?.[firstField] || "");
      });
  }, [documentId]);

  const fieldKeys = useMemo(() => {
    if (!detail) return [];
    return [...new Set(detail.exceptions.map((item) => item.fieldKey).filter(Boolean))] as string[];
  }, [detail]);

  async function submit(action: ShadowReviewAction) {
    if (!detail) return;
    setBusy(true);
    try {
      await fetch("/api/admin/documents/shadow/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: detail.documentId,
          fieldKey: fieldKey || null,
          action,
          value: action === "correct_value" ? corrected : detail.extractedFields[fieldKey] || null,
        }),
      });
      if (action === "save_and_next" || action === "confirm_value" || action === "correct_value") {
        const next = await fetch("/api/admin/documents/shadow?reviewStatus=pending").then((response) => response.json());
        onNext(next.nextExceptionId || null);
        return;
      }
    } finally {
      setBusy(false);
    }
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
            <h3 className="text-base font-semibold">Review next exception</h3>
            <p className="text-xs text-muted-foreground">
              Extraction {detail.extractionStatus} · Data Check {detail.dataCheckStatus || "—"} · Review{" "}
              {detail.documentReviewStatus} · Official verification {detail.externalVerificationStatus} · Operational
              compliance unchanged
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
        <div className="space-y-2">
          {detail.exceptions.map((item, index) => (
            <div key={`${item.category}-${item.fieldKey}-${index}`} className="rounded-md border border-border p-2 text-sm">
              <div className="font-medium">
                {item.category.replace(/_/g, " ")} · {item.severity}
              </div>
              <div>{item.reason}</div>
              <div className="text-xs text-muted-foreground">{item.recommendedAction}</div>
            </div>
          ))}
        </div>
        {fieldKeys.length ? (
          <label className="block text-sm">
            Field
            <select
              className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={fieldKey}
              onChange={(event) => {
                setFieldKey(event.target.value);
                setCorrected(detail.extractedFields[event.target.value] || "");
              }}
            >
              {fieldKeys.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {fieldKey ? (
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <Value label="Declared" value={detail.declaredFields[fieldKey]} />
            <Value label="Previous OCR" value={detail.previousOcrFields[fieldKey]} />
            <Value label="New OCR" value={detail.extractedFields[fieldKey]} />
            <Value label="Administrator confirmed" value={detail.confirmedFields[fieldKey]} />
            <Value label="Evidence" value={detail.fieldEvidence[fieldKey]?.evidenceText || null} />
            <Value label="Evidence page" value={detail.fieldEvidence[fieldKey]?.sourcePage?.toString() || null} />
          </div>
        ) : null}
        <Input value={corrected} onChange={(event) => setCorrected(event.target.value)} placeholder="Corrected value" />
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
