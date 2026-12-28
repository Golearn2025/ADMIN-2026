import { EXCEPTION_CATEGORIES, type ExceptionCategory, type ShadowDocumentResult } from "./types";

function emptyCategoryCounts() {
  return Object.fromEntries(EXCEPTION_CATEGORIES.map((key) => [key, { documents: 0, fields: 0 }])) as Record<
    ExceptionCategory,
    { documents: number; fields: number }
  >;
}

export function buildShadowSummary(results: ShadowDocumentResult[], extras?: Record<string, unknown>) {
  const byType: Record<string, { total: number; success: number; failed: number; exceptions: number }> = {};
  const byTemplate: Record<string, number> = {};
  const categories = emptyCategoryCounts();
  const fieldStats: Record<string, { extracted: number; missing: number; genuineDiff: number; formattingOnly: number }> =
    {};

  let success = 0;
  let failed = 0;
  let pages = 0;
  let duration = 0;
  let confirmedReview = 0;
  let replacement = 0;

  for (const row of results) {
    const type = row.expectedDocumentType;
    byType[type] ||= { total: 0, success: 0, failed: 0, exceptions: 0 };
    byType[type].total += 1;
    pages += row.pagesProcessed || 0;
    duration += row.processingDurationMs || 0;
    if (row.error || row.extractionStatus === "PROCESSING_ERROR") {
      failed += 1;
      byType[type].failed += 1;
    } else {
      success += 1;
      byType[type].success += 1;
    }
    if (row.exceptions.length) byType[type].exceptions += 1;
    if (row.template) byTemplate[row.template] = (byTemplate[row.template] || 0) + 1;
    if (row.adminConfirmed && row.exceptions.some((item) => item.category === "contradiction_with_confirmed_value")) {
      confirmedReview += 1;
    }
    if (
      row.exceptions.some((item) =>
        ["wrong_document", "unreadable_document", "missing_page"].includes(item.category)
      )
    ) {
      replacement += 1;
    }

    const seen = new Set<string>();
    for (const exception of row.exceptions) {
      const bucket = categories[exception.category];
      if (!bucket) continue;
      if (!seen.has(exception.category)) {
        bucket.documents += 1;
        seen.add(exception.category);
      }
      if (exception.fieldKey) bucket.fields += 1;
    }

    for (const diff of row.fieldDiffs) {
      const key = `${type}.${diff.key}`;
      fieldStats[key] ||= { extracted: 0, missing: 0, genuineDiff: 0, formattingOnly: 0 };
      if (diff.next) fieldStats[key].extracted += 1;
      else fieldStats[key].missing += 1;
      if (diff.kind === "genuine") fieldStats[key].genuineDiff += 1;
      if (diff.kind === "formatting_only") fieldStats[key].formattingOnly += 1;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    documents: results.length,
    successfullyProcessed: success,
    processingFailures: failed,
    pagesProcessed: pages,
    cpuProcessingMs: duration,
    confirmedDocumentsRequiringReview: confirmedReview,
    documentsRequiringReplacement: replacement,
    exceptionsByCategory: categories,
    byDocumentType: byType,
    byTemplate,
    fieldStats,
    ...extras,
  };
}
