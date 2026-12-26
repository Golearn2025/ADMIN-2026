"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ComplianceSummary } from "./ComplianceSummary";
import { DocumentDetailsPanel } from "./DocumentDetailsPanel";
import { DvlaCheckPanel } from "./DvlaCheckPanel";
import { useDocumentCompliance } from "@/lib/document-intelligence/hooks/useDocumentCompliance";

export function DriverComplianceWorkspace({
  driverId,
  vehicleId,
}: {
  driverId: string;
  vehicleId?: string | null;
}) {
  const compliance = useDocumentCompliance(driverId);

  if (compliance.isLoading) {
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

  const documents = compliance.data.documents.filter((record) => {
    if (record.documentType === "operator_licence") return true;
    if (record.entityType === "driver_document") return true;
    if (!vehicleId) return true;
    return record.vehicleId === vehicleId;
  });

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
            Scan existing uploaded documents with the local RapidOCR reader. Empty fields are filled from the scan. 98% reads confirm automatically; the rest wait for staff.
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

      <DvlaCheckPanel
        checks={compliance.data.dvlaChecks}
        documentId={drivingLicence?.documentId ?? null}
        isSaving={compliance.isSaving}
        onStore={compliance.storeDvlaCode}
        onRecord={compliance.recordDvlaResult}
      />

      {documents.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
          No structured documents are available for this driver yet.
        </div>
      ) : (
        documents.map((record) => (
          <DocumentDetailsPanel
            key={`${record.documentType}-${record.documentId || "operator"}`}
            record={record}
            isSaving={compliance.isSaving}
            onSave={(fields) =>
              compliance.saveFields({
                entityType: record.entityType,
                documentId: record.documentId,
                documentType: record.documentType,
                fields,
              })
            }
            onConfirm={() =>
              compliance.confirmFields({
                entityType: record.entityType,
                documentId: record.documentId,
                documentType: record.documentType,
              })
            }
            ocrEnabled={compliance.data?.ocrEnabled}
            onScan={() =>
              compliance.scanDocuments({
                entityType: record.entityType,
                documentId: record.documentId,
                documentType: record.documentType,
              })
            }
          />
        ))
      )}
    </div>
  );
}
