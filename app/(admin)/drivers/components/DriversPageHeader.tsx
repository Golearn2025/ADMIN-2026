"use client";

import { UserPlus } from "lucide-react";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import type { DriverFilterTab } from "@/lib/features/drivers/driverFilters";

const TABS: Array<{ id: DriverFilterTab; label: string; countKey: "all" | "pending" | "approved" | "incomplete" | "suspended" | "inactive" }> = [
  { id: "all", label: "All", countKey: "all" },
  { id: "pending", label: "Pending Review", countKey: "pending" },
  { id: "approved", label: "Approved", countKey: "approved" },
  { id: "incomplete", label: "Incomplete", countKey: "incomplete" },
  { id: "suspended", label: "Suspended", countKey: "suspended" },
  { id: "inactive", label: "Inactive", countKey: "inactive" },
];

export function DriversPageHeader({
  fleetTotal,
  counts,
  activeFilter,
  onFilterChange,
  onAddDriver,
  isLoading = false,
}: {
  fleetTotal: number;
  counts: Record<string, number>;
  activeFilter: DriverFilterTab;
  onFilterChange: (filter: DriverFilterTab) => void;
  onAddDriver: () => void;
  isLoading?: boolean;
}) {
  return (
    <div className="bg-card">
      <PageHeader
        title="Drivers"
        subtitle={isLoading ? "Loading drivers…" : `${fleetTotal} drivers`}
        actions={
          <Button size="sm" onClick={onAddDriver}>
            <UserPlus className="mr-2 h-4 w-4" />
            Add Driver
          </Button>
        }
      />
      <div className="flex gap-1 overflow-x-auto border-b border-border px-4 py-2 md:px-6">
        {TABS.map((tab) => {
          const active = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={`flex h-9 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm ${
                active
                  ? "bg-[#D6B25E]/15 text-[#D6B25E] ring-1 ring-[#D6B25E]/50"
                  : "text-muted-foreground hover:bg-muted/60"
              }`}
            >
              {tab.label}
              <span className="text-xs font-semibold">{isLoading ? "—" : counts[tab.countKey] ?? 0}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
