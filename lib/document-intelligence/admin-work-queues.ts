import { createAdminClient } from "@/lib/supabase/admin";
import { londonToday } from "@/lib/compliance/mot-due";
import { evaluateAutoApproval, type AutoApprovalContext } from "./auto-approval-evaluator";
import { looksUnreadable, normalizeDateValue, normaliseComparable } from "./normalize";
import { normalizeIdentity } from "./auto-review";
import type { ShadowException } from "./shadow/types";
import type { StructuredFields } from "./types";

export const ADMIN_WORK_QUEUES = [
  "AUTO_APPROVED",
  "ADMIN_REVIEW",
  "DRIVER_ACTION",
  "OFFICIAL_VERIFICATION",
  "SYSTEM_ISSUES",
  "OPTIONAL_OR_OCR_LIMITATION",
  "PHOTO_APPROVAL",
  "HISTORICAL_CONTRADICTION",
] as const;

export type AdminWorkQueue = (typeof ADMIN_WORK_QUEUES)[number];

export type AdminWorkQueueRow = {
  documentId: string;
  driverId: string | null;
  vehicleId: string | null;
  driverCode: string | null;
  documentType: string;
  entityType: "driver_document" | "vehicle_document" | "profile_photo";
  status: string | null;
  fileUrl: string | null;
  mimeType: string | null;
  lane: string;
  queues: AdminWorkQueue[];
  primaryQueue: AdminWorkQueue;
  reasons: string[];
  officialVerificationOutstanding: boolean;
  historicalContradiction: boolean;
  ocrLimitation: boolean;
};

type Json = Record<string, unknown>;

const PHOTO_TYPES = new Set([
  "profile_photo",
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_exterior_side",
  "vehicle_photo_interior",
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
]);

function text(value: unknown) {
  if (value == null) return null;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const joined = [record.line1, record.address, record.formatted, record.postcode]
      .map((part) => (part == null ? "" : String(part).trim()))
      .filter(Boolean)
      .join(", ");
    return joined || null;
  }
  const next = String(value).trim();
  return next && next !== "[object Object]" ? next : null;
}

function fieldsOf(row: Json | undefined): StructuredFields {
  const raw = (row?.fields || {}) as Record<string, unknown>;
  const next: StructuredFields = {};
  for (const [key, value] of Object.entries(raw)) next[key] = value == null ? null : String(value);
  return next;
}

function parseExceptions(fields: StructuredFields): ShadowException[] {
  try {
    const parsed = JSON.parse(fields._exceptions || "[]");
    return Array.isArray(parsed) ? (parsed as ShadowException[]) : [];
  } catch {
    return [];
  }
}

function iso(value: string | null | undefined) {
  if (!value) return null;
  return normalizeDateValue(value) || (/^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);
}

function present(fields: StructuredFields, key: string) {
  const value = fields[key];
  return Boolean(value && String(value).trim() && !looksUnreadable(String(value)));
}

async function fetchAll(table: string, columns: string, filter?: { column: string; like: string }) {
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const rows: any[] = [];
  for (let from = 0; from < 40000; from += 1000) {
    let query = supabase.from(table).select(columns).range(from, from + 999);
    if (filter) query = query.like(filter.column, filter.like);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

function contradictions(confirmed: StructuredFields, ocr: StructuredFields) {
  return Object.keys(confirmed).filter((key) => {
    if (key.startsWith("_") || !confirmed[key] || !ocr[key]) return false;
    const left = key === "licence_number" ? normalizeIdentity(confirmed[key]) : normaliseComparable(confirmed[key], key);
    const right = key === "licence_number" ? normalizeIdentity(ocr[key]) : normaliseComparable(ocr[key], key);
    return Boolean(left && right && left !== right);
  });
}

function queuesForRow(input: {
  photo: boolean;
  pending: boolean;
  approved: boolean;
  autoApproved: boolean;
  lane: string;
  official: boolean;
  historical: boolean;
  systemIssue: boolean;
  ocrLimitation: boolean;
}): { queues: AdminWorkQueue[]; primary: AdminWorkQueue } {
  const queues: AdminWorkQueue[] = [];
  if (input.photo && input.pending) queues.push("PHOTO_APPROVAL");
  if (input.autoApproved) queues.push("AUTO_APPROVED");
  if (input.historical) queues.push("HISTORICAL_CONTRADICTION");
  if (input.official) queues.push("OFFICIAL_VERIFICATION");
  if (input.ocrLimitation || input.lane === "optional_or_ocr_limitation") queues.push("OPTIONAL_OR_OCR_LIMITATION");
  if (input.systemIssue) queues.push("SYSTEM_ISSUES");
  if (input.pending && input.lane === "driver_action") queues.push("DRIVER_ACTION");
  if (
    input.pending &&
    !input.photo &&
    input.lane !== "driver_action" &&
    input.lane !== "optional_or_ocr_limitation" &&
    !input.systemIssue
  ) {
    queues.push("ADMIN_REVIEW");
  }
  if (input.pending && input.lane === "admin_decision" && !queues.includes("ADMIN_REVIEW") && !input.photo) {
    queues.push("ADMIN_REVIEW");
  }

  const order: AdminWorkQueue[] = [
    "PHOTO_APPROVAL",
    "SYSTEM_ISSUES",
    "DRIVER_ACTION",
    "OPTIONAL_OR_OCR_LIMITATION",
    "HISTORICAL_CONTRADICTION",
    "ADMIN_REVIEW",
    "OFFICIAL_VERIFICATION",
    "AUTO_APPROVED",
  ];
  const primary = order.find((queue) => queues.includes(queue)) || (input.approved ? "AUTO_APPROVED" : "ADMIN_REVIEW");
  return { queues: [...new Set(queues)], primary };
}

export async function loadAdminWorkQueues(filters: { queue?: string; page?: number; pageSize?: number } = {}) {
  const today = londonToday();
  const [driverDocs, vehicleDocs, fieldSets, drivers, register, vehicles, autoAudits, autoJobs] = await Promise.all([
    fetchAll("driver_documents", "id, driver_id, document_type, status, file_url, mime_type, licence_number, issuing_authority, expiry_date"),
    fetchAll("vehicle_documents", "id, vehicle_id, document_type, status, file_url, mime_type, licence_number, issuing_authority, expiry_date"),
    fetchAll("document_field_sets", "document_id, driver_id, vehicle_id, document_type, layer, fields"),
    fetchAll("drivers", "id, driver_code, first_name, last_name, profile_photo_status, profile_photo_url"),
    fetchAll("compliance_driver_register", "driver_id, date_of_birth, address, postcode"),
    fetchAll("vehicles", "id, driver_id, license_plate, year"),
    fetchAll("document_field_audit", "document_id, new_value, created_at", {
      column: "new_value",
      like: "auto_approval:%",
    }),
    fetchAll("document_auto_review_jobs", "document_id, status"),
  ]);

  const autoApprovedIds = new Set([
    ...autoAudits
      .filter((row: Json) => String(row.new_value || "").startsWith("auto_approval:"))
      .map((row: Json) => String(row.document_id)),
    ...autoJobs.filter((row: Json) => row.status === "approved").map((row: Json) => String(row.document_id)),
  ]);
  const driverById = new Map(drivers.map((row: Json) => [String(row.id), row]));
  const registerByDriver = new Map(register.map((row: Json) => [String(row.driver_id), row]));
  const vehicleById = new Map(vehicles.map((row: Json) => [String(row.id), row]));
  const vehicleByDriver = new Map<string, Json>();
  for (const row of vehicles) {
    if (row.driver_id && !vehicleByDriver.has(String(row.driver_id))) vehicleByDriver.set(String(row.driver_id), row);
  }
  const layers = new Map<string, Record<string, Json>>();
  for (const row of fieldSets) {
    if (!row.document_id) continue;
    const id = String(row.document_id);
    if (!layers.has(id)) layers.set(id, {});
    layers.get(id)![String(row.layer)] = row;
  }

  const docs: Array<Json & { entityType: "driver_document" | "vehicle_document"; vehicleId: string | null }> = [
    ...driverDocs.map((row: Json) => ({ ...row, entityType: "driver_document" as const, vehicleId: null })),
    ...vehicleDocs.map((row: Json) => {
      const vehicle = vehicleById.get(String(row.vehicle_id));
      return {
        ...row,
        entityType: "vehicle_document" as const,
        driver_id: vehicle?.driver_id || null,
        vehicleId: text(row.vehicle_id),
      };
    }),
  ];

  const ocrByDriverType = new Map<string, StructuredFields>();
  const ocrByVehicleType = new Map<string, StructuredFields>();
  for (const doc of docs) {
    const ocr = fieldsOf(layers.get(String(doc.id))?.ocr_extracted);
    if (!Object.keys(ocr).length) continue;
    if (doc.driver_id) ocrByDriverType.set(`${doc.driver_id}:${doc.document_type}`, ocr);
    if (doc.vehicleId) ocrByVehicleType.set(`${doc.vehicleId}:${doc.document_type}`, ocr);
  }

  const rows: AdminWorkQueueRow[] = [];
  for (const doc of docs) {
    if (!doc.file_url) continue;
    const documentId = String(doc.id);
    const driverId = text(doc.driver_id);
    const vehicleId = text(doc.vehicleId);
    const vehicle = (vehicleId && vehicleById.get(vehicleId)) || (driverId && vehicleByDriver.get(driverId)) || null;
    const driver = driverId ? driverById.get(driverId) : null;
    const profile = driverId ? registerByDriver.get(driverId) : null;
    const ocr = fieldsOf(layers.get(documentId)?.ocr_extracted);
    const declared = fieldsOf(layers.get(documentId)?.declared);
    const confirmed = fieldsOf(layers.get(documentId)?.admin_confirmed);
    const pco = driverId ? ocrByDriverType.get(`${driverId}:pco_licence`) : undefined;
    const phvVehicleId = vehicleId || text(vehicle?.id);
    const phv = phvVehicleId ? ocrByVehicleType.get(`${phvVehicleId}:phv_licence`) : undefined;
    const v5c = phvVehicleId ? ocrByVehicleType.get(`${phvVehicleId}:v5c_logbook`) : undefined;
    const dl = driverId ? ocrByDriverType.get(`${driverId}:driving_licence`) : undefined;
    const dlDoc = driverDocs.find((row: Json) => String(row.driver_id) === driverId && row.document_type === "driving_licence");
    const dlReady = Boolean(
      dl &&
        (dl.licence_number || dlDoc?.licence_number) &&
        present(dl, "surname") &&
        iso(dl.date_of_birth || null) &&
        iso(dl.expiry_date || null) &&
        String(iso(dl.expiry_date || null) || "") >= today
    );
    const context: AutoApprovalContext = {
      documentId,
      documentType: String(doc.document_type),
      status: text(doc.status),
      template: ocr._classification_template || null,
      classifiedAs: ocr._classified_as || null,
      classificationMismatch: ocr._classification_mismatch === "true",
      ocrFields: ocr,
      declaredFields: declared,
      confirmedFields: confirmed,
      exceptions: parseExceptions(ocr),
      profileSurname: text(driver?.last_name),
      profileForenames: text(driver?.first_name),
      profileDateOfBirth: text(profile?.date_of_birth),
      profileAddress: text(profile?.address),
      profilePostcode: text(profile?.postcode),
      driverLicenceNumber: text(dlDoc?.licence_number) || text(dl?.licence_number),
      driverAuthority:
        text(pco?.issuing_authority) ||
        text(driverDocs.find((row: Json) => String(row.driver_id) === driverId && row.document_type === "pco_licence")?.issuing_authority),
      vehicleAuthority: text(phv?.issuing_authority),
      vehiclePlate: text(vehicle?.license_plate),
      firstRegistrationDate: text(v5c?.first_registration_date),
      licenceGrantDate: text(phv?.grant_date),
      declaredVehicleYear: text(vehicle?.year),
      drivingLicenceSatisfiesIdentity: dlReady,
      today,
    };
    const evaluation = evaluateAutoApproval(context);
    const photo = PHOTO_TYPES.has(context.documentType);
    const pending = (context.status || "").toLowerCase() === "pending";
    const approved = (context.status || "").toLowerCase() === "approved";
    const historical = contradictions(confirmed, ocr).length > 0;
    const systemIssue = context.exceptions.some((item) =>
      ["processing_failure", "unreadable_document", "unknown_template"].includes(item.category)
    );
    const ocrLimitation = evaluation.reasons.some((reason) => /OCR limitation|could not be read|incomplete/i.test(reason));
    const assigned = queuesForRow({
      photo,
      pending,
      approved,
      autoApproved: autoApprovedIds.has(documentId),
      lane: evaluation.lane,
      official: evaluation.officialVerificationOutstanding && (approved || evaluation.autoApprovable || pending),
      historical,
      systemIssue: pending && systemIssue && evaluation.lane !== "optional_or_ocr_limitation",
      ocrLimitation: pending && ocrLimitation,
    });
    rows.push({
      documentId,
      driverId,
      vehicleId,
      driverCode: text(driver?.driver_code),
      documentType: context.documentType,
      entityType: doc.entityType,
      status: context.status,
      fileUrl: text(doc.file_url),
      mimeType: text(doc.mime_type),
      lane: evaluation.lane,
      queues: assigned.queues,
      primaryQueue: assigned.primary,
      reasons: evaluation.reasons,
      officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
      historicalContradiction: historical,
      ocrLimitation,
    });
  }

  for (const driver of drivers) {
    if (String(driver.profile_photo_status || "") !== "pending" || !driver.profile_photo_url) continue;
    rows.push({
      documentId: `profile:${driver.id}`,
      driverId: String(driver.id),
      vehicleId: null,
      driverCode: text(driver.driver_code),
      documentType: "profile_photo",
      entityType: "profile_photo",
      status: "pending",
      fileUrl: text(driver.profile_photo_url),
      mimeType: "image/jpeg",
      lane: "admin_decision",
      queues: ["PHOTO_APPROVAL"],
      primaryQueue: "PHOTO_APPROVAL",
      reasons: ["Photographs require a human visual decision."],
      officialVerificationOutstanding: false,
      historicalContradiction: false,
      ocrLimitation: false,
    });
  }

  const queue = ADMIN_WORK_QUEUES.includes(filters.queue as AdminWorkQueue) ? (filters.queue as AdminWorkQueue) : null;
  const filtered = queue ? rows.filter((row) => row.queues.includes(queue)) : rows;
  const pageSize = Math.min(100, Math.max(10, filters.pageSize || 25));
  const page = Math.max(1, filters.page || 1);
  const start = (page - 1) * pageSize;
  const counts = Object.fromEntries(
    ADMIN_WORK_QUEUES.map((item) => [item, rows.filter((row) => row.queues.includes(item)).length])
  );

  return {
    source: "supabase",
    counts,
    queue,
    page,
    pageSize,
    total: filtered.length,
    documents: filtered.slice(start, start + pageSize),
    photos: rows.filter((row) => row.queues.includes("PHOTO_APPROVAL")),
  };
}
