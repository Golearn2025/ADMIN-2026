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
  const code = String(reason.code || "").toUpperCase();
  const message = String(reason.message || "").toLowerCase();
  if (code.includes("PHOTO") || message.includes("photograph") || message.includes("profile photo")) return false;
  if (code.includes("ASSESSMENT") || message.includes("assessment")) return false;
  if (message.includes("official driving licence")) return false;
  if (reason.severity === "info") return false;
  return true;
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
    if (input.legalBlocker) {
      return {
        allowOffer: false,
        allowAccept: false,
        allowStart: false,
        allowStatusUpdate: false,
        escalateDispatch: true,
        openIncident: true,
        blockReason: "A legal blocker prevents starting a non-compliant trip.",
      };
    }
    return {
      allowOffer: false,
      allowAccept: false,
      allowStart: !input.commercialBlocker,
      allowStatusUpdate: true,
      escalateDispatch: input.commercialBlocker,
      openIncident: input.commercialBlocker,
      blockReason: input.commercialBlocker ? "A commercial standard is not met before pickup." : null,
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
