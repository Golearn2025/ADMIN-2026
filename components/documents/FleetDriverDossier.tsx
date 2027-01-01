"use client";

import { useDriverDetails } from "@/lib/features/drivers/hooks/useDriverDetails";
import { DriverDocumentsTab } from "@/app/(admin)/drivers/components/tabs/DriverDocumentsTab";

export function FleetDriverDossier({
  driverId,
  focusDocumentId = null,
}: {
  driverId: string;
  focusDocumentId?: string | null;
}) {
  const { driver, driverDocuments, vehicles, vehicleDocuments, isLoading, refetch } =
    useDriverDetails(driverId);

  if (isLoading || !driver) {
    return <p className="p-4 text-sm text-muted-foreground">Loading driver documents…</p>;
  }

  return (
    <div className="border-t border-border bg-background p-3">
      <DriverDocumentsTab
        driverId={driver.id}
        driverName={driver.full_name || null}
        driverCode={driver.driver_code || null}
        phone={driver.phone || null}
        profilePhotoUrl={driver.profile_photo_url}
        profilePhotoStatus={driver.profile_photo_status || "pending"}
        profilePhotoReviewedBy={driver.profile_photo_reviewed_by}
        profilePhotoReviewedAt={driver.profile_photo_reviewed_at}
        profilePhotoRejectionReason={driver.profile_photo_rejection_reason}
        driverDocuments={driverDocuments}
        vehicleDocuments={vehicleDocuments}
        vehicles={vehicles}
        operatorLicenceAuthority={driver.operator_licence_authority}
        operatorLicenceNumber={driver.operator_licence_number}
        operatorLicenceExpiry={driver.operator_licence_expiry}
        operatorLicenceHolderName={driver.operator_licence_holder_name}
        operatorLicenceOperatingAddress={driver.operator_licence_operating_address}
        operatorLicenceIssueDate={driver.operator_licence_issue_date}
        focusDocumentId={focusDocumentId}
        onRefresh={refetch}
        showTotals
      />
    </div>
  );
}
