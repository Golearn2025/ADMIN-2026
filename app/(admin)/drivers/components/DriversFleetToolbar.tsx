"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { apiFetch } from "@/lib/api/apiClient";
import type { AdvancedFilters, FleetToolbarFilters } from "@/lib/features/drivers/hooks/useDriversPage";

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground";

export function DriversFleetToolbar({
  toolbar,
  onToolbarChange,
  vehicleClasses,
  advancedOpen,
  onToggleAdvanced,
  filtersApplied,
  onReset,
}: {
  toolbar: FleetToolbarFilters;
  onToolbarChange: (value: FleetToolbarFilters) => void;
  vehicleClasses: string[];
  advancedOpen: boolean;
  onToggleAdvanced: () => void;
  filtersApplied: boolean;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm sm:w-auto"
        value={toolbar.eligibility}
        onChange={(event) => onToolbarChange({ ...toolbar, eligibility: event.target.value })}
      >
        <option value="all">Job eligibility: All</option>
        <option value="ready">Ready</option>
        <option value="restricted">Restricted</option>
        <option value="not_eligible">Not Eligible</option>
        <option value="cannot_work">Cannot Work</option>
        <option value="needs_verification">Needs Verification</option>
      </select>
      <select
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm sm:w-auto"
        value={toolbar.compliance || "all"}
        onChange={(event) => onToolbarChange({ ...toolbar, compliance: event.target.value })}
      >
        <option value="all">Compliance: All</option>
        <option value="Compliant">Compliant</option>
        <option value="Needs Review">Needs Review</option>
        <option value="Non-Compliant">Non-Compliant</option>
      </select>
      <select
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm sm:w-auto"
        value={toolbar.documents}
        onChange={(event) => onToolbarChange({ ...toolbar, documents: event.target.value })}
      >
        <option value="all">Documents: All</option>
        <option value="complete">Complete</option>
        <option value="missing">Missing</option>
        <option value="expired">Expired</option>
        <option value="expiring">Expiring Soon</option>
        <option value="pending">Pending Review</option>
      </select>
      <select
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm sm:w-auto"
        value={toolbar.authority}
        onChange={(event) => onToolbarChange({ ...toolbar, authority: event.target.value })}
      >
        <option value="all">All Authorities</option>
        <option value="TfL">TfL</option>
        <option value="Hertsmere">Hertsmere</option>
        <option value="Castle Point">Castle Point</option>
        <option value="Other">Other</option>
        <option value="Unknown">Unknown</option>
      </select>
      <select
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm sm:w-auto"
        value={toolbar.vehicleClass}
        onChange={(event) => onToolbarChange({ ...toolbar, vehicleClass: event.target.value })}
      >
        <option value="all">All Classes</option>
        {vehicleClasses.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <Button
        type="button"
        variant={advancedOpen ? "default" : "outline"}
        size="sm"
        onClick={onToggleAdvanced}
      >
        Advanced Filters
      </Button>
      {filtersApplied && (
        <Button type="button" variant="ghost" size="sm" onClick={onReset}>
          Reset filters
        </Button>
      )}
    </div>
  );
}

export function DriversAdvancedFilters({
  vehicleModels,
  driverLevelEnabled,
  advancedFilters,
  onAdvancedFiltersChange,
}: {
  vehicleModels: string[];
  driverLevelEnabled: boolean;
  advancedFilters: AdvancedFilters;
  onAdvancedFiltersChange: (value: AdvancedFilters) => void;
}) {
  const [options, setOptions] = useState<{
    categories: string[];
    makes: string[];
    colors: string[];
    years: number[];
  }>({
    categories: [],
    makes: [],
    colors: [],
    years: [],
  });

  useEffect(() => {
    void apiFetch("/api/admin/drivers/filter-options")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data) return;
        setOptions({
          categories: data.categories || [],
          makes: data.makes || [],
          colors: data.colors || [],
          years: data.years || [],
        });
      })
      .catch(() => undefined);
  }, []);

  return (
    <div className="border-b border-border bg-muted/25 px-4 py-5 md:px-6">
      <div className="mx-auto w-full max-w-5xl rounded-xl border border-primary/25 bg-card px-4 py-5 shadow-sm sm:px-6">
        <div className="mb-5 text-center">
          <p className="text-sm font-semibold text-foreground">Advanced filters</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Leave a field on All to ignore it. Vehicle fields can take more than one value.
          </p>
        </div>

        <div className="space-y-5">
          <section>
            <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Vehicle
            </p>
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              <FilterMultiSelect
                label="Category"
                values={options.categories}
                selected={advancedFilters.category}
                onChange={(category) => onAdvancedFiltersChange({ ...advancedFilters, category })}
              />
              <FilterMultiSelect
                label="Make"
                values={options.makes}
                selected={advancedFilters.make}
                onChange={(make) => onAdvancedFiltersChange({ ...advancedFilters, make })}
              />
              <FilterMultiSelect
                label="Vehicle model"
                values={vehicleModels}
                selected={advancedFilters.model}
                onChange={(model) => onAdvancedFiltersChange({ ...advancedFilters, model })}
              />
              <FilterMultiSelect
                label="Color"
                values={options.colors}
                selected={advancedFilters.color}
                onChange={(color) => onAdvancedFiltersChange({ ...advancedFilters, color })}
              />
              <FilterMultiSelect
                label="Year"
                values={options.years.map(String)}
                selected={advancedFilters.year.map(String)}
                onChange={(year) => onAdvancedFiltersChange({ ...advancedFilters, year: year.map(Number) })}
              />
              <FilterSelect
                label="Electric vehicle"
                value={advancedFilters.electric}
                onChange={(electric) => onAdvancedFiltersChange({ ...advancedFilters, electric })}
                options={[
                  { value: "all", label: "All" },
                  { value: "yes", label: "Electric" },
                  { value: "no", label: "Not electric" },
                ]}
              />
            </div>
          </section>

          <section className="border-t border-border pt-5">
            <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
              Driver
            </p>
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
              {driverLevelEnabled ? (
                <FilterSelect
                  label="Driver level"
                  value={advancedFilters.level}
                  onChange={(level) => onAdvancedFiltersChange({ ...advancedFilters, level })}
                  options={[
                    { value: "all", label: "All levels" },
                    { value: "STANDARD", label: "Standard" },
                    { value: "PREFERRED", label: "Preferred" },
                    { value: "VIP", label: "VIP" },
                    { value: "ELITE", label: "Elite" },
                  ]}
                />
              ) : null}
              <FilterSelect
                label="Online status"
                value={advancedFilters.online}
                onChange={(online) => onAdvancedFiltersChange({ ...advancedFilters, online })}
                options={[
                  { value: "all", label: "All" },
                  { value: "online", label: "Online" },
                  { value: "offline", label: "Offline" },
                ]}
              />
              <FilterSelect
                label="Completed jobs"
                value={advancedFilters.jobs}
                onChange={(jobs) => onAdvancedFiltersChange({ ...advancedFilters, jobs })}
                options={[
                  { value: "all", label: "All" },
                  { value: "none", label: "No completed jobs" },
                  { value: "has", label: "Has completed jobs" },
                ]}
              />
              <FilterSelect
                label="Customer reviews"
                value={advancedFilters.reviews}
                onChange={(reviews) => onAdvancedFiltersChange({ ...advancedFilters, reviews })}
                options={[
                  { value: "all", label: "All" },
                  { value: "with", label: "With customer reviews" },
                  { value: "without", label: "Without customer reviews" },
                ]}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground">
      {label}
      <select className={selectClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function FilterMultiSelect({
  label,
  values,
  selected,
  onChange,
}: {
  label: string;
  values: string[];
  selected: string[];
  onChange: (value: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const summary =
    selected.length === 0 ? "All" : selected.length === 1 ? selected[0] : `${selected.length} selected`;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <button
        type="button"
        className={`${selectClass} flex items-center justify-between text-left`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="truncate">{summary}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {open ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-48 overflow-auto rounded-md border border-border bg-card p-2 shadow-lg">
          {values.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">No options</p>
          ) : (
            values.map((value) => {
              const checked = selected.includes(value);
              return (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-foreground hover:bg-muted/60"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(next) => {
                      if (next === true) onChange([...selected, value]);
                      else onChange(selected.filter((item) => item !== value));
                    }}
                  />
                  <span className="truncate">{value}</span>
                </label>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
