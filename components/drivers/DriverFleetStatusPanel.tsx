"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DocumentStatusBadge } from "@/components/documents/DocumentStatusBadge";
import { UnifiedDocumentReview } from "@/components/document-review/UnifiedDocumentReview";
import type { ReviewIssue } from "@/lib/compliance/review-engine";
import { useDocumentCompliance } from "@/lib/document-intelligence/hooks/useDocumentCompliance";
import type { DocumentComplianceRecord, DriverCompliancePayload } from "@/lib/document-intelligence/types";
import { recordForDocument } from "@/lib/features/documents/review-queue";
import { formatUkDate, looksLikeIsoDate } from "@/lib/utils/uk-date";

const show = (value: string | null | undefined) => (!value ? "—" : looksLikeIsoDate(value) ? formatUkDate(value) : value);

export type OpenTab = (tab: "vehicles" | "documents" | "details") => void;

/** Opens the shared review workspace for one document or issue. */
export function useReviewLauncher(payload: DriverCompliancePayload | null, onOpenTab?: OpenTab, driverCode?: string | null) {
  const router = useRouter();
  const [open, setOpen] = useState<{ record: DocumentComplianceRecord; field: string | null; key: number } | null>(null);
  const driverId = payload?.driverId || "";

  const openTab = (tab: "vehicles" | "documents" | "details") =>
    onOpenTab ? onOpenTab(tab) : router.push(`/drivers?driver=${encodeURIComponent(driverId)}&tab=${tab}`);

  const openDocument = (target: { documentType: string | null; vehicleId?: string | null; documentId?: string | null }, field: string | null = null) => {
    if (!payload || !target.documentType) return;
    const record = recordForDocument({
      driverId,
      compliance: payload.documents,
      documentType: target.documentType,
      entityType: target.vehicleId ? "vehicle_document" : "driver_document",
      vehicleId: target.vehicleId,
    });
    if (!record.fileUrl && !payload.documents.includes(record)) return openTab("documents");
    setOpen({ record, field, key: Date.now() });
  };

  const openIssue = (issue: ReviewIssue) => {
    if (issue.target === "document") return openDocument(issue, issue.fieldKey);
    openTab(issue.target === "vehicles" ? "vehicles" : issue.target === "upload" ? "documents" : "details");
  };

  const launcher = open ? (
    <UnifiedDocumentReview
      key={open.key}
      driverId={driverId}
      driverName={payload?.driverName || null}
      driverCode={driverCode}
      phone={payload?.phone}
      record={open.record}
      highlightedField={open.field}
      queue={payload?.documents || []}
      onClose={() => setOpen(null)}
    />
  ) : null;

  return { openDocument, openIssue, launcher };
}

function IssueCard({ issue, onOpen, showEvidence }: { issue: ReviewIssue; onOpen: (issue: ReviewIssue) => void; showEvidence?: boolean }) {
  const evidence = issue.evidence;
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-background/40 p-3 text-sm sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="font-medium">
          {issue.documentLabel}
          {issue.fieldLabel ? <span className="font-normal text-muted-foreground"> · {issue.fieldLabel}</span> : null}
        </p>
        <p>{issue.reason}</p>
        <dl className="grid gap-x-4 gap-y-0.5 text-xs sm:grid-cols-[auto_1fr]">
          {issue.value || issue.fieldKey ? (<><dt className="text-muted-foreground">Saved value</dt><dd className="break-words">{show(issue.value)}</dd></>) : null}
          {issue.suggestion ? (<><dt className="text-muted-foreground">{issue.suggestionLabel || "Suggestion"}</dt><dd className="break-words font-medium">{show(issue.suggestion)}</dd></>) : null}
          {showEvidence && evidence ? (
            <>
              <dt className="text-muted-foreground">Declared</dt><dd className="break-words">{show(evidence.declared)}</dd>
              <dt className="text-muted-foreground">OCR</dt><dd className="break-words">{show(evidence.ocr)}</dd>
              <dt className="text-muted-foreground">Confirmed</dt><dd className="break-words">{show(evidence.confirmed)}</dd>
              <dt className="text-muted-foreground">In use</dt><dd className="break-words">{show(evidence.authoritative)}{evidence.source ? ` (${evidence.source})` : ""}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Action</dt><dd>{issue.action}</dd>
          <dt className="text-muted-foreground">Owner</dt><dd>{issue.owner}</dd>
        </dl>
      </div>
      <Button type="button" size="sm" variant={issue.scope === "operational" && issue.owner === "Admin" ? "default" : "outline"} className="shrink-0" onClick={() => onOpen(issue)}>
        {issue.target === "upload" ? "Open documents" : "Review & Fix"}
      </Button>
    </div>
  );
}

export function DriverFleetStatusPanel({
  driverId,
  driverCode,
  onOpenTab,
  compact = false,
  showStatus = true,
}: {
  driverId: string;
  driverCode?: string | null;
  onOpenTab?: OpenTab;
  /** Header variant: status and the first blockers only. */
  compact?: boolean;
  showStatus?: boolean;
}) {
  const { data, error } = useDocumentCompliance(driverId);
  const payload = data?.driverId === driverId ? data : null;
  const { openIssue, launcher } = useReviewLauncher(payload, onOpenTab, driverCode);
  const [expanded, setExpanded] = useState(false);

  if (error && !payload) return <p className="text-sm text-destructive">Compliance status could not be loaded.</p>;
  if (!payload) return <p className="text-sm text-muted-foreground">Loading compliance status…</p>;
  const review = payload.review;
  const sql = review?.eligibility;
  if (!review || !sql) return <p className="text-sm text-muted-foreground">The eligibility decision is unavailable right now.</p>;

  const count = review.blockers.length;
  const visible = compact && !expanded ? review.blockers.slice(0, 3) : review.blockers;
  const title = sql.jobEligibility === "Restricted" ? "Job Restricted" : sql.jobEligibility;

  return (
    <section className={compact ? "space-y-3" : "space-y-4 rounded-lg border border-border bg-card p-4 md:p-6"}>
      {showStatus ? (
        <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[
            ["Account Status", sql.accountStatus],
            ["Legal Compliance", sql.complianceStatus],
            ["Commercial Standards", review.commercialStandardsReady ? "Met" : "Not met"],
            ["Job Eligibility", sql.jobEligibility],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-lg border border-border p-2.5">
              <dt className="mb-1 text-xs text-muted-foreground">{label}</dt>
              <dd><DocumentStatusBadge label={value} /></dd>
            </div>
          ))}
        </dl>
      ) : null}

      {count ? (
        <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
          <p className="text-sm font-semibold text-amber-500">{title} — {count} {count === 1 ? "issue" : "issues"} remaining</p>
          {visible.map((issue) => <IssueCard key={issue.id} issue={issue} onOpen={openIssue} showEvidence={!compact} />)}
          {compact && count > 3 ? (
            <button type="button" className="text-xs underline" onClick={() => setExpanded((value) => !value)}>{expanded ? "Show fewer" : `Show all ${count} issues`}</button>
          ) : null}
        </div>
      ) : !compact ? (
        <p className="text-sm text-green-500">Nothing is blocking this driver from receiving jobs.</p>
      ) : null}

      {!compact ? (
        <div className="space-y-2">
          <div>
            <p className="text-sm font-semibold">Data quality follow-up ({review.quality.length})</p>
            <p className="text-xs text-muted-foreground">{review.quality.length ? "These items do not block jobs." : "No follow-up needed."}</p>
          </div>
          {review.quality.map((issue) => <IssueCard key={issue.id} issue={issue} onOpen={openIssue} showEvidence />)}
        </div>
      ) : null}
      {launcher}
    </section>
  );
}
