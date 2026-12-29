"use client";

import { SharedDocumentTable, type SharedDocumentRow } from "@/components/documents/SharedDocumentTable";
import { VehiclePhotoGallery } from "@/components/documents/VehiclePhotoGallery";
import { cn } from "@/lib/utils";

export type DossierVehicle = {
  id: string;
  label: string;
  status?: string | null;
  count: number;
};

export function DocumentDossier({
  counts,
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
  counts: {
    total: number;
    mandatory: number;
    optional: number;
    profilePhoto: string;
    requiredPhotographs?: number;
  };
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
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>Total {counts.total}</span>
        <span>Mandatory {counts.mandatory}</span>
        <span>Optional {counts.optional}</span>
        <span>Required photographs {counts.requiredPhotographs ?? "—"}</span>
        <span>Profile photo {counts.profilePhoto}</span>
      </div>

      <section className="overflow-x-auto rounded-lg border border-border bg-card">
        <div className="border-b border-border px-3 py-2">
          <h2 className="text-sm font-semibold">Driver Documents</h2>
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
                <span className="ml-2 text-xs capitalize">
                  {vehicle.status || "vehicle"} · {vehicle.count} docs
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <section className="overflow-x-auto rounded-lg border border-border bg-card">
        <div className="border-b border-border px-3 py-2">
          <h2 className="text-sm font-semibold">Vehicle Documents</h2>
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
        <div className="border-b border-border px-3 py-2">
          <h2 className="text-sm font-semibold">Required vehicle photographs</h2>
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
