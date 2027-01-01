import { classifyBlocker } from "@/lib/eligibility/blocker-catalog";

export type BookingTripPhase = "pre_accept" | "pre_pickup" | "passenger_onboard" | "completed";

export type BookingEligibilityDecision = {
  allowOffer: boolean;
  allowAccept: boolean;
  allowStart: boolean;
  allowStatusUpdate: boolean;
  escalateDispatch: boolean;
  openIncident: boolean;
  blockReason: string | null;
};

const PRE_PICKUP = new Set(["ASSIGNED", "ACCEPTED", "EN_ROUTE", "ARRIVED", "STARTED"]);
const ONBOARD = new Set(["ONBOARD", "IN_PROGRESS"]);

export function bookingTripPhase(status: string | null | undefined): BookingTripPhase {
  const value = String(status || "").toUpperCase();
  if (value === "COMPLETED" || value === "CANCELLED") return "completed";
  if (ONBOARD.has(value)) return "passenger_onboard";
  if (PRE_PICKUP.has(value)) return "pre_pickup";
  return "pre_accept";
}

export function isLegalJobBlocker(reason: { code?: string; severity?: string; message?: string }) {
  return classifyBlocker(reason.code).category === "LEGAL";
}

export function isCommercialJobBlocker(reason: { code?: string; severity?: string; message?: string }) {
  return classifyBlocker(reason.code).category === "COMMERCIAL";
}

export function reasonBlocksPickup(reason: { code?: string; severity?: string; message?: string }) {
  return classifyBlocker(reason.code).blocksPickup;
}

export function decideBookingEligibilitySafety(input: {
  status?: string | null;
  jobEligible: boolean;
  legalBlocker: boolean;
  commercialBlocker: boolean;
}): BookingEligibilityDecision {
  const phase = bookingTripPhase(input.status);
  if (phase === "pre_accept") {
    const allowed = input.jobEligible;
    return {
      allowOffer: allowed,
      allowAccept: allowed,
      allowStart: false,
      allowStatusUpdate: false,
      escalateDispatch: false,
      openIncident: false,
      blockReason: allowed ? null : "Driver is not eligible for this job.",
    };
  }
  if (phase === "pre_pickup") {
    if (input.legalBlocker || !input.jobEligible) {
      return {
        allowOffer: false,
        allowAccept: false,
        allowStart: false,
        allowStatusUpdate: false,
        escalateDispatch: true,
        openIncident: true,
        blockReason: input.legalBlocker
          ? "A legal blocker prevents starting a non-compliant trip."
          : input.commercialBlocker
            ? "A commercial standard is not met before pickup."
            : "Driver is not eligible to start this job.",
      };
    }
    if (input.commercialBlocker) {
      return {
        allowOffer: false,
        allowAccept: false,
        allowStart: false,
        allowStatusUpdate: false,
        escalateDispatch: true,
        openIncident: true,
        blockReason: "A commercial standard is not met before pickup.",
      };
    }
    return {
      allowOffer: false,
      allowAccept: false,
      allowStart: true,
      allowStatusUpdate: true,
      escalateDispatch: false,
      openIncident: false,
      blockReason: null,
    };
  }
  if (phase === "passenger_onboard") {
    return {
      allowOffer: false,
      allowAccept: false,
      allowStart: true,
      allowStatusUpdate: true,
      escalateDispatch: input.legalBlocker || input.commercialBlocker,
      openIncident: input.legalBlocker,
      blockReason: input.legalBlocker
        ? "A legal issue appeared with the passenger onboard. The trip is not automatically authorised to continue; dispatch must resolve the incident safely."
        : null,
    };
  }
  return {
    allowOffer: false,
    allowAccept: false,
    allowStart: false,
    allowStatusUpdate: true,
    escalateDispatch: false,
    openIncident: false,
    blockReason: null,
  };
}
