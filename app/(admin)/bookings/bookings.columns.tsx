import { BookingActionsDropdown } from "@/components/bookings/booking-actions-dropdown";
import { VehiclePlateBadge } from "@/components/bookings/vehicle-plate-badge";
import { Badge } from "@/components/common/badge";
import { DataTableColumn } from "@/components/table";
import {
    formatBookingType,
    formatDuration,
    formatPrice,
    formatText,
    formatUkDateTime,
    getBookingOpsTier,
    getBookingOpsTierMeta,
    formatCancelledBy,
    getBookingTypeColor,
    getPaymentBadgeVariant,
    getStatusBadgeVariant,
    getTripStatusBadgeVariant,
    getVehicleCategoryVariant,
    isCancelledBooking,
    isPaidUpcomingBooking,
} from "./bookings.utils";
import { PickupCountdown } from "./pickup-countdown";
import type { Booking } from "./types";

export function getBookingColumns(soonestUpcomingId: string | null): DataTableColumn<Booking>[] {
  return [
  {
    key: "reference",
    header: "Reference",
    sortable: true,
    cell: (row) => (
      <div className="space-y-1" data-booking-ref={row.reference}>
        <div className="font-mono text-xs">{row.reference}</div>
        <div className="text-xs text-muted-foreground">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground/80">Booked</span>{" "}
          {formatUkDateTime(row.created_at)}
        </div>
      </div>
    ),
    width: "160px",
  },
  {
    key: "type",
    header: "Pickup",
    sortable: true,
    cell: (row) => {
      const opsTier = getBookingOpsTier(row);
      const isSoonest = !!soonestUpcomingId && row.id === soonestUpcomingId;
      const opsMeta = opsTier ? getBookingOpsTierMeta(opsTier, { isSoonest }) : null;
      return (
        <div className="space-y-1">
          {isPaidUpcomingBooking(row) && (
            <div className="flex flex-wrap items-center gap-2">
              <PickupCountdown scheduledAt={row.scheduled_at} />
              {opsMeta && (
                <Badge variant={opsMeta.badgeVariant} className="text-[10px]">
                  {opsMeta.label}
                </Badge>
              )}
            </div>
          )}
          {row.live_eta_label ? (
            <div
              className={`text-[11px] font-semibold ${
                row.live_eta_delta_min != null && row.live_eta_delta_min > 2
                  ? "text-red-500"
                  : "text-emerald-500"
              }`}
            >
              {row.live_eta_label}
            </div>
          ) : null}
          <div className="text-xs font-semibold text-amber-500">
            <span className="text-[10px] uppercase tracking-wide font-medium text-amber-600/80">Pickup</span>{" "}
            {formatUkDateTime(row.scheduled_at)}
          </div>
          <div className={`text-xs font-medium ${getBookingTypeColor(row.booking_type)}`}>
            {formatBookingType(row.booking_type)}
          </div>
        </div>
      );
    },
    width: "160px",
  },
  {
    key: "customer",
    header: "Customer",
    sortable: true,
    cell: (row) => (
      <div className="space-y-1">
        <div className="font-medium text-sm">
          {row.customer_first_name} {row.customer_last_name}
        </div>
        <div className="text-xs text-muted-foreground">{row.customer_phone}</div>
      </div>
    ),
  },
  {
    key: "route",
    header: "Route",
    cell: (row) => {
      const isHourly = row.booking_type === "hourly";
      const isDaily = row.booking_type === "daily";
      const isFleet = row.booking_type === "fleet";
      const hasPickup = !!row.pickup_address?.trim();
      const hasDropoff = !!row.dropoff_address?.trim();

      return (
        <div className="space-y-2 text-xs">
          {(hasPickup || hasDropoff) && (
            <>
              {hasPickup && (
                <div className="flex items-start gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-green-500 mt-0.5 flex-shrink-0" />
                  <span className="text-muted-foreground">{row.pickup_address}</span>
                </div>
              )}
              {hasDropoff && (
                <div className="flex items-start gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-red-500 mt-0.5 flex-shrink-0" />
                  <span className="text-muted-foreground">{row.dropoff_address}</span>
                </div>
              )}
            </>
          )}
          {!isHourly && !isDaily && !isFleet && (
            <div className="flex gap-2 text-xs pt-0.5">
              {row.distance_miles != null && (
                <span className="text-blue-500">{row.distance_miles} mi</span>
              )}
              {row.duration_min && (
                <span className="text-amber-500">{formatDuration(row.duration_min)}</span>
              )}
            </div>
          )}
          {isHourly && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-blue-500">{row.booked_hours}h booking</span>
            </div>
          )}
          {isDaily && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-amber-500">{row.booked_days} {row.booked_days === 1 ? 'day' : 'days'} booking</span>
            </div>
          )}
        </div>
      );
    },
  },
  {
    key: "vehicle",
    header: "Vehicle",
    cell: (row) => {
      return (
        <div className="space-y-1 text-xs">
          <Badge variant={getVehicleCategoryVariant(row.requested_vehicle_category_label)} className="text-xs">
            {row.requested_vehicle_category_label || "N/A"}
          </Badge>
          {row.requested_vehicle_display && (
            <div className="text-muted-foreground">
              {row.requested_vehicle_display}
            </div>
          )}
          {row.booking_type === "fleet" && row.fleet_size > 0 && (
            <div className="text-blue-500 font-semibold">
              {row.fleet_size} vehicles
            </div>
          )}
        </div>
      );
    },
  },
  {
    key: "driver",
    header: "Driver",
    sortable: true,
    cell: (row) => (
      <div className="flex flex-col items-center justify-center gap-1.5 text-center">
        <div
          className={
            row.driver_name
              ? "text-xs font-medium text-foreground"
              : "text-xs text-muted-foreground"
          }
        >
          {row.driver_name || "Unassigned"}
        </div>
        {row.vehicle_plate ? (
          <VehiclePlateBadge plate={row.vehicle_plate} />
        ) : row.driver_name ? (
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
            No plate
          </span>
        ) : null}
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    sortable: true,
    cell: (row) => (
      <div className="flex flex-col items-center gap-1 text-center">
        <Badge variant={getStatusBadgeVariant(row.status)} className="text-xs">
          {formatText(row.status) || "—"}
        </Badge>
        <Badge variant={getTripStatusBadgeVariant(row.trip_status)} className="text-[10px]">
          Trip: {formatText(row.trip_status) || "—"}
        </Badge>
        {isCancelledBooking(row) && (
          <span className="text-[10px] leading-tight text-muted-foreground">
            {formatCancelledBy(row.cancelled_by)}
          </span>
        )}
      </div>
    ),
    width: "150px",
  },
  {
    key: "payment",
    header: "Payment",
    sortable: true,
    cell: (row) => (
      <div className="flex flex-col items-center space-y-1">
        <div className="font-medium text-xs">
          {formatPrice(row.display_price_pence, row.latest_payment_currency)}
        </div>
        {row.latest_payment_status && (
          <Badge variant={getPaymentBadgeVariant(row.latest_payment_status)} className="text-xs">
            {formatText(row.latest_payment_status)}
          </Badge>
        )}
      </div>
    ),
    width: "120px",
  },
  {
    key: "actions",
    header: "",
    cell: (row) => <BookingActionsDropdown booking={row} />,
    width: "48px",
  },
];
}
