"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Car, Shield, Activity, User } from "lucide-react";
import { useDriverDetails } from "@/lib/features/drivers/hooks/useDriverDetails";
import { DriverDocumentsTab } from "@/app/(admin)/drivers/components/tabs/DriverDocumentsTab";
import { DriverDetailsTab } from "./tabs/DriverDetailsTab";
import { DriverVehiclesTab } from "./tabs/DriverVehiclesTab";
import { DriverActivityTab } from "./tabs/DriverActivityTab";
import { DriverComplianceTab } from "./tabs/DriverComplianceTab";
import { DriverReviewsTab } from "./tabs/DriverReviewsTab";
import { DriverIntelligenceTab } from "./tabs/DriverIntelligenceTab";
import { DriverDetailHeader } from "./DriverDetailHeader";
import { DriverHeaderActions } from "./DriverHeaderActions";
import { CompactDocumentsSummary } from "./CompactDocumentsSummary";
import { DriverActionDialog } from "./DriverActionDialog";
import { useToast } from "@/hooks/use-toast";
import { notifyComplianceChanged } from "@/lib/compliance/refresh-bus";

interface DriverWorkspaceProps {
  selectedDriverId: string | null;
  onRefresh?: () => void; // ✅ OPTIONAL - doar pentru driver actions
  initialTab?: string;
}

export function DriverWorkspace({
  selectedDriverId,
  onRefresh,
  initialTab = "details",
}: DriverWorkspaceProps) {
  const { driver, driverDocuments, vehicles, vehicleDocuments, isLoading, refetch } = 
    useDriverDetails(selectedDriverId);
  const searchParams = useSearchParams();
  const focusDocumentId = searchParams.get("document");
  
  // ✅ REALTIME is now built into useDriverDetails hook
  
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogAction, setDialogAction] = useState<"suspend" | "deactivate">("suspend");
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab);
  const { toast } = useToast();

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, selectedDriverId]);

  // ✅ NO MORE handleRefresh - not needed without onRefresh


  const handleApprove = async () => {
    if (!driver) return;

    if (driver.fleet_compliance_status ? driver.fleet_compliance_status === "Non-Compliant" : driver.compliance_status !== "ok") {
      toast({
        title: "Cannot Approve Driver",
        description: `Driver compliance status is '${driver.compliance_status}'. Only drivers with 'ok' compliance can be approved.`,
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);
    try {
      const response = await fetch(`/api/admin/drivers/${driver.id}/approve`, {
        method: "POST",
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to approve driver");
      }

      toast({
        title: "Driver Approved",
        description: "Driver has been successfully approved.",
      });
      notifyComplianceChanged(driver.id);
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to approve driver",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSuspend = () => {
    if (!driver) return;
    setDialogAction("suspend");
    setDialogOpen(true);
  };

  const handleDeactivate = () => {
    if (!driver) return;
    setDialogAction("deactivate");
    setDialogOpen(true);
  };

  const handleConfirmAction = async (reason: string) => {
    if (!driver) return;

    setIsProcessing(true);
    try {
      const endpoint = dialogAction === "suspend" ? "suspend" : "deactivate";
      const response = await fetch(`/api/admin/drivers/${driver.id}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || `Failed to ${dialogAction} driver`);
      }

      toast({
        title: `Driver ${dialogAction === "suspend" ? "Suspended" : "Deactivated"}`,
        description: `Driver has been successfully ${dialogAction === "suspend" ? "suspended" : "deactivated"}.`,
      });
      setDialogOpen(false);
      notifyComplianceChanged(driver.id);
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : `Failed to ${dialogAction} driver`,
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  if (!selectedDriverId) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        Select a driver to view details
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        Loading driver details...
      </div>
    );
  }

  if (!driver) {
    return (
      <div className="flex h-full items-center justify-center text-destructive">
        Driver not found
      </div>
    );
  }

  const refreshAll = () => {
    notifyComplianceChanged(driver.id);
    onRefresh?.();
  };
  const openTab = (tab: string) => {
    setActiveTab(tab);
    document.getElementById("driver-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="flex flex-col gap-4 p-3 pb-24 md:gap-6 md:p-8 md:pb-8">
        {/* Hero Section */}
        <DriverDetailHeader driver={driver} onRefresh={refreshAll} onOpenTab={openTab} />

      <CompactDocumentsSummary driverId={driver.id} />

      {/* Tabs Section - Sticky */}
      <div id="driver-tabs" className="sticky top-0 z-10 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 -mx-3 px-3 py-3 md:-mx-8 md:px-8 md:py-4 border-b border-border">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="details" className="data-[state=active]:font-bold">Details</TabsTrigger>
            <TabsTrigger value="compliance" className="data-[state=active]:font-bold">Compliance</TabsTrigger>
            <TabsTrigger value="documents" className="data-[state=active]:font-bold">Documents</TabsTrigger>
            <TabsTrigger value="vehicles" className="data-[state=active]:font-bold">Vehicles</TabsTrigger>
            <TabsTrigger value="activity" className="data-[state=active]:font-bold">Activity</TabsTrigger>
            <TabsTrigger value="reviews" className="data-[state=active]:font-bold">Reviews</TabsTrigger>
            <TabsTrigger value="intelligence" className="data-[state=active]:font-bold">Intelligence</TabsTrigger>
            <TabsTrigger value="notes" className="data-[state=active]:font-bold">Notes</TabsTrigger>
          </TabsList>

          <TabsContent value="details">
            <DriverDetailsTab driver={driver} />
          </TabsContent>

          <TabsContent value="compliance">
            <DriverComplianceTab
              driver={driver}
              driverDocuments={driverDocuments}
              vehicleDocuments={vehicleDocuments}
              vehicles={vehicles}
              onOpenTab={openTab}
            />
          </TabsContent>

          <TabsContent value="documents">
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
            />
          </TabsContent>

        <TabsContent value="vehicles">
          <DriverVehiclesTab vehicles={vehicles} />
        </TabsContent>

        
        <TabsContent value="activity">
          <DriverActivityTab driverId={driver.id} organizationId={driver.organization_id} />
        </TabsContent>

        <TabsContent value="reviews">
          <DriverReviewsTab driverId={driver.id} />
        </TabsContent>

        <TabsContent value="intelligence">
          <DriverIntelligenceTab driverId={driver.id} />
        </TabsContent>

        <TabsContent value="notes">
          <div className="rounded-lg border bg-card p-6">
            <h3 className="mb-4 text-lg font-semibold">Notes</h3>
            <p className="text-sm text-muted-foreground">Notes functionality coming soon</p>
          </div>
        </TabsContent>
      </Tabs>
      </div>
      </div>

      <DriverActionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        action={dialogAction}
        driverName={driver.full_name || "Driver"}
        onConfirm={handleConfirmAction}
        isProcessing={isProcessing}
      />

      {onRefresh && (
        <DriverHeaderActions driver={driver} onRefresh={refreshAll} mobileSticky />
      )}
    </div>
  );
}
