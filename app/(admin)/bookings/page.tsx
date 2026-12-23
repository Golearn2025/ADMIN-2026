"use client";

import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { DataTableShell } from "@/components/table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BookingViewTabs } from "@/components/bookings/booking-view-tabs";
import { defaultSort, type BookingView } from "@/lib/bookings/list-view";
import { Calendar, Plus } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { BookingExpandedRow } from "./booking-expanded-row";
import { getBookingColumns } from "./bookings.columns";
import { getBookingOpsTier, getBookingOpsTierMeta, getSoonestUpcomingBookingId } from "./bookings.utils";
import { NextUpStrip } from "./next-up-strip";
import type { Booking } from "./types";
import { apiFetch } from "@/lib/api/apiClient";

export default function BookingsPage() {
  const [searchValue, setSearchValue] = useState("");
  const debouncedSearch = useDeferredValue(searchValue);
  const [view, setView] = useState<BookingView>("today");
  const [bookingStatus, setBookingStatus] = useState("all");
  const [tripStatus, setTripStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [cancelledBy, setCancelledBy] = useState("all");
  const [sortKey, setSortKey] = useState(defaultSort("today").key);
  const [sortDir, setSortDir] = useState<"asc" | "desc">(defaultSort("today").dir);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [nextUp, setNextUp] = useState<Booking[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const onOpsRefresh = () => setRefreshTick((n) => n + 1);
    window.addEventListener("admin-bookings-refresh", onOpsRefresh);
    const timer = window.setInterval(() => setRefreshTick((n) => n + 1), 20000);
    return () => {
      window.removeEventListener("admin-bookings-refresh", onOpsRefresh);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const fetchBookings = async () => {
      if (bookings.length === 0) setIsLoading(true);
      try {
        const params = new URLSearchParams({
          page: page.toString(),
          pageSize: pageSize.toString(),
          search: debouncedSearch,
          view,
          sort: sortKey,
          dir: sortDir,
          status: bookingStatus,
          tripStatus,
          paymentStatus,
          cancelledBy,
        });

        const response = await apiFetch(`/api/admin/bookings?${params}`);
        const result = await response.json();

        if (response.ok) {
          setBookings(result.data);
          setNextUp(Array.isArray(result.nextUp) ? result.nextUp : []);
          setTotal(result.total);
        } else {
          console.error("Failed to fetch bookings:", result.error);
        }
      } catch (error) {
        console.error("Error fetching bookings:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchBookings();
  }, [
    page,
    pageSize,
    debouncedSearch,
    view,
    sortKey,
    sortDir,
    bookingStatus,
    tripStatus,
    paymentStatus,
    cancelledBy,
    refreshTick,
  ]);

  const soonestUpcomingId = useMemo(
    () => getSoonestUpcomingBookingId(nextUp),
    [nextUp]
  );
  const columns = useMemo(
    () => getBookingColumns(soonestUpcomingId),
    [soonestUpcomingId]
  );

  const changeView = (nextView: BookingView) => {
    const nextSort = defaultSort(nextView);
    setView(nextView);
    setSortKey(nextSort.key);
    setSortDir(nextSort.dir);
    setPage(1);
  };

  const changeSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key as typeof sortKey);
      setSortDir(key === "type" || key === "scheduled_at" ? "asc" : "asc");
    }
    setPage(1);
  };

  const focusBooking = (booking: Booking) => {
    setSearchValue(booking.reference);
    setPage(1);
    window.setTimeout(() => {
      const el = document.querySelector(`[data-booking-ref="${booking.reference}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 600);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="shrink-0">
        <PageHeader
          title="Bookings"
          subtitle="Today and upcoming by pickup time, then the full archive"
          actions={
            <Button asChild>
              <Link href="/jobs/new">
                <Plus className="h-4 w-4" />
                New Booking
              </Link>
            </Button>
          }
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-3 pb-3 pt-3 sm:px-4 md:px-6 md:pb-4">
        <div className="shrink-0">
          <BookingViewTabs view={view} onChange={changeView} />
        </div>
        {view !== "all" ? (
          <div className="shrink-0">
            <NextUpStrip
              bookings={nextUp}
              soonestUpcomingId={soonestUpcomingId}
              onSelect={focusBooking}
            />
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-hidden">
          <DataTableShell
            fillHeight
            columns={columns}
            rows={bookings}
            totalRows={total}
            isLoading={isLoading}
            searchValue={searchValue}
            onSearchChange={(value) => {
              setSearchValue(value);
              setPage(1);
            }}
            searchPlaceholder="Search reference, customer, driver, email, phone, address or plate..."
            sortKey={sortKey}
            sortDir={sortDir}
            onSortChange={changeSort}
            filters={
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
                <Select
                  value={bookingStatus}
                  onValueChange={(value) => {
                    setBookingStatus(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[170px]">
                    <SelectValue placeholder="Booking status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All booking status</SelectItem>
                    <SelectItem value="NEW">New</SelectItem>
                    <SelectItem value="PENDING_PAYMENT">Pending payment</SelectItem>
                    <SelectItem value="PAYMENT_FAILED">Payment failed</SelectItem>
                    <SelectItem value="AWAITING_INVOICE_PAYMENT">Awaiting invoice payment</SelectItem>
                    <SelectItem value="AWAITING_INVOICE_CONFIRM">Awaiting invoice confirm</SelectItem>
                    <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                    <SelectItem value="IN_PROGRESS">In progress</SelectItem>
                    <SelectItem value="COMPLETED">Completed</SelectItem>
                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={tripStatus}
                  onValueChange={(value) => {
                    setTripStatus(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[150px]">
                    <SelectValue placeholder="Trip status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All trip status</SelectItem>
                    <SelectItem value="PENDING">Pending</SelectItem>
                    <SelectItem value="ASSIGNED">Assigned</SelectItem>
                    <SelectItem value="ACCEPTED">Accepted</SelectItem>
                    <SelectItem value="EN_ROUTE">En route</SelectItem>
                    <SelectItem value="ARRIVED">Arrived</SelectItem>
                    <SelectItem value="STARTED">Started</SelectItem>
                    <SelectItem value="ONBOARD">Onboard</SelectItem>
                    <SelectItem value="IN_PROGRESS">In progress</SelectItem>
                    <SelectItem value="COMPLETED">Completed</SelectItem>
                    <SelectItem value="CANCELLED">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={paymentStatus}
                  onValueChange={(value) => {
                    setPaymentStatus(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[150px]">
                    <SelectValue placeholder="Payment" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All payments</SelectItem>
                    <SelectItem value="unpaid">Unpaid</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="succeeded">Succeeded</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                    <SelectItem value="canceled">Canceled</SelectItem>
                    <SelectItem value="refunded">Refunded</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={cancelledBy}
                  onValueChange={(value) => {
                    setCancelledBy(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[170px]">
                    <SelectValue placeholder="Cancelled by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Cancelled by anyone</SelectItem>
                    <SelectItem value="customer">Customer</SelectItem>
                    <SelectItem value="driver">Driver</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="unknown">Unknown</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            }
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            emptyIcon={Calendar}
            emptyTitle="No bookings found"
            emptyDescription="No bookings match your search or filters."
            getRowCanExpand={() => true}
            renderExpandedRow={(row) => <BookingExpandedRow booking={row} />}
            getRowLeadingBarClassName={(row) => {
              const tier = getBookingOpsTier(row);
              if (!tier) return undefined;
              const isSoonest = !!soonestUpcomingId && row.id === soonestUpcomingId;
              return getBookingOpsTierMeta(tier, { isSoonest }).rowClass;
            }}
          />
        </div>
      </div>
    </div>
  );
}
