"use client";

import { SharedDocumentTable, type SharedDocumentRow } from "@/components/documents/SharedDocumentTable";
import { VehiclePhotoGallery } from "@/components/documents/VehiclePhotoGallery";
import { countSlots, type Dossier } from "@/lib/compliance/dossier";
import { cn } from "@/lib/utils";

export type DossierVehicle = {
  id: string;
  label: string;
  status?: string | null;
  count: number;
};

export function DocumentDossier({
  dossier,
  showTotals,
  driverRows,
  vehicleRows,
  photoRows,
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  onReview,
  onDownload,
  onReplace,
  onHistory,
}: {
  dossier?: Dossier | null;
  showTotals?: boolean;
  driverRows: SharedDocumentRow[];
  vehicleRows: SharedDocumentRow[];
  photoRows: SharedDocumentRow[];
  vehicles: DossierVehicle[];
  selectedVehicleId: string | null;
  onSelectVehicle: (id: string) => void;
  onReview: (row: SharedDocumentRow) => void;
  onDownload?: (row: SharedDocumentRow) => void;
  onReplace?: (row: SharedDocumentRow) => void;
  onHistory?: (row: SharedDocumentRow) => void;
}) {
  const progress = (category: string, vehicleId: string | null) => {
    const slots = (dossier?.slots || []).filter((slot) => slot.category === category && (slot.vehicleId || null) === vehicleId);
    if (!slots.length) return null;
    const counts = countSlots(slots);
    return <span className="text-xs text-muted-foreground">{counts.complete} of {counts.applicable} approved{counts.exempt ? ` · ${counts.exempt} exempt` : ""}</span>;
  };
  const vehicleProgress = (id: string, fallback: number) => {
    const group = dossier?.vehicles.find((item) => item.id === id);
    return group ? `${group.counts.complete}/${group.counts.applicable} approved` : `${fallback} docs`;
  };
  return (
    <div className="space-y-5">
      {dossier && showTotals ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{dossier.totals.total} slots</span>
          <span>{dossier.totals.uploaded} uploaded</span>
          <span>{dossier.totals.approved} approved</span>
          {dossier.totals.pending ? <span>{dossier.totals.pending} pending review</span> : null}
          {dossier.totals.missing ? <span>{dossier.totals.missing} missing</span> : null}
          {dossier.totals.expired ? <span>{dossier.totals.expired} expired</span> : null}
          {dossier.totals.rejected ? <span>{dossier.totals.rejected} rejected</span> : null}
          {dossier.totals.exempt ? <span>{dossier.totals.exempt} exempt</span> : null}
          {dossier.totals.optionalMissing ? <span>{dossier.totals.optionalMissing} optional not provided</span> : null}
        </div>
      ) : null}

      <section className="overflow-x-auto rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
          <h2 className="text-sm font-semibold">Driver Documents</h2>
          {progress("driver", null)}
        </div>
        <SharedDocumentTable
          rows={driverRows}
          onReview={onReview}
          onDownload={onDownload}
          onReplace={onReplace}
          onHistory={onHistory}
        />
      </section>

      {vehicles.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {vehicles.map((vehicle) => {
            const active = vehicle.id === selectedVehicleId;
            return (
              <button
                key={vehicle.id}
                type="button"
                onClick={() => onSelectVehicle(vehicle.id)}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-left text-sm",
                  active
                    ? "border-[#D6B25E] bg-[#D6B25E]/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:bg-muted/40"
                )}
              >
                <span className="font-medium text-foreground">{vehicle.label}</span>
                <span className="ml-2 text-xs">
                  {vehicle.status || "vehicle"} · {vehicleProgress(vehicle.id, vehicle.count)}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <section className="overflow-x-auto rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
          <h2 className="text-sm font-semibold">Vehicle Documents</h2>
          {selectedVehicleId ? progress("vehicle", selectedVehicleId) : null}
        </div>
        {vehicles.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No vehicles on this driver.</p>
        ) : (
          <SharedDocumentTable
            rows={vehicleRows}
            onReview={onReview}
            onDownload={onDownload}
            onReplace={onReplace}
            onHistory={onHistory}
          />
        )}
      </section>

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
          <h2 className="text-sm font-semibold">Required vehicle photographs</h2>
          {selectedVehicleId ? progress("photos", selectedVehicleId) : null}
        </div>
        {vehicles.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No vehicles on this driver.</p>
        ) : (
          <VehiclePhotoGallery rows={photoRows} onReview={onReview} />
        )}
      </section>
    </div>
  );
}
