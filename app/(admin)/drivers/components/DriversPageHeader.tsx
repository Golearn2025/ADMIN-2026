"use client";

import type { ReactNode } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DriverFilterTab } from "@/lib/features/drivers/driverFilters";

interface DriversPageHeaderProps {
  totalCount: number;
  pendingCount: number;
  approvedCount: number;
  incompleteCount: number;
  suspendedCount: number;
  inactiveCount: number;
  activeFilter: DriverFilterTab;
  onFilterChange: (filter: DriverFilterTab) => void;
  actions?: ReactNode;
  onAddDriver?: () => void;
}

function FilterChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all whitespace-nowrap ${
        active
          ? "bg-white/10 text-white border border-white/20"
          : "bg-muted/50 text-muted-foreground hover:bg-muted"
      }`}
    >
      {label}
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${active ? "bg-white/20" : "bg-background"}`}>
        {count}
      </span>
    </button>
  );
}

export function DriversPageHeader({
  totalCount,
  pendingCount,
  approvedCount,
  incompleteCount,
  suspendedCount,
  inactiveCount,
  activeFilter,
  onFilterChange,
  actions,
  onAddDriver,
}: DriversPageHeaderProps) {
  const headerActions =
    actions ??
    (onAddDriver ? (
      <Button size="sm" onClick={onAddDriver}>
        <UserPlus className="mr-2 h-4 w-4" />
        Add Driver
      </Button>
    ) : null);

  return (
    <div className="border-b border-border bg-card">
      <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-6 md:py-4">
        <h1 className="text-xl font-bold md:text-2xl">Drivers</h1>
        {headerActions}
      </div>
      <div className="px-4 pb-3 md:px-6 md:pb-4">
        <div className="flex gap-2 overflow-x-auto">
          <FilterChip label="All" count={totalCount} active={activeFilter === "all"} onClick={() => onFilterChange("all")} />
          <FilterChip label="Pending Review" count={pendingCount} active={activeFilter === "pending"} onClick={() => onFilterChange("pending")} />
          <FilterChip label="Approved" count={approvedCount} active={activeFilter === "approved"} onClick={() => onFilterChange("approved")} />
          <FilterChip label="Incomplete" count={incompleteCount} active={activeFilter === "incomplete"} onClick={() => onFilterChange("incomplete")} />
          <FilterChip label="Suspended" count={suspendedCount} active={activeFilter === "suspended"} onClick={() => onFilterChange("suspended")} />
          <FilterChip label="Inactive" count={inactiveCount} active={activeFilter === "inactive"} onClick={() => onFilterChange("inactive")} />
        </div>
      </div>
    </div>
  );
}
