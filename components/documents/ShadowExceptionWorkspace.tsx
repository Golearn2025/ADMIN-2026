"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ShadowExceptionReview } from "./ShadowExceptionReview";

type QueueStats = {
  queue: string;
  documents: number;
  fields: number;
  drivers: number;
  vehicles: number;
  pendingDecisions: number;
};

type WorkspacePayload = {
  progress: { inventory?: number; processed?: number; remaining?: number };
  categories: Array<{ category: string; documents: number; fields: number }>;
  queues: QueueStats[];
  filters: { documentTypes: string[]; authorities: string[]; insurers: string[]; templates: string[]; correctionReasons: string[] };
  batches: Array<{ documentType: string; pending: number; reviewed: number; systemIssues: number; adminReview: number }>;
  lastReviewedDocumentId: string | null;
  recurringCorrections: Array<{
    key: string;
    documentType: string;
    template: string | null;
    fieldName: string | null;
    affectedDocuments: number;
    suggestedParserImprovement: string;
  }>;
  unknownLayouts: Array<{ signature: string; documents: number; representativeDocumentId: string }>;
  documents: Array<{
    documentId: string;
    expectedDocumentType: string;
    actualDocumentType: string | null;
    issuingAuthority: string | null;
    insuranceProvider: string | null;
    template: string | null;
    extractionStatus: string;
    confirmationStatus: string;
    reviewStatus: string;
    exceptionCount: number;
    fieldExceptionCount: number;
    dataCheckStatus: string;
    officialVerificationPending: boolean;
    primaryQueue: string | null;
    exceptions: Array<{ category: string; severity: string; fieldKey: string | null }>;
  }>;
  nextExceptionId: string | null;
  totalExceptionDocuments: number;
  page: number;
  pageSize: number;
  workload: {
    affectedDocuments: number;
    affectedFields: number;
    uniqueDrivers: number;
    uniqueVehicles: number;
    adminDecisionsRequired: number;
  };
};

const QUEUE_LABELS: Record<string, string> = {
  SYSTEM_ISSUE: "System Issues",
  DRIVER_ACTION_REQUIRED: "Driver Action Required",
  OFFICIAL_VERIFICATION_REQUIRED: "Official Verification Required",
  ADMIN_REVIEW_REQUIRED: "Admin Review Required",
};

export function ShadowExceptionWorkspace() {
  const [payload, setPayload] = useState<WorkspacePayload | null>(null);
  const [documentType, setDocumentType] = useState("");
  const [authority, setAuthority] = useState("");
  const [insurer, setInsurer] = useState("");
  const [template, setTemplate] = useState("");
  const [severity, setSeverity] = useState("");
  const [reviewStatus, setReviewStatus] = useState("pending");
  const [confirmation, setConfirmation] = useState("");
  const [category, setCategory] = useState("");
  const [queue, setQueue] = useState("ADMIN_REVIEW_REQUIRED");
  const [correctionReason, setCorrectionReason] = useState("");
  const [page, setPage] = useState(1);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    uniqueUnknownLayouts: number;
    unknownDocuments: number;
    openExtractionProblems: Array<{
      key: string;
      documentType: string;
      template: string | null;
      fieldName: string | null;
      affectedDocuments: number;
      suggestedParserImprovement: string;
    }>;
  } | null>(null);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (documentType) params.set("documentType", documentType);
    if (authority) params.set("authority", authority);
    if (insurer) params.set("insurer", insurer);
    if (template) params.set("template", template);
    if (severity) params.set("severity", severity);
    if (reviewStatus) params.set("reviewStatus", reviewStatus);
    if (confirmation) params.set("confirmation", confirmation);
    if (category) params.set("category", category);
    if (queue) params.set("queue", queue);
    if (correctionReason) params.set("correctionReason", correctionReason);
    params.set("page", String(page));
    params.set("pageSize", "25");
    return params.toString();
  }, [documentType, authority, insurer, template, severity, reviewStatus, confirmation, category, queue, correctionReason, page]);

  async function reload() {
    const response = await fetch(`/api/admin/documents/exceptions?${query}`);
    setPayload(await response.json());
    const feedbackResponse = await fetch("/api/admin/documents/exceptions/feedback");
    if (feedbackResponse.ok) setFeedback(await feedbackResponse.json());
  }

  useEffect(() => {
    void reload();
  }, [query]);

  async function reprocessCurrentTemplate() {
    if (!template && !documentType) return;
    await fetch("/api/admin/documents/shadow/reprocess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template: template || undefined, documentType: documentType || undefined }),
    });
    await reload();
  }

  const processed = payload?.progress.processed || 0;
  const inventory = payload?.progress.inventory || 0;
  const total = payload?.totalExceptionDocuments || 0;
  const pageSize = payload?.pageSize || 25;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Shadow exception review</h2>
            <p className="text-sm font-medium text-amber-700">
              Shadow mode only. These actions stay in the local audit and do not approve, reject or activate production documents.
            </p>
            <p className="text-sm text-muted-foreground">
              Local OCR audit. Extraction is separate from operational compliance and official verification.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReviewId(payload?.lastReviewedDocumentId || null)}
              disabled={!payload?.lastReviewedDocumentId}
            >
              Resume last reviewed
            </Button>
            <Button
              type="button"
              onClick={() => setReviewId(payload?.nextExceptionId || payload?.documents[0]?.documentId || null)}
              disabled={!payload?.documents.length && !payload?.nextExceptionId}
            >
              Review next exception
            </Button>
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary"
            style={{ width: `${inventory ? Math.min(100, (processed / inventory) * 100) : 0}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Processed {processed} of {inventory} shadow inventory rows
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Unknown layouts: {feedback?.uniqueUnknownLayouts ?? payload?.unknownLayouts?.length ?? 0} unique groups from{" "}
          {feedback?.unknownDocuments ?? 0} documents. System issues stay separate from administrator decisions.
        </p>
        {payload?.workload ? (
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Affected documents" value={payload.workload.affectedDocuments} />
            <Stat label="Affected fields" value={payload.workload.affectedFields} />
            <Stat label="Unique drivers" value={payload.workload.uniqueDrivers} />
            <Stat label="Unique vehicles" value={payload.workload.uniqueVehicles} />
            <Stat label="Admin decisions required" value={payload.workload.adminDecisionsRequired} />
          </div>
        ) : null}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {(payload?.batches || []).map((item) => (
          <button
            key={item.documentType}
            type="button"
            className={`rounded-lg border p-3 text-left ${documentType === item.documentType ? "border-primary" : "border-border"}`}
            onClick={() => {
              setDocumentType((current) => (current === item.documentType ? "" : item.documentType));
              setPage(1);
            }}
          >
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{item.documentType.replace(/_/g, " ")}</div>
            <div className="text-lg font-semibold">{item.pending} pending</div>
            <div className="text-xs text-muted-foreground">
              {item.reviewed || 0} reviewed · {item.adminReview} admin review · {item.systemIssues} system issues
            </div>
          </button>
        ))}
      </div>

      {(payload?.recurringCorrections?.length || feedback?.openExtractionProblems?.length) ? (
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Recurring OCR errors and template improvements</h3>
              <p className="text-xs text-muted-foreground">
                A correction stays on the reviewed document. Global parser changes need testing and a new template version.
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" disabled={!template && !documentType} onClick={() => void reprocessCurrentTemplate()}>
              Targeted reprocess
            </Button>
          </div>
          <div className="mt-3 space-y-2">
            {(payload?.recurringCorrections?.length ? payload.recurringCorrections : feedback?.openExtractionProblems || [])
              .slice(0, 8)
              .map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="w-full rounded-md border border-border p-2 text-left text-sm"
                  onClick={() => {
                    setDocumentType(item.documentType);
                    setTemplate(item.template || "");
                    setPage(1);
                  }}
                >
                  <div className="font-medium">
                    {item.documentType} · {item.template || "unknown"} · {item.fieldName || "document"} · {item.affectedDocuments} documents
                  </div>
                  <div className="text-xs text-muted-foreground">{item.suggestedParserImprovement}</div>
                </button>
              ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {(payload?.queues || []).map((item) => (
          <button
            key={item.queue}
            type="button"
            className={`rounded-lg border p-3 text-left ${queue === item.queue ? "border-primary" : "border-border"}`}
            onClick={() => {
              setQueue((current) => (current === item.queue ? "" : item.queue));
              setPage(1);
            }}
          >
            <div className="text-xs uppercase tracking-wide text-muted-foreground">
              {QUEUE_LABELS[item.queue] || item.queue}
            </div>
            <div className="text-lg font-semibold">{item.documents} documents</div>
            <div className="text-xs text-muted-foreground">
              {item.fields} fields · {item.drivers} drivers · {item.vehicles} vehicles
            </div>
          </button>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {(payload?.categories || []).map((item) => (
          <button
            key={item.category}
            type="button"
            className={`rounded-lg border p-3 text-left ${category === item.category ? "border-primary" : "border-border"}`}
            onClick={() => {
              setCategory((current) => (current === item.category ? "" : item.category));
              setPage(1);
            }}
          >
            <div className="text-xs uppercase tracking-wide text-muted-foreground">{item.category.replace(/_/g, " ")}</div>
            <div className="text-lg font-semibold">{item.documents} documents</div>
            <div className="text-xs text-muted-foreground">{item.fields} fields</div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <FilterSelect label="Document category" value={documentType} onChange={(value) => { setDocumentType(value); setPage(1); }} options={payload?.filters.documentTypes || []} />
        <FilterSelect label="Licensing authority" value={authority} onChange={(value) => { setAuthority(value); setPage(1); }} options={payload?.filters.authorities || []} />
        <FilterSelect label="Insurance provider" value={insurer} onChange={(value) => { setInsurer(value); setPage(1); }} options={payload?.filters.insurers || []} />
        <FilterSelect label="Template" value={template} onChange={(value) => { setTemplate(value); setPage(1); }} options={payload?.filters.templates || []} />
        <FilterSelect label="Severity" value={severity} onChange={(value) => { setSeverity(value); setPage(1); }} options={["critical", "high", "medium", "low"]} />
        <FilterSelect label="Review status" value={reviewStatus} onChange={(value) => { setReviewStatus(value); setPage(1); }} options={["pending", "reviewed", "no_exception"]} />
        <p className="self-center text-xs text-muted-foreground">Set Review status to reviewed to reopen a completed shadow decision.</p>
        <FilterSelect label="Confirmation" value={confirmation} onChange={(value) => { setConfirmation(value); setPage(1); }} options={["confirmed", "unconfirmed"]} />
        <FilterSelect label="Correction reason" value={correctionReason} onChange={(value) => { setCorrectionReason(value); setPage(1); }} options={payload?.filters.correctionReasons || []} />
      </div>

      {reviewId ? (
        <ShadowExceptionReview
          documentId={reviewId}
          documentType={documentType || undefined}
          template={template || undefined}
          onClose={() => setReviewId(null)}
          onNext={(nextId) => {
            setReviewId(nextId);
            void reload();
          }}
        />
      ) : null}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-2">Document</th>
              <th className="p-2">Type</th>
              <th className="p-2">Queue</th>
              <th className="p-2">Data Check</th>
              <th className="p-2">Authority / insurer</th>
              <th className="p-2">Template</th>
              <th className="p-2">Exceptions</th>
              <th className="p-2">Extraction</th>
              <th className="p-2">Official verification</th>
              <th className="p-2">Confirmation</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {(payload?.documents || []).map((row) => (
              <tr key={row.documentId} className="border-t border-border">
                <td className="p-2 font-mono text-xs">{row.documentId.slice(0, 8)}</td>
                <td className="p-2">
                  {row.expectedDocumentType}
                  {row.actualDocumentType && row.actualDocumentType !== row.expectedDocumentType
                    ? ` → ${row.actualDocumentType}`
                    : ""}
                </td>
                <td className="p-2">{row.primaryQueue ? QUEUE_LABELS[row.primaryQueue] || row.primaryQueue : "—"}</td>
                <td className="p-2">{row.dataCheckStatus}</td>
                <td className="p-2">{row.issuingAuthority || row.insuranceProvider || "—"}</td>
                <td className="p-2">{row.template || "—"}</td>
                <td className="p-2">
                  {row.exceptionCount} / {row.fieldExceptionCount} fields
                  <div className="text-xs text-muted-foreground">
                    {[...new Set(row.exceptions.map((item) => item.category.replace(/_/g, " ")))].join(", ")}
                  </div>
                </td>
                <td className="p-2">{row.extractionStatus}</td>
                <td className="p-2">{row.officialVerificationPending ? "Pending" : "Not required"}</td>
                <td className="p-2">{row.confirmationStatus}</td>
                <td className="p-2 text-right">
                  <Button type="button" size="sm" variant="outline" onClick={() => setReviewId(row.documentId)}>
                    Review
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <span>
          Page {page} of {pageCount} · {total} documents
        </span>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
            Previous
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page >= pageCount}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-border p-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-semibold">{value}</div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <select
      className="h-10 rounded-md border border-input bg-background px-3 text-sm"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
    >
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option.replace(/_/g, " ")}
        </option>
      ))}
    </select>
  );
}
