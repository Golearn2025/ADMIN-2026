"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CompactDocumentsSummary } from "@/app/(admin)/drivers/components/CompactDocumentsSummary";
import { DriverOpsIdentity } from "@/components/documents/DriverOpsIdentity";
import { UnifiedDocumentReview } from "@/components/document-review/UnifiedDocumentReview";
import { DriverComplianceWorkspace } from "@/components/document-intelligence/DriverComplianceWorkspace";
import { DriverFleetStatusPanel } from "@/components/drivers/DriverFleetStatusPanel";
import { nextReviewIssue } from "@/lib/compliance/review-engine";
import { documentPreviewHref } from "@/lib/document-intelligence/preview-url";
import { useDocumentCompliance } from "@/lib/document-intelligence/hooks/useDocumentCompliance";
import type { DocumentComplianceRecord } from "@/lib/document-intelligence/types";
import type { DriverFleetStatus } from "@/lib/compliance/fleet-driver-status";

const QUEUE_STATE_KEY = "vl-driver-review-queue";

function previewFor(documents: DocumentComplianceRecord[], documentType: string, vehicleId?: string | null) {
  const record = documents.find((item) => item.documentType === documentType && item.documentId && (!vehicleId || !item.vehicleId || item.vehicleId === vehicleId));
  if (!record?.documentId) return null;
  return documentPreviewHref({ entityType: record.entityType, documentId: record.documentId, fileUrl: record.fileUrl, size: "thumb" });
}

function PhotoThumb({ label, src }: { label: string; src: string | null }) {
  return (
    <div>
      <p className="mb-1 text-muted-foreground">{label}</p>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" className="h-24 w-full rounded object-cover" />
      ) : (
        <p className="text-muted-foreground">Not available</p>
      )}
    </div>
  );
}

export function DriverReviewWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const driverId = searchParams.get("driver") || "";
  const documentId = searchParams.get("document");
  const documentTypeParam = searchParams.get("documentType");
  const vehicleParam = searchParams.get("vehicle");
  const field = searchParams.get("field");
  const unmapped = searchParams.get("unmapped") === "1";
  const { data, error } = useDocumentCompliance(driverId || null);
  const payload = data?.driverId === driverId ? data : null;
  const [fleet, setFleet] = useState<DriverFleetStatus | null>(null);
  const [selected, setSelected] = useState<{ record: DocumentComplianceRecord; field: string | null } | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [nextDriverId, setNextDriverId] = useState<string | null>(null);

  const routeKey = searchParams.toString();
  useEffect(() => {
    if (!payload || opened === routeKey) return;
    setOpened(routeKey);
    const find = (type: string | null, vehicleId?: string | null) =>
      payload.documents.find((item) => item.documentType === type && (!vehicleId || item.vehicleId === vehicleId));
    let match = (documentId ? payload.documents.find((item) => item.documentId === documentId) : null) || (documentTypeParam ? find(documentTypeParam, vehicleParam) : null);
    let focus = field;
    if (!match && !unmapped) {
      const first = nextReviewIssue(payload.review, { documentType: "" });
      if (first) {
        match = find(first.documentType, first.vehicleId);
        focus = first.fieldKey;
      }
    }
    setSelected(match && !unmapped ? { record: match, field: focus } : null);
  }, [payload, opened, routeKey, documentId, documentTypeParam, vehicleParam, field, unmapped]);

  useEffect(() => {
    if (!driverId) return;
    let cancelled = false;
    setFleet(null);
    setNextDriverId(null);
    let stored: string | null = null;
    try {
      const ids: string[] = JSON.parse(sessionStorage.getItem(QUEUE_STATE_KEY) || "{}").driverIds || [];
      const index = ids.indexOf(driverId);
      stored = index >= 0 ? ids[index + 1] || null : null;
    } catch {
      stored = null;
    }
    if (stored) setNextDriverId(stored);
    else
      void fetch(`/api/admin/drivers/fleet-status?nextAfter=${driverId}`)
        .then((response) => (response.ok ? response.json() : {}))
        .then((body: { nextDriverId?: string | null }) => { if (!cancelled) setNextDriverId(body.nextDriverId || null); })
        .catch(() => undefined);
    void fetch(`/api/admin/drivers/${driverId}/fleet-status`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : {}))
      .then((body: { status?: DriverFleetStatus | null }) => { if (!cancelled) setFleet(body.status || null); })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [driverId]);

  if (!driverId) return <p className="p-6 text-sm text-destructive">Open a problem from the work queue to review a driver.</p>;

  const documents = payload?.documents || [];
  const vehicleId = payload?.review?.eligibility?.vehicleId || fleet?.vehicleId;
  const goNext = nextDriverId ? () => router.push(`/documents/review?driver=${nextDriverId}`) : undefined;

  return (
    <div className="min-w-0 space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link className="text-sm underline" href="/documents?filter=queues">Back to work queue</Link>
        {goNext ? <Button type="button" variant="outline" onClick={goNext}>Next driver</Button> : null}
      </div>
      {error && !payload ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="space-y-3 rounded-lg border border-border bg-card p-4">
        {fleet ? (
          <DriverOpsIdentity
            driverId={fleet.driverId}
            fullName={fleet.fullName}
            driverCode={fleet.driverCode}
            profilePhotoUrl={fleet.profilePhotoUrl}
            vehicleMakeModel={fleet.vehicleMakeModel}
            vehicleYear={fleet.vehicleYear}
            vehicleRegistration={fleet.vehicleRegistration}
            driverAuthority={payload?.summary.driverLicence.authority || fleet.driverAuthority}
            vehicleAuthority={payload?.summary.vehicleLicence.authority || fleet.vehicleAuthority}
            phone={fleet.phone}
            email={fleet.email}
            showContact
          />
        ) : <p className="font-medium">{payload?.driverName || "Loading driver…"}</p>}
        <DriverFleetStatusPanel driverId={driverId} driverCode={fleet?.driverCode} />
      </div>
      <CompactDocumentsSummary driverId={driverId} />
      {payload ? (
        <div className="grid gap-4 rounded-lg border border-border bg-card p-4 text-xs lg:grid-cols-2">
          <div>
            <p className="mb-2 text-sm font-medium">Visual identity check</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <PhotoThumb label="Profile" src={documents.find((item) => item.documentType === "profile_photo")?.fileUrl || fleet?.profilePhotoUrl || null} />
              <PhotoThumb label="Driving licence" src={previewFor(documents, "driving_licence")} />
              <PhotoThumb label="PCO" src={previewFor(documents, "pco_licence")} />
              <PhotoThumb label="Proof of identity" src={previewFor(documents, "proof_of_identity")} />
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Vehicle photographs</p>
            {vehicleId ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <PhotoThumb label="Exterior front" src={previewFor(documents, "vehicle_photo_exterior_front", vehicleId)} />
                <PhotoThumb label="Exterior rear" src={previewFor(documents, "vehicle_photo_exterior_rear", vehicleId)} />
                <PhotoThumb label="Interior front" src={previewFor(documents, "vehicle_photo_interior_front", vehicleId)} />
                <PhotoThumb label="Interior rear" src={previewFor(documents, "vehicle_photo_interior_rear", vehicleId)} />
              </div>
            ) : <p className="text-muted-foreground">No vehicle is assigned.</p>}
          </div>
        </div>
      ) : null}
      {payload ? <DriverComplianceWorkspace driverId={driverId} driverCode={fleet?.driverCode} /> : null}
      {selected && selected.record.driverId === driverId ? (
        <UnifiedDocumentReview
          key={routeKey}
          driverId={driverId}
          driverName={payload?.driverName || fleet?.fullName || null}
          driverCode={fleet?.driverCode}
          vehicleRegistration={fleet?.vehicleRegistration}
          phone={fleet?.phone || payload?.phone}
          record={selected.record}
          highlightedField={selected.field}
          queue={documents}
          onClose={() => setSelected(null)}
          onSaveAndNextDriver={goNext}
        />
      ) : null}
    </div>
  );
}
