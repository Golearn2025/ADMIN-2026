"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { useDriversPage } from "@/lib/features/drivers/hooks/useDriversPage";
import { DriverWorkspace } from "./components/DriverWorkspace";
import { DriversPageHeader } from "./components/DriversPageHeader";
import { DriversAdvancedFilters, DriversFleetToolbar } from "./components/DriversFleetToolbar";
import { DriverActionDialog } from "./components/DriverActionDialog";
import { DriverLevelDialog } from "./components/DriverLevelDialog";
import { getDriverColumns } from "./drivers.columns";
import { EnforcementOffBanner } from "@/components/compliance/EnforcementOffBanner";
import { FleetSsotCounters } from "@/components/compliance/FleetSsotCounters";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTableShell } from "@/components/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Driver } from "@/lib/features/drivers/drivers.types";
import type { DriverListSort } from "@/lib/features/drivers/list-query";
import type { DriverLevel } from "@/lib/features/drivers/fleet-table";

const EMPTY_DRIVER_FORM = {
  email: "",
  first_name: "",
  last_name: "",
  phone: "",
  invite: true,
};

const SORT_KEYS = new Set(["name", "registration", "authority", "account", "documents", "eligibility", "activity"]);

export default function DriversPage() {
  const driversState = useDriversPage();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogAction, setDialogAction] = useState<"suspend" | "deactivate">("suspend");
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();
  const tableBodyRef = useRef<HTMLDivElement | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_DRIVER_FORM);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [levelOpen, setLevelOpen] = useState(false);
  const [levelDriver, setLevelDriver] = useState<Driver | null>(null);
  const [levelSaving, setLevelSaving] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"approve" | "reactivate" | "signout" | null>(null);
  const [confirmDriver, setConfirmDriver] = useState<Driver | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!copyNotice) return;
    const timer = window.setTimeout(() => setCopyNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [copyNotice]);

  const selectedIndex = driversState.selectedDriverId
    ? driversState.orderedIds.indexOf(driversState.selectedDriverId)
    : -1;

  const openRelativeDriver = (offset: number) => {
    if (selectedIndex < 0) return;
    const nextId = driversState.orderedIds[selectedIndex + offset];
    if (nextId) driversState.openProfile(nextId, driversState.profileTab);
  };

  useEffect(() => {
    if (!tableBodyRef.current || driversState.restoredScroll.current <= 0) return;
    tableBodyRef.current.scrollTop = driversState.restoredScroll.current;
  }, [driversState.drivers, driversState.restoredScroll]);

  const columns = useMemo(
    () =>
      getDriverColumns({
        page: driversState.page,
        pageSize: driversState.pageSize,
        driverCodeEnabled: driversState.features.driverCode,
        onOpenProfile: driversState.openProfile,
        onSuspend: (driver) => {
          driversState.selectDriverForAction(driver.id);
          setDialogAction("suspend");
          setDialogOpen(true);
        },
        onDeactivate: (driver) => {
          driversState.selectDriverForAction(driver.id);
          setDialogAction("deactivate");
          setDialogOpen(true);
        },
        onChangeLevel: (driver) => {
          setLevelDriver(driver);
          setLevelOpen(true);
        },
        onApprove: (driver) => {
          setConfirmDriver(driver);
          setConfirmAction("approve");
        },
        onReactivate: (driver) => {
          setConfirmDriver(driver);
          setConfirmAction("reactivate");
        },
        onForceSignOut: (driver) => {
          setConfirmDriver(driver);
          setConfirmAction("signout");
        },
        onCopy: async (label, value) => {
          try {
            await navigator.clipboard.writeText(value);
            setCopyNotice(`${label} copied`);
          } catch {
            setCopyNotice(`Could not copy ${label.toLowerCase()}`);
          }
        },
      }),
    [
      driversState.page,
      driversState.pageSize,
      driversState.features.driverCode,
      driversState.openProfile,
      driversState.selectDriverForAction,
    ]
  );

  const handleConfirmAction = async (reason: string) => {
    const targetId = driversState.selectedDriverId;
    if (!targetId) return;

    setIsProcessing(true);
    try {
      const endpoint = dialogAction === "suspend" ? "suspend" : "deactivate";
      const response = await fetch(
        `/api/admin/drivers/${targetId}/${endpoint}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || `Failed to ${dialogAction} driver`);
      }

      toast({
        title: `Driver ${dialogAction === "suspend" ? "Suspended" : "Deactivated"}`,
        description: `Driver has been successfully ${dialogAction === "suspend" ? "suspended" : "deactivated"}.`,
      });
      setDialogOpen(false);
      driversState.refetch();
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : `Failed to ${dialogAction} driver`,
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmSensitiveAction = async () => {
    if (!confirmDriver || !confirmAction) return;
    setIsProcessing(true);
    try {
      const endpoint = confirmAction === "signout" ? "sign-out" : "approve";
      const response = await fetch(`/api/admin/drivers/${confirmDriver.id}/${endpoint}`, { method: "POST" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.message || result.error || "Action failed");
      }
      toast({
        title:
          confirmAction === "signout"
            ? "Driver signed out"
            : confirmAction === "reactivate"
              ? "Driver reactivated"
              : "Driver approved",
      });
      setConfirmAction(null);
      setConfirmDriver(null);
      driversState.refetch();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Action failed",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLevelChange = async (level: DriverLevel, reason: string) => {
    if (!levelDriver) return;
    setLevelSaving(true);
    try {
      const response = await fetch(`/api/admin/drivers/${levelDriver.id}/level`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level, reason }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || "Failed to change driver level");
      }
      toast({ title: "Driver level updated", description: "The new level has been saved." });
      setLevelOpen(false);
      setLevelDriver(null);
      driversState.refetch();
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to change driver level",
        variant: "destructive",
      });
    } finally {
      setLevelSaving(false);
    }
  };

  const handleAddDriver = async () => {
    setAddError(null);
    const email = addForm.email.trim().toLowerCase();
    const firstName = addForm.first_name.trim();
    const lastName = addForm.last_name.trim();

    if (!email || !email.includes("@")) {
      setAddError("Enter a valid email address");
      return;
    }
    if (!firstName) {
      setAddError("First name is required");
      return;
    }
    if (!lastName) {
      setAddError("Last name is required");
      return;
    }

    setAddSubmitting(true);
    try {
      const response = await fetch("/api/admin/drivers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          first_name: firstName,
          last_name: lastName,
          phone: addForm.phone.trim() || undefined,
          invite: addForm.invite,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setAddError(result.error || "Failed to create driver");
        return;
      }

      setAddOpen(false);
      setAddForm(EMPTY_DRIVER_FORM);
      driversState.refetch();
      toast({
        title: "Driver created",
        description: result.warning
          ? `Driver added with note: ${result.warning}`
          : "Driver has been added successfully.",
      });
    } catch (error) {
      console.error("Add driver error:", error);
      setAddError("Failed to create driver");
    } finally {
      setAddSubmitting(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {driversState.profileOpen && driversState.selectedDriverId ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2 sm:px-4">
            <Button type="button" variant="ghost" size="sm" className="gap-1" onClick={driversState.closeProfile}>
              <ArrowLeft className="h-4 w-4" />
              <span className="sm:inline">Back</span>
              <span className="hidden sm:inline">to Drivers</span>
            </Button>
            <div className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground sm:gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={selectedIndex <= 0}
                onClick={() => openRelativeDriver(-1)}
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Previous Driver</span>
              </Button>
              <span className="whitespace-nowrap text-xs sm:text-sm">
                {selectedIndex >= 0 ? selectedIndex + 1 : "—"} / {driversState.total}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={selectedIndex < 0 || selectedIndex >= driversState.orderedIds.length - 1}
                onClick={() => openRelativeDriver(1)}
              >
                <span className="hidden sm:inline">Next Driver</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="relative min-h-0 flex-1 overflow-auto">
            <DriverWorkspace
              key={driversState.selectedDriverId}
              selectedDriverId={driversState.selectedDriverId}
              initialTab={driversState.profileTab}
              onRefresh={() => {
                driversState.refetch();
              }}
            />
          </div>
        </div>
      ) : (
        <>
          <DriversPageHeader
            fleetTotal={driversState.fleetTotal}
            counts={driversState.counts}
            activeFilter={driversState.activeFilter}
            onFilterChange={driversState.setActiveFilter}
            onAddDriver={() => setAddOpen(true)}
            isLoading={driversState.isLoading}
          />
          <div className="px-4 pb-3 md:px-6">
            <EnforcementOffBanner />
          </div>
          <FleetSsotCounters />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <DataTableShell
              columns={columns}
              rows={driversState.drivers}
              totalRows={driversState.total}
              isLoading={driversState.isLoading}
              searchValue={driversState.searchInput}
              onSearchChange={driversState.setSearchInput}
              searchPlaceholder="Search drivers..."
              filters={
                <DriversFleetToolbar
                  toolbar={driversState.toolbar}
                  onToolbarChange={driversState.setToolbar}
                  vehicleClasses={driversState.vehicleClasses}
                  advancedOpen={advancedOpen}
                  onToggleAdvanced={() => setAdvancedOpen((value) => !value)}
                  filtersApplied={driversState.filtersApplied}
                  onReset={driversState.resetFilters}
                />
              }
              toolbarFooter={
                <>
                  {advancedOpen ? (
                    <DriversAdvancedFilters
                      vehicleModels={driversState.vehicleModels}
                      driverLevelEnabled={driversState.features.driverLevel}
                      advancedFilters={driversState.advancedFilters}
                      onAdvancedFiltersChange={driversState.setAdvancedFilters}
                    />
                  ) : null}
                  <p className="px-4 pb-3 pt-2 text-xs text-muted-foreground md:px-6">
                    Account Status, Legal Compliance, commercial standards and Job Eligibility come from the central engine. A legacy can_receive_jobs flag remains only for installed applications.
                  </p>
                </>
              }
              page={driversState.page}
              pageSize={driversState.pageSize}
              onPageChange={driversState.setPage}
              onPageSizeChange={driversState.setPageSize}
              emptyIcon={Users}
              emptyTitle="No drivers found"
              emptyDescription="No drivers match the current filters."
              fillHeight
              compact
              numberedPagination
              paginationItemNoun="drivers"
              alwaysShowPagination
              className="rounded-none border-x-0 border-b-0"
              sortKey={driversState.sort}
              sortDir={driversState.direction}
              onSortChange={(key) => {
                if (SORT_KEYS.has(key)) driversState.setSort(key as DriverListSort);
              }}
              onRowClick={(driver) => driversState.openProfile(driver.id)}
              getRowKey={(driver) => driver.id}
              bodyRef={tableBodyRef}
              onBodyScroll={driversState.persistScroll}
            />
          </div>
        </>
      )}

      <DriverActionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        action={dialogAction}
        driverName={
          driversState.drivers.find((d) => d.id === driversState.selectedDriverId)
            ?.full_name || "Driver"
        }
        onConfirm={handleConfirmAction}
        isProcessing={isProcessing}
      />

      <Dialog
        open={Boolean(confirmAction && confirmDriver)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
            setConfirmDriver(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirmAction === "signout"
                ? "Force sign out?"
                : confirmAction === "reactivate"
                  ? "Reactivate driver?"
                  : "Approve driver?"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {confirmAction === "signout"
              ? "This signs the driver out from all devices."
              : "This uses the existing approval check and requires compliance ok."}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={isProcessing}
              onClick={() => {
                setConfirmAction(null);
                setConfirmDriver(null);
              }}
            >
              Cancel
            </Button>
            <Button disabled={isProcessing} onClick={() => void handleConfirmSensitiveAction()}>
              {isProcessing ? "Processing..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DriverLevelDialog
        open={levelOpen}
        onOpenChange={(open) => {
          setLevelOpen(open);
          if (!open) setLevelDriver(null);
        }}
        driverName={levelDriver?.full_name || "Driver"}
        currentLevel={levelDriver?.chauffeur_level}
        enabled={driversState.features.driverLevel}
        isProcessing={levelSaving}
        onConfirm={handleLevelChange}
      />

      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) {
            setAddError(null);
            setAddForm(EMPTY_DRIVER_FORM);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Driver</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="add-driver-email">Email</Label>
              <Input
                id="add-driver-email"
                type="email"
                className="w-full"
                placeholder="driver@email.com"
                value={addForm.email}
                onChange={(e) =>
                  setAddForm((f) => ({ ...f, email: e.target.value }))
                }
                disabled={addSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-driver-first">First name</Label>
              <Input
                id="add-driver-first"
                className="w-full"
                value={addForm.first_name}
                onChange={(e) =>
                  setAddForm((f) => ({ ...f, first_name: e.target.value }))
                }
                disabled={addSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-driver-last">Last name</Label>
              <Input
                id="add-driver-last"
                className="w-full"
                value={addForm.last_name}
                onChange={(e) =>
                  setAddForm((f) => ({ ...f, last_name: e.target.value }))
                }
                disabled={addSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-driver-phone">Phone</Label>
              <Input
                id="add-driver-phone"
                className="w-full"
                type="tel"
                value={addForm.phone}
                onChange={(e) =>
                  setAddForm((f) => ({ ...f, phone: e.target.value }))
                }
                disabled={addSubmitting}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="add-driver-invite"
                checked={addForm.invite}
                onCheckedChange={(checked) =>
                  setAddForm((f) => ({ ...f, invite: checked === true }))
                }
                disabled={addSubmitting}
              />
              <Label htmlFor="add-driver-invite" className="font-normal">
                Invite to driver portal
              </Label>
            </div>
            {addError ? (
              <p className="text-sm text-destructive">{addError}</p>
            ) : null}
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => setAddOpen(false)}
              disabled={addSubmitting}
            >
              Cancel
            </Button>
            <Button
              className="w-full sm:w-auto"
              onClick={handleAddDriver}
              disabled={addSubmitting}
            >
              {addSubmitting ? "Creating…" : "Create driver"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {copyNotice
        ? createPortal(
            <div className="fixed bottom-8 left-1/2 z-[90] -translate-x-1/2 rounded-md border border-border bg-card px-4 py-2 text-sm text-foreground shadow-lg">
              {copyNotice}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
