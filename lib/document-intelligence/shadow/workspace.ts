import {
  CORRECTION_REASONS,
  EXCEPTION_CATEGORIES,
  type ExceptionCategory,
  type ShadowDocumentResult,
  type ShadowInventoryRow,
} from "./types";
import {
  readCorrections,
  readDecisions,
  readInventory,
  readProgress,
  readResults,
  readReviewState,
  readSummary,
} from "./store";
import { buildShadowSummary } from "./summary";
import { ADMIN_QUEUES, dataCheckStatus, primaryQueue, queuesForExceptions, type AdminQueue } from "./queues";
import { buildReviewBatches, groupCorrectionFeedback, groupUnknownLayouts } from "./feedback";

export type ShadowWorkspaceFilters = {
  documentType?: string;
  authority?: string;
  insurer?: string;
  template?: string;
  severity?: string;
  reviewStatus?: string;
  confirmation?: string;
  category?: string;
  queue?: string;
  correctionReason?: string;
  page?: number;
  pageSize?: number;
};

function latestReviewedDocumentId(decisions: Awaited<ReturnType<typeof readDecisions>>) {
  for (let index = decisions.length - 1; index >= 0; index -= 1) {
    const item = decisions[index];
    if (item && item.action !== "undo_last") return item.documentId;
  }
  return null;
}

export function documentReviewStatus(
  row: ShadowDocumentResult,
  decisions: Awaited<ReturnType<typeof readDecisions>>
) {
  let reviewed = false;
  for (const item of decisions) {
    if (item.documentId !== row.documentId) continue;
    reviewed = item.action !== "undo_last";
  }
  if (reviewed) return "reviewed";
  if (!row.exceptions.length) return "no_exception";
  return "pending";
}

function isAdminQueue(value: string | undefined): value is AdminQueue {
  return Boolean(value && (ADMIN_QUEUES as readonly string[]).includes(value));
}

export async function loadShadowWorkspace(filters: ShadowWorkspaceFilters = {}) {
  const [inventory, results, decisions, corrections, progress, storedSummary, reviewState] = await Promise.all([
    readInventory(),
    readResults(),
    readDecisions(),
    readCorrections(),
    readProgress<Record<string, unknown>>(),
    readSummary<Record<string, unknown>>(),
    readReviewState(),
  ]);
  const inventoryById = new Map(inventory.map((row) => [row.documentId, row]));
  const summary = storedSummary || buildShadowSummary(results);

  const filteredResults = results.filter((row) => {
    if (filters.documentType && row.expectedDocumentType !== filters.documentType) return false;
    if (filters.authority && row.issuingAuthority !== filters.authority) return false;
    if (filters.insurer && row.insuranceProvider !== filters.insurer) return false;
    if (filters.template && row.template !== filters.template) return false;
    if (filters.severity && !row.exceptions.some((item) => item.severity === filters.severity)) return false;
    if (filters.category && !row.exceptions.some((item) => item.category === filters.category)) return false;
    const reviewStatus = documentReviewStatus(row, decisions);
    if (filters.reviewStatus && reviewStatus !== filters.reviewStatus) return false;
    if (filters.confirmation === "confirmed" && !row.adminConfirmed) return false;
    if (filters.confirmation === "unconfirmed" && row.adminConfirmed) return false;
    if (filters.correctionReason) {
      const matched = corrections.some(
        (item) => item.documentId === row.documentId && item.correctionReason === filters.correctionReason
      );
      if (!matched) return false;
    }
    return true;
  });
  const documents = filteredResults.map((row) => toWorkspaceRow(row, inventoryById.get(row.documentId), decisions));

  const scopedExceptionDocuments = documents.filter((row) => row.exceptions.length > 0);
  const exceptionDocuments =
    filters.queue && isAdminQueue(filters.queue)
      ? scopedExceptionDocuments.filter((row) => row.queues.includes(filters.queue as AdminQueue))
      : scopedExceptionDocuments;
  const pending = exceptionDocuments.filter((row) => row.reviewStatus === "pending");
  const nextException =
    pending.find((row) => row.primaryQueue === "ADMIN_REVIEW_REQUIRED") ||
    pending.find((row) => row.primaryQueue === "DRIVER_ACTION_REQUIRED") ||
    pending.find((row) => row.primaryQueue === "SYSTEM_ISSUE") ||
    pending.find((row) => row.primaryQueue === "OFFICIAL_VERIFICATION_REQUIRED") ||
    pending[0] ||
    exceptionDocuments[0] ||
    null;
  const nextInBatch = filters.documentType
    ? pending.find((row) => row.expectedDocumentType === filters.documentType) || nextException
    : nextException;

  const pageSize = Math.min(100, Math.max(10, filters.pageSize || 25));
  const page = Math.max(1, filters.page || 1);
  const start = (page - 1) * pageSize;
  const paged = exceptionDocuments.slice(start, start + pageSize);

  const queueStats = Object.fromEntries(
    ADMIN_QUEUES.map((queue) => {
      const rows = scopedExceptionDocuments.filter((row) => row.queues.includes(queue));
      return [
        queue,
        {
          documents: rows.length,
          fields: rows.reduce((sum, row) => sum + row.fieldExceptionCount, 0),
          drivers: new Set(rows.map((row) => row.driverId).filter(Boolean)).size,
          vehicles: new Set(rows.map((row) => row.vehicleId).filter(Boolean)).size,
          pendingDecisions: rows.filter((row) => row.reviewStatus === "pending" && queue === "ADMIN_REVIEW_REQUIRED")
            .length,
        },
      ];
    })
  );

  return {
    progress: {
      inventory: inventory.length,
      processed: results.length,
      remaining: Math.max(0, inventory.length - results.length),
      ...(progress || {}),
    },
    summary,
    categories: EXCEPTION_CATEGORIES.map((category) => ({
      category,
      documents: (summary as { exceptionsByCategory?: Record<string, { documents: number; fields: number }> })
        .exceptionsByCategory?.[category]?.documents || 0,
      fields: (summary as { exceptionsByCategory?: Record<string, { documents: number; fields: number }> })
        .exceptionsByCategory?.[category]?.fields || 0,
    })),
    queues: ADMIN_QUEUES.map((queue) => ({ queue, ...queueStats[queue] })),
    filters: {
      documentTypes: unique(results.map((row) => row.expectedDocumentType)),
      authorities: unique(results.map((row) => row.issuingAuthority).filter(Boolean) as string[]),
      insurers: unique(results.map((row) => row.insuranceProvider).filter(Boolean) as string[]),
      templates: unique(results.map((row) => row.template).filter(Boolean) as string[]),
      correctionReasons: [...CORRECTION_REASONS],
    },
    batches: buildReviewBatches(
      results.map((row) => ({
        expectedDocumentType: row.expectedDocumentType,
        reviewStatus: documentReviewStatus(row, decisions),
        queues: queuesForExceptions(row.exceptions),
      }))
    ),
    recurringCorrections: groupCorrectionFeedback(corrections, results).slice(0, 20),
    unknownLayouts: groupUnknownLayouts(results),
    documents: paged,
    totalExceptionDocuments: exceptionDocuments.length,
    page,
    pageSize,
    nextExceptionId: nextInBatch?.documentId || null,
    lastReviewedDocumentId: reviewState?.lastDocumentId || latestReviewedDocumentId(decisions),
    reviewState,
    decisions: decisions.length,
    workload: {
      affectedDocuments: scopedExceptionDocuments.length,
      affectedFields: scopedExceptionDocuments.reduce((sum, row) => sum + row.fieldExceptionCount, 0),
      uniqueDrivers: new Set(scopedExceptionDocuments.map((row) => row.driverId).filter(Boolean)).size,
      uniqueVehicles: new Set(scopedExceptionDocuments.map((row) => row.vehicleId).filter(Boolean)).size,
      adminDecisionsRequired: scopedExceptionDocuments.filter(
        (row) => row.reviewStatus === "pending" && row.queues.includes("ADMIN_REVIEW_REQUIRED")
      ).length,
    },
  };
}

export async function loadShadowDocument(documentId: string) {
  const [inventory, results, decisions] = await Promise.all([readInventory(), readResults(), readDecisions()]);
  const row = results.find((item) => item.documentId === documentId);
  if (!row) return null;
  const source = inventory.find((item) => item.documentId === documentId);
  return {
    ...toWorkspaceRow(row, source, decisions),
    extractedFields: row.extractedFields,
    previousOcrFields: row.previousOcrFields,
    declaredFields: row.declaredFields,
    confirmedFields: row.confirmedFields,
    fieldEvidence: row.fieldEvidence,
    fieldDiffs: row.fieldDiffs,
    pages: row.pages,
    pageCount: row.pageCount,
    mimeType: row.mimeType,
    fileUrl: source?.fileUrl || null,
    entityType: row.entityType,
    decisions: decisions.filter((item) => item.documentId === documentId),
    extractionStatus: row.extractionStatus,
    documentReviewStatus: documentReviewStatus(row, decisions),
    externalVerificationStatus: row.exceptions.some((item) => item.category === "external_verification_required")
      ? "outstanding"
      : "not_required",
    operationalComplianceStatus: "unchanged_phase3",
  };
}

function toWorkspaceRow(
  row: ShadowDocumentResult,
  source: ShadowInventoryRow | undefined,
  decisions: Awaited<ReturnType<typeof readDecisions>>
) {
  const queues = queuesForExceptions(row.exceptions);
  return {
    documentId: row.documentId,
    driverId: row.driverId,
    vehicleId: row.vehicleId,
    entityType: row.entityType,
    expectedDocumentType: row.expectedDocumentType,
    actualDocumentType: row.actualDocumentType,
    issuingAuthority: row.issuingAuthority,
    insuranceProvider: row.insuranceProvider,
    template: row.template,
    extractionStatus: row.extractionStatus,
    adminConfirmed: row.adminConfirmed,
    confirmationStatus: row.adminConfirmed ? "confirmed" : "unconfirmed",
    reviewStatus: documentReviewStatus(row, decisions),
    exceptions: row.exceptions,
    exceptionCount: row.exceptions.length,
    fieldExceptionCount: row.exceptions.filter((item) => item.fieldKey).length,
    fileUrl: source?.fileUrl || null,
    mimeType: row.mimeType,
    pagesProcessed: row.pagesProcessed,
    pageCount: row.pageCount,
    queues,
    primaryQueue: primaryQueue(row.exceptions),
    dataCheckStatus: dataCheckStatus({
      extractionStatus: row.extractionStatus,
      exceptions: row.exceptions,
      adminConfirmed: row.adminConfirmed,
    }),
    officialVerificationPending: row.exceptions.some((item) => item.category === "external_verification_required"),
  };
}

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort();
}

export function isExceptionCategory(value: string): value is ExceptionCategory {
  return (EXCEPTION_CATEGORIES as readonly string[]).includes(value);
}
