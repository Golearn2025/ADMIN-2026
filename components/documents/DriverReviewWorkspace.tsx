"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DriverOpsIdentity } from "@/components/documents/DriverOpsIdentity";
import { UnifiedDocumentReview } from "@/components/document-review/UnifiedDocumentReview";
import { documentLabel } from "@/lib/features/documents/document-display";
import { documentPreviewHref } from "@/lib/document-intelligence/preview-url";
import { DRIVER_DOCUMENT_ORDER, VEHICLE_DOCUMENT_ORDER, VEHICLE_PHOTO_ORDER } from "@/lib/features/documents/document-display";
import type { DocumentComplianceRecord, DriverCompliancePayload } from "@/lib/document-intelligence/types";
import type { DriverFleetStatus } from "@/lib/compliance/fleet-driver-status";

function operationalReasons(reasons: string[] | undefined) {
  return (reasons || []).filter((reason) => {
    const text = reason.toLowerCase();
    return !(
      text.includes("official driving licence") ||
      text.includes("assessment") ||
      text.includes("currently not required") ||
      text.includes("audit trail") ||
      text.includes("administrator review is required") ||
      text.includes("profile is incomplete")
    );
  });
}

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
  if (record.documentType === "mot_certificate") {
    const resultField = record.fields.find((field) => field.key === "test_result");
    const result = String(resultField?.confirmed || resultField?.operational || "").trim().toUpperCase();
    const passConfirmed =
      resultField?.confirmedByAdmin === true && (result === "PASS" || result === "PASSED");
    if (result === "FAIL" || result === "FAILED") return "Failed";
    if (!passConfirmed) return "Needs Review";
  }
  if (record.officialStatus && record.officialStatus !== "verified" && record.documentType === "driving_licence") {
    return "Official Verification Required";
  }
  if (record.adminConfirmed) return "Confirmed";
  if (record.status === "approved") return "Valid";
  if (record.status === "pending" || record.status === "needs_review") return "Needs Review";
  return record.status || "Needs Review";
}

function previewFor(documents: DocumentComplianceRecord[], documentType: string) {
  const record = documents.find((item) => item.documentType === documentType && item.documentId);
  if (!record?.documentId) return null;
  return documentPreviewHref({
    entityType: record.entityType,
    documentId: record.documentId,
    fileUrl: record.fileUrl,
    size: "thumb",
  });
}

function PhotoThumb({ label, src }: { label: string; src: string | null }) {
  return (
    <div>
      <p className="mb-1 text-muted-foreground">{label}</p>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" className="h-20 w-full rounded object-cover" />
      ) : (
        <p className="text-muted-foreground">Not available</p>
      )}
    </div>
  );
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
  const documentTypeParam = searchParams.get("documentType");
  const reason = searchParams.get("reason");
  const field = searchParams.get("field");
  const unmapped = searchParams.get("unmapped") === "1";
  const compare = searchParams.get("compare");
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
    fetch(`/api/admin/drivers/${driverId}/document-compliance`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "Document review could not be loaded");
        return body as DriverCompliancePayload;
      })
      .then((compliance) => {
        if (cancelled) return;
        setPayload(compliance);
        const documents = compliance.documents || [];
        const match =
          (documentId ? documents.find((item) => item.documentId === documentId) : null) ||
          (documentTypeParam ? documents.find((item) => item.documentType === documentTypeParam) : null) ||
          null;
        setSelected(unmapped ? null : match);
        try {
          const stored = JSON.parse(sessionStorage.getItem(QUEUE_STATE_KEY) || "{}") as QueueState;
          const ids = stored.driverIds || [];
          const index = ids.indexOf(driverId);
          setNextDriverId(index >= 0 ? ids[index + 1] || null : ids[0] || null);
        } catch {
          setNextDriverId(null);
        }
        setError(null);
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Review could not be loaded");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    void fetch(`/api/admin/drivers/${driverId}/fleet-status`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { status?: DriverFleetStatus | null };
        if (!cancelled) setFleet(body.status || null);
      })
      .catch(() => {
        if (!cancelled) setFleet(null);
      });
    return () => {
      cancelled = true;
    };
  }, [driverId, documentId, documentTypeParam, reason, unmapped]);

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
    const fleetResponse = await fetch(`/api/admin/drivers/${driverId}/fleet-status`, { cache: "no-store" });
    const fleetBody = (await fleetResponse.json()) as { status?: DriverFleetStatus | null };
    setFleet(fleetBody.status || null);
  }

  function openDocument(record: DocumentComplianceRecord) {
    setSelected(record);
    const params = new URLSearchParams(searchParams.toString());
    if (record.documentId) params.set("document", record.documentId);
    router.replace(`/documents/review?${params.toString()}`);
    const next = grouped.find((item) => item.documentId && item.documentId !== record.documentId && item.fileUrl);
    const href = next
      ? documentPreviewHref({
          entityType: next.entityType,
          documentId: next.documentId,
          fileUrl: next.fileUrl,
          size: "preview",
        })
      : null;
    if (href) {
      const image = new Image();
      image.src = href;
    }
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
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void reload().then(() => {
              if (nextDriverId) router.push(`/documents/review?driver=${nextDriverId}`);
              else saveAndNextProblem();
            });
          }}
        >
          Save and Next Driver
        </Button>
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
            <p>Legal Compliance: {fleet.complianceStatus}</p>
            <p>Commercial standards: {fleet.commercialStandardsReady ? "Met" : "Not met"}</p>
            <p>Job eligibility: {fleet.jobEligibility}</p>
            <p>Action owner: {fleet.attentionActionOwner || fleet.actionCategory || "Administrator decision required"}</p>
          </div>
          <div className="mt-3 rounded-md border border-border p-3 text-sm">
            <p className="font-medium">Problem summary</p>
            <p>Problem: {reason || fleet.restrictionReasons[0] || fleet.nextAction}</p>
            <p>Affected document: {documentTypeParam ? documentLabel(documentTypeParam) : fleet.primaryProblemDocumentType ? documentLabel(fleet.primaryProblemDocumentType) : "Review the driver file"}</p>
            <p>Recommended action: {fleet.nextAction}</p>
            <p>Blocks jobs: {fleet.jobEligibility === "Ready" ? "No" : fleet.jobEligibility === "Restricted" || fleet.jobEligibility === "Not Eligible" ? "Yes" : "Needs Review"}</p>
            <p>Remaining operational blockers: {fleet.remainingOperationalBlockers}</p>
            <p>Remaining administrative actions: {fleet.remainingAdministrativeActions ?? fleet.remainingAdminItems}</p>
          </div>
          {fleet.driverAuthority && fleet.vehicleAuthority && fleet.driverAuthority !== fleet.vehicleAuthority ? (
            <p className="mt-2 text-sm">
              Authority conflict: PCO {fleet.driverAuthority} · PHV {fleet.vehicleAuthority}. Compare both originals before confirming.
            </p>
          ) : null}
          <p className="mt-2 text-sm" title={fleet.restrictionReasons.join(" · ")}>
            {fleet.jobEligibility === "Ready"
              ? "This driver is Job Ready."
              : `Still needed for Job Ready: ${operationalReasons(fleet.restrictionReasons)[0] || "administrator review"}${operationalReasons(fleet.restrictionReasons).length > 1 ? ` · +${operationalReasons(fleet.restrictionReasons).length - 1} more` : ""}`}
          </p>
          {compare ? <p className="text-sm text-muted-foreground">Compare documents: {compare.replace(/_/g, " ")}</p> : null}
          {unmapped ? (
            <p className="mt-1 text-sm text-destructive">
              This problem is not mapped to a document. Review the restriction reasons and open the relevant document from the list.
            </p>
          ) : null}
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
          <div className="rounded border border-border p-2 text-xs">
            <p className="font-medium">Visual identity check</p>
            <p className="text-muted-foreground">
              Compare the profile photograph with the driving licence, PCO and proof of identity photographs. No automatic biometric matching is used.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <PhotoThumb label="Profile" src={fleet?.profilePhotoUrl || null} />
              <PhotoThumb
                label="Driving licence"
                src={previewFor(grouped, "driving_licence")}
              />
              <PhotoThumb label="PCO" src={previewFor(grouped, "pco_licence")} />
              <PhotoThumb label="Proof of identity" src={previewFor(grouped, "proof_of_identity")} />
            </div>
          </div>
          <div className="rounded border border-border p-2 text-xs">
            <p className="font-medium">Vehicle photographs</p>
            {!fleet ? (
              <p className="text-muted-foreground">Loading vehicle photographs…</p>
            ) : fleet.vehicleId ? (
              <>
                <p className="text-muted-foreground">
                  {[fleet?.vehicleMakeModel, fleet?.vehicleColour, fleet?.vehicleRegistration, fleet?.vehicleYear, fleet?.vehicleCategory]
                    .filter(Boolean)
                    .join(" · ") || "Vehicle details unavailable"}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <PhotoThumb label="Exterior front" src={previewFor(grouped, "vehicle_photo_exterior_front")} />
                  <PhotoThumb label="Exterior rear" src={previewFor(grouped, "vehicle_photo_exterior_rear")} />
                  <PhotoThumb label="Interior front" src={previewFor(grouped, "vehicle_photo_interior_front")} />
                  <PhotoThumb label="Interior rear" src={previewFor(grouped, "vehicle_photo_interior_rear")} />
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">No vehicle is assigned. Four vehicle photographs are not required until a vehicle exists.</p>
            )}
          </div>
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
              highlightedField={field}
              fleetJobEligibility={fleet?.jobEligibility || null}
              fleetProblem={reason || fleet?.restrictionReasons?.[0] || fleet?.nextAction || null}
              blocksJobs={fleet ? fleet.jobEligibility !== "Ready" : null}
              remainingBlockers={operationalReasons(fleet?.restrictionReasons)}
              remainingOperationalBlockers={fleet?.remainingOperationalBlockers ?? null}
              remainingAdministrativeActions={fleet?.remainingAdministrativeActions ?? null}
              queue={grouped}
              onClose={() => router.push("/documents?filter=queues")}
              onNavigate={(next) => openDocument(next)}
              onSaved={() => void reload()}
              onSaveAndNextDriver={() => {
                void reload().then(() => {
                  if (nextDriverId) router.push(`/documents/review?driver=${nextDriverId}`);
                });
              }}
              onApprovedNext={(next) => {
                void reload();
                if (next) openDocument(next);
                else saveAndNextProblem();
              }}
            />
          ) : (
            !loading && <p className="text-sm text-muted-foreground">Select a document to review.</p>
          )}
          {!selected ? (
            <div className="mt-3">
              <Button type="button" variant="outline" onClick={saveAndNextProblem}>
                Next problem
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
