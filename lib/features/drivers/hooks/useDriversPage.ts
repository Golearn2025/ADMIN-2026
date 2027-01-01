"use client";

import { useComplianceRefresh } from "@/lib/compliance/refresh-bus";
import { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import type { Driver } from "../drivers.types";
import { apiFetch } from "@/lib/api/apiClient";
import type { DriverFilterTab } from "../driverFilters";
import type { DriverListCounts, DriverListSort } from "../list-query";

export interface AdvancedFilters {
  category: string[];
  make: string[];
  model: string[];
  color: string[];
  year: number[];
  level: string;
  electric: string;
  online: string;
  jobs: string;
  reviews: string;
}

export type FleetToolbarFilters = {
  eligibility: string;
  compliance: string;
  documents: string;
  authority: string;
  vehicleClass: string;
};

const STORAGE_KEY = "vl-drivers-fleet-state";
const EMPTY_COUNTS: DriverListCounts = {
  all: 0,
  pending: 0,
  approved: 0,
  incomplete: 0,
  suspended: 0,
  inactive: 0,
  ready: 0,
  cannot_work: 0,
  active_ready: 0,
  active_not_ready: 0,
  missing_docs: 0,
  expired: 0,
};

const EMPTY_ADVANCED: AdvancedFilters = {
  category: [],
  make: [],
  model: [],
  color: [],
  year: [],
  level: "all",
  electric: "all",
  online: "all",
  jobs: "all",
  reviews: "all",
};

type StoredState = {
  searchInput: string;
  activeFilter: DriverFilterTab;
  toolbar: FleetToolbarFilters;
  page: number;
  pageSize: number;
  selectedDriverId: string | null;
  profileOpen: boolean;
  profileTab: string;
  scrollTop: number;
  sort: DriverListSort;
  direction: "asc" | "desc";
  advancedFilters: AdvancedFilters;
};

function readStoredState(): Partial<StoredState> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "{}") as Partial<StoredState>;
  } catch {
    return {};
  }
}

const EMPTY_TOOLBAR: FleetToolbarFilters = {
  eligibility: "all",
  compliance: "all",
  documents: "all",
  authority: "all",
  vehicleClass: "all",
};

export function useDriversPage() {
  const searchParams = useSearchParams();
  const stored = useRef<Partial<StoredState>>(readStoredState());
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(
    searchParams.get("driver") || (stored.current.profileOpen ? stored.current.selectedDriverId ?? null : null)
  );
  const [profileOpen, setProfileOpen] = useState(Boolean(stored.current.profileOpen));
  const [profileTab, setProfileTab] = useState(stored.current.profileTab || "details");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState(stored.current.searchInput || "");
  const [searchQuery, setSearchQuery] = useState(stored.current.searchInput || "");
  const [activeFilter, setActiveFilterState] = useState<DriverFilterTab>(stored.current.activeFilter || "all");
  const [toolbar, setToolbarState] = useState<FleetToolbarFilters>(stored.current.toolbar || EMPTY_TOOLBAR);
  const [page, setPage] = useState(stored.current.page || 1);
  const [pageSize, setPageSizeState] = useState(stored.current.pageSize || 20);
  const [total, setTotal] = useState(0);
  const [fleetTotal, setFleetTotal] = useState(0);
  const [counts, setCounts] = useState<DriverListCounts>(EMPTY_COUNTS);
  const [vehicleClasses, setVehicleClasses] = useState<string[]>([]);
  const [vehicleModels, setVehicleModels] = useState<string[]>([]);
  const [features, setFeatures] = useState({ driverCode: false, driverLevel: false });
  const [sort, setSortState] = useState<DriverListSort>(stored.current.sort || "name");
  const [direction, setDirection] = useState<"asc" | "desc">(stored.current.direction || "asc");
  const [advancedFilters, setAdvancedFiltersState] = useState<AdvancedFilters>({
    ...EMPTY_ADVANCED,
    ...(stored.current.advancedFilters || {}),
  });
  const restoredScroll = useRef(stored.current.scrollTop || 0);
  const searchReady = useRef(false);

  useEffect(() => {
    const driverId = new URLSearchParams(window.location.search).get("driver");
    if (driverId) {
      setSelectedDriverId(driverId);
      setProfileOpen(true);
    }
  }, []);

  useEffect(() => {
    if (!searchReady.current) {
      searchReady.current = true;
      return;
    }
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const persist = useCallback(
    (scrollTop?: number) => {
      const payload: StoredState = {
        searchInput,
        activeFilter,
        toolbar,
        page,
        pageSize,
        selectedDriverId,
        profileOpen,
        profileTab,
        scrollTop: scrollTop ?? restoredScroll.current,
        sort,
        direction,
        advancedFilters,
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    },
    [searchInput, activeFilter, toolbar, page, pageSize, selectedDriverId, profileOpen, profileTab, sort, direction, advancedFilters]
  );

  const fetchDrivers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        filter: ["all", "pending", "approved", "incomplete", "suspended", "inactive", "active_ready", "active_not_ready"].includes(activeFilter)
          ? activeFilter
          : "all",
        sort,
        direction,
        eligibility: toolbar.eligibility,
        compliance: toolbar.compliance || "all",
        documents: toolbar.documents,
        authority: toolbar.authority,
        vehicleClass: toolbar.vehicleClass,
        level: advancedFilters.level || "all",
        electric: advancedFilters.electric || "all",
        online: advancedFilters.online || "all",
        jobs: advancedFilters.jobs || "all",
        reviews: advancedFilters.reviews || "all",
      });
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (advancedFilters.category.length) params.set("category", advancedFilters.category.join(","));
      if (advancedFilters.make.length) params.set("make", advancedFilters.make.join(","));
      if (advancedFilters.model.length) params.set("model", advancedFilters.model.join(","));
      if (advancedFilters.color.length) params.set("color", advancedFilters.color.join(","));
      if (advancedFilters.year.length) params.set("year", advancedFilters.year.join(","));

      const response = await apiFetch(`/api/admin/drivers/list?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch drivers");
      const data = await response.json();
      setDrivers(data.drivers || []);
      setOrderedIds(data.orderedIds || []);
      setTotal(data.total || 0);
      setFleetTotal(data.fleetTotal || 0);
      setCounts(data.counts || EMPTY_COUNTS);
      setVehicleClasses(data.vehicleClasses || []);
      setVehicleModels(data.vehicleModels || []);
      setFeatures({
        driverCode: data.features?.driverCode === true,
        driverLevel: data.features?.driverLevel === true,
      });
      if (data.page && data.page !== page) setPage(data.page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, searchQuery, activeFilter, toolbar, advancedFilters, sort, direction]);

  useEffect(() => {
    void fetchDrivers();
  }, [fetchDrivers]);

  useEffect(() => {
    persist();
  }, [persist]);

  useComplianceRefresh(() => void fetchDrivers());

  useEffect(() => {
    const driverId = searchParams.get("driver");
    if (!driverId) return;
    setSelectedDriverId(driverId);
    const tab = searchParams.get("tab");
    if (tab) setProfileTab(tab);
    else if (searchParams.get("document")) setProfileTab("documents");
    setProfileOpen(true);
  }, [searchParams]);

  const openProfile = (id: string, tab = "details") => {
    setSelectedDriverId(id);
    setProfileTab(tab);
    setProfileOpen(true);
  };

  const closeProfile = () => {
    setProfileOpen(false);
  };

  const selectDriverForAction = (id: string) => {
    setSelectedDriverId(id);
  };

  const setActiveFilter = useCallback((value: DriverFilterTab) => {
    setActiveFilterState(value);
    setPage(1);
  }, []);
  const setToolbar = useCallback((value: FleetToolbarFilters) => {
    setToolbarState(value);
    setPage(1);
  }, []);
  const setPageSize = useCallback((value: number) => {
    setPageSizeState(value);
    setPage(1);
  }, []);
  const setAdvancedFilters = useCallback((value: AdvancedFilters) => {
    setAdvancedFiltersState(value);
    setPage(1);
  }, []);
  const setSort = useCallback((value: DriverListSort) => {
    setSortState((current) => {
      if (current === value) {
        setDirection((dir) => (dir === "asc" ? "desc" : "asc"));
      } else {
        setDirection("asc");
      }
      return value;
    });
    setPage(1);
  }, []);

  const resetFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setActiveFilterState("all");
    setToolbarState(EMPTY_TOOLBAR);
    setAdvancedFiltersState(EMPTY_ADVANCED);
    setSortState("name");
    setDirection("asc");
    setPage(1);
  };

  const filtersApplied =
    Boolean(searchInput.trim()) ||
    activeFilter !== "all" ||
    toolbar.eligibility !== "all" ||
    toolbar.documents !== "all" ||
    toolbar.authority !== "all" ||
    toolbar.vehicleClass !== "all" ||
    advancedFilters.category.length +
      advancedFilters.make.length +
      advancedFilters.model.length +
      advancedFilters.color.length +
      advancedFilters.year.length >
      0 ||
    advancedFilters.level !== "all" ||
    advancedFilters.electric !== "all" ||
    advancedFilters.online !== "all" ||
    advancedFilters.jobs !== "all" ||
    advancedFilters.reviews !== "all";

  return {
    drivers,
    orderedIds,
    selectedDriverId,
    profileOpen,
    profileTab,
    openProfile,
    closeProfile,
    selectDriverForAction,
    isLoading,
    error,
    searchInput,
    setSearchInput,
    activeFilter,
    setActiveFilter,
    toolbar,
    setToolbar,
    page,
    setPage,
    pageSize,
    setPageSize,
    total,
    fleetTotal,
    counts,
    vehicleClasses,
    vehicleModels,
    features,
    sort,
    direction,
    setSort,
    advancedFilters,
    setAdvancedFilters,
    restoredScroll,
    persistScroll: (scrollTop: number) => {
      restoredScroll.current = scrollTop;
      persist(scrollTop);
    },
    resetFilters,
    filtersApplied,
    refetch: fetchDrivers,
  };
}
