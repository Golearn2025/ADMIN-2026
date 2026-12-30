"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";

type FleetStatus = {
  accountApproved: boolean;
  documentsApproved: boolean;
  mandatoryPresent: boolean;
  currentlyCompliant: boolean;
  identityReviewed: boolean;
  officiallyVerified: boolean;
  activationReady: boolean;
  liveCanReceiveJobs: boolean;
  canReceiveJobsIfEnforced: boolean;
  photosOnly: boolean;
  photosApproved?: boolean;
  needsPhotoUpload: boolean;
  needsOfficialVerification: boolean;
  needsAdminIntervention: boolean;
  needsDriverUpload: boolean;
  nextAction: string;
  restrictionReasons: string[];
  liveRestrictionReasons: string[];
  accountStatus?: string;
  complianceStatus?: string;
  jobEligibility?: string;
  assessmentAccepted?: boolean;
};

function StatusChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  );
}

function Flag({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <Badge variant={value ? "success" : "secondary"}>{value ? "Yes" : "No"}</Badge>
    </div>
  );
}

export function DriverFleetStatusPanel({ driverId }: { driverId: string }) {
  const [status, setStatus] = useState<FleetStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch(`/api/admin/drivers/${driverId}/fleet-status`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Fleet status could not be loaded");
        const payload = await response.json();
        setStatus(payload.status);
        setError(null);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Fleet status could not be loaded");
      });
  }, [driverId]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!status) return <p className="text-sm text-muted-foreground">Loading compliance status…</p>;

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4 md:p-6">
      <div>
        <h3 className="text-lg font-semibold">Compliance decision</h3>
        <p className="text-sm text-muted-foreground">
          One calculated decision for Admin. Enforcement is off. Live can receive jobs still follows the current production rules.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <StatusChip label="Account Status" value={status.accountStatus || (status.accountApproved ? "Approved / Active" : "Incomplete")} />
        <StatusChip label="Compliance Status" value={status.complianceStatus || (status.currentlyCompliant ? "Compliant" : "Non-Compliant")} />
        <StatusChip label="Job Eligibility" value={status.jobEligibility || "Not Eligible"} />
        <Flag label="Currently compliant documents" value={status.currentlyCompliant} />
        <Flag label="Documents approved" value={status.documentsApproved} />
        <Flag label="Mandatory photographs approved" value={status.photosApproved === true} />
        <Flag label="Identity reviewed" value={status.identityReviewed} />
        <Flag label="Assessment accepted" value={status.assessmentAccepted === true} />
        <Flag label="Officially verified" value={status.officiallyVerified} />
        <Flag label="Activation ready" value={status.activationReady} />
        <Flag label="Live can receive jobs" value={status.liveCanReceiveJobs} />
      </div>
      <p className="text-sm">
        Next action: <span className="font-medium">{status.nextAction}</span>
      </p>
      <p className="text-sm text-muted-foreground">
        After enforcement, jobs would be {status.jobEligibility === "Ready" ? "allowed" : "blocked"} for this driver.
      </p>
      {status.restrictionReasons.length ? (
        <div>
          <p className="text-sm font-medium">Restriction reasons</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
            {status.restrictionReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {status.liveRestrictionReasons.length ? (
        <div>
          <p className="text-sm font-medium">Live restriction reasons</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
            {status.liveRestrictionReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
