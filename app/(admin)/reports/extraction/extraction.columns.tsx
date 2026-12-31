"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DataTableColumn } from "@/components/table/data-table";
import { DriverNotifyWhatsAppButton } from "@/components/document-intelligence/DriverNotifyWhatsAppButton";
import { formatUkDate } from "@/lib/utils/uk-date";

export type ExtractionRow = {
  driverId: string;
  driverName: string | null;
  documentId: string;
  entityType: string;
  documentType: string;
  status: string | null;
  adminConfirmed: boolean;
  confidence: number | null;
  fileUrl: string | null;
  mimeType: string | null;
  declaredExpiry: string | null;
  expiryState: "expired" | "expiring" | "valid" | "missing";
  extracted: Record<string, string | null>;
  declared: Record<string, string | null>;
  mismatchCount: number;
  extractedCount: number;
  motTestDate?: string | null;
  motCertificateExpiry?: string | null;
  motOperatorDue?: string | null;
  motComplianceDue?: string | null;
  motRule?: string | null;
};

export type ReviewQueueRow = {
  driverId: string;
  driverName: string;
  canReceiveJobs: boolean;
  complianceStatus: string;
  driverLicenceAuthority: string;
  vehicleLicenceAuthority: string;
  authorityBucket: string;
  uploadedDocs: number;
  needsReviewDocs: number;
  mismatchDocs: number;
  expiredDocs: number;
  phone?: string | null;
  notifyItems?: Array<{ key: string; message: string }>;
  whatsappMessage?: string | null;
};

export type ExpiryItem = {
  driverId: string;
  driverName: string;
  documentId: string | null;
  entityType: string;
  documentType: string;
  expiryDate: string | null;
  status: string | null;
  expiryState: "expired" | "expiring";
};

export const TYPE_LABELS: Record<string, string> = {
  driving_licence: "Driving licence",
  pco_licence: "PHV driver licence",
  phv_licence: "PHV vehicle licence",
  mot_certificate: "MOT",
  insurance_certificate: "Insurance",
  v5c_logbook: "V5C",
};

function primaryNumber(row: ExtractionRow) {
  return (
    row.declared.licence_number ||
    row.extracted.licence_number ||
    row.declared.policy_number ||
    row.extracted.policy_number ||
    row.declared.vehicle_registration ||
    row.extracted.vehicle_registration ||
    "—"
  );
}

function primaryExpiry(row: ExtractionRow) {
  if (row.documentType === "mot_certificate") {
    return row.motOperatorDue ? formatUkDate(row.motOperatorDue) : "Pending verification";
  }
  const value = row.declared.expiry_date || row.declaredExpiry || row.extracted.expiry_date;
  return formatUkDate(value);
}

function rowStatus(row: ExtractionRow) {
  if (row.expiryState === "expired") return "Expired";
  if (row.mismatchCount) return "Mismatch";
  if (row.adminConfirmed) return "Confirmed";
  if (row.extractedCount) return "Needs confirmation";
  return "Not extracted";
}

function workLabel(row: ReviewQueueRow) {
  if (row.canReceiveJobs && (row.needsReviewDocs > 0 || row.mismatchDocs > 0)) return "Needs checking";
  if (row.canReceiveJobs) return "Ready to work";
  if (row.complianceStatus === "expired") return "Expired";
  if (row.complianceStatus === "no_vehicle") return "No vehicle";
  if (row.complianceStatus === "missing") return "Missing documents";
  return row.complianceStatus;
}

export function getReviewQueueColumns(
  onReview: (row: ReviewQueueRow) => void
): DataTableColumn<ReviewQueueRow>[] {
  return [
    {
      key: "driver",
      header: "Driver",
      cell: (row) => row.driverName,
    },
    {
      key: "work",
      header: "Work status",
      cell: (row) => (
        <Badge
          variant={
            row.canReceiveJobs && row.needsReviewDocs === 0 && row.mismatchDocs === 0
              ? "success"
              : row.complianceStatus === "expired"
                ? "destructive"
                : "warning"
          }
          className="px-2 py-1 text-[10px]"
        >
          {workLabel(row)}
        </Badge>
      ),
    },
    {
      key: "driverLicence",
      header: "Driver licence",
      cell: (row) => row.driverLicenceAuthority,
    },
    {
      key: "vehicleLicence",
      header: "Vehicle licence",
      cell: (row) => row.vehicleLicenceAuthority,
    },
    {
      key: "review",
      header: "To check",
      cell: (row) => row.needsReviewDocs,
    },
    {
      key: "mismatch",
      header: "Mismatches",
      cell: (row) => row.mismatchDocs,
    },
    {
      key: "action",
      header: "Action",
      cell: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => onReview(row)}>
            {row.canReceiveJobs ? "Review driver" : "Open driver"}
          </Button>
          <DriverNotifyWhatsAppButton phone={row.phone} message={row.whatsappMessage} />
        </div>
      ),
    },
  ];
}

export function getExtractionColumns(
  onReview: (row: ExtractionRow) => void
): DataTableColumn<ExtractionRow>[] {
  return [
    {
      key: "driver",
      header: "Driver",
      cell: (row) => row.driverName || "Driver",
    },
    {
      key: "document",
      header: "Document",
      cell: (row) => TYPE_LABELS[row.documentType] || row.documentType,
    },
    {
      key: "number",
      header: "Number",
      cell: (row) => primaryNumber(row),
    },
    {
      key: "expiry",
      header: "Expiry",
      cell: (row) => primaryExpiry(row),
    },
    {
      key: "motDates",
      header: "MOT dates",
      cell: (row) =>
        row.documentType === "mot_certificate"
          ? `Test ${formatUkDate(row.motTestDate)} · Cert ${formatUkDate(row.motCertificateExpiry)} · Op ${row.motOperatorDue ? formatUkDate(row.motOperatorDue) : "Pending verification"}`
          : "—",
    },
    {
      key: "ocr",
      header: "OCR",
      cell: (row) => (row.confidence == null ? "—" : `${Math.round(row.confidence * 100)}%`),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <Badge
          variant={
            row.expiryState === "expired" || row.mismatchCount
              ? "warning"
              : row.adminConfirmed
                ? "success"
                : "outline"
          }
          className="px-2 py-1 text-[10px]"
        >
          {rowStatus(row)}
        </Badge>
      ),
    },
    {
      key: "action",
      header: "Action",
      cell: (row) => (
        <Button type="button" variant="outline" onClick={() => onReview(row)}>
          Review
        </Button>
      ),
    },
  ];
}

export function getExpiryColumns(
  onReview: (item: ExpiryItem) => void
): DataTableColumn<ExpiryItem>[] {
  return [
    {
      key: "driver",
      header: "Driver",
      cell: (row) => row.driverName,
    },
    {
      key: "document",
      header: "Document",
      cell: (row) => TYPE_LABELS[row.documentType] || row.documentType,
    },
    {
      key: "expiry",
      header: "Expiry",
      cell: (row) => formatUkDate(row.expiryDate),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => (
        <Badge
          variant={row.expiryState === "expired" ? "destructive" : "warning"}
          className="px-2 py-1 text-[10px]"
        >
          {row.expiryState === "expired" ? "Expired" : "Expiring soon"}
        </Badge>
      ),
    },
    {
      key: "action",
      header: "Action",
      cell: (row) => (
        <Button type="button" variant="outline" onClick={() => onReview(row)}>
          {row.documentId ? "Review" : "Open driver"}
        </Button>
      ),
    },
  ];
}
