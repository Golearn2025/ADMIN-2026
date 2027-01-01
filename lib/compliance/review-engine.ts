/**
 * One review engine for the driver profile, the documents workspace and the work queue.
 * Operational blockers only explain the central SQL decision. Data-quality issues are
 * listed separately and never change eligibility.
 */
import { normalizeLicenceAuthority } from "@/lib/document-intelligence/authority";
import { canonicalAuthority } from "@/lib/document-intelligence/authority-catalogue";
import { reviewClassification, type ClassificationReview } from "@/lib/document-intelligence/classification-review";
import { compareFieldLayers } from "@/lib/document-intelligence/comparison";
import { isOptionalDocumentType, isPhotographStandardType } from "@/lib/document-intelligence/document-standards";
import { fieldsForDocumentType, isStructuredDocumentType } from "@/lib/document-intelligence/field-catalog";
import { REQUIRED_VEHICLE_PHOTO_SLOTS } from "@/lib/document-intelligence/photo-slots";
import { applyReconciliation, type FieldReference, type FieldReconciliation } from "@/lib/document-intelligence/reconciliation";
import type { FieldComparison, StructuredFields } from "@/lib/document-intelligence/types";
import { classifyBlocker } from "@/lib/eligibility/blocker-catalog";
import { documentLabel } from "@/lib/features/documents/document-display";
import { formatUkDate, looksLikeIsoDate, londonTodayIso } from "@/lib/utils/uk-date";
import { buildDossier, photoStatus, type Dossier } from "./dossier";

export type SqlEligibility = {
  vehicleId: string | null;
  accountStatus: string;
  complianceStatus: string;
  jobEligibility: string;
  currentlyCompliant: boolean;
  pendingReview: boolean;
  commercialStandardsReady: boolean | null;
  driverAuthority: string | null;
  vehicleAuthority: string | null;
  motExempt: boolean;
  motRule: string | null;
  reasons: Array<{ code: string; severity?: string; message: string }>;
};

export function parseSqlEligibility(payload: Record<string, unknown> | null | undefined): SqlEligibility | null {
  if (!payload || typeof payload !== "object" || !payload.job_eligibility) return null;
  const raw = payload.reasons ?? payload.restriction_reasons;
  const reasons = (Array.isArray(raw) ? raw : [])
    .map((item) => (item && typeof item === "object" ? (item as Record<string, unknown>) : {}))
    .map((item) => ({ code: String(item.code || ""), severity: String(item.severity || ""), message: String(item.message || "") }))
    .filter((item) => item.code);
  const text = (key: string) => (payload[key] ? String(payload[key]) : null);
  return {
    vehicleId: text("vehicle_id"),
    accountStatus: String(payload.account_status || ""),
    complianceStatus: String(payload.compliance_status || ""),
    jobEligibility: String(payload.job_eligibility),
    currentlyCompliant: payload.currently_compliant === true,
    pendingReview: payload.pending_review === true,
    commercialStandardsReady: typeof payload.commercial_standards_ready === "boolean" ? payload.commercial_standards_ready : null,
    driverAuthority: text("driver_authority"),
    vehicleAuthority: text("vehicle_authority"),
    motExempt: typeof payload.mot_exempt === "boolean" ? payload.mot_exempt : reasons.some((item) => item.code === "MOT_EXEMPT"),
    motRule: text("mot_rule"),
    reasons,
  };
}

export type ReviewDocument = {
  documentId: string | null;
  documentType: string;
  vehicleId: string | null;
  status: string | null;
  fileUrl: string | null;
  expiry?: string | null;
  tableAuthority?: string | null;
  tableLicence?: string | null;
  createdAt?: string | null;
  replacesDocumentId?: string | null;
  declared: StructuredFields;
  ocr: StructuredFields;
  confirmed: StructuredFields;
  official: StructuredFields;
  confirmedAt?: string | null;
  extractedAt?: string | null;
  fields?: FieldComparison[];
};

export type ReviewVehicle = { id: string; plate: string | null; year?: number | null; model?: string | null; motExempt?: boolean; motDue?: string | null };

export type IssueOwner = "Admin" | "Driver";
export type IssueKind = "field" | "conflict" | "classification" | "approval" | "photo" | "missing" | "expired" | "replacement" | "vehicle" | "account" | "ocr" | "internal";

export type ReviewIssue = {
  id: string;
  code: string;
  scope: "operational" | "quality";
  kind: IssueKind;
  documentType: string | null;
  documentId: string | null;
  vehicleId: string | null;
  documentLabel: string;
  fieldKey: string | null;
  fieldLabel: string | null;
  value: string | null;
  suggestion: string | null;
  suggestionLabel: string | null;
  reason: string;
  action: string;
  owner: IssueOwner;
  /** Where Review & Fix should go. */
  target: "document" | "vehicles" | "account" | "upload";
  evidence?: { declared: string | null; ocr: string | null; confirmed: string | null; authoritative: string | null; source: string | null } | null;
};

export type ReviewedDocument = {
  document: ReviewDocument;
  fields: FieldComparison[];
  classification: ClassificationReview | null;
  exempt: boolean;
};

export type DriverReview = {
  eligibility: SqlEligibility | null;
  commercialStandardsReady: boolean | null;
  blockers: ReviewIssue[];
  quality: ReviewIssue[];
  groups: WorkQueueGroup[];
};

export const WORK_QUEUE_GROUPS = [
  "Ready after one fix",
  "Admin Action Required",
  "Both",
  "Driver Upload Required",
  "Expired Documents",
  "Genuine Data Conflicts",
  "OCR Technical Exceptions",
  "Internal Follow-up",
] as const;
export type WorkQueueGroup = (typeof WORK_QUEUE_GROUPS)[number];

const LEGAL_DOCS = ["driving_licence", "pco_licence", "phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook"];
const OCR_EXCEPTIONS = new Set(["UNREADABLE", "UNKNOWN_TEMPLATE", "MISSING_PAGE", "FAILED", "ERROR", "OCR_FAILED"]);
const COMMERCIAL_CODES = new Set(["PROFILE_PHOTO_UNAPPROVED", "VEHICLE_PHOTOS_UNAPPROVED", "VEHICLE_YEAR_POLICY", "VEHICLE_MODEL_MISMATCH", "VEHICLE_BOOKING_MISMATCH", "NO_ACTIVE_VEHICLE"]);

const show = (value: string | null | undefined) => (value && looksLikeIsoDate(value) ? formatUkDate(value) : value || null);
const savedValue = (doc: ReviewDocument | undefined, key: string) =>
  (doc && (doc.official[key] || doc.confirmed[key] || doc.declared[key])) || null;
const settledValue = (doc: ReviewDocument | undefined, key: string) => (doc && (doc.official[key] || doc.confirmed[key])) || null;

function sqlAuthority(doc: ReviewDocument | undefined): string | null {
  if (!doc) return null;
  for (const value of [doc.official.issuing_authority, doc.confirmed.issuing_authority, doc.declared.issuing_authority, doc.tableAuthority]) {
    const bucket = normalizeLicenceAuthority(value);
    if (bucket !== "missing" && bucket !== "unclear") return bucket;
  }
  return null;
}

function sqlAuthorityConflict(doc: ReviewDocument | undefined) {
  if (!doc) return false;
  const buckets = [doc.ocr.issuing_authority, doc.tableAuthority, doc.declared.issuing_authority, doc.confirmed.issuing_authority]
    .map((value) => normalizeLicenceAuthority(value))
    .filter((bucket) => bucket !== "missing" && bucket !== "unclear");
  return new Set(buckets).size > 1;
}

export function reviewDocuments(documents: ReviewDocument[], vehicles: ReviewVehicle[], sqlAuthorityBlocked?: boolean): ReviewedDocument[] {
  const find = (type: string, vehicleId: string | null = null) =>
    documents.find((doc) => doc.documentType === type && (doc.vehicleId || null) === vehicleId && doc.fileUrl);
  const licence = find("driving_licence");
  const pco = find("pco_licence");
  const anyPhv = documents.find((doc) => doc.documentType === "phv_licence" && doc.fileUrl);
  const authorityOf = (doc: ReviewDocument | undefined) =>
    doc ? canonicalAuthority(savedValue(doc, "issuing_authority"), doc.documentType) || canonicalAuthority(doc.ocr.issuing_authority, doc.documentType) : null;

  return documents.map((doc) => {
    const vehicle = vehicles.find((item) => item.id === doc.vehicleId);
    const exempt = doc.documentType === "mot_certificate" && vehicle?.motExempt === true;
    if (!isStructuredDocumentType(doc.documentType) || doc.documentType === "operator_licence") {
      return { document: doc, fields: doc.fields || [], classification: null, exempt };
    }
    const declared = { ...doc.declared };
    if (!declared.expiry_date && doc.expiry) declared.expiry_date = doc.expiry.slice(0, 10);
    if (!declared.issuing_authority && doc.tableAuthority) declared.issuing_authority = doc.tableAuthority;
    if (!declared.licence_number && doc.tableLicence) declared.licence_number = doc.tableLicence;
    const classification = reviewClassification({ slot: doc.documentType, fileUrl: doc.fileUrl, ocr: doc.ocr, confirmed: doc.confirmed, motExempt: exempt });
    const fields =
      doc.fields ||
      compareFieldLayers({ documentType: doc.documentType, declared, extracted: doc.ocr, confirmed: doc.confirmed, official: doc.official });

    const references: Record<string, FieldReference | undefined> = {};
    const refer = (key: string, source: ReviewDocument | undefined, label: string, value = settledValue(source, key)) => {
      if (source && source !== doc && value) references[key] = { value, source: label };
    };
    if (doc.documentType === "proof_of_identity") refer("date_of_birth", licence, "the driving licence");
    if (doc.documentType === "electronic_counterpart" && settledValue(doc, "licence_number")) refer("licence_number", licence, "the driving licence");
    if (doc.documentType === "phv_licence" && settledValue(doc, "issuing_authority")) {
      refer("issuing_authority", pco, "the PCO driver licence", canonicalAuthority(settledValue(pco, "issuing_authority"), "pco_licence"));
    }

    const wrongFile = classification.state === "corrected" || classification.wrongDocument;
    return {
      document: doc,
      classification,
      exempt,
      fields: fields.map((field) => {
        const source = field.key === "issuing_authority" ? { ...field, extracted: doc.ocr.issuing_authority || field.extracted } : field;
        const next = applyReconciliation(source, {
          documentType: doc.documentType,
          approved: doc.status === "approved",
          confirmedAt: doc.confirmedAt,
          extractedAt: doc.extractedAt,
          confirmedMeta: doc.confirmed,
          vehiclePlate: vehicle?.plate,
          otherPlates: vehicles.filter((item) => item.id !== doc.vehicleId).map((item) => item.plate),
          relatedAuthority: doc.documentType === "pco_licence" ? authorityOf(anyPhv) : doc.documentType === "phv_licence" ? authorityOf(pco) : null,
          references,
          sqlAuthorityBlocked,
          exempt: exempt || !doc.fileUrl,
        });
        const reference = references.issuing_authority;
        if (field.key === "issuing_authority" && reference && next.reconciliation && !next.reconciliation.needsAction && next.reconciliation.authority?.canonical && next.reconciliation.authority.canonical !== reference.value) {
          return {
            ...next,
            conflict: true,
            reviewRequired: true,
            reviewState: "MISMATCH" as const,
            matchStatus: "mismatch" as const,
            mismatchReason: `This value differs from ${reference.source}`,
            reconciliation: {
              ...next.reconciliation,
              state: "conflict" as const,
              kind: "cross_document" as const,
              needsAction: true,
              reason: `This value differs from ${reference.source}`,
              resolution: "Compare both originals and correct the wrong value",
              authoritative: reference.value,
              authoritativeSource: reference.source,
            },
          };
        }
        if (wrongFile && next.reconciliation?.needsAction) {
          return { ...next, conflict: false, reviewRequired: false, reconciliation: { ...next.reconciliation, needsAction: false } };
        }
        return next;
      }),
    };
  });
}

function evidenceOf(field: FieldComparison, rec: FieldReconciliation) {
  return {
    declared: show(field.declared),
    ocr: show(field.extracted),
    confirmed: show(field.confirmed),
    authoritative: show(rec.authoritative),
    source: rec.authoritativeSource,
  };
}

type IssueInput = Partial<ReviewIssue> & Pick<ReviewIssue, "code" | "kind" | "reason" | "action">;

function issue(input: IssueInput, doc?: ReviewDocument | null): ReviewIssue {
  const documentType = input.documentType ?? doc?.documentType ?? null;
  const vehicleId = input.vehicleId ?? doc?.vehicleId ?? null;
  const owner = input.owner || "Admin";
  return {
    id: `${input.code}:${vehicleId || "driver"}:${documentType || ""}:${input.fieldKey || ""}`,
    scope: "operational",
    documentType,
    documentId: doc?.documentId || null,
    vehicleId,
    documentLabel: documentType ? documentLabel(documentType).replace(/ \(optional\)$/i, "") : "Driver",
    fieldKey: null,
    fieldLabel: null,
    value: null,
    suggestion: null,
    suggestionLabel: null,
    owner,
    target: doc?.fileUrl || (doc && documentType === "profile_photo" && doc.fileUrl) ? "document" : documentType ? "upload" : "account",
    ...input,
  };
}

function fieldIssue(code: string, doc: ReviewDocument, field: FieldComparison, extra: Partial<ReviewIssue> = {}): ReviewIssue {
  const rec = field.reconciliation;
  const value = savedValue(doc, field.key) || field.operational || field.declared || field.extracted;
  return issue(
    {
      code,
      kind: rec?.state === "conflict" ? "conflict" : "field",
      fieldKey: field.key,
      fieldLabel: field.label,
      value: show(value),
      suggestion: show(rec?.suggestion),
      suggestionLabel: rec?.suggestion ? rec.suggestionLabel : null,
      reason: rec?.reason || `${field.label} needs checking`,
      action: rec?.resolution || `Verify and confirm ${field.label.toLowerCase()}`,
      evidence: rec ? evidenceOf(field, rec) : null,
      ...extra,
    },
    doc
  );
}

function classificationIssue(code: string, item: ReviewedDocument, extra: Partial<ReviewIssue> = {}): ReviewIssue {
  const review = item.classification!;
  const replacement = review.state === "replacement_requested" || (review.state === "corrected" && !review.suggestedSlot);
  return issue(
    {
      code,
      kind: replacement ? "replacement" : "classification",
      fieldKey: "_classification",
      fieldLabel: "Document type",
      value: review.state === "corrected" ? documentLabel(review.effectiveType) : review.ocrClassifiedAs && review.ocrClassifiedAs !== "unknown" ? `OCR: ${documentLabel(review.ocrClassifiedAs)}` : "Not recognised by OCR",
      reason: review.message || "Document type needs checking",
      action: replacement ? "Ask the driver for the correct document" : "Check the original and confirm or correct the document type",
      owner: replacement ? "Driver" : "Admin",
      ...extra,
    },
    item.document
  );
}

const CODE_PREFIXES: Array<[string, string]> = [
  ["DRIVING_LICENCE_", "driving_licence"],
  ["PCO_LICENCE_", "pco_licence"],
  ["PHV_LICENCE_", "phv_licence"],
  ["INSURANCE_", "insurance_certificate"],
  ["V5C_", "v5c_logbook"],
  ["MOT_", "mot_certificate"],
];

export function deriveBlockers(sql: SqlEligibility, reviewed: ReviewedDocument[], vehicles: ReviewVehicle[]): ReviewIssue[] {
  if (sql.jobEligibility === "Ready") return [];
  const vehicleId = sql.vehicleId;
  const vehicle = vehicles.find((item) => item.id === vehicleId);
  const get = (type: string) =>
    reviewed.find((item) => item.document.documentType === type && item.document.fileUrl && (!item.document.vehicleId || item.document.vehicleId === vehicleId));
  const field = (item: ReviewedDocument | undefined, key: string) => item?.fields.find((entry) => entry.key === key);
  const blockers: ReviewIssue[] = [];
  const push = (entry: ReviewIssue) => {
    if (!blockers.some((other) => other.id === entry.id)) blockers.push(entry);
  };
  const vehicleFor = (type: string) => (["phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook"].includes(type) ? vehicleId : null);

  const pending = (code: string, item: ReviewedDocument) =>
    push(issue({ code, kind: "approval", value: "Pending review", reason: "Waiting for review", action: "Review the original and approve or reject" }, item.document));
  const notCurrent = (code: string, item: ReviewedDocument) =>
    push(issue({ code, kind: "replacement", owner: "Driver", value: item.document.status, reason: `Document is ${item.document.status || "not approved"}`, action: "Ask the driver for a replacement" }, item.document));
  const photo = (code: string, type: string, scopeVehicle: string | null) => {
    const item = get(type);
    const status = photoStatus(item?.document.status, item?.document.fileUrl);
    const upload = status === "Missing" || status === "Rejected";
    push(
      issue(
        {
          code,
          kind: upload ? "missing" : "photo",
          documentType: type,
          vehicleId: scopeVehicle,
          value: status,
          reason: upload ? `Photo is ${status.toLowerCase()}` : "Photo is waiting for visual review",
          action: upload ? "Ask the driver to upload this photo" : "Check the photo and approve or reject",
          owner: upload ? "Driver" : "Admin",
        },
        item?.document
      )
    );
  };
  const checkField = (code: string, item: ReviewedDocument | undefined, key: string, reason: string, action: string) => {
    const entry = field(item, key);
    if (!item || !entry) return false;
    const rec = entry.reconciliation;
    const suggestion = rec?.suggestion || (!entry.confirmed && entry.extracted && entry.extracted !== "uncertain" ? entry.extracted : null);
    push(
      fieldIssue(code, item.document, entry, {
        value: show(entry.confirmed || entry.declared),
        reason: rec?.needsAction && rec.reason ? rec.reason : reason,
        action: rec?.needsAction && rec.resolution ? rec.resolution : action,
        suggestion: show(suggestion),
        suggestionLabel: suggestion ? rec?.suggestionLabel || "OCR suggestion" : null,
      })
    );
    return true;
  };

  if (sql.accountStatus && sql.accountStatus !== "Approved / Active") {
    push(issue({ code: "ACCOUNT_NOT_ACTIVE", kind: "account", documentLabel: "Driver account", value: sql.accountStatus, reason: "Account is not approved and active", action: "Review the account status", target: "account" }));
  }

  const pco = get("pco_licence");
  const phv = get("phv_licence");
  for (const { code, severity, message } of sql.reasons) {
    if (severity === "info" || code === "MOT_EXEMPT" || code === "MOT_SLOT_IRRELEVANT") continue;
    const definition = classifyBlocker(code);
    const generic = (extra: Partial<ReviewIssue> = {}) =>
      push(issue({ code, kind: "approval", reason: message || definition.recommendedAction, action: definition.recommendedAction, ...extra }));

    if (code === "AUTHORITY_NEEDS_CHECK") {
      const targets = [pco, phv].filter((item): item is ReviewedDocument => Boolean(item) && (!sqlAuthority(item!.document) || sqlAuthorityConflict(item!.document)));
      for (const item of targets) checkField(code, item, "issuing_authority", "Issuing authority needs checking", "Verify and confirm issuing authority");
      if (!targets.length && pco && phv) checkField(code, field(phv, "issuing_authority")?.reconciliation?.needsAction ? phv : pco, "issuing_authority", "Issuing authority needs checking", "Verify and confirm issuing authority");
      continue;
    }
    if (code === "AUTHORITY_MISMATCH") {
      const target = phv || pco;
      if (target) {
        checkField(code, target, "issuing_authority", "Driver and vehicle authorities differ", "Compare both originals and correct the wrong authority");
        const last = blockers[blockers.length - 1];
        last.kind = "conflict";
        last.value = `Driver: ${sqlAuthority(pco?.document) || "—"} · Vehicle: ${sqlAuthority(phv?.document) || "—"}`;
      } else generic();
      continue;
    }
    if (code === "IDENTITY_UNSATISFIED") {
      const identity = get("proof_of_identity");
      if (identity?.document.status === "pending") pending(code, identity);
      else if (!get("driving_licence")) {
        // The missing driving licence already covers this.
      } else if (get("driving_licence")?.document.status !== "pending") {
        push(issue({ code, kind: "missing", owner: "Driver", documentType: "proof_of_identity", reason: "No valid proof of identity", action: "Ask the driver for proof of identity" }, identity?.document));
      }
      continue;
    }
    if (code === "NO_ACTIVE_VEHICLE" || code === "VEHICLE_NOT_ASSOCIATED" || code === "VEHICLE_INACTIVE") {
      generic({ kind: "vehicle", documentLabel: "Vehicle", target: "vehicles", owner: vehicles.length ? "Admin" : "Driver", reason: message, action: vehicles.length ? "Activate or correct the vehicle" : "Ask the driver to add a vehicle" });
      continue;
    }
    if (code === "VEHICLE_YEAR_POLICY") {
      generic({ kind: "vehicle", documentLabel: "Vehicle", vehicleId, target: "vehicles", fieldLabel: "Vehicle year", value: vehicle?.year ? String(vehicle.year) : null, reason: "Vehicle year is outside the accepted policy", action: vehicle?.year ? "The driver needs a vehicle within the age policy" : "Enter the vehicle year", owner: vehicle?.year ? "Driver" : "Admin" });
      continue;
    }
    if (code === "VEHICLE_MODEL_MISMATCH") {
      generic({ kind: "vehicle", documentLabel: "Vehicle", vehicleId, target: "vehicles", fieldLabel: "Model and category", value: vehicle?.model || null, reason: "Model or category is not in the approved catalogue", action: "Check the vehicle model and category" });
      continue;
    }
    if (code === "PROFILE_PHOTO_UNAPPROVED") {
      photo(code, "profile_photo", null);
      continue;
    }
    if (code === "VEHICLE_PHOTOS_UNAPPROVED") {
      for (const slot of REQUIRED_VEHICLE_PHOTO_SLOTS) if (get(slot)?.document.status !== "approved") photo(code, slot, vehicleId);
      continue;
    }
    if (code === "INSURANCE_HIRE_AND_REWARD_UNCONFIRMED") {
      const item = get("insurance_certificate");
      const value = savedValue(item?.document, "hire_and_reward");
      if (value && ["no", "false"].includes(value.toLowerCase()) && item?.document.confirmed.hire_and_reward) {
        push(issue({ code, kind: "replacement", owner: "Driver", fieldKey: "hire_and_reward", fieldLabel: "Hire and Reward coverage", value: "No", reason: "Insurance does not cover Hire and Reward", action: "Ask the driver for insurance with Hire and Reward cover" }, item.document));
      } else if (!checkField(code, item, "hire_and_reward", "Hire and Reward cover is not confirmed", "Check the original and confirm Hire and Reward cover")) generic();
      continue;
    }
    if (code === "MOT_RESULT_UNKNOWN") {
      if (!checkField(code, get("mot_certificate"), "test_result", "MOT result is not confirmed", "Check the original and confirm the MOT result")) generic();
      continue;
    }
    if (code === "MOT_NEEDS_RULE_REVIEW") {
      if (!checkField(code, phv, "grant_date", "The MOT rule needs the PHV grant date", "Confirm the grant date from the PHV licence")) generic();
      continue;
    }
    if (code === "MOT_NEEDS_DATE_CHECK") {
      const v5c = get("v5c_logbook");
      const mot = get("mot_certificate");
      const done =
        !savedValue(v5c?.document, "first_registration_date") || !mot
          ? checkField(code, v5c, "first_registration_date", "First registration date is needed to calculate the MOT due date", "Confirm the first registration date from the V5C")
          : checkField(code, mot, "test_date", "The MOT due date cannot be calculated", "Confirm the test date from the MOT certificate");
      if (!done && !v5c && !mot) continue;
      if (!done) generic();
      continue;
    }

    const prefix = CODE_PREFIXES.find(([start]) => code.startsWith(start));
    if (prefix) {
      const type = prefix[1];
      const suffix = code.slice(prefix[0].length);
      const item = get(type);
      if (suffix === "MISSING") {
        push(issue({ code, kind: "missing", owner: "Driver", documentType: type, vehicleId: vehicleFor(type), value: "Missing", reason: "Document has not been uploaded", action: "Ask the driver to upload this document" }));
        continue;
      }
      if (item) {
        if (suffix === "PENDING") { pending(code, item); continue; }
        if (suffix === "NOT_CURRENT") { notCurrent(code, item); continue; }
        if (suffix === "WRONG_DOCUMENT") { push(classificationIssue(code, item)); continue; }
        if (suffix === "EXPIRED") {
          const entry = field(item, "expiry_date");
          const read = entry?.extracted || "";
          if (entry && !entry.confirmed && /^\d{4}-\d{2}-\d{2}$/.test(read) && read >= londonTodayIso()) {
            push(fieldIssue(code, item.document, entry, { kind: "conflict", reason: "The saved expiry date has passed, but OCR read a later date", action: "Check the expiry date on the original", suggestion: show(read), suggestionLabel: "OCR suggestion" }));
            continue;
          }
        }
        if (suffix === "EXPIRED" || suffix === "OPERATOR_DUE_EXPIRED") {
          push(issue({ code, kind: "expired", owner: "Driver", fieldKey: "expiry_date", fieldLabel: suffix === "EXPIRED" ? "Expiry date" : "MOT due date", value: show(suffix === "EXPIRED" ? savedValue(item.document, "expiry_date") || item.document.expiry : vehicle?.motDue), reason: "Document has expired", action: "Ask the driver for a renewed document, or correct the date if it was entered wrongly" }, item.document));
          continue;
        }
        if (suffix === "FAILED") {
          push(issue({ code, kind: "replacement", owner: "Driver", fieldKey: "test_result", fieldLabel: "Test result", value: "FAIL", reason: "The MOT failed", action: "Ask the driver for a passed MOT certificate" }, item.document));
          continue;
        }
      }
    }
    generic();
  }

  // The SQL engine blocks on these without emitting a reason code.
  if (vehicleId) {
    for (const type of ["phv_licence", "insurance_certificate", "v5c_logbook"]) {
      const item = get(type);
      if (!item) continue;
      const status = String(item.document.status || "").toLowerCase();
      if (status === "pending") pending(`${type}_pending`, item);
      else if (status !== "approved") notCurrent(`${type}_not_currently_compliant`, item);
    }
  }
  if (sql.pendingReview) {
    for (const type of LEGAL_DOCS) {
      const item = get(type);
      if (!item || item.exempt || !item.classification) continue;
      if (blockers.some((entry) => entry.documentId === item.document.documentId && entry.fieldKey === "_classification")) continue;
      const { state, wrongDocument } = item.classification;
      if ((state === "needs_review" && !wrongDocument) || state === "corrected" || state === "replacement_requested") {
        push(classificationIssue("classification_needs_review", item));
      }
    }
  }
  if (!blockers.length) {
    push(issue({ code: "administrator_review_required", kind: "approval", reason: "The eligibility engine is holding this driver for review", action: "Review the driver's documents" }));
  }
  return blockers.sort((a, b) => Number(a.owner === "Driver") - Number(b.owner === "Driver"));
}

export function deriveQualityIssues(reviewed: ReviewedDocument[], blockers: ReviewIssue[], dossier: Dossier): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const covered = (doc: ReviewDocument, key: string | null) =>
    blockers.some((entry) => entry.documentType === doc.documentType && (entry.vehicleId || null) === (doc.vehicleId || null) && (key === null || entry.fieldKey === key));
  for (const item of reviewed) {
    const doc = item.document;
    if (!doc.fileUrl || item.exempt || !item.classification || doc.status === "rejected") continue;
    const optional = isOptionalDocumentType(doc.documentType);
    const quality = { scope: "quality" as const };
    if (optional) continue;
    if (item.classification.state === "needs_review" && !covered(doc, "_classification")) {
      issues.push(classificationIssue("quality_classification", item, quality));
      if (item.classification.wrongDocument) continue;
    }
    for (const field of item.fields) {
      if (field.reconciliation?.needsAction && !covered(doc, field.key)) issues.push(fieldIssue("quality_field", doc, field, quality));
    }
    const extraction = String(doc.ocr._extraction_status || "").toUpperCase();
    if (OCR_EXCEPTIONS.has(extraction) && !doc.confirmedAt && item.classification.state === "ok" && LEGAL_DOCS.includes(doc.documentType)) {
      issues.push(issue({ ...quality, code: "quality_ocr", kind: "ocr", value: extraction.toLowerCase().replace(/_/g, " "), reason: "OCR could not read this document fully", action: "Check the original and enter any missing details" }, doc));
    }
    if (doc.status === "pending" && !covered(doc, null)) {
      issues.push(issue({ ...quality, code: "quality_pending", kind: "approval", value: "Pending review", reason: "Waiting for review", action: "Review the original and approve or reject" }, doc));
    }
  }
  for (const slot of dossier.slots) {
    if (slot.state === "missing" && ["proof_of_address", "bank_statement"].includes(slot.documentType)) {
      issues.push(issue({ scope: "quality", code: "quality_missing", kind: "internal", owner: "Driver", documentType: slot.documentType, value: "Missing", reason: "Not uploaded", action: "Ask the driver to upload this document" }));
    }
  }
  return issues;
}

export function workQueueGroups(input: { jobEligibility: string | null; blockers: ReviewIssue[]; quality: ReviewIssue[]; internalFollowUp?: boolean }): WorkQueueGroup[] {
  const groups: WorkQueueGroup[] = [];
  const admin = input.blockers.some((entry) => entry.owner === "Admin");
  const driver = input.blockers.some((entry) => entry.owner === "Driver");
  if (input.jobEligibility === "Restricted" && input.blockers.length === 1) groups.push("Ready after one fix");
  if (admin && driver) groups.push("Both");
  else if (admin) groups.push("Admin Action Required");
  else if (driver) groups.push("Driver Upload Required");
  if (input.blockers.some((entry) => entry.kind === "expired")) groups.push("Expired Documents");
  const all = [...input.blockers, ...input.quality];
  if (all.some((entry) => entry.kind === "conflict")) groups.push("Genuine Data Conflicts");
  if (all.some((entry) => entry.kind === "ocr" || (entry.kind === "classification" && entry.documentType !== "bank_statement"))) groups.push("OCR Technical Exceptions");
  if (!input.blockers.length && (input.quality.length || input.internalFollowUp)) groups.push("Internal Follow-up");
  return groups;
}

export function buildDriverReview(input: {
  documents: ReviewDocument[];
  vehicles: ReviewVehicle[];
  eligibility: SqlEligibility | null;
  today?: string;
  internalFollowUp?: boolean;
}): { review: DriverReview; dossier: Dossier; documents: ReviewedDocument[] } {
  const sql = input.eligibility;
  const vehicles = input.vehicles.map((vehicle) =>
    sql && vehicle.id === sql.vehicleId ? { ...vehicle, motExempt: sql.motExempt, motDue: sql.motExempt ? null : vehicle.motDue } : vehicle
  );
  const documents = reviewDocuments(input.documents, vehicles, sql ? sql.reasons.some((reason) => reason.code === "AUTHORITY_NEEDS_CHECK") : undefined);
  const dossier = buildDossier({
    today: input.today || londonTodayIso(),
    vehicles,
    documents: input.documents.map((doc) => ({ ...doc, expiry: savedValue(doc, "expiry_date") || doc.expiry })),
  });
  const blockers = sql ? deriveBlockers(sql, documents, vehicles) : [];
  const quality = deriveQualityIssues(documents, blockers, dossier);
  return {
    documents,
    dossier,
    review: {
      eligibility: sql,
      commercialStandardsReady: sql ? sql.commercialStandardsReady ?? !sql.reasons.some((reason) => COMMERCIAL_CODES.has(reason.code)) : null,
      blockers,
      quality,
      groups: workQueueGroups({ jobEligibility: sql?.jobEligibility || null, blockers, quality, internalFollowUp: input.internalFollowUp }),
    },
  };
}

export function issuesForDocument(review: DriverReview | null | undefined, doc: { documentType: string; vehicleId?: string | null }) {
  const match = (entry: ReviewIssue) => entry.documentType === doc.documentType && (entry.vehicleId || null) === (doc.vehicleId || null);
  return { blockers: (review?.blockers || []).filter(match), quality: (review?.quality || []).filter(match) };
}

/** Next open problem an administrator can act on, after the current document. */
export function nextReviewIssue(review: DriverReview | null | undefined, current: { documentType: string; vehicleId?: string | null }): ReviewIssue | null {
  if (!review) return null;
  const open = [...review.blockers, ...review.quality].filter((entry) => entry.target === "document" && entry.owner === "Admin");
  const isCurrent = (entry: ReviewIssue) => entry.documentType === current.documentType && (entry.vehicleId || null) === (current.vehicleId || null);
  const index = open.findIndex(isCurrent);
  const ordered = index < 0 ? open : [...open.slice(index + 1), ...open.slice(0, index)];
  return ordered.find((entry) => !isCurrent(entry)) || null;
}

/** Checks that must pass before fields can be confirmed and the document approved in one step. */
export function approvalBlockers(input: {
  documentType: string;
  fields: FieldComparison[];
  draft: Record<string, string>;
  classification?: ClassificationReview | null;
  exempt?: boolean;
  vehiclePlate?: string | null;
  today?: string;
}): string[] {
  if (isPhotographStandardType(input.documentType) || input.exempt || !LEGAL_DOCS.includes(input.documentType)) return [];
  const problems: string[] = [];
  const state = input.classification?.state;
  if (state === "needs_review" || state === "corrected" || state === "replacement_requested") problems.push("Confirm the document type");
  const value = (key: string) => (input.draft[key] ?? input.fields.find((field) => field.key === key)?.operational ?? "").trim();
  const today = input.today || londonTodayIso();
  for (const field of input.fields) {
    const rec = field.reconciliation;
    if (!rec?.needsAction) continue;
    const draft = input.draft[field.key];
    if (draft === undefined) {
      problems.push(`Resolve ${field.label.toLowerCase()}`);
      continue;
    }
    const rechecked = applyReconciliation(
      { ...field, confirmed: draft, declared: draft, extracted: null, operational: draft },
      { documentType: input.documentType, vehiclePlate: input.vehiclePlate }
    ).reconciliation;
    if (rechecked?.needsAction) problems.push(`Resolve ${field.label.toLowerCase()}`);
  }
  const expiry = value("expiry_date");
  if (expiry && expiry < today) problems.push("Document has expired");
  if (input.documentType === "insurance_certificate" && !["yes", "true"].includes(value("hire_and_reward").toLowerCase())) problems.push("Confirm Hire and Reward cover");
  if (input.documentType === "mot_certificate" && !/^pass(ed)?$/i.test(value("test_result"))) problems.push("Confirm a PASS result");
  if (fieldsForDocumentType(input.documentType).some((field) => field.key === "issuing_authority") && input.documentType !== "driving_licence" && !canonicalAuthority(value("issuing_authority"), input.documentType) && !problems.some((item) => item.includes("authority"))) {
    problems.push("Confirm the issuing authority");
  }
  return [...new Set(problems)];
}
