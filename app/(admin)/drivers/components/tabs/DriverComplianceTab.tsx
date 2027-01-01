"use client";

import type { Driver, DriverDocument, VehicleDocument } from "@/lib/features/drivers/drivers.types";
import { DriverComplianceWorkspace } from "@/components/document-intelligence/DriverComplianceWorkspace";
import { DriverFleetStatusPanel, type OpenTab } from "@/components/drivers/DriverFleetStatusPanel";

interface DriverComplianceTabProps {
  driver: Driver;
  driverDocuments?: DriverDocument[];
  vehicleDocuments?: VehicleDocument[];
  vehicles?: { id?: string; vehicle_id?: string; license_plate?: string; plate?: string }[];
  onOpenTab?: OpenTab;
}

export function DriverComplianceTab({ driver, onOpenTab }: DriverComplianceTabProps) {
  return (
    <div className="space-y-6">
      <DriverFleetStatusPanel driverId={driver.id} driverCode={driver.driver_code} onOpenTab={onOpenTab} showStatus={false} />
      <DriverComplianceWorkspace driverId={driver.id} driverCode={driver.driver_code} onOpenTab={onOpenTab} />
    </div>
  );
}
