import { createAdminClient } from "@/lib/supabase/admin";
import {
  EXCEPTION_CATEGORIES,
  type ExceptionCategory,
  type ShadowException,
} from "./shadow/types";
import { ADMIN_QUEUES, dataCheckStatus, primaryQueue, queuesForExceptions, type AdminQueue } from "./shadow/queues";
import { CORRECTION_REASONS } from "./shadow/types";

export type ProductionExceptionFilters = {
  documentType?: string;
  severity?: string;
  reviewStatus?: string;
  confirmation?: string;
  category?: string;
  queue?: string;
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

async function fetchAll(table: string, columns: string) {
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const rows: any[] = [];
  for (let from = 0; from < 40000; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function loadUniverse() {
  const [fieldSets, driverDocs, vehicleDocs] = await Promise.all([
    fetchAll(
      "document_field_sets",
      "driver_id, vehicle_id, document_id, document_type, layer, fields, extracted_at"
    ),
    fetchAll("driver_documents", "id, driver_id, document_type, status, file_url, mime_type"),
    fetchAll("vehicle_documents", "id, vehicle_id, document_type, status, file_url, mime_type"),
  ]);

  const docs = new Map<string, any>();
  for (const row of driverDocs) docs.set(row.id, { ...row, entityType: "driver_document" });
  for (const row of vehicleDocs) docs.set(row.id, { ...row, entityType: "vehicle_document" });

  const byDoc = new Map<string, Record<string, FieldSetRow>>();
  for (const row of fieldSets as FieldSetRow[]) {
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
      driverId: ocr.driver_id,
      vehicleId: ocr.vehicle_id,
      entityType: live?.entityType || "driver_document",
      expectedDocumentType: ocr.document_type,
      actualDocumentType: ocr.fields?._classified_as || null,
      issuingAuthority: ocr.fields?.issuing_authority || null,
      insuranceProvider: ocr.fields?.insurer || ocr.fields?.insurance_provider || null,
      template: ocr.fields?._classification_template || null,
      extractionStatus,
      adminConfirmed: historical,
      confirmationStatus: historical ? "historical_admin_confirmed" : "unconfirmed",
      reviewStatus: "pending",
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

export async function loadProductionExceptionWorkspace(filters: ProductionExceptionFilters = {}) {
  const all = await loadUniverse();
  const filtered = all.filter((row) => {
    if (filters.documentType && row.expectedDocumentType !== filters.documentType) return false;
    if (filters.severity && !row.exceptions.some((item) => item.severity === filters.severity)) return false;
    if (filters.category && !row.exceptions.some((item) => item.category === filters.category)) return false;
    if (filters.reviewStatus && row.reviewStatus !== filters.reviewStatus) return false;
    if (filters.confirmation === "confirmed" && !row.adminConfirmed) return false;
    if (filters.confirmation === "unconfirmed" && row.adminConfirmed) return false;
    if (filters.queue && isAdminQueue(filters.queue) && !row.queues.includes(filters.queue)) return false;
    return true;
  });

  const pageSize = Math.min(100, Math.max(10, filters.pageSize || 25));
  const page = Math.max(1, filters.page || 1);
  const start = (page - 1) * pageSize;
  const scoped = all;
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
      processed: scoped.length,
      remaining: 0,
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
    lastReviewedDocumentId: null,
    recurringCorrections: [],
    unknownLayouts: [],
    documents: filtered.slice(start, start + pageSize).map((row) => ({
      documentId: row.documentId,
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
    nextExceptionId: next?.documentId || null,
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
  const all = await loadUniverse();
  const row = all.find((item) => item.documentId === documentId);
  if (!row) return null;
  return {
    ...row,
    documentReviewStatus: row.reviewStatus,
    externalVerificationStatus: row.officialVerificationPending ? "outstanding" : "not_required",
    operationalComplianceStatus: "unchanged",
    fieldDiffs: [],
    pages: [],
    pageCount: null,
    decisions: [],
  };
}

export function isExceptionCategory(value: string): value is ExceptionCategory {
  return (EXCEPTION_CATEGORIES as readonly string[]).includes(value);
}
