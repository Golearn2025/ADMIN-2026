import { createAdminClient } from "@/lib/supabase/admin";
import {
  EXCEPTION_CATEGORIES,
  type ExceptionCategory,
  type ShadowException,
} from "./shadow/types";
import { ADMIN_QUEUES, dataCheckStatus, primaryQueue, queuesForExceptions, type AdminQueue } from "./shadow/queues";
import { CORRECTION_REASONS } from "./shadow/types";
import { loadProductionExceptionDecisions, productionExceptionReviewStatus } from "./production-exception-review";
import { loadFleetDriverStatuses, type DriverFleetStatus } from "@/lib/compliance/fleet-driver-status";
import { compactFieldsFromUnknown, FLEET_FIELD_SET_SELECT } from "@/lib/compliance/fleet-field-sets";

export type ProductionExceptionFilters = {
  documentType?: string;
  severity?: string;
  reviewStatus?: string;
  confirmation?: string;
  category?: string;
  queue?: string;
  driverId?: string;
  documentId?: string;
  page?: number;
  pageSize?: number;
};

type FieldSetRow = {
  driver_id: string | null;
  vehicle_id: string | null;
  document_id: string | null;
  document_type: string;
  layer: string;
  fields: Record<string, string | null> | null;
  extracted_at: string | null;
};

function parseExceptions(fields: Record<string, string | null> | null): ShadowException[] {
  try {
    const parsed = JSON.parse(fields?._exceptions || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.category === "string") as ShadowException[];
  } catch {
    return [];
  }
}

function publicFields(fields: Record<string, string | null> | null) {
  const next: Record<string, string | null> = {};
  for (const [key, value] of Object.entries(fields || {})) {
    if (!key.startsWith("_")) next[key] = value;
  }
  return next;
}

function isAdminQueue(value: string | undefined): value is AdminQueue {
  return Boolean(value && (ADMIN_QUEUES as readonly string[]).includes(value));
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

async function loadUniverse() {
  const [fieldSets, driverDocs, vehicleDocs, vehicles, reviewAudits] = await Promise.all([
    fetchAll(
      "document_field_sets",
      `${FLEET_FIELD_SET_SELECT}, extracted_at`
    ),
    fetchAll("driver_documents", "id, driver_id, document_type, status, file_url, mime_type"),
    fetchAll("vehicle_documents", "id, vehicle_id, document_type, status, file_url, mime_type"),
    fetchAll("vehicles", "id, driver_id, license_plate, make, model"),
    fetchAll("document_field_audit", "document_id, new_value, created_at", {
      column: "new_value",
      like: "exception_review:%",
    }),
  ]);
  const driverByVehicle = new Map(vehicles.map((row) => [String(row.id), row.driver_id ? String(row.driver_id) : null]));
  const vehicleById = new Map(
    vehicles.map((row) => [
      String(row.id),
      {
        registration: row.license_plate ? String(row.license_plate) : null,
        makeModel: [row.make, row.model].filter(Boolean).join(" ") || null,
      },
    ])
  );
  const latestReview = new Map<string, string>();
  for (const row of reviewAudits.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    if (!row.document_id || !String(row.new_value || "").startsWith("exception_review:")) continue;
    latestReview.set(String(row.document_id), String(row.new_value));
  }

  const docs = new Map<string, any>();
  for (const row of driverDocs) docs.set(row.id, { ...row, entityType: "driver_document" });
  for (const row of vehicleDocs) docs.set(row.id, { ...row, entityType: "vehicle_document" });

  const byDoc = new Map<string, Record<string, FieldSetRow>>();
  for (const raw of fieldSets as Array<FieldSetRow & Record<string, unknown>>) {
    const row: FieldSetRow = {
      ...raw,
      fields: compactFieldsFromUnknown(raw.fields || raw) as FieldSetRow["fields"],
    };
    if (!row.document_id) continue;
    if (!byDoc.has(row.document_id)) byDoc.set(row.document_id, {});
    byDoc.get(row.document_id)![row.layer] = row;
  }

  const documents = [];
  for (const [documentId, layers] of byDoc) {
    const ocr = layers.ocr_extracted;
    if (!ocr) continue;
    const exceptions = parseExceptions(ocr.fields);
    if (!exceptions.length) continue;
    const live = docs.get(documentId);
    const confirmed = Boolean(layers.admin_confirmed);
    const historical = ocr.fields?._confirmation_kind === "historical_admin_confirmed" || confirmed;
    const extractionStatus = ocr.fields?._extraction_status || "NEEDS_REVIEW";
    documents.push({
      documentId,
      driverId: ocr.driver_id || live?.driver_id || (ocr.vehicle_id ? driverByVehicle.get(String(ocr.vehicle_id)) : null) || (live?.vehicle_id ? driverByVehicle.get(String(live.vehicle_id)) : null),
      vehicleId: ocr.vehicle_id || live?.vehicle_id || null,
      vehicleRegistration: vehicleById.get(String(ocr.vehicle_id || live?.vehicle_id || ""))?.registration || null,
      vehicleMakeModel: vehicleById.get(String(ocr.vehicle_id || live?.vehicle_id || ""))?.makeModel || null,
      entityType: live?.entityType || "driver_document",
      expectedDocumentType: ocr.document_type,
      actualDocumentType: ocr.fields?._classified_as || null,
      issuingAuthority: ocr.fields?.issuing_authority || null,
      insuranceProvider: ocr.fields?.insurer || ocr.fields?.insurance_provider || null,
      template: ocr.fields?._classification_template || null,
      extractionStatus,
      adminConfirmed: historical,
      confirmationStatus: historical ? "historical_admin_confirmed" : "unconfirmed",
      reviewStatus: (() => {
        const latest = latestReview.get(documentId);
        if (!latest) return "pending";
        try {
          const payload = JSON.parse(latest.replace(/^exception_review:/, ""));
          return payload.action === "undo_last" ? "pending" : "reviewed";
        } catch {
          return latest.includes("undo_last") ? "pending" : "reviewed";
        }
      })(),
      exceptions,
      exceptionCount: exceptions.length,
      fieldExceptionCount: exceptions.filter((item) => item.fieldKey).length,
      fileUrl: live?.file_url || null,
      mimeType: live?.mime_type || null,
      documentStatus: live?.status || null,
      queues: queuesForExceptions(exceptions),
      primaryQueue: primaryQueue(exceptions),
      dataCheckStatus: dataCheckStatus({
        extractionStatus,
        exceptions,
        adminConfirmed: false,
      }),
      officialVerificationPending: exceptions.some((item) => item.category === "external_verification_required"),
      extractedFields: publicFields(ocr.fields),
      declaredFields: publicFields(layers.declared?.fields || null),
      confirmedFields: publicFields(layers.admin_confirmed?.fields || null),
      previousOcrFields: {},
      fieldEvidence: (() => {
        try {
          return JSON.parse(ocr.fields?._field_evidence || "{}");
        } catch {
          return {};
        }
      })(),
    });
  }
  return documents;
}

function identityFor(row: { driverId?: string | null; vehicleRegistration?: string | null; vehicleMakeModel?: string | null }, fleetById: Map<string, DriverFleetStatus>) {
  const fleet = row.driverId ? fleetById.get(String(row.driverId)) : undefined;
  return {
    driverId: row.driverId || null,
    driverCode: fleet?.driverCode || null,
    driverName: fleet?.fullName || null,
    profilePhotoUrl: fleet?.profilePhotoUrl || null,
    vehicleRegistration: row.vehicleRegistration || fleet?.vehicleRegistration || null,
    vehicleMakeModel: row.vehicleMakeModel || fleet?.vehicleMakeModel || null,
    driverAuthority: fleet?.driverAuthority || null,
    vehicleAuthority: fleet?.vehicleAuthority || null,
    accountStatus: fleet?.accountStatus || null,
    complianceStatus: fleet?.complianceStatus || null,
    jobEligibility: fleet?.jobEligibility || null,
    restrictionReason: fleet?.restrictionReasons[0] || null,
    remainingActions: fleet?.remainingActions ?? null,
    documentsMandatoryValid: fleet?.documentsMandatoryValid ?? null,
    documentsMandatoryApplicable: fleet?.documentsMandatoryApplicable ?? null,
    documentsPhotoValid: fleet?.documentsPhotoValid ?? null,
    documentsPhotoRequired: fleet?.documentsPhotoRequired ?? null,
  };
}

function driverContextFor(driverId: string | undefined, fleetById: Map<string, DriverFleetStatus>) {
  if (!driverId) return null;
  const fleet = fleetById.get(driverId);
  if (!fleet) return null;
  return {
    driverId: fleet.driverId,
    driverCode: fleet.driverCode,
    driverName: fleet.fullName,
    profilePhotoUrl: fleet.profilePhotoUrl,
    phone: fleet.phone,
    email: fleet.email,
    vehicleRegistration: fleet.vehicleRegistration,
    vehicleMakeModel: fleet.vehicleMakeModel,
    driverAuthority: fleet.driverAuthority,
    vehicleAuthority: fleet.vehicleAuthority,
    accountStatus: fleet.accountStatus,
    complianceStatus: fleet.complianceStatus,
    jobEligibility: fleet.jobEligibility,
    currentlyCompliant: fleet.currentlyCompliant,
    remainingActions: fleet.remainingActions,
    restrictionReason: fleet.restrictionReasons[0] || fleet.nextAction,
    officiallyVerified: fleet.officiallyVerified,
    photosApproved: fleet.photosApproved,
    documentsMandatoryValid: fleet.documentsMandatoryValid,
    documentsMandatoryApplicable: fleet.documentsMandatoryApplicable,
    documentsPhotoValid: fleet.documentsPhotoValid,
    documentsPhotoRequired: fleet.documentsPhotoRequired,
    liveCanReceiveJobs: fleet.liveCanReceiveJobs,
  };
}

export async function loadProductionExceptionWorkspace(filters: ProductionExceptionFilters = {}) {
  const [all, fleet] = await Promise.all([loadUniverse(), loadFleetDriverStatuses()]);
  const fleetById = new Map(fleet.map((row) => [row.driverId, row]));
  const filtered = all.filter((row) => {
    if (filters.documentType && row.expectedDocumentType !== filters.documentType) return false;
    if (filters.severity && !row.exceptions.some((item) => item.severity === filters.severity)) return false;
    if (filters.category && !row.exceptions.some((item) => item.category === filters.category)) return false;
    if (filters.reviewStatus && row.reviewStatus !== filters.reviewStatus) return false;
    if (filters.confirmation === "confirmed" && !row.adminConfirmed) return false;
    if (filters.confirmation === "unconfirmed" && row.adminConfirmed) return false;
    if (filters.queue && isAdminQueue(filters.queue) && !row.queues.includes(filters.queue)) return false;
    if (filters.driverId && row.driverId !== filters.driverId) return false;
    if (filters.documentId && row.documentId !== filters.documentId) return false;
    return true;
  });

  const pageSize = Math.min(100, Math.max(10, filters.pageSize || 25));
  const page = Math.max(1, filters.page || 1);
  const start = (page - 1) * pageSize;
  const scoped = filters.driverId ? all.filter((row) => row.driverId === filters.driverId) : all;
  const queueStats = Object.fromEntries(
    ADMIN_QUEUES.map((queue) => {
      const rows = scoped.filter((row) => row.queues.includes(queue));
      return [
        queue,
        {
          documents: rows.length,
          fields: rows.reduce((sum, row) => sum + row.fieldExceptionCount, 0),
          drivers: new Set(rows.map((row) => row.driverId).filter(Boolean)).size,
          vehicles: new Set(rows.map((row) => row.vehicleId).filter(Boolean)).size,
          pendingDecisions: rows.filter((row) => queue === "ADMIN_REVIEW_REQUIRED").length,
        },
      ];
    })
  );

  const categoryCounts = EXCEPTION_CATEGORIES.map((category) => ({
    category,
    documents: scoped.filter((row) => row.exceptions.some((item) => item.category === category)).length,
    fields: scoped.reduce(
      (sum, row) => sum + row.exceptions.filter((item) => item.category === category && item.fieldKey).length,
      0
    ),
  }));

  const next = filtered[0] || null;
  return {
    source: "supabase",
    progress: {
      inventory: scoped.length,
      processed: scoped.filter((row) => row.reviewStatus === "reviewed").length,
      remaining: scoped.filter((row) => row.reviewStatus === "pending").length,
    },
    categories: categoryCounts,
    queues: ADMIN_QUEUES.map((queue) => ({ queue, ...queueStats[queue] })),
    filters: {
      documentTypes: [...new Set(all.map((row) => row.expectedDocumentType))].sort(),
      authorities: [],
      insurers: [],
      templates: [...new Set(all.map((row) => row.template).filter(Boolean))].sort(),
      correctionReasons: [...CORRECTION_REASONS],
    },
    batches: [],
    lastReviewedDocumentId: scoped.find((row) => row.reviewStatus === "reviewed")?.documentId || null,
    recurringCorrections: [],
    unknownLayouts: [],
    driverContext: driverContextFor(filters.driverId, fleetById),
    documents: filtered.slice(start, start + pageSize).map((row) => ({
      documentId: row.documentId,
      ...identityFor(row, fleetById),
      expectedDocumentType: row.expectedDocumentType,
      actualDocumentType: row.actualDocumentType,
      issuingAuthority: row.issuingAuthority,
      insuranceProvider: row.insuranceProvider,
      template: row.template,
      extractionStatus: row.extractionStatus,
      confirmationStatus: row.confirmationStatus,
      reviewStatus: row.reviewStatus,
      exceptionCount: row.exceptionCount,
      fieldExceptionCount: row.fieldExceptionCount,
      dataCheckStatus: row.dataCheckStatus,
      officialVerificationPending: row.officialVerificationPending,
      primaryQueue: row.primaryQueue,
      exceptions: row.exceptions.map((item) => ({
        category: item.category,
        severity: item.severity,
        fieldKey: item.fieldKey,
      })),
    })),
    nextExceptionId: filtered.find((row) => row.reviewStatus === "pending")?.documentId || next?.documentId || null,
    totalExceptionDocuments: filtered.length,
    page,
    pageSize,
    workload: {
      affectedDocuments: scoped.length,
      affectedFields: scoped.reduce((sum, row) => sum + row.fieldExceptionCount, 0),
      uniqueDrivers: new Set(scoped.map((row) => row.driverId).filter(Boolean)).size,
      uniqueVehicles: new Set(scoped.map((row) => row.vehicleId).filter(Boolean)).size,
      adminDecisionsRequired: scoped.filter((row) => row.queues.includes("ADMIN_REVIEW_REQUIRED")).length,
    },
  };
}

export async function loadProductionExceptionDocument(documentId: string) {
  const [all, fleet] = await Promise.all([loadUniverse(), loadFleetDriverStatuses()]);
  const row = all.find((item) => item.documentId === documentId);
  if (!row) return null;
  const fleetById = new Map(fleet.map((item) => [item.driverId, item]));
  const supabase = createAdminClient();
  const decisions = supabase ? await loadProductionExceptionDecisions(supabase, documentId) : [];
  const reviewStatus = supabase ? await productionExceptionReviewStatus(supabase, documentId) : row.reviewStatus;
  const fleetRow = row.driverId ? fleetById.get(String(row.driverId)) : undefined;
  return {
    ...row,
    ...identityFor(row, fleetById),
    phone: fleetRow?.phone || null,
    email: fleetRow?.email || null,
    currentlyCompliant: fleetRow?.currentlyCompliant ?? null,
    blocksJobs: (() => {
      const officialOnly =
        row.officialVerificationPending &&
        row.exceptions.every((item) => item.category === "external_verification_required");
      if (officialOnly) return false;
      return fleetRow ? fleetRow.jobEligibility !== "Ready" : null;
    })(),
    adminAction: fleetRow?.nextAction || null,
    reviewStatus,
    documentReviewStatus: reviewStatus,
    externalVerificationStatus: row.officialVerificationPending ? "outstanding" : "not_required",
    operationalComplianceStatus: "unchanged",
    fieldDiffs: [],
    pages: [],
    pageCount: null,
    decisions,
  };
}

export function isExceptionCategory(value: string): value is ExceptionCategory {
  return (EXCEPTION_CATEGORIES as readonly string[]).includes(value);
}
