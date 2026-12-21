import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentOrg } from "@/lib/auth/org";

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

/** PostgREST `or` values must be quoted so commas, dots or parentheses in user input don't break parsing. */
function quoteFilterValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * One `or` group per search word (groups are ANDed), so "Cristian Manolache" matches
 * first + last name. Driver email is not in admin_booking_list, so it resolves to driver ids.
 */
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

function hasActiveFilters(filters: ListFilters): boolean {
  return Boolean(
    filters.bookingStatus ||
      filters.tripStatus ||
      filters.paymentStatus ||
      filters.cancelledBy
  );
}

type SegmentQuery<T> = {
  or: (filters: string) => T;
  neq: (column: string, value: string) => T;
};
type ListSegment = <T extends SegmentQuery<T>>(query: T) => T;

const NOT_CANCELLED: ListSegment = (q) =>
  q.neq("status", "CANCELLED").or("trip_status.is.null,trip_status.neq.CANCELLED");

/**
 * Table order after the pinned next-up block. Segments must stay disjoint and together
 * cover every booking, otherwise rows get duplicated or disappear from pagination.
 *
 * Ops order: next-up (paid upcoming) → unpaid/pending → cancelled → paid/completed history.
 * Cancelled sits before history so recent cancels are visible without paging to the end.
 */
const LIST_SEGMENTS: ListSegment[] = [
  (q) =>
    NOT_CANCELLED(q)
      .neq("status", "COMPLETED")
      .or("latest_payment_status.is.null,latest_payment_status.not.in.(succeeded,paid)"),
  (q) => q.or("status.eq.CANCELLED,trip_status.eq.CANCELLED"),
  (q) => NOT_CANCELLED(q).or("status.eq.COMPLETED,latest_payment_status.in.(succeeded,paid)"),
];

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
    const filters: ListFilters = {
      bookingStatus: readAllowed(searchParams.get("status"), BOOKING_STATUSES),
      tripStatus: readAllowed(searchParams.get("tripStatus"), TRIP_STATUSES),
      paymentStatus: readAllowed(searchParams.get("paymentStatus"), PAYMENT_STATUSES),
      cancelledBy: readAllowed(searchParams.get("cancelledBy"), CANCELLED_BY),
    };
    const filtered = hasActiveFilters(filters);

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

    const attachFlights = async (rows: BookingRow[], extra: BookingRow[] = []) => {
      const flightById = new Map<
        string,
        { flight_number_pickup: string | null; flight_number_return: string | null }
      >();
      const ids = [...new Set([...rows, ...extra].map((b) => b.id).filter(Boolean))];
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

      return rows.map((b) => {
        const f = flightById.get(b.id);
        return {
          ...b,
          flight_number_pickup: f?.flight_number_pickup ?? null,
          flight_number_return: f?.flight_number_return ?? null,
        };
      });
    };

    // ── Next up: paid + future (pinned top of table + strip) ───────────────
    let nextUpQuery = supabase
      .from("admin_booking_list")
      .select("*")
      .in("latest_payment_status", ["succeeded", "paid"])
      .gte("scheduled_at", new Date().toISOString())
      .not("status", "in", "(COMPLETED,CANCELLED)")
      .not("trip_status", "in", "(COMPLETED,CANCELLED)")
      .order("scheduled_at", { ascending: true })
      .limit(50);

    try {
      nextUpQuery = applyOrgFilter(nextUpQuery, !!isSuperAdmin, currentOrgId);
    } catch {
      return NextResponse.json(
        { error: "No organization context found" },
        { status: 400 }
      );
    }

    nextUpQuery = applySearch(nextUpQuery, searchFilters);

    const { data: nextUpRaw, error: nextUpError } = await nextUpQuery;
    if (nextUpError) console.error("NEXT UP ERROR:", nextUpError);
    const nextUp = filtered ? [] : ((nextUpRaw || []) as BookingRow[]);
    const nextUpIds = nextUp.map((b) => b.id);
    const nextUpIdSet = new Set(nextUpIds);

    if (filtered) {
      let query = supabase.from("admin_booking_list").select("*", { count: "exact" });
      try {
        query = applyOrgFilter(query, !!isSuperAdmin, currentOrgId);
      } catch {
        return NextResponse.json(
          { error: "No organization context found" },
          { status: 400 }
        );
      }
      query = applyListFilters(applySearch(query, searchFilters), filters);
      const offset = (page - 1) * pageSize;
      const cancelledOnly =
        filters.bookingStatus === "CANCELLED" ||
        filters.tripStatus === "CANCELLED" ||
        Boolean(filters.cancelledBy);
      const ordered = cancelledOnly
        ? query
            .order("cancelled_at", { ascending: false, nullsFirst: false })
            .order("updated_at", { ascending: false })
        : query
            .order("scheduled_at", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false });
      const { data, error, count } = await ordered.range(offset, offset + pageSize - 1);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      const rows = (data || []) as BookingRow[];
      const total = count || 0;
      return NextResponse.json({
        data: await attachFlights(rows, (nextUpRaw || []) as BookingRow[]),
        nextUp: await attachFlights((nextUpRaw || []) as BookingRow[]),
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      });
    }

    const segmentQuery = (segment: ListSegment, countOnly = false) => {
      let query = countOnly
        ? supabase.from("admin_booking_list").select("*", { count: "exact", head: true })
        : supabase.from("admin_booking_list").select("*");
      query = segment(applySearch(applyOrgFilter(query, !!isSuperAdmin, currentOrgId), searchFilters));
      if (nextUpIds.length > 0) {
        query = query.not("id", "in", `(${nextUpIds.join(",")})`);
      }
      return query;
    };

    const segmentCounts = await Promise.all(
      LIST_SEGMENTS.map((segment) => segmentQuery(segment, true))
    );
    const countError = segmentCounts.find((r) => r.error)?.error;
    if (countError) {
      return NextResponse.json({ error: countError.message }, { status: 500 });
    }
    const counts = segmentCounts.map((r) => r.count || 0);

    const total = nextUp.length + counts.reduce((sum, c) => sum + c, 0);
    const offset = (page - 1) * pageSize;

    const data: BookingRow[] = nextUp.slice(offset, offset + pageSize);
    let cursor = Math.max(0, offset - nextUp.length);

    for (let i = 0; i < LIST_SEGMENTS.length && data.length < pageSize; i++) {
      if (cursor >= counts[i]) {
        cursor -= counts[i];
        continue;
      }
      const need = pageSize - data.length;
      const isCancelledSegment = i === 1;
      let rowsQuery = segmentQuery(LIST_SEGMENTS[i]);
      rowsQuery = isCancelledSegment
        ? rowsQuery
            .order("cancelled_at", { ascending: false, nullsFirst: false })
            .order("updated_at", { ascending: false })
        : rowsQuery
            .order("scheduled_at", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false });
      const { data: rows, error: rowsError } = await rowsQuery.range(cursor, cursor + need - 1);
      if (rowsError) {
        return NextResponse.json({ error: rowsError.message }, { status: 500 });
      }
      data.push(...((rows || []) as BookingRow[]).filter((r) => !nextUpIdSet.has(r.id)));
      cursor = 0;
    }

    const withFlightRows = await attachFlights(data, nextUp);
    const withFlightNext = await attachFlights(nextUp);

    return NextResponse.json({
      data: withFlightRows,
      nextUp: withFlightNext,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (err) {
    console.error("CRASH:", err);
    return NextResponse.json({ error: "Server crash" }, { status: 500 });
  }
}
