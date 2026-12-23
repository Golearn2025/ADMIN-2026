import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentOrg } from "@/lib/auth/org";
import { londonDayBounds } from "@/lib/bookings/london-day";
import {
  defaultSort,
  LIVE_TRIP_STATUSES,
  readBookingView,
  readSortKey,
  SORT_COLUMNS,
  type BookingView,
} from "@/lib/bookings/list-view";
import { attachLiveEtaToBookings } from "@/lib/ops/live-eta";

type BookingRow = Record<string, unknown> & { id: string };

const SEARCH_COLUMNS = [
  "reference",
  "customer_first_name",
  "customer_last_name",
  "customer_email",
  "customer_phone",
  "driver_name",
  "driver_phone",
  "pickup_address",
  "dropoff_address",
  "vehicle_plate",
] as const;

const BOOKING_STATUSES = new Set([
  "NEW",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "PENDING_PAYMENT",
  "PAYMENT_FAILED",
  "AWAITING_INVOICE_PAYMENT",
  "AWAITING_INVOICE_CONFIRM",
]);

const TRIP_STATUSES = new Set([
  "PENDING",
  "ASSIGNED",
  "ACCEPTED",
  "EN_ROUTE",
  "ARRIVED",
  "STARTED",
  "ONBOARD",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);

const PAYMENT_STATUSES = new Set([
  "unpaid",
  "pending",
  "succeeded",
  "failed",
  "refunded",
  "canceled",
]);

const CANCELLED_BY = new Set(["customer", "driver", "admin", "unknown"]);

function quoteFilterValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

async function buildSearchFilters(
  supabase: Awaited<ReturnType<typeof createClient>>,
  search: string
): Promise<string[]> {
  const words = search.trim().split(/\s+/).filter(Boolean).slice(0, 5);

  return Promise.all(
    words.map(async (word) => {
      const pattern = quoteFilterValue(`%${word}%`);
      const clauses: string[] = SEARCH_COLUMNS.map((col) => `${col}.ilike.${pattern}`);

      const { data: drivers } = await supabase
        .from("drivers")
        .select("id")
        .ilike("email", `%${word}%`)
        .limit(50);
      const driverIds = (drivers || []).map((d) => d.id);
      if (driverIds.length) clauses.push(`assigned_driver_id.in.(${driverIds.join(",")})`);

      return clauses.join(",");
    })
  );
}

function applySearch<T extends { or: (filters: string) => T }>(query: T, filters: string[]): T {
  return filters.reduce((q, f) => q.or(f), query);
}

type FilterableQuery<T> = {
  or: (filters: string) => T;
  eq: (column: string, value: string) => T;
  neq: (column: string, value: string) => T;
  is: (column: string, value: null) => T;
  gte: (column: string, value: string) => T;
  lt: (column: string, value: string) => T;
  in: (column: string, values: string[]) => T;
  not: (column: string, operator: string, value: string) => T;
};

type ListFilters = {
  bookingStatus: string;
  tripStatus: string;
  paymentStatus: string;
  cancelledBy: string;
};

function readAllowed(value: string | null, allowed: Set<string>): string {
  if (!value || value === "all") return "";
  return allowed.has(value) ? value : "";
}

function applyListFilters<T extends FilterableQuery<T>>(query: T, filters: ListFilters): T {
  let next = query;
  if (filters.bookingStatus) next = next.eq("status", filters.bookingStatus);
  if (filters.tripStatus) next = next.eq("trip_status", filters.tripStatus);
  if (filters.paymentStatus === "unpaid") {
    next = next.is("latest_payment_status", null);
  } else if (filters.paymentStatus) {
    next = next.eq("latest_payment_status", filters.paymentStatus);
  }
  if (filters.cancelledBy === "unknown") {
    next = next
      .is("cancelled_by", null)
      .or("status.eq.CANCELLED,trip_status.eq.CANCELLED");
  } else if (filters.cancelledBy) {
    next = next.eq("cancelled_by", filters.cancelledBy);
  }
  return next;
}

function applyOpenJobs<T extends FilterableQuery<T>>(query: T): T {
  return query
    .not("status", "in", "(COMPLETED,CANCELLED)")
    .or("trip_status.is.null,trip_status.not.in.(COMPLETED,CANCELLED)");
}

function applyViewFilter<T extends FilterableQuery<T>>(
  query: T,
  view: BookingView,
  startIso: string,
  endIso: string
): T {
  if (view === "all") return query;
  if (view === "upcoming") {
    return applyOpenJobs(query).gte("scheduled_at", endIso);
  }
  return query.or(
    [
      `and(scheduled_at.gte.${startIso},scheduled_at.lt.${endIso})`,
      `and(scheduled_at.lt.${startIso},status.not.in.(COMPLETED,CANCELLED),or(trip_status.is.null,trip_status.not.in.(COMPLETED,CANCELLED)))`,
      `trip_status.in.(${LIVE_TRIP_STATUSES.join(",")})`,
    ].join(",")
  );
}

function applyOrgFilter<T extends { eq: (col: string, val: string) => T }>(
  query: T,
  isSuperAdmin: boolean,
  currentOrgId: string | null
): T {
  if (isSuperAdmin) {
    if (currentOrgId) return query.eq("organization_id", currentOrgId);
    return query;
  }
  if (!currentOrgId) {
    throw new Error("NO_ORG");
  }
  return query.eq("organization_id", currentOrgId);
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);

    let page = parseInt(searchParams.get("page") || "1");
    let pageSize = parseInt(searchParams.get("pageSize") || "20");
    const search = searchParams.get("search") || "";
    const view = readBookingView(searchParams.get("view"));
    const requestedSort = readSortKey(searchParams.get("sort"));
    const requestedDir = searchParams.get("dir") === "desc" ? "desc" : searchParams.get("dir") === "asc" ? "asc" : "";
    const fallbackSort = defaultSort(view);
    const sortKey = requestedSort || fallbackSort.key;
    const sortDir = requestedDir || fallbackSort.dir;
    const filters: ListFilters = {
      bookingStatus: readAllowed(searchParams.get("status"), BOOKING_STATUSES),
      tripStatus: readAllowed(searchParams.get("tripStatus"), TRIP_STATUSES),
      paymentStatus: readAllowed(searchParams.get("paymentStatus"), PAYMENT_STATUSES),
      cancelledBy: readAllowed(searchParams.get("cancelledBy"), CANCELLED_BY),
    };

    if (page < 1) page = 1;
    if (pageSize < 1 || pageSize > 100) pageSize = 20;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentOrgId = await getCurrentOrg(supabase, user.id);
    const { data: isSuperAdmin } = await supabase.rpc(
      "get_user_super_admin_status",
      { user_id: user.id }
    );

    const searchFilters = search ? await buildSearchFilters(supabase, search) : [];
    const { startIso, endIso } = londonDayBounds();

    const attachFlights = async (rows: BookingRow[]) => {
      const flightById = new Map<
        string,
        { flight_number_pickup: string | null; flight_number_return: string | null }
      >();
      const ids = [...new Set(rows.map((b) => b.id).filter(Boolean))];
      if (ids.length > 0) {
        const { data: extras } = await supabase
          .from("admin_booking_extras")
          .select("booking_id, flight_number_pickup, flight_number_return")
          .in("booking_id", ids);
        for (const row of extras || []) {
          const pickup =
            typeof row.flight_number_pickup === "string" && row.flight_number_pickup.trim()
              ? row.flight_number_pickup.trim()
              : null;
          const ret =
            typeof row.flight_number_return === "string" && row.flight_number_return.trim()
              ? row.flight_number_return.trim()
              : null;
          flightById.set(row.booking_id, {
            flight_number_pickup: pickup,
            flight_number_return: ret,
          });
        }
      }

      const withFlights = rows.map((b) => {
        const f = flightById.get(b.id);
        return {
          ...b,
          flight_number_pickup: f?.flight_number_pickup ?? null,
          flight_number_return: f?.flight_number_return ?? null,
        };
      });
      return attachLiveEtaToBookings(withFlights);
    };

    let query = supabase.from("admin_booking_list").select("*", { count: "exact" });
    try {
      query = applyOrgFilter(query, !!isSuperAdmin, currentOrgId);
    } catch {
      return NextResponse.json(
        { error: "No organization context found" },
        { status: 400 }
      );
    }

    query = applyViewFilter(query, view, startIso, endIso);
    query = applyListFilters(applySearch(query, searchFilters), filters);

    const offset = (page - 1) * pageSize;
    const { data, error, count } = await query
      .order(SORT_COLUMNS[sortKey], { ascending: sortDir === "asc", nullsFirst: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = (data || []) as BookingRow[];
    const total = count || 0;

    let nextUp: BookingRow[] = [];
    if (view !== "all") {
      let nextUpQuery = supabase
        .from("admin_booking_list")
        .select("*")
        .in("latest_payment_status", ["succeeded", "paid"]);
      try {
        nextUpQuery = applyOrgFilter(nextUpQuery, !!isSuperAdmin, currentOrgId);
      } catch {
        return NextResponse.json(
          { error: "No organization context found" },
          { status: 400 }
        );
      }
      nextUpQuery = applyViewFilter(nextUpQuery, view, startIso, endIso);
      nextUpQuery = applySearch(nextUpQuery, searchFilters);
      const { data: nextUpRaw, error: nextUpError } = await nextUpQuery
        .order("scheduled_at", { ascending: true, nullsFirst: false })
        .limit(20);
      if (nextUpError) console.error("NEXT UP ERROR:", nextUpError);
      nextUp = (nextUpRaw || []) as BookingRow[];
    }

    return NextResponse.json({
      data: await attachFlights(rows),
      nextUp: await attachFlights(nextUp),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      view,
      sort: sortKey,
      dir: sortDir,
    });
  } catch (err) {
    console.error("CRASH:", err);
    return NextResponse.json({ error: "Server crash" }, { status: 500 });
  }
}
