import { photoStatus } from "./dossier";
import { issuesForDocument, type DriverReview, type ReviewedDocument } from "./review-engine";
import { isOptionalDocumentType, isPhotographStandardType } from "@/lib/document-intelligence/document-standards";
import { resolveDocumentStatusDimensions } from "@/lib/document-intelligence/document-status-dimensions";
import type { DocumentComplianceRecord } from "@/lib/document-intelligence/types";

const LEGAL = new Set(["driving_licence", "pco_licence", "phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook"]);

export function attachReview(record: DocumentComplianceRecord, reviewed: ReviewedDocument, review: DriverReview) {
  const { blockers, quality } = issuesForDocument(review, record);
  const photo = isPhotographStandardType(record.documentType);
  const classification = reviewed.classification;
  record.fields = reviewed.fields;
  if (classification) {
    record.classificationMismatch = classification.state === "needs_review" || classification.state === "corrected";
  }
  const expiry = reviewed.exempt ? null : record.fields.find((field) => field.key === "expiry_date")?.operational || record.declaredExpiry;
  const dimensions = resolveDocumentStatusDimensions({
    documentType: record.documentType,
    status: record.status,
    fileUrl: record.fileUrl,
    expiryDate: expiry,
    fields: record.fields,
    extractedAt: record.extractedAt,
    classificationMismatch: record.classificationMismatch,
    classifiedAs: record.classifiedAs,
    adminConfirmed: record.adminConfirmed,
    officialStatus: record.officialStatus,
    motDue: record.motDue,
    replacementRequested: classification?.state === "replacement_requested",
  });

  const conflicts = record.fields.filter((field) => field.reconciliation?.state === "conflict").length;
  const invalid = record.fields.filter((field) => field.reconciliation?.state === "invalid").length;
  let dataQuality = "No issues";
  if (!record.fileUrl) dataQuality = "—";
  else if (photo) dataQuality = "Visual check only";
  else if (reviewed.exempt) dataQuality = "Not needed while exempt";
  else if (record.classificationMismatch) dataQuality = "Check document type";
  else if (conflicts) dataQuality = conflicts === 1 ? "1 conflict" : `${conflicts} conflicts`;
  else if (invalid) dataQuality = invalid === 1 ? "1 value to check" : `${invalid} values to check`;

  let operational = "Does not affect jobs";
  if (blockers.length) operational = "Blocks jobs";
  else if (reviewed.exempt) operational = "Exempt";
  else if (LEGAL.has(record.documentType) || (photo && !isOptionalDocumentType(record.documentType))) {
    const otherVehicle = record.vehicleId && review.eligibility?.vehicleId && record.vehicleId !== review.eligibility.vehicleId;
    operational = !review.eligibility ? "Unavailable" : otherVehicle ? "Another vehicle is in use" : "OK";
  }

  if (photo) {
    if (record.status === "approved") {
      dimensions.verification = "administrator_confirmed";
      dimensions.verificationLabel = "Administrator confirmed";
    }
    const status = photoStatus(record.status, record.fileUrl);
    dimensions.extraction = "not_applicable";
    dimensions.extractionLabel = "Not applicable";
    dimensions.unconfirmedInformation = false;
    dimensions.incorrectDocumentType = false;
    dimensions.listDataCheck = status;
  } else if (record.fileUrl) {
    if (conflicts && dimensions.verification !== "conflicting_evidence") {
      dimensions.verification = "conflicting_evidence";
      dimensions.verificationLabel = "Conflicting evidence";
    } else if (!conflicts && dimensions.verification === "conflicting_evidence") {
      dimensions.verification = record.adminConfirmed ? "partially_confirmed" : "unconfirmed";
      dimensions.verificationLabel = record.adminConfirmed ? "Partially confirmed" : "Unconfirmed";
    }
    dimensions.listDataCheck = dimensions.expiredDocument && !reviewed.exempt ? "Expired" : dataQuality;
    if (reviewed.exempt) dimensions.incorrectDocumentType = false;
  }
  if (review.eligibility) dimensions.operationalCompliance = { ...dimensions.operationalCompliance, label: operational };
  record.statusDimensions = dimensions;
  record.review = { classification, exempt: reviewed.exempt, dataQuality, operational, blockers, quality };
}

/** Same data-quality wording for the fleet-wide document list. */
export function listReviewFromFleet(
  doc: { id?: string | null; document_type?: string | null; vehicle_id?: string | null; file_url?: string | null; status?: string | null },
  row: { vehicleId?: string | null; motExempt?: boolean; blockers?: DriverReview["blockers"]; qualityIssues?: DriverReview["quality"] } | undefined
) {
  if (!row?.blockers || !doc.document_type || !doc.file_url) return null;
  const { blockers, quality } = issuesForDocument({ blockers: row.blockers, quality: row.qualityIssues || [] } as DriverReview, { documentType: doc.document_type, vehicleId: doc.vehicle_id });
  const all = [...blockers, ...quality];
  const exempt = doc.document_type === "mot_certificate" && row.motExempt === true && doc.vehicle_id === row.vehicleId;
  const conflicts = all.filter((item) => item.kind === "conflict").length;
  const checks = all.filter((item) => item.kind === "field").length;
  const wrongType = all.some((item) => item.kind === "classification");
  let dataCheck = "No issues";
  if (isPhotographStandardType(doc.document_type)) dataCheck = "Visual check only";
  else if (exempt) dataCheck = "—";
  else if (wrongType) dataCheck = "Check document type";
  else if (conflicts) dataCheck = conflicts === 1 ? "1 conflict" : `${conflicts} conflicts`;
  else if (checks) dataCheck = checks === 1 ? "1 value to check" : `${checks} values to check`;
  return { data_check: dataCheck, blocks_jobs: blockers.length > 0, status_label: exempt ? "Exempt" : null, classification_mismatch: wrongType };
}
