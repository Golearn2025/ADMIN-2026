"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DocumentDetailsPanel } from "./DocumentDetailsPanel";
import { DocumentPreview } from "./DocumentPreview";
import { DriverNotifyWhatsAppButton } from "./DriverNotifyWhatsAppButton";
import type { DocumentComplianceRecord } from "@/lib/document-intelligence/types";
import { expiryState } from "@/lib/document-intelligence/expiry";
import { formatMotRule } from "@/lib/compliance/mot-due";
import { formatUkDate } from "@/lib/utils/uk-date";

const TYPE_LABELS: Record<string, string> = {
  driving_licence: "Driving licence",
  pco_licence: "PHV driver licence",
  phv_licence: "PHV vehicle licence",
  mot_certificate: "MOT",
  insurance_certificate: "Insurance",
  v5c_logbook: "V5C",
  operator_licence: "Operator licence",
};

export function ExtractionReviewPanel({
  driverName,
  record,
  ocrEnabled,
  isSaving,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  onSave,
  onConfirm,
  onScan,
  phone,
  whatsappMessage,
  notifyItems,
}: {
  driverName: string | null;
  record: DocumentComplianceRecord;
  ocrEnabled: boolean;
  isSaving: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onSave: (fields: Record<string, string | null>) => Promise<void>;
  onConfirm: () => Promise<void>;
  onScan: () => Promise<void>;
  phone?: string | null;
  whatsappMessage?: string | null;
  notifyItems?: Array<{ key: string; message: string }>;
}) {
  const mismatchCount = record.fields.filter(
    (field) => field.extracted && field.declared && field.matchStatus === "mismatch"
  ).length;
  const expiry = record.motDue
    ? record.motDue.exempt
      ? "valid"
      : record.motDue.needsDateCheck
        ? "missing"
        : expiryState(record.motDue.complianceDue, record.status)
    : expiryState(record.declaredExpiry, record.status);
  const title = TYPE_LABELS[record.documentType] || record.documentType;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">
            {driverName || "Driver"}
            {record.declaredExpiry ? ` · Certificate ${formatUkDate(record.declaredExpiry)}` : ""}
          </p>
          {record.motDue && (
            <p className="text-sm text-muted-foreground">
              Test {formatUkDate(record.motDue.testDate)} · Certificate {formatUkDate(record.motDue.certificateExpiry)} · Operator due {formatUkDate(record.motDue.operatorDue)} · Compliance due {formatUkDate(record.motDue.complianceDue)} · {formatMotRule(record.motDue.rule)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {mismatchCount > 0 && (
            <Badge variant="warning" className="px-2 py-1 text-[10px]">
              {mismatchCount} mismatch{mismatchCount === 1 ? "" : "es"}
            </Badge>
          )}
          {expiry === "expired" && (
            <Badge variant="destructive" className="px-2 py-1 text-[10px]">
              Expired
            </Badge>
          )}
          {expiry === "expiring" && (
            <Badge variant="warning" className="px-2 py-1 text-[10px]">
              Expiring soon
            </Badge>
          )}
          <Badge variant={record.adminConfirmed ? "success" : "outline"} className="px-2 py-1 text-[10px]">
            {record.adminConfirmed ? "Confirmed" : "Needs confirmation"}
          </Badge>
          {record.autoReviewStatus === "approved" && (
            <Badge variant="success" className="px-2 py-1 text-[10px]">
              Auto-approved
            </Badge>
          )}
          {record.autoReviewStatus === "manual" && (
            <Badge variant="warning" className="px-2 py-1 text-[10px]">
              Manual review
            </Badge>
          )}
        </div>
      </div>
      {record.autoReviewReason && record.status === "pending" && (
        <p className="text-sm text-muted-foreground">{record.autoReviewReason}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onPrevious} disabled={!hasPrevious || isSaving}>
          Previous
        </Button>
        <Button type="button" variant="outline" onClick={onNext} disabled={!hasNext || isSaving}>
          Next
        </Button>
        <Button type="button" variant="ghost" asChild>
          <Link href={`/drivers?driver=${record.driverId}`}>Open driver profile</Link>
        </Button>
        <DriverNotifyWhatsAppButton
          phone={phone}
          message={whatsappMessage}
          label="WhatsApp missing docs"
        />
      </div>

      {notifyItems && notifyItems.length > 0 && (
        <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
          <p className="font-medium">Message ready for WhatsApp</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {notifyItems.map((item) => (
              <li key={item.key}>{item.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <DocumentPreview
          fileUrl={record.fileUrl}
          mimeType={record.mimeType}
          title={title}
          documentId={record.documentId}
          entityType={record.entityType}
        />
        <DocumentDetailsPanel
          record={record}
          isSaving={isSaving}
          onSave={onSave}
          onConfirm={onConfirm}
          onScan={onScan}
          ocrEnabled={ocrEnabled}
        />
      </div>
    </div>
  );
}
