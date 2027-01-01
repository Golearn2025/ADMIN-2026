"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/table/data-table";
import { DocumentThumbPreview } from "@/components/document-intelligence/DocumentThumbPreview";
import { DocumentStatusBadge } from "@/components/documents/DocumentStatusBadge";
import {
  documentLabel,
  expiryDisplay,
  keyInformation,
  statusDimensionsFromRow,
} from "@/lib/features/documents/document-display";
import { photoStatus } from "@/lib/compliance/dossier";
import { isPhotographStandardType } from "@/lib/document-intelligence/document-standards";
import type { DocumentComplianceRecord, DriverCompliancePayload } from "@/lib/document-intelligence/types";
import type { DocumentEntityType, FieldComparison, StructuredFields } from "@/lib/document-intelligence/types";

export type SharedDocumentRow = {
  id: string;
  documentType: string;
  status: string | null;
  expiryDate?: string | null;
  fileUrl?: string | null;
  mimeType?: string | null;
  entityType?: DocumentEntityType | "profile_photo";
  licenceNumber?: string | null;
  issuingAuthority?: string | null;
  vehiclePlate?: string | null;
  identityFields?: StructuredFields | FieldComparison[] | null;
  motTestDate?: string | null;
  motCertificateExpiry?: string | null;
  motOperatorDue?: string | null;
  fields?: FieldComparison[] | null;
  driverName?: string | null;
  driverCode?: string | null;
  extractedAt?: string | null;
  classificationMismatch?: boolean;
  classifiedAs?: string | null;
  adminConfirmed?: boolean;
  officialStatus?: string | null;
  vehicleId?: string | null;
  statusLabel?: string | null;
  note?: string | null;
  dataCheck?: string | null;
  blocksJobs?: boolean;
};

function rowStatus(row: SharedDocumentRow) {
  return row.statusLabel || (isPhotographStandardType(row.documentType) ? photoStatus(row.status, row.fileUrl) : null);
}

/** Overlay the shared dossier status and review result on a table row. */
export function withReview(row: SharedDocumentRow, record: DocumentComplianceRecord | undefined, payload: DriverCompliancePayload | null | undefined): SharedDocumentRow {
  const vehicleId = row.vehicleId ?? record?.vehicleId ?? null;
  const slot = payload?.dossier?.slots.find((item) => item.documentType === row.documentType && (item.vehicleId || null) === (vehicleId || null));
  if (!slot) return row;
  const authority = record?.fields.find((field) => field.key === "issuing_authority")?.reconciliation;
  return {
    ...row,
    vehicleId,
    statusLabel: slot.statusLabel,
    note: slot.note,
    expiryDate: slot.expiry || row.expiryDate,
    issuingAuthority: authority ? authority.authoritative : row.issuingAuthority,
    dataCheck: record?.review ? (record.review.exempt ? "—" : record.review.dataQuality) : "—",
    blocksJobs: Boolean(record?.review?.blockers.length),
  };
}

export function rowFromRecord(record: DocumentComplianceRecord, payload: DriverCompliancePayload): SharedDocumentRow {
  return withReview({
    id: record.documentId || `missing-${record.vehicleId || "driver"}-${record.documentType}`,
    documentType: record.documentType,
    vehicleId: record.vehicleId,
    status: record.status,
    expiryDate: record.declaredExpiry,
    fileUrl: record.fileUrl,
    mimeType: record.mimeType,
    entityType: record.documentType === "profile_photo" ? "profile_photo" : record.entityType,
    vehiclePlate: record.vehicleContext?.plate,
    fields: record.fields,
    motTestDate: record.motDue?.testDate,
    motCertificateExpiry: record.motDue?.certificateExpiry,
    motOperatorDue: record.motDue?.operatorDue ?? null,
  }, record, payload);
}

function fieldsFromRow(row: SharedDocumentRow): FieldComparison[] | null {
  if (row.fields?.length) return row.fields;
  if (Array.isArray(row.identityFields)) return row.identityFields;
  return null;
}

function dataCheckFromRow(row: SharedDocumentRow) {
  const fields = fieldsFromRow(row);
  const dimensions = statusDimensionsFromRow({
    documentType: row.documentType,
    status: row.status,
    fileUrl: row.fileUrl,
    expiryDate: row.expiryDate,
    fields,
    extractedAt: row.extractedAt,
    classificationMismatch: row.classificationMismatch,
    classifiedAs: row.classifiedAs,
    adminConfirmed: row.adminConfirmed,
    officialStatus: row.officialStatus,
  });
  return dimensions;
}

function DataCheckCell({ row }: { row: SharedDocumentRow }) {
  const label = isPhotographStandardType(row.documentType) ? "Visual check only" : row.dataCheck || (row.fileUrl ? dataCheckFromRow(row).listDataCheck : "—");
  return (
    <div className="space-y-0.5 text-xs">
      {row.blocksJobs ? <DocumentStatusBadge label="Blocks jobs" /> : null}
      <div className="text-muted-foreground">{label}</div>
    </div>
  );
}

export function documentRowNumber(page: number, pageSize: number, index: number) {
  return (page - 1) * pageSize + index + 1;
}

export function documentTableColumns(opts: {
  showDriver?: boolean;
  page?: number;
  pageSize?: number;
  onReview: (row: SharedDocumentRow) => void;
  onDownload?: (row: SharedDocumentRow) => void;
  onReplace?: (row: SharedDocumentRow) => void;
  onHistory?: (row: SharedDocumentRow) => void;
}): DataTableColumn<SharedDocumentRow>[] {
  const page = opts.page ?? 1;
  const pageSize = opts.pageSize ?? 20;
  const columns: DataTableColumn<SharedDocumentRow>[] = [
    {
      key: "row",
      header: "#",
      width: "48px",
      cell: (_row, index) => (
        <span className="text-[13px] tabular-nums text-muted-foreground">
          {documentRowNumber(page, pageSize, index)}
        </span>
      ),
    },
    {
      key: "preview",
      header: "Preview",
      width: "72px",
      className: "hidden sm:table-cell",
      cell: (row) => <DocumentPreviewCell row={row} onReview={opts.onReview} />,
    },
  ];

  if (opts.showDriver) {
    columns.push({
      key: "driver",
      header: "Driver",
      cell: (row) => (
        <div>
          <div className="font-medium break-words">{row.driverName || "—"}</div>
          {row.driverCode ? <div className="text-xs text-[#D6B25E]">{row.driverCode}</div> : null}
        </div>
      ),
    });
  }

  columns.push(
    {
      key: "type",
      header: "Document Type",
      cell: (row) => (
        <div className="min-w-0">
          <div className="font-medium">{documentLabel(row.documentType)}</div>
          <div className="mt-0.5 text-xs text-muted-foreground md:hidden">
            {row.note || keyInformation({
              documentType: row.documentType,
              licenceNumber: row.licenceNumber,
              issuingAuthority: row.issuingAuthority,
              vehiclePlate: row.vehiclePlate,
              fields: row.identityFields || row.fields,
              motTestDate: row.motTestDate,
              motCertificateExpiry: row.motCertificateExpiry,
              motOperatorDue: row.motOperatorDue,
              uploaded: Boolean(row.fileUrl),
            })}
          </div>
          <div className="mt-1 space-y-0.5 md:hidden">
            <DocumentStatusBadge status={row.status} expiryDate={row.expiryDate} label={rowStatus(row)} />
            <div className="text-xs text-muted-foreground">
              {row.statusLabel === "Exempt" ? "—" : expiryDisplay({
                documentType: row.documentType,
                expiryDate: row.expiryDate,
                motOperatorDue: row.motOperatorDue,
                motCertificateExpiry: row.motCertificateExpiry,
              })}
            </div>
            <DataCheckCell row={row} />
          </div>
        </div>
      ),
    },
    {
      key: "info",
      header: "Key Information",
      className: "hidden md:table-cell",
      cell: (row) => (
        <span className="text-muted-foreground">
          {row.note || keyInformation({
            documentType: row.documentType,
            licenceNumber: row.licenceNumber,
            issuingAuthority: row.issuingAuthority,
            vehiclePlate: row.vehiclePlate,
            fields: row.identityFields || row.fields,
            motTestDate: row.motTestDate,
            motCertificateExpiry: row.motCertificateExpiry,
            motOperatorDue: row.motOperatorDue,
            uploaded: Boolean(row.fileUrl),
          })}
        </span>
      ),
    },
    {
      key: "expiry",
      header: "Expiry / Compliance Due",
      className: "hidden lg:table-cell",
      cell: (row) => (
        <span className="whitespace-nowrap">
          {row.statusLabel === "Exempt" ? "—" : expiryDisplay({
            documentType: row.documentType,
            expiryDate: row.expiryDate,
            motOperatorDue: row.motOperatorDue,
            motCertificateExpiry: row.motCertificateExpiry,
          })}
        </span>
      ),
    },
    {
      key: "status",
      header: "Document Status",
      className: "hidden md:table-cell",
      cell: (row) => (
        <div className="space-y-1">
          <DocumentStatusBadge status={row.status} expiryDate={row.expiryDate} label={rowStatus(row)} />
          <div className="text-xs text-muted-foreground lg:hidden">
            {row.statusLabel === "Exempt" ? "—" : expiryDisplay({
              documentType: row.documentType,
              expiryDate: row.expiryDate,
              motOperatorDue: row.motOperatorDue,
              motCertificateExpiry: row.motCertificateExpiry,
            })}
          </div>
        </div>
      ),
    },
    {
      key: "check",
      header: "Data Check",
      className: "hidden lg:table-cell",
      cell: (row) => <DataCheckCell row={row} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "sticky right-0 z-[2] w-[88px] bg-card text-right sm:w-auto",
      cell: (row) => (
        <DocumentActionsCell
          row={row}
          onReview={opts.onReview}
          onDownload={opts.onDownload}
          onReplace={opts.onReplace}
          onHistory={opts.onHistory}
        />
      ),
    }
  );

  return columns;
}

export function SharedDocumentTable({
  rows,
  onReview,
  onDownload,
  onReplace,
  onHistory,
  showDriver = false,
  page = 1,
  pageSize = 20,
}: {
  rows: SharedDocumentRow[];
  onReview: (row: SharedDocumentRow) => void;
  onDownload?: (row: SharedDocumentRow) => void;
  onReplace?: (row: SharedDocumentRow) => void;
  onHistory?: (row: SharedDocumentRow) => void;
  showDriver?: boolean;
  page?: number;
  pageSize?: number;
}) {
  return (
    <DataTable
      columns={documentTableColumns({
        showDriver,
        page,
        pageSize,
        onReview,
        onDownload,
        onReplace,
        onHistory,
      })}
      rows={rows}
      compact
      emptyTitle="No documents in this list."
      emptyDescription="No documents match the current view."
      getRowKey={(row) => row.id}
    />
  );
}

function DocumentPreviewCell({
  row,
  onReview,
}: {
  row: SharedDocumentRow;
  onReview: (row: SharedDocumentRow) => void;
}) {
  const entityType = row.entityType === "vehicle_document" ? "vehicle_document" : "driver_document";
  if (row.fileUrl && row.id && !row.id.startsWith("missing-") && row.entityType !== "profile_photo") {
    return (
      <button type="button" onClick={() => onReview(row)} className="block">
        <DocumentThumbPreview
          documentId={row.id}
          entityType={entityType}
          fileUrl={row.fileUrl}
          mimeType={row.mimeType}
          label={documentLabel(row.documentType)}
        />
      </button>
    );
  }
  if (row.fileUrl) {
    return (
      <button type="button" onClick={() => onReview(row)} className="block h-12 w-12 overflow-hidden rounded-lg border border-border">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={row.fileUrl} alt={documentLabel(row.documentType)} className="h-full w-full object-cover" />
      </button>
    );
  }
  return <span className="text-xs text-muted-foreground">—</span>;
}

function DocumentActionsCell({
  row,
  onReview,
  onDownload,
  onReplace,
  onHistory,
}: {
  row: SharedDocumentRow;
  onReview: (row: SharedDocumentRow) => void;
  onDownload?: (row: SharedDocumentRow) => void;
  onReplace?: (row: SharedDocumentRow) => void;
  onHistory?: (row: SharedDocumentRow) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="flex items-center justify-end gap-1">
      <Button type="button" size="sm" onClick={() => onReview(row)}>
        Review
      </Button>
      {onDownload || onReplace || onHistory ? <div className="relative hidden sm:block">
        <Button type="button" size="sm" variant="outline" onClick={() => setMenuOpen((value) => !value)}>
          More
        </Button>
        {menuOpen ? (
          <div className="absolute right-0 z-20 mt-1 w-40 rounded-md border border-border bg-card p-1 text-sm shadow">
            {onDownload && row.fileUrl ? (
              <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onDownload(row); }}>
                Download
              </button>
            ) : null}
            {onReplace ? (
              <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onReplace(row); }}>
                {row.fileUrl ? "Replace" : "Upload"}
              </button>
            ) : null}
            {onHistory && !row.id.startsWith("missing-") ? (
              <button type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-muted" onClick={() => { setMenuOpen(false); onHistory(row); }}>
                History
              </button>
            ) : null}
          </div>
        ) : null}
      </div> : null}
    </div>
  );
}
