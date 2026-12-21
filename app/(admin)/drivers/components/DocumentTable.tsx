"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Check, X, FileText, User } from "lucide-react";
import { DocumentActions } from "./actions/DocumentActions";
import type { DriverDocument, VehicleDocument } from "@/lib/features/drivers/drivers.types";
import {
  DRIVER_DOC_LABELS,
  VEHICLE_DOC_LABELS,
} from "@/lib/features/drivers/compliance.utils";
import { formatLicenceLine } from "@/lib/features/drivers/licence-authorities";

const DOCUMENT_LABELS: Record<string, string> = {
  profile_photo: "Profile Photo",
  ...DRIVER_DOC_LABELS,
  ...VEHICLE_DOC_LABELS,
};

interface DocumentTableProps {
  documents: (DriverDocument | VehicleDocument)[];
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onDocumentAction: (action: string, id: string) => void;
  isProcessing: boolean;
  isDownloading?: string | null;
}

export function DocumentTable({
  documents,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onApprove,
  onReject,
  onDocumentAction,
  isProcessing,
  isDownloading,
}: DocumentTableProps) {
  if (documents.length === 0) {
    return <p className="p-6 text-sm text-muted-foreground">No documents found</p>;
  }

  const selectableDocs = documents.filter((d) => !d.id.startsWith("missing-"));
  const allSelected =
    selectableDocs.length > 0 &&
    selectableDocs.every((d) => selectedIds.includes(d.id));

  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed">
        <colgroup>
          <col className="w-[5%]" />
          <col className="w-[8%]" />
          <col className="w-[20%]" />
          <col className="w-[11%]" />
          <col className="w-[11%]" />
          <col className="w-[11%]" />
          <col className="w-[13%]" />
          <col className="w-[21%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-border bg-muted/50">
            <th className="p-4 text-center">
              <Checkbox
                checked={allSelected}
                onCheckedChange={onToggleSelectAll}
                disabled={selectableDocs.length === 0}
              />
            </th>
            <th className="p-4 text-center text-sm font-semibold">Preview</th>
            <th className="p-4 text-left text-sm font-semibold">Document Type</th>
            <th className="p-4 text-center text-sm font-semibold">Status</th>
            <th className="p-4 text-center text-sm font-semibold">Expiry Date</th>
            <th className="p-4 text-center text-sm font-semibold">Uploaded</th>
            <th className="p-4 text-center text-sm font-semibold">Verified By</th>
            <th className="p-4 text-right text-sm font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody>
          {documents.map((doc) => (
            <DocumentRow
              key={doc.id}
              document={doc}
              isSelected={selectedIds.includes(doc.id)}
              onToggleSelect={() => onToggleSelect(doc.id)}
              onApprove={() => onApprove(doc.id)}
              onReject={() => onReject(doc.id)}
              onDocumentAction={onDocumentAction}
              isProcessing={isProcessing}
              isDownloading={isDownloading}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DocumentRow({
  document,
  isSelected,
  onToggleSelect,
  onApprove,
  onReject,
  onDocumentAction,
  isProcessing,
  isDownloading,
}: {
  document: DriverDocument | VehicleDocument;
  isSelected: boolean;
  onToggleSelect: () => void;
  onApprove: () => void;
  onReject: () => void;
  onDocumentAction: (action: string, docId: string) => void;
  isProcessing: boolean;
  isDownloading?: string | null;
}) {
  const isExpired = (expiryDate: string | null): boolean => {
    if (!expiryDate) return false;
    return new Date(expiryDate) < new Date();
  };

  const isMissing = document.status === "missing" || document.id.startsWith("missing-");

  const getStatusBadgeVariant = (status: string, expiryDate: string | null) => {
    if (isMissing) return "destructive";
    if (isExpired(expiryDate)) return "destructive";
    
    switch (status) {
      case "approved":
        return "default"; // green
      case "pending":
        return "outline"; // yellow
      case "rejected":
        return "destructive"; // red
      case "missing":
        return "destructive";
      default:
        return "outline";
    }
  };

  const getStatusText = (status: string, expiryDate: string | null): string => {
    if (isMissing) return "missing";
    if (isExpired(expiryDate)) return "expired";
    return status;
  };

  return (
    <tr className="border-b border-border last:border-0 transition-colors hover:bg-muted/30">
      <td className="p-4 text-center">
        {isMissing ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : (
          <Checkbox checked={isSelected} onCheckedChange={onToggleSelect} />
        )}
      </td>
      <td className="p-4">
        <div className="flex items-center justify-center">
          {document.file_url ? (
            <div className="relative h-12 w-12 rounded-lg overflow-hidden border-2 border-border bg-muted">
              <img
                src={document.file_url}
                alt={document.document_type || "Document"}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted">
              {document.document_type === 'profile_photo' ? (
                <User className="h-6 w-6 text-muted-foreground" />
              ) : (
                <FileText className="h-6 w-6 text-muted-foreground" />
              )}
            </div>
          )}
        </div>
      </td>
      <td className="p-4">
        <div className="flex items-center gap-2">
          {document.document_type === 'profile_photo' ? (
            <User className="h-4 w-4 text-primary" />
          ) : (
            <FileText className="h-4 w-4 text-muted-foreground" />
          )}
          <div>
            <p className="font-medium">
              {document.document_type 
                ? DOCUMENT_LABELS[document.document_type] || document.document_type.replace(/_/g, " ")
                : "Unknown Document"}
            </p>
            {(document.document_type === "pco_licence" ||
              document.document_type === "phv_licence") && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {formatLicenceLine(document.issuing_authority, document.licence_number) ||
                  "Authority / number not set"}
              </p>
            )}
          </div>
        </div>
      </td>
      <td className="p-4 text-center">
        <div className="inline-flex flex-col items-center gap-1.5">
          <Badge variant={getStatusBadgeVariant(document.status, document.expiry_date)}>
            {getStatusText(document.status, document.expiry_date)}
          </Badge>
          {document.rejection_reason && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 border-destructive/30 text-destructive/80 bg-destructive/5">
              {document.rejection_reason}
            </Badge>
          )}
        </div>
      </td>
      <td className="p-4 text-center text-sm text-muted-foreground">
        {document.expiry_date
          ? new Date(document.expiry_date).toLocaleDateString()
          : "N/A"}
      </td>
      <td className="p-4 text-center text-sm text-muted-foreground">
        {document.created_at
          ? new Date(document.created_at).toLocaleDateString()
          : "-"}
      </td>
      <td className="p-4 text-center">
        {document.reviewed_by_name ? (
          <div className="flex flex-col items-center gap-1">
            <p className="text-sm font-medium text-foreground">{document.reviewed_by_name}</p>
            {document.reviewed_by_email && (
              <p className="text-xs text-muted-foreground">{document.reviewed_by_email}</p>
            )}
            {document.reviewed_by_role && (
              <Badge variant="outline" className="text-[10px] px-1.5 py-0.5">
                {document.reviewed_by_role}
              </Badge>
            )}
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">Pending review</span>
        )}
      </td>
      <td className="p-4">
        <div className="flex items-center justify-end gap-2">
          {isMissing ? (
            <Button
              size="sm"
              variant="outline"
              disabled={isDownloading === document.id}
              onClick={() => onDocumentAction("upload", document.id)}
            >
              Upload
            </Button>
          ) : (
            <DocumentActions
              documentId={document.id}
              documentStatus={document.status}
              onView={() => onDocumentAction('view', document.id)}
              onDownload={() => onDocumentAction('download', document.id)}
              onReplace={() => onDocumentAction('replace', document.id)}
              onViewHistory={() => onDocumentAction('history', document.id)}
              onEditExpiry={() => onDocumentAction('edit-expiry', document.id)}
              onEditLicence={
                document.document_type === "pco_licence" ||
                document.document_type === "phv_licence"
                  ? () => onDocumentAction("edit-licence", document.id)
                  : undefined
              }
              onApprove={onApprove}
              onReject={onReject}
              onDelete={() => onDocumentAction('delete', document.id)}
              disabled={isDownloading === document.id}
              showDelete={false}
            />
          )}
        </div>
      </td>
    </tr>
  );
}
