"use client";

import { useComplianceRefresh } from "@/lib/compliance/refresh-bus";
import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QuickActions } from "@/components/compliance/quick-actions";
import { EnforcementOffBanner } from "@/components/compliance/EnforcementOffBanner";
import { FleetSsotCounters } from "@/components/compliance/FleetSsotCounters";
import { COMPANY_LEGAL_NAME, LICENSED_VEHICLE_CAPACITY, TFL_OPERATOR_LICENCE } from "@/lib/compliance/company";
import { formatUkDateTime } from "@/lib/utils/uk-date";

type Overview = {
  drivers?: number;
  ready_drivers?: number;
  job_ready_drivers?: number;
  live_ready_legacy?: number;
  currently_compliant?: number;
  non_compliant_drivers?: number;
  needs_review_drivers?: number;
  expired_drivers?: number;
  expired_drivers_legacy?: number;
  open_complaints?: number;
  open_lost_found?: number;
  open_incidents?: number;
  verification_open?: number;
};

type Capacity = {
  registered_drivers?: number;
  approved_drivers?: number;
  online_drivers?: number;
  eligible_drivers?: number;
  live_eligible_legacy?: number;
  tfl_available_vehicles?: number;
  licensed_capacity?: number;
};

export default function ComplianceOverviewPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [ineligible, setIneligible] = useState<Array<{ booking_id: string; booking_reference: string | null; scheduled_at: string | null; reasons: string[] }>>([]);
  const [ineligibleLoaded, setIneligibleLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [refreshTick, setRefreshTick] = useState(0);
  useComplianceRefresh(() => setRefreshTick((tick) => tick + 1));
  useEffect(() => {
    void fetch("/api/admin/compliance/overview", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Failed to load overview");
        setOverview(payload.overview || {});
        setCapacity(payload.capacity || {});
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load overview"));
    void fetch("/api/admin/compliance/ineligible-bookings")
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (response.ok) setIneligible(payload.bookings || []);
        setIneligibleLoaded(true);
      })
      .catch(() => {
        setIneligible([]);
        setIneligibleLoaded(true);
      });
  }, [refreshTick]);

  const cards = [
    {
      label: "Drivers",
      value: overview?.drivers,
      href: "/drivers",
      note: "All live driver records.",
    },
    {
      label: "Job Ready",
      value: overview?.job_ready_drivers ?? overview?.ready_drivers,
      href: "/drivers",
      note: "Central engine: Approved / Active, legally compliant, and commercial photographs approved.",
    },
    {
      label: "Legacy can_receive_jobs",
      value: overview?.live_ready_legacy,
      href: "/drivers",
      note: "Installed-app compatibility flag. Job access uses Job Ready from the central engine.",
    },
    {
      label: "Currently compliant",
      value: overview?.currently_compliant,
      href: "/drivers",
      note: "Central currentlyCompliant, including drivers not yet Approved / Active.",
    },
    {
      label: "Expired (live view)",
      value: overview?.expired_drivers_legacy ?? overview?.expired_drivers,
      href: "/documents?filter=expired",
      note: "driver_compliance_v3 compliance_status = expired. This is not the central Non-Compliant count.",
    },
    {
      label: "Verification open",
      value: overview?.verification_open,
      href: "/documents?filter=needs_review",
      note: "Licence and vehicle verification rows that are not ok or exempt. Counted as documents, not unique drivers.",
    },
    {
      label: "Open complaints",
      value: overview?.open_complaints,
      href: "/compliance/complaints",
      note: "Open complaint cases.",
    },
    {
      label: "Open lost & found",
      value: overview?.open_lost_found,
      href: "/compliance/lost-found",
      note: "Open lost and found cases.",
    },
    {
      label: "Open incidents",
      value: overview?.open_incidents,
      href: "/compliance/incidents",
      note: "Open incident cases.",
    },
    {
      label: "TfL available vehicles",
      value: capacity?.tfl_available_vehicles,
      href: "/compliance/vehicles",
      note: "Vehicles with an open TfL availability period. Zero means no availability period is currently recorded.",
    },
  ] as const;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance Overview"
        subtitle={`${COMPANY_LEGAL_NAME} · Operator licence ${TFL_OPERATOR_LICENCE} · Licensed capacity ${capacity?.licensed_capacity || LICENSED_VEHICLE_CAPACITY} vehicles`}
      />
      <div className="px-4 sm:px-6 md:px-8 space-y-6">
        {error && (
          <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
        )}
        <EnforcementOffBanner />
        <FleetSsotCounters />
        <QuickActions />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <Link key={card.label} href={card.href}>
              <Card>
                <CardHeader className="p-4">
                  <CardTitle className="text-sm">{card.label}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 p-4 pt-0">
                  <p className="text-2xl font-bold">{card.value ?? "—"}</p>
                  <p className="text-xs text-muted-foreground">{card.note}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="text-sm font-semibold">Future bookings needing a new driver</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These upcoming journeys stay assigned. They are flagged because the current driver is no longer eligible.
          </p>
          {!ineligibleLoaded ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading flagged bookings…</p>
          ) : ineligible.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No future bookings are flagged.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {ineligible.map((booking) => (
                <Link
                  key={booking.booking_id}
                  href="/bookings"
                  className="block rounded-md border border-border p-3 text-sm hover:bg-muted"
                >
                  <p className="font-medium">{booking.booking_reference || "Booking"}</p>
                  <p className="text-muted-foreground">{booking.scheduled_at ? formatUkDateTime(booking.scheduled_at) : "Time not set"}</p>
                  {booking.reasons[0] && <p className="mt-1 break-words">{booking.reasons[0]}</p>}
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["/documents", "Documents"],
            ["/compliance/drivers", "Driver Register"],
            ["/compliance/vehicles", "Vehicle Register"],
            ["/reports", "Reports Centre"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="rounded-lg border border-border bg-card p-4 text-sm hover:bg-muted">
              {label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
