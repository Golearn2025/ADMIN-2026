"use client";

import { Badge } from "@/components/ui/badge";
import type { ComplianceSummary as ComplianceSummaryData } from "@/lib/document-intelligence/types";
import { pcoDisplayName } from "@/lib/document-intelligence/pco-name-fields";
import { formatUkDate } from "@/lib/utils/uk-date";

function SummaryItem({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-medium">{value || "Not recorded"}</p>
    </div>
  );
}

export function ComplianceSummary({
  summary,
  missingErrors,
}: {
  summary: ComplianceSummaryData;
  missingErrors: string[];
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold">Compliance summary</h2>
          <p className="text-sm text-muted-foreground">
            Driver, vehicle and optional operator licence data from the same structured records.
          </p>
        </div>
        <Badge variant={missingErrors.length ? "warning" : "success"} className="w-fit px-2 py-1 text-[10px]">
          {missingErrors.length ? `${missingErrors.length} reporting gaps` : "Reporting fields ready"}
        </Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-2 rounded-md border border-border/70 p-3">
          <p className="text-sm font-semibold">Driver PHV licence</p>
          <SummaryItem label="Number" value={summary.driverLicence.number} />
          <SummaryItem label="Authority" value={summary.driverLicence.authority} />
          <SummaryItem
            label="Name"
            value={pcoDisplayName({
              fullName: summary.driverLicence.fullName,
              forenames: summary.driverLicence.forenames,
              surname: summary.driverLicence.surname,
            })}
          />
          <SummaryItem
            label="Expiry"
            value={summary.driverLicence.expiry ? formatUkDate(summary.driverLicence.expiry) : null}
          />
        </div>
        <div className="space-y-2 rounded-md border border-border/70 p-3">
          <p className="text-sm font-semibold">Vehicle PHV licence</p>
          <SummaryItem label="Number" value={summary.vehicleLicence.number} />
          <SummaryItem label="Authority" value={summary.vehicleLicence.authority} />
          <SummaryItem label="Registration" value={summary.vehicleLicence.registration} />
          <SummaryItem label="Make" value={summary.vehicleLicence.make} />
          <SummaryItem
            label="Expiry"
            value={summary.vehicleLicence.expiry ? formatUkDate(summary.vehicleLicence.expiry) : null}
          />
        </div>
        <div className="space-y-2 rounded-md border border-border/70 p-3">
          <p className="text-sm font-semibold">Operator licence</p>
          <p className="text-xs text-muted-foreground">
            Optional. Not required when the driver works directly with valid TfL driver and vehicle licences.
          </p>
          <SummaryItem label="Number" value={summary.operatorLicence.number} />
          <SummaryItem label="Authority" value={summary.operatorLicence.authority} />
          <SummaryItem label="Holder" value={summary.operatorLicence.holderName} />
          <SummaryItem
            label="Expiry"
            value={summary.operatorLicence.expiry ? formatUkDate(summary.operatorLicence.expiry) : null}
          />
        </div>
      </div>

      {missingErrors.length > 0 && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          {missingErrors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      )}
    </div>
  );
}
