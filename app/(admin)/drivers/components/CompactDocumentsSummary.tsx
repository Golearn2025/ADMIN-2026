"use client";

import { FileText } from "lucide-react";
import type { DossierCounts, DossierGroup } from "@/lib/compliance/dossier";
import { useDocumentCompliance } from "@/lib/document-intelligence/hooks/useDocumentCompliance";

const COUNTERS: Array<[keyof DossierCounts, string, string]> = [
  ["total", "Total slots", ""],
  ["uploaded", "Uploaded", ""],
  ["approved", "Approved", "text-green-500"],
  ["pending", "Pending Review", "text-amber-500"],
  ["missing", "Missing Required", "text-red-500"],
  ["expired", "Expired", "text-red-500"],
  ["rejected", "Rejected", "text-red-500"],
  ["exempt", "Exempt", "text-blue-500"],
  ["optionalMissing", "Optional Missing", "text-muted-foreground"],
];

export function dossierProgress(counts: DossierCounts) {
  if (!counts.applicable) return { text: `${counts.uploaded} of ${counts.total} uploaded`, percent: counts.total ? (counts.uploaded / counts.total) * 100 : 0 };
  const exempt = counts.exempt ? ` · ${counts.exempt} exempt` : "";
  return { text: `${counts.complete} of ${counts.applicable} approved${exempt}`, percent: (counts.complete / counts.applicable) * 100 };
}

function Progress({ group }: { group: DossierGroup }) {
  const { text, percent } = dossierProgress(group.counts);
  return (
    <div className="min-w-0">
      <div className="mb-1 flex flex-wrap justify-between gap-x-2 text-xs">
        <span className="font-medium">{group.label}</span>
        <span className="text-muted-foreground">{text}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={group.label} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function CompactDocumentsSummary({ driverId }: { driverId: string }) {
  const { data, error } = useDocumentCompliance(driverId);
  const dossier = data?.driverId === driverId ? data.dossier : null;

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-lg md:p-5">
      <div className="mb-3 flex items-center gap-2">
        <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
        <h3 className="text-sm font-semibold">Documents Overview</h3>
      </div>
      {!dossier ? (
        <p className="text-sm text-muted-foreground">{error ? "Documents overview could not be loaded." : "Loading documents…"}</p>
      ) : (
        <div className="space-y-4">
          <dl className="grid grid-cols-3 gap-2 lg:grid-cols-9">
            {COUNTERS.map(([key, label, tone]) => (
              <div key={key} className="flex min-w-0 flex-col-reverse rounded-lg border border-border bg-muted/40 p-2 text-center">
                <dt className="text-[11px] leading-tight text-muted-foreground">{label}</dt>
                <dd className={`text-lg font-bold leading-tight ${dossier.totals[key] ? tone : "text-muted-foreground"}`}>{dossier.totals[key]}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {dossier.categories.map((group) => <Progress key={group.id} group={group} />)}
          </div>
          {dossier.vehicles.length > 1 ? (
            <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-4">
              {dossier.vehicles.map((group) => <Progress key={group.id} group={{ ...group, label: `Vehicle ${group.label}` }} />)}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
