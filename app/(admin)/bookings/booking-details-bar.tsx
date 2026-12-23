import Link from "next/link";
import { Badge } from "@/components/common/badge";
import { VehiclePlateBadge } from "@/components/bookings/vehicle-plate-badge";
import { Car, CheckCircle, CreditCard, DollarSign, Mail, Phone, Plane, XCircle } from "lucide-react";
import {
  formatCancelledBy,
  formatUkDateTime,
  getVehicleCategoryVariant,
  isCancelledBooking,
} from "./bookings.utils";
import type { Booking } from "./types";

interface BookingDetailsBarProps {
  booking: Booking;
}

const getPaymentStatusVariant = (status?: string): "success" | "warning" | "error" | "neutral" => {
  if (!status) return "neutral";
  const statusLower = status.toLowerCase();
  if (statusLower === "succeeded" || statusLower === "paid") return "success";
  if (statusLower === "pending" || statusLower === "processing") return "warning";
  if (statusLower === "failed" || statusLower === "canceled") return "error";
  if (statusLower === "refunded") return "neutral";
  return "neutral";
};

export function BookingDetailsBar({ booking }: BookingDetailsBarProps) {
  const flightPickup = booking.flight_number_pickup?.trim() || null;
  const flightReturn = booking.flight_number_return?.trim() || null;
  const liveEta = booking.live_eta_label?.trim() || null;

  return (
    <div className="flex flex-wrap gap-2">
      {/* Customer Email */}
      {booking.customer_email && (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <Mail className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
            <span className="text-muted-foreground">{booking.customer_email}</span>
          </div>
        </div>
      )}

      {/* Customer phone (when present on list row) */}
      {booking.customer_phone && (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <Phone className="w-3.5 h-3.5 text-sky-500 flex-shrink-0" />
            <span className="font-medium">{booking.customer_phone}</span>
          </div>
        </div>
      )}

      {liveEta ? (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Live ETA:</span>
            <span
              className={`font-semibold ${
                booking.live_eta_delta_min != null && booking.live_eta_delta_min > 2
                  ? "text-red-500"
                  : "text-emerald-500"
              }`}
            >
              {liveEta}
            </span>
          </div>
        </div>
      ) : null}

      {/* Flight number(s) */}
      {(flightPickup || flightReturn) && (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <Plane className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
            <span className="text-muted-foreground">Flight:</span>
            {flightPickup && (
              <span className="font-mono font-semibold tracking-wide">{flightPickup}</span>
            )}
            {flightReturn && (
              <>
                <span className="text-muted-foreground">· Return:</span>
                <span className="font-mono font-semibold tracking-wide">{flightReturn}</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Driver Phone */}
      {booking.driver_phone && (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <Phone className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />
            <span className="font-medium">{booking.driver_phone}</span>
          </div>
        </div>
      )}

      {/* Vehicle - Requested */}
      <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
        <div className="flex items-center gap-2 text-xs">
          <Car className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
          <span className="text-muted-foreground">Requested:</span>
          <Badge variant={getVehicleCategoryVariant(booking.requested_vehicle_category_label)} className="text-xs py-0 h-5">
            {booking.requested_vehicle_category_label || "N/A"}
          </Badge>
          {booking.requested_vehicle_display && (
            <span className="font-medium">{booking.requested_vehicle_display}</span>
          )}
        </div>
      </div>

      {/* Vehicle - Assigned */}
      {(booking.vehicle_make_model || booking.vehicle_plate) && (
        <div className="bg-card border border-border/50 rounded-lg px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <Car className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
            <span className="text-muted-foreground">Vehicle</span>
            {booking.vehicle_make_model && (
              <span className="font-medium text-foreground">
                {booking.vehicle_make_model}
              </span>
            )}
            {booking.vehicle_plate && (
              <VehiclePlateBadge plate={booking.vehicle_plate} />
            )}
          </div>
        </div>
      )}

      {isCancelledBooking(booking) && (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <XCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
            <span className="font-medium">{formatCancelledBy(booking.cancelled_by)}</span>
            {booking.cancelled_at && (
              <span className="text-muted-foreground">{formatUkDateTime(booking.cancelled_at)}</span>
            )}
            {booking.cancel_reason && (
              <span className="text-muted-foreground">· {booking.cancel_reason}</span>
            )}
          </div>
        </div>
      )}

      {/* Payment Details */}
      {booking.latest_payment_status && (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <CreditCard className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
            <Badge variant={getPaymentStatusVariant(booking.latest_payment_status)} className="text-xs py-0 h-5">
              {booking.latest_payment_status}
            </Badge>
          </div>
        </div>
      )}

      <Link
        href={`/trip-replay/${booking.id}`}
        className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm text-xs font-medium text-primary hover:underline"
      >
        Trip replay
      </Link>

      {/* Pricing Source */}
      {booking.pricing_source && (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            <DollarSign className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
            <span className="text-muted-foreground">Pricing:</span>
            <span className="font-medium">{booking.pricing_source}</span>
          </div>
        </div>
      )}

      {/* Financial Snapshot */}
      {booking.has_financial_snapshot !== undefined && (
        <div className="bg-card border border-border/50 rounded px-3 py-1.5 shadow-sm">
          <div className="flex items-center gap-2 text-xs">
            {booking.has_financial_snapshot ? (
              <CheckCircle className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
            )}
            <span className="text-muted-foreground">Financial:</span>
            <Badge variant={booking.has_financial_snapshot ? "success" : "neutral"} className="text-xs py-0 h-5">
              {booking.has_financial_snapshot ? "Snapshot" : "No snapshot"}
            </Badge>
          </div>
        </div>
      )}
    </div>
  );
}
