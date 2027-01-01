/**
 * Full document dossier for one driver. Counts describe the dossier only; job eligibility
 * always comes from the central SQL engine.
 */
import { isOptionalDocumentType, isPhotographStandardType, standardForDocumentType } from "@/lib/document-intelligence/document-standards";
import { REQUIRED_VEHICLE_PHOTO_SLOTS } from "@/lib/document-intelligence/photo-slots";
import { documentHasExpiry, documentLabel, isOptionalDocument } from "@/lib/features/documents/document-display";
import { londonTodayIso } from "@/lib/utils/uk-date";

export const DOSSIER_DRIVER_DOCUMENTS = ["driving_licence", "pco_licence", "proof_of_identity", "proof_of_address", "bank_statement"];
export const DOSSIER_VEHICLE_DOCUMENTS = ["phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook"];

export type DossierCategory = "driver" | "vehicle" | "photos" | "optional";
export type DossierSlotState = "approved" | "pending" | "missing" | "expired" | "rejected" | "exempt" | "optional_missing";
export type PhotoStatus = "Missing" | "Uploaded" | "Pending Visual Review" | "Approved" | "Rejected";

export const DOSSIER_CATEGORY_LABELS: Record<DossierCategory, string> = {
  driver: "Driver Documents",
  vehicle: "Vehicle Documents",
  photos: "Required Photographs",
  optional: "Optional Documents",
};

export const DOSSIER_STATE_LABELS: Record<DossierSlotState, string> = {
  approved: "Approved",
  pending: "Pending Review",
  missing: "Missing",
  expired: "Expired",
  rejected: "Rejected",
  exempt: "Exempt",
  optional_missing: "Not provided",
};

export function photoStatus(status: string | null | undefined, fileUrl: string | null | undefined): PhotoStatus {
  if (!fileUrl || status === "missing") return "Missing";
  const value = String(status || "").toLowerCase();
  if (value === "approved") return "Approved";
  if (value === "rejected" || value === "replacement_requested") return "Rejected";
  if (value === "pending" || value === "needs_review" || value === "in_review") return "Pending Visual Review";
  return "Uploaded";
}

export type DossierDocument = {
  documentId: string | null;
  documentType: string;
  vehicleId?: string | null;
  status?: string | null;
  fileUrl?: string | null;
  expiry?: string | null;
  createdAt?: string | null;
  replacesDocumentId?: string | null;
};

export type DossierVehicle = { id: string; plate?: string | null; motExempt?: boolean; motDue?: string | null };

export type DossierSlot = {
  key: string;
  documentType: string;
  documentId: string | null;
  vehicleId: string | null;
  category: DossierCategory;
  label: string;
  state: DossierSlotState;
  statusLabel: string;
  uploaded: boolean;
  required: boolean;
  expiry: string | null;
  note: string | null;
};

export type DossierCounts = {
  total: number;
  uploaded: number;
  approved: number;
  pending: number;
  missing: number;
  expired: number;
  rejected: number;
  exempt: number;
  optionalMissing: number;
  /** Required slots that apply now, and how many of them are approved. */
  applicable: number;
  complete: number;
};

export type DossierGroup = { id: string; label: string; counts: DossierCounts; slots: DossierSlot[] };

export type Dossier = {
  totals: DossierCounts;
  categories: DossierGroup[];
  vehicles: DossierGroup[];
  slots: DossierSlot[];
  historicalIgnored: number;
};

export function countSlots(slots: DossierSlot[]): DossierCounts {
  const count = (state: DossierSlotState) => slots.filter((slot) => slot.state === state).length;
  const applicable = slots.filter((slot) => slot.required && slot.state !== "exempt");
  return {
    total: slots.length,
    uploaded: slots.filter((slot) => slot.uploaded).length,
    approved: count("approved"),
    pending: count("pending"),
    missing: count("missing"),
    expired: count("expired"),
    rejected: count("rejected"),
    exempt: count("exempt"),
    optionalMissing: count("optional_missing"),
    applicable: applicable.length,
    complete: applicable.filter((slot) => slot.state === "approved").length,
  };
}

const slotKey = (type: string, vehicleId?: string | null) => `${vehicleId || "driver"}:${type}`;

export function buildDossier(input: {
  documents: DossierDocument[];
  vehicles: DossierVehicle[];
  today?: string;
  /** Extra slots that policy makes applicable for this driver. */
  extraRequired?: Array<{ documentType: string; vehicleId?: string | null }>;
}): Dossier {
  const today = input.today || londonTodayIso();
  const replaced = new Set(input.documents.map((doc) => doc.replacesDocumentId).filter(Boolean));
  const current = new Map<string, DossierDocument>();
  let historicalIgnored = 0;
  for (const doc of input.documents) {
    if (doc.documentType === "operator_licence") continue;
    const status = String(doc.status || "").toLowerCase();
    if ((doc.documentId && replaced.has(doc.documentId)) || ["replaced", "superseded", "archived"].includes(status)) {
      historicalIgnored += 1;
      continue;
    }
    const key = slotKey(doc.documentType, doc.vehicleId);
    const existing = current.get(key);
    if (!existing) {
      current.set(key, doc);
      continue;
    }
    if (existing.fileUrl && doc.fileUrl) historicalIgnored += 1;
    const newer = String(doc.createdAt || "") > String(existing.createdAt || "");
    if ((!existing.fileUrl && doc.fileUrl) || (doc.fileUrl && newer)) current.set(key, doc);
  }

  const slots: DossierSlot[] = [];
  const used = new Set<string>();
  const extra = new Set((input.extraRequired || []).map((item) => slotKey(item.documentType, item.vehicleId)));
  const licence = current.get(slotKey("driving_licence"));
  const licenceValid =
    Boolean(licence?.fileUrl) && licence?.status === "approved" && !(licence.expiry && licence.expiry.slice(0, 10) < today);

  const add = (type: string, category: DossierCategory, vehicle?: DossierVehicle) => {
    const key = slotKey(type, vehicle?.id);
    if (used.has(key)) return;
    used.add(key);
    const doc = current.get(key);
    const uploaded = Boolean(doc?.fileUrl);
    const status = String(doc?.status || "").toLowerCase();
    const photo = isPhotographStandardType(type);
    const known = Boolean(standardForDocumentType(type));
    const required = extra.has(key) || (known && !isOptionalDocumentType(type) && !isOptionalDocument(type));
    const isMot = type === "mot_certificate";
    const expiry = (isMot ? vehicle?.motDue || doc?.expiry : doc?.expiry)?.slice(0, 10) || null;
    let state: DossierSlotState;
    let note: string | null = null;
    if (isMot && vehicle?.motExempt) {
      state = "exempt";
      note = "MOT is not required yet";
    } else if (type === "proof_of_identity" && !uploaded && licenceValid && !extra.has(key)) {
      state = "exempt";
      note = "Covered by the approved driving licence";
    } else if (!uploaded) {
      state = required ? "missing" : "optional_missing";
    } else if (status === "rejected" || status === "replacement_requested") {
      state = "rejected";
    } else if (status === "expired" || (expiry && expiry < today && (documentHasExpiry(type) || type === "proof_of_identity"))) {
      state = "expired";
    } else {
      state = status === "approved" ? "approved" : "pending";
    }
    slots.push({
      key,
      documentType: type,
      documentId: doc?.documentId || null,
      vehicleId: vehicle?.id || null,
      category,
      label: documentLabel(type).replace(/ \(optional\)$/i, ""),
      state,
      statusLabel: photo ? photoStatus(doc?.status, doc?.fileUrl) : DOSSIER_STATE_LABELS[state],
      uploaded,
      required,
      expiry,
      note,
    });
  };

  for (const type of DOSSIER_DRIVER_DOCUMENTS) add(type, "driver");
  for (const vehicle of input.vehicles) for (const type of DOSSIER_VEHICLE_DOCUMENTS) add(type, "vehicle", vehicle);
  add("profile_photo", "photos");
  for (const vehicle of input.vehicles) for (const type of REQUIRED_VEHICLE_PHOTO_SLOTS) add(type, "photos", vehicle);
  add("electronic_counterpart", extra.has(slotKey("electronic_counterpart")) ? "driver" : "optional");
  for (const vehicle of input.vehicles) {
    add("hire_agreement", extra.has(slotKey("hire_agreement", vehicle.id)) ? "vehicle" : "optional", vehicle);
  }

  const candidates = [
    ...(input.extraRequired || []),
    ...[...current.values()].filter((doc) => doc.fileUrl),
  ];
  for (const item of candidates) {
    const vehicle = item.vehicleId ? input.vehicles.find((entry) => entry.id === item.vehicleId) : undefined;
    if (item.vehicleId && !vehicle) continue;
    const required = extra.has(slotKey(item.documentType, item.vehicleId));
    add(item.documentType, required ? (vehicle ? "vehicle" : "driver") : "optional", vehicle);
  }

  const group = (id: string, label: string, list: DossierSlot[]): DossierGroup => ({ id, label, counts: countSlots(list), slots: list });
  return {
    totals: countSlots(slots),
    categories: (Object.keys(DOSSIER_CATEGORY_LABELS) as DossierCategory[])
      .map((category) => group(category, DOSSIER_CATEGORY_LABELS[category], slots.filter((slot) => slot.category === category)))
      .filter((entry) => entry.slots.length > 0),
    vehicles: input.vehicles.map((vehicle) =>
      group(vehicle.id, vehicle.plate || "Vehicle", slots.filter((slot) => slot.vehicleId === vehicle.id))
    ),
    slots,
    historicalIgnored,
  };
}
