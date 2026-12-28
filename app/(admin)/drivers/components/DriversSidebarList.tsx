"use client";

import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Search, User, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import type { Driver } from "@/lib/features/drivers/drivers.types";
import { getDriverWorkStatus } from "@/lib/features/drivers/driverFilters";
import { accountStatusLabel, getDriverAccountStatus } from "@/lib/features/drivers/account-status";
import { DriversListPagination } from "./DriversListPagination";
import { useState, useEffect, useRef } from "react";
import { apiFetch } from "@/lib/api/apiClient";

interface AdvancedFilters {
  category: string[];
  make: string[];
  color: string[];
  year: number[];
}

interface DriversSidebarListProps {
  drivers: Driver[];
  selectedDriverId: string | null;
  setSelectedDriverId: (id: string) => void;
  isLoading: boolean;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  advancedFilters: AdvancedFilters;
  onFiltersChange?: (filters: AdvancedFilters) => void;
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  restoredScroll: number;
  onScrollPersist: (scrollTop: number) => void;
}

export function DriversSidebarList({
  drivers,
  selectedDriverId,
  setSelectedDriverId,
  isLoading,
  searchQuery,
  setSearchQuery,
  advancedFilters,
  onFiltersChange,
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  restoredScroll,
  onScrollPersist,
}: DriversSidebarListProps) {
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [filters, setFilters] = useState<AdvancedFilters>(advancedFilters);
  const [filterOptions, setFilterOptions] = useState<{
    categories: string[];
    makes: string[];
    colors: string[];
    years: number[];
  }>({ categories: [], makes: [], colors: [], years: [] });
  const listRef = useRef<HTMLDivElement | null>(null);
  const restored = useRef(false);
  const filtersReady = useRef(false);
  const onFiltersChangeRef = useRef(onFiltersChange);
  onFiltersChangeRef.current = onFiltersChange;

  useEffect(() => {
    async function loadFilterOptions() {
      try {
        const response = await apiFetch("/api/admin/drivers/filter-options");
        if (response.ok) {
          const data = await response.json();
          setFilterOptions(data);
        }
      } catch (error) {
        console.error("Failed to load filter options:", error);
      }
    }
    loadFilterOptions();
  }, []);

  useEffect(() => {
    if (!onFiltersChange) return;
    if (!filtersReady.current) {
      filtersReady.current = true;
      return;
    }
    const timer = setTimeout(() => onFiltersChangeRef.current?.(filters), 300);
    return () => clearTimeout(timer);
  }, [filters]);

  useEffect(() => {
    if (restored.current || !listRef.current) return;
    listRef.current.scrollTop = restoredScroll;
    restored.current = true;
  }, [restoredScroll, drivers.length]);

  const toggleFilter = (type: keyof AdvancedFilters, value: string | number) => {
    setFilters((prev) => {
      const currentArray = prev[type];
      const typedValue = value as string & number;
      return {
        ...prev,
        [type]: currentArray.includes(typedValue)
          ? currentArray.filter((item) => item !== typedValue)
          : [...currentArray, typedValue],
      };
    });
  };

  const clearAllFilters = () => {
    setFilters({ category: [], make: [], color: [], year: [] });
  };

  const removeFilter = (type: keyof AdvancedFilters, value: string | number) => {
    setFilters((prev) => ({
      ...prev,
      [type]: prev[type].filter((item) => item !== value),
    }));
  };

  const activeFiltersCount =
    filters.category.length + filters.make.length + filters.color.length + filters.year.length;

  const statusClass = (driver: Driver) => {
    const status = getDriverAccountStatus(driver);
    if (status === "approved") return "bg-green-500/10 text-green-600 border-green-500/20";
    if (status === "pending") return "bg-blue-500/10 text-blue-600 border-blue-500/20";
    if (status === "incomplete") return "bg-amber-500/10 text-amber-700 border-amber-500/20";
    if (status === "suspended") return "bg-yellow-500/10 text-yellow-600 border-yellow-500/20";
    return "bg-gray-500/10 text-gray-600 border-gray-500/20";
  };

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="border-b border-border p-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search name, phone, plate, licence..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="border-0 bg-muted/50 pl-9"
          />
        </div>
      </div>

      <div className="border-b border-border">
        <div className="px-3 py-2">
          <button
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted/50"
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4" />
              <span>Advanced Filters</span>
              {activeFiltersCount > 0 && (
                <Badge variant="secondary" className="ml-1 h-5 min-w-5 px-1.5 text-xs">
                  {activeFiltersCount}
                </Badge>
              )}
            </div>
            <ChevronDown className={`h-4 w-4 transition-transform ${showAdvancedFilters ? "rotate-180" : ""}`} />
          </button>
        </div>

        {showAdvancedFilters && (
          <div className="space-y-4 border-t border-border bg-muted/30 px-3 pb-4">
            {activeFiltersCount > 0 && (
              <div className="space-y-2 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">Active Filters</span>
                  <Button variant="ghost" size="sm" onClick={clearAllFilters} className="h-6 px-2 text-xs">
                    Clear all
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {filters.category.map((cat) => (
                    <Badge key={cat} variant="secondary" className="gap-1.5 pr-1">
                      <span className="text-xs">{cat}</span>
                      <button onClick={() => removeFilter("category", cat)}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  {filters.make.map((make) => (
                    <Badge key={make} variant="secondary" className="gap-1.5 pr-1">
                      <span className="text-xs">{make}</span>
                      <button onClick={() => removeFilter("make", make)}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  {filters.color.map((color) => (
                    <Badge key={color} variant="secondary" className="gap-1.5 pr-1">
                      <span className="text-xs">{color}</span>
                      <button onClick={() => removeFilter("color", color)}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <FilterGroup label="Category" values={filterOptions.categories} selected={filters.category} onToggle={(value) => toggleFilter("category", value)} />
            <FilterGroup label="Make" values={filterOptions.makes} selected={filters.make} onToggle={(value) => toggleFilter("make", value)} />
            <FilterGroup label="Color" values={filterOptions.colors} selected={filters.color} onToggle={(value) => toggleFilter("color", value)} />
            <FilterGroup
              label="Year"
              values={filterOptions.years.map(String)}
              selected={filters.year.map(String)}
              onToggle={(value) => toggleFilter("year", Number(value))}
            />
          </div>
        )}
      </div>

      <div
        ref={listRef}
        className="min-h-0 flex-1 overflow-auto"
        onScroll={(event) => onScrollPersist(event.currentTarget.scrollTop)}
      >
        {isLoading ? (
          <div className="flex items-center justify-center p-8">
            <p className="text-sm text-muted-foreground">Loading drivers...</p>
          </div>
        ) : drivers.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <User className="h-12 w-12 text-muted-foreground/50" />
            <p className="mt-2 text-sm font-medium">No drivers found</p>
            <p className="text-xs text-muted-foreground">Try adjusting your search</p>
          </div>
        ) : (
          <div className="space-y-1.5 p-2">
            {drivers.map((driver) => {
              const workStatus = getDriverWorkStatus(driver);
              const vehicle = [driver.vehicle_make, driver.vehicle_model].filter(Boolean).join(" ");
              return (
                <button
                  key={driver.id}
                  onClick={() => setSelectedDriverId(driver.id)}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition-all ${
                    selectedDriverId === driver.id
                      ? "border-primary/30 bg-primary/10 shadow-sm"
                      : "border-border bg-card hover:border-primary/30"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <Avatar
                      src={driver.profile_photo_url}
                      fallback={driver.full_name}
                      className="h-10 w-10 shrink-0 rounded-lg text-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 text-sm font-semibold leading-5">
                          {driver.full_name}
                        </p>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <Badge variant="outline" className={`border text-[10px] ${statusClass(driver)}`}>
                            {accountStatusLabel(getDriverAccountStatus(driver))}
                          </Badge>
                          <Badge variant="outline" className={`border text-[10px] ${workStatus.className}`}>
                            {workStatus.label}
                          </Badge>
                        </div>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                        {vehicle || "No vehicle"}
                        {driver.vehicle_registration ? ` · ${driver.vehicle_registration}` : ""}
                      </p>
                      <p className="text-[11px] leading-4 text-muted-foreground">
                        {driver.licensing_authority || "Authority not set"}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <DriversListPagination
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}

function FilterGroup({
  label,
  values,
  selected,
  onToggle,
}: {
  label: string;
  values: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold uppercase tracking-wide text-foreground">{label}</label>
      <div className="max-h-40 space-y-0.5 overflow-y-auto rounded-lg bg-background/50 p-2">
        {values.map((value) => (
          <label key={value} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm hover:bg-primary/5">
            <input
              type="checkbox"
              checked={selected.includes(value)}
              onChange={() => onToggle(value)}
              className="h-4 w-4 rounded border-border"
            />
            <span className="text-muted-foreground">{value}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
