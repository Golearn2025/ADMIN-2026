"use client";

import type { ComponentType } from "react";
import { DriverAvatar } from "./DriverAvatar";
import { DriverMetaRow } from "./DriverMetaRow";
import { DriverHeaderActions } from "./DriverHeaderActions";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  Mail,
  Phone,
  Building2,
  Ban,
  Star,
  Car,
  PoundSterling,
} from "lucide-react";
import { DriverWhatsAppButton } from "./DriverWhatsAppButton";
import { getTelHref } from "@/lib/utils/phone-links";
import { getDriverWorkStatus } from "@/lib/features/drivers/driverFilters";
import {
  formatDriverDisplayRating,
  isStartingDisplayRating,
  driverReviewCount,
} from "@/lib/features/drivers/display-rating";
import { driverLevelLabel, normalizeDriverLevel } from "@/lib/features/drivers/fleet-table";
import { formatGbp } from "@/lib/features/driver-payouts/money";

interface DriverDetailHeaderProps {
  driver: any;
  onRefresh?: () => void;
}

function StatTile({
  icon: Icon,
  iconClass,
  value,
  label,
  title,
}: {
  icon: ComponentType<{ className?: string }>;
  iconClass: string;
  value: string;
  label: string;
  title?: string;
}) {
  return (
    <div
      className="flex min-h-[4.25rem] min-w-0 flex-col justify-center rounded-lg border border-[#D6B25E]/15 bg-[#0B0F14]/40 px-2.5 py-2 md:min-h-[4.5rem] md:px-3"
      title={title}
    >
      <div className="flex items-center gap-1.5">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${iconClass}`} />
        <p className="truncate text-sm font-semibold text-foreground md:text-base">{value}</p>
      </div>
      <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground md:text-[11px]">{label}</p>
    </div>
  );
}

export function DriverDetailHeader({ driver, onRefresh }: DriverDetailHeaderProps) {
  const workStatus = getDriverWorkStatus(driver);
  const memberSince = driver.created_at
    ? new Date(driver.created_at).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : null;
  const reviewCount = driverReviewCount(driver.rating_count);
  const startingRating = isStartingDisplayRating(driver.rating_count);
  const ratingValue = formatDriverDisplayRating(driver.rating_average, driver.rating_count);
  const levelLabel = driver.chauffeur_level
    ? driverLevelLabel(normalizeDriverLevel(driver.chauffeur_level))
    : null;
  const earningsAvailable = driver.earnings_available === true && driver.earnings_pence != null;
  const earningsValue = earningsAvailable ? formatGbp(driver.earnings_pence) : "None";
  const earningsLabel = earningsAvailable
    ? driver.earnings_trip_count
      ? `${driver.earnings_trip_count} ${driver.earnings_trip_count === 1 ? "trip" : "trips"}`
      : "Earnings"
    : "No earnings yet";

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-3 shadow-lg md:p-5">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#D6B25E]/8 via-transparent to-transparent" />

      <div className="relative space-y-3 md:space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 md:gap-4">
            <DriverAvatar
              src={driver.profile_photo_url}
              alt={driver.full_name || "Driver"}
              fallback={driver.full_name || "Driver"}
              onlineStatus={driver.online_status}
            />

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-bold leading-tight text-foreground md:text-2xl">
                {driver.full_name || "Driver"}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground md:text-sm">
                {driver.driver_code ? (
                  <span className="font-medium text-[#D6B25E]">{driver.driver_code}</span>
                ) : null}
                {levelLabel ? <span>{levelLabel}</span> : null}
                {memberSince ? <span>Member since {memberSince}</span> : null}
              </p>

              <div className="mt-2 space-y-1 text-sm">
                {driver.email && (
                  <a
                    href={`mailto:${driver.email}`}
                    className="flex min-w-0 items-center gap-2 text-muted-foreground hover:text-foreground"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{driver.email}</span>
                  </a>
                )}
                {driver.phone && (
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={getTelHref(driver.phone) ?? `tel:${driver.phone}`}
                      className="flex items-center gap-2 text-muted-foreground hover:text-foreground"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      <span>{driver.phone}</span>
                    </a>
                    <DriverWhatsAppButton phone={driver.phone} />
                  </div>
                )}
                {driver.organization_name && (
                  <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{driver.organization_name}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 lg:max-w-[22rem] lg:justify-end">
            {driver.status === "approved" && (
              <Badge
                variant="default"
                className="h-7 gap-1 whitespace-nowrap border-green-500/20 bg-green-500/10 px-2.5 text-xs text-green-600"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Approved
              </Badge>
            )}
            <Badge
              variant="outline"
              className={`h-7 gap-1 whitespace-nowrap border px-2.5 text-xs ${workStatus.className}`}
            >
              {driver.eligibility_label === "Ready" || driver.fleet_job_eligibility === "Ready" ? (
                <CheckCircle className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              {workStatus.label}
            </Badge>
            {driver.status === "suspended" && (
              <Badge
                variant="secondary"
                className="h-7 gap-1 whitespace-nowrap border-yellow-500/20 bg-yellow-500/10 px-2.5 text-xs text-yellow-600"
              >
                <Ban className="h-3.5 w-3.5" />
                Suspended
              </Badge>
            )}
            {driver.status === "inactive" && (
              <Badge
                variant="outline"
                className="h-7 gap-1 whitespace-nowrap border-gray-500/20 bg-gray-500/10 px-2.5 text-xs text-gray-600"
              >
                <XCircle className="h-3.5 w-3.5" />
                Inactive
              </Badge>
            )}
            {!driver.status ||
            (driver.status !== "approved" &&
              driver.status !== "suspended" &&
              driver.status !== "inactive") ? (
              <Badge
                variant="secondary"
                className="h-7 gap-1 whitespace-nowrap border-blue-500/20 bg-blue-500/10 px-2.5 text-xs text-blue-600"
              >
                <Clock className="h-3.5 w-3.5" />
                Pending
              </Badge>
            ) : null}
          </div>
        </div>

        {(driver.status === "suspended" || driver.status === "inactive") && driver.status_reason ? (
          <p className="text-sm text-yellow-600 dark:text-yellow-500">{driver.status_reason}</p>
        ) : null}

        {onRefresh ? (
          <div className="hidden border-t border-border pt-3 md:block">
            <DriverHeaderActions driver={driver} onRefresh={onRefresh} />
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-2">
          <StatTile
            icon={Star}
            iconClass="text-yellow-500"
            value={ratingValue}
            label={
              startingRating
                ? "New · 0 reviews"
                : `${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`
            }
            title={
              startingRating
                ? "Starting display rating. No customer reviews yet."
                : undefined
            }
          />
          <StatTile
            icon={Car}
            iconClass="text-blue-500"
            value={String(Number(driver.total_vehicles || 0))}
            label={Number(driver.total_vehicles || 0) === 1 ? "Vehicle" : "Vehicles"}
          />
          <StatTile
            icon={PoundSterling}
            iconClass="text-green-500"
            value={earningsValue}
            label={earningsLabel}
            title={
              earningsAvailable
                ? "Total driver earnings from completed trips"
                : "No completed-trip earnings recorded for this driver"
            }
          />
        </div>

        <div className="border-t border-border pt-3">
          <DriverMetaRow
            onlineStatus={driver.online_status}
            lastOnlineAt={driver.last_online_at}
            lastDeviceLoginAt={driver.last_device_login_at}
            locationUpdatedAt={driver.location_updated_at}
          />
        </div>
      </div>
    </div>
  );
}
