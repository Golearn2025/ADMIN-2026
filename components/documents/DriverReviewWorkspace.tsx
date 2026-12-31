"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DriverOpsIdentity } from "@/components/documents/DriverOpsIdentity";
import { UnifiedDocumentReview } from "@/components/document-review/UnifiedDocumentReview";
import { documentLabel } from "@/lib/features/documents/document-display";
import { DRIVER_DOCUMENT_ORDER, VEHICLE_DOCUMENT_ORDER, VEHICLE_PHOTO_ORDER } from "@/lib/features/documents/document-display";
import type { DocumentComplianceRecord, DriverCompliancePayload } from "@/lib/document-intelligence/types";
import type { DriverFleetStatus } from "@/lib/compliance/fleet-driver-status";

const QUEUE_STATE_KEY = "vl-driver-review-queue";

type QueueState = {
  bucket?: string;
  search?: string;
  page?: number;
  driverIds?: string[];
};

function statusLabel(record: DocumentComplianceRecord, fleet: DriverFleetStatus | null) {
  if (record.documentType === "mot_certificate" && record.motDue?.exempt) return "Exempt";
  if (!record.fileUrl && record.documentType !== "profile_photo") {
    if (record.documentType === "electronic_counterpart" || record.documentType === "hire_agreement") return "Optional";
    return "Missing";
  }
  if (record.classificationMismatch) return "Wrong Document";
  if (record.status === "expired") return "Expired";
  if (record.officialStatus && record.officialStatus !== "verified" && record.documentType === "driving_licence") {
    return "Official Verification Required";
  }
  if (record.adminConfirmed) return "Confirmed";
  if (record.status === "approved") return "Valid";
  if (record.status === "pending" || record.status === "needs_review") return "Needs Review";
  return record.status || "Needs Review";
}

function documentGroup(documentType: string): "mandatory" | "photos" | "optional" {
  if (documentType.includes("photo")) return "photos";
  if (
    documentType === "electronic_counterpart" ||
    documentType === "hire_agreement" ||
    documentType === "operator_licence"
  ) {
    return "optional";
  }
  if (
    !DRIVER_DOCUMENT_ORDER.includes(documentType as (typeof DRIVER_DOCUMENT_ORDER)[number]) &&
    !VEHICLE_DOCUMENT_ORDER.includes(documentType as (typeof VEHICLE_DOCUMENT_ORDER)[number])
  ) {
    return "optional";
  }
  return "mandatory";
}

export function DriverReviewWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const driverId = searchParams.get("driver") || "";
  const documentId = searchParams.get("document");
  const reason = searchParams.get("reason");
  const [fleet, setFleet] = useState<DriverFleetStatus | null>(null);
  const [payload, setPayload] = useState<DriverCompliancePayload | null>(null);
  const [selected, setSelected] = useState<DocumentComplianceRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [nextDriverId, setNextDriverId] = useState<string | null>(null);

  useEffect(() => {
    if (!driverId) {
      setError("A driver is required to open this review workspace.");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api/admin/drivers/${driverId}/document-compliance`, { cache: "no-store" }).then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "Document review could not be loaded");
        return body as DriverCompliancePayload;
      }),
      fetch(`/api/admin/drivers/fleet-status?driver=${encodeURIComponent(driverId)}`, { cache: "no-store" }).then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "Fleet status could not be loaded");
        return body as { driver?: DriverFleetStatus | null; nextDriverId?: string | null; queueDriverIds?: string[] };
      }),
    ])
      .then(([compliance, fleetPayload]) => {
        if (cancelled) return;
        const row = fleetPayload.driver || null;
        setFleet(row);
        setPayload(compliance);
        const documents = compliance.documents || [];
        const reasonText = String(reason || "").toLowerCase();
        const match =
          (documentId ? documents.find((item) => item.documentId === documentId) : null) ||
          documents.find((item) => {
            if (reasonText.includes("mot")) return item.documentType === "mot_certificate";
            if (reasonText.includes("cannot be calculated") || reasonText.includes("v5c")) return item.documentType === "v5c_logbook";
            if (reasonText.includes("insurance")) return item.documentType === "insurance_certificate";
            if (reasonText.includes("phv")) return item.documentType === "phv_licence";
            if (reasonText.includes("bank")) return item.documentType === "bank_statement";
            if (reasonText.includes("pco")) return item.documentType === "pco_licence";
            if (reasonText.includes("driving licence") || reasonText.includes("official driving")) return item.documentType === "driving_licence";
            return false;
          }) ||
          documents.find((item) => item.documentType === row?.primaryProblemDocumentType) ||
          documents.find((item) => item.status !== "approved" && documentGroup(item.documentType) === "mandatory") ||
          documents.find((item) => documentGroup(item.documentType) === "mandatory") ||
          null;
        setSelected(match);
        try {
          const stored = JSON.parse(sessionStorage.getItem(QUEUE_STATE_KEY) || "{}") as QueueState;
          const ids = stored.driverIds || fleetPayload.queueDriverIds || [];
          const index = ids.indexOf(driverId);
          setNextDriverId(index >= 0 ? ids[index + 1] || null : fleetPayload.nextDriverId || ids[0] || null);
        } catch {
          setNextDriverId(fleetPayload.nextDriverId || null);
        }
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Review could not be loaded");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [driverId, documentId, reason]);

  const grouped = useMemo(() => {
    const documents = payload?.documents || [];
    const byType = new Map(documents.map((item) => [item.documentType, item]));
    const ordered = [
      ...DRIVER_DOCUMENT_ORDER.map((type) => byType.get(type)).filter(Boolean),
      ...VEHICLE_DOCUMENT_ORDER.map((type) => byType.get(type)).filter(Boolean),
      ...VEHICLE_PHOTO_ORDER.map((type) => byType.get(type)).filter(Boolean),
    ] as DocumentComplianceRecord[];
    const extras = documents.filter((item) => !ordered.some((row) => row.documentType === item.documentType && row.documentId === item.documentId));
    return [...ordered, ...extras];
  }, [payload]);

  async function reload() {
    if (!driverId) return;
    const response = await fetch(`/api/admin/drivers/${driverId}/document-compliance`, { cache: "no-store" });
    const body = (await response.json()) as DriverCompliancePayload;
    setPayload(body);
    const current = body.documents.find((item) => item.documentId === selected?.documentId && item.documentType === selected?.documentType);
    setSelected(current || selected);
    const fleetResponse = await fetch(`/api/admin/drivers/fleet-status?driver=${encodeURIComponent(driverId)}`, { cache: "no-store" });
    const fleetBody = (await fleetResponse.json()) as { driver?: DriverFleetStatus | null };
    setFleet(fleetBody.driver || null);
  }

  function openDocument(record: DocumentComplianceRecord) {
    setSelected(record);
    const params = new URLSearchParams(searchParams.toString());
    if (record.documentId) params.set("document", record.documentId);
    router.replace(`/documents/review?${params.toString()}`);
  }

  function saveAndNextProblem() {
    const remaining = grouped.find(
      (item) =>
        item.documentType !== selected?.documentType &&
        statusLabel(item, fleet) !== "Valid" &&
        statusLabel(item, fleet) !== "Confirmed" &&
        statusLabel(item, fleet) !== "Exempt" &&
        statusLabel(item, fleet) !== "Optional"
    );
    if (remaining) openDocument(remaining);
  }

  if (!driverId) {
    return <p className="p-6 text-sm text-destructive">Open a problem from the work queue to review a driver.</p>;
  }

  return (
    <div className="min-w-0 space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link className="text-sm underline" href="/documents?filter=queues">
          Back to work queue
        </Link>
        {nextDriverId ? (
          <Button type="button" variant="outline" onClick={() => router.push(`/documents/review?driver=${nextDriverId}`)}>
            Next driver
          </Button>
        ) : null}
      </div>
      {loading ? (
        <div className="space-y-2 rounded-lg border border-border bg-card p-4">
          <div className="h-11 w-48 animate-pulse rounded bg-muted" />
          <div className="h-4 w-72 animate-pulse rounded bg-muted" />
          <p className="text-sm text-muted-foreground">Loading driver review…</p>
        </div>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {fleet ? (
        <div className="rounded-lg border border-border bg-card p-4">
          <DriverOpsIdentity
            driverId={fleet.driverId}
            fullName={fleet.fullName}
            driverCode={fleet.driverCode}
            profilePhotoUrl={fleet.profilePhotoUrl}
            vehicleMakeModel={fleet.vehicleMakeModel}
            vehicleYear={fleet.vehicleYear}
            vehicleRegistration={fleet.vehicleRegistration}
            driverAuthority={fleet.driverAuthority}
            vehicleAuthority={fleet.vehicleAuthority}
            phone={fleet.phone}
            email={fleet.email}
            showContact
          />
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            <p>Account status: {fleet.accountStatus}</p>
            <p>Compliance status: {fleet.complianceStatus}</p>
            <p>Job eligibility: {fleet.jobEligibility}</p>
          </div>
          <p className="mt-2 text-sm">Blocking reasons: {fleet.restrictionReasons.join(" · ") || "None"}</p>
          <p className="text-sm text-muted-foreground">Remaining actions: {fleet.remainingActions}</p>
          {reason ? <p className="mt-1 text-sm">Opened problem: {reason}</p> : null}
        </div>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
        <div className="space-y-3 rounded-lg border border-border bg-card p-3">
          {(["mandatory", "photos", "optional"] as const).map((group) => (
            <div key={group}>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group}</p>
              <div className="space-y-1">
                {grouped
                  .filter((item) => documentGroup(item.documentType) === group)
                  .map((item) => (
                    <button
                      key={`${item.documentType}-${item.documentId || "missing"}`}
                      type="button"
                      className={`block w-full rounded px-2 py-1 text-left text-sm ${
                        selected?.documentType === item.documentType ? "bg-muted" : "hover:bg-muted/60"
                      }`}
                      onClick={() => openDocument(item)}
                    >
                      <span className="block">{documentLabel(item.documentType)}</span>
                      <span className="text-xs text-muted-foreground">{statusLabel(item, fleet)}</span>
                    </button>
                  ))}
              </div>
            </div>
          ))}
          {selected && (selected.documentType === "driving_licence" || selected.documentType === "pco_licence") ? (
            <div className="rounded border border-border p-2 text-xs">
              <p className="font-medium">Visual photo check</p>
              <p className="text-muted-foreground">Compare the profile photo with the licence photograph. No automatic biometric matching is used.</p>
              {fleet?.profilePhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fleet.profilePhotoUrl} alt="" loading="lazy" className="mt-2 h-20 w-20 rounded object-cover" />
              ) : (
                <p className="mt-2 text-muted-foreground">Profile photo is not available.</p>
              )}
            </div>
          ) : null}
        </div>
        <div className="min-w-0">
          {selected && payload ? (
            <UnifiedDocumentReview
              driverId={driverId}
              driverName={payload.driverName || fleet?.fullName || null}
              driverCode={fleet?.driverCode}
              vehicleRegistration={fleet?.vehicleRegistration}
              phone={fleet?.phone}
              record={selected}
              queue={grouped}
              onClose={() => router.push("/documents?filter=queues")}
              onNavigate={(next) => openDocument(next)}
              onSaved={() => void reload()}
              onApprovedNext={(next) => {
                void reload();
                if (next) openDocument(next);
                else saveAndNextProblem();
              }}
            />
          ) : (
            !loading && <p className="text-sm text-muted-foreground">Select a document to review.</p>
          )}
          <div className="mt-3">
            <Button type="button" variant="outline" onClick={saveAndNextProblem}>
              Save and next problem
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
