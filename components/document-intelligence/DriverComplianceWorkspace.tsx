"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ComplianceSummary } from "./ComplianceSummary";
import { SharedDocumentTable, rowFromRecord } from "@/components/documents/SharedDocumentTable";
import { useReviewLauncher, type OpenTab } from "@/components/drivers/DriverFleetStatusPanel";
import { recordForDocument } from "@/lib/features/documents/review-queue";
import { DvlaCheckPanel } from "./DvlaCheckPanel";
import { useDocumentCompliance } from "@/lib/document-intelligence/hooks/useDocumentCompliance";

export function DriverComplianceWorkspace({
  driverId,
  vehicleId,
  driverCode,
  onOpenTab,
}: {
  driverId: string;
  vehicleId?: string | null;
  driverCode?: string | null;
  onOpenTab?: OpenTab;
}) {
  const compliance = useDocumentCompliance(driverId);
  const { openDocument, launcher } = useReviewLauncher(compliance.data, onOpenTab, driverCode);

  if (compliance.isLoading && !compliance.data) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
        Loading structured compliance data...
      </div>
    );
  }

  if (compliance.error && !compliance.data) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">
        <AlertCircle className="h-4 w-4" />
        {compliance.error}
      </div>
    );
  }

  if (!compliance.data) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
        No structured compliance data is available yet.
      </div>
    );
  }

  const payload = compliance.data;
  const groups = (payload.dossier?.categories || []).map((group) => ({
    ...group,
    rows: group.slots
      .filter((slot) => !vehicleId || !slot.vehicleId || slot.vehicleId === vehicleId)
      .map((slot) => ({
        ...rowFromRecord(recordForDocument({ driverId, compliance: payload.documents, documentType: slot.documentType, entityType: slot.vehicleId ? "vehicle_document" : "driver_document", vehicleId: slot.vehicleId, status: slot.uploaded ? "pending" : "missing" }), payload),
        statusLabel: slot.statusLabel,
        note: slot.note,
      })),
  }));

  const drivingLicence = compliance.data.documents.find(
    (record) => record.documentType === "driving_licence"
  );

  const missingErrors = [
    ...compliance.data.tflWeeklyDrivers.errors,
    ...compliance.data.tflWeeklyVehicles.flatMap((vehicle) => vehicle.errors),
  ];

  return (
    <div className="space-y-4">
      <ComplianceSummary summary={compliance.data.summary} missingErrors={missingErrors} />

      {compliance.data.ocrEnabled && (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Rescan uploaded documents with OCR.
          </p>
          <Button
            type="button"
            onClick={() => void compliance.scanDocuments()}
            disabled={compliance.isSaving}
          >
            {compliance.isSaving ? "Scanning..." : "Scan existing documents"}
          </Button>
        </div>
      )}

      {compliance.error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" />
          {compliance.error}
        </div>
      )}

      {groups.map((group) => (
        <section key={group.id} className="overflow-x-auto rounded-lg border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
            <h3 className="text-sm font-semibold">{group.label}</h3>
            <span className="text-xs text-muted-foreground">
              {group.counts.applicable ? `${group.counts.complete} of ${group.counts.applicable} approved` : `${group.counts.uploaded} of ${group.counts.total} uploaded`}
              {group.counts.exempt ? ` · ${group.counts.exempt} exempt` : ""}
            </span>
          </div>
          <SharedDocumentTable rows={group.rows} onReview={(row) => openDocument(row)} />
        </section>
      ))}
      <DvlaCheckPanel
        checks={compliance.data.dvlaChecks}
        documentId={drivingLicence?.documentId ?? null}
        isSaving={compliance.isSaving}
        onStore={compliance.storeDvlaCode}
        onRecord={compliance.recordDvlaResult}
      />

      {launcher}
    </div>
  );
}
