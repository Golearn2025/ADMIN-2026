import { buildDriverReview, type ReviewDocument } from "@/lib/compliance/review-engine";
import { attachReview } from "@/lib/compliance/review-payload";
import { loadSqlEligibility } from "@/lib/compliance/sql-eligibility";
import { compareVrm, compareVrmList, normaliseVrm, proposeVrmCorrection, vrmAuditEntry, vrmMatches } from "@/lib/vehicles/vrm";
import { canonicalAuthority } from "./authority-catalogue";
import { applyClassificationDecision, readClassificationDecision } from "./classification-review";
import { readReviewedEvidence, recordReviewedEvidence, REVIEWED_KEY, VRM_KEYS } from "./reconciliation";
import { documentTypeMismatch } from "./classify";
import { extractDocument } from "./extraction";
import { compatibilityProjection, mergeAdminCorrectionFields } from "./admin-correction";
import { compareFieldLayers } from "./comparison";
import { resolveOperationalFields } from "./field-resolver";
import { encryptSensitiveValue } from "./crypto";
import {
  emptyFieldsForType,
  fieldsForDocumentType,
  isStructuredDocumentType,
  omitMotTestNumber,
} from "./field-catalog";
import { createOcrProvider } from "./ocr/provider";
import { canRetryOcrJob, heartbeatOcrJob, isStaleOcrJob, nextOcrAttempt, OCR_HEARTBEAT_MS } from "./ocr/ocr-job-recovery";
import { documentExtractionEnabled, documentOcrEnabled } from "./document-pipeline-flags";
import {
  getDriverOperatorRow,
  insertDvlaCheck,
  insertFieldAudit,
  findLatestOcrJob,
  insertOcrJob,
  listDriverDocuments,
  listDvlaChecks,
  listFieldSets,
  listVehicleDocuments,
  listVehicles,
  markDvlaCheckUsed,
  updateOcrJob,
  updateDriverDocumentColumns,
  updateOperatorLicenceColumns,
  updateVehicleDocumentColumns,
  upsertFieldSet,
  type FieldSetRow,
} from "./repositories/compliance.repository";
import {
  buildTflWeeklyDriverRecord,
  buildTflWeeklyVehicleRecord,
} from "./reporting/tfl-weekly";
import type {
  DataLayer,
  DocumentComplianceRecord,
  DocumentEntityType,
  DriverCompliancePayload,
  DvlaCheckPublic,
  StructuredFields,
} from "./types";
import { parseDvlaCheckCode, parseStructuredFields } from "./validation";
import { downloadDocumentToFile } from "./ocr/download-document";
import { withOcrTimeout } from "./ocr/ocr-job-recovery";
import { withHeavyWorkSlot } from "./preview-queue";
import {
  AUTHORITY_BUCKETS,
  driverAuthorityBucket,
  formatAuthorityLabel,
  normalizeLicenceAuthority,
  readableLicenceAuthority,
  type AuthorityBucket,
} from "./authority";
import { detectMimeType } from "./ocr/read-document";
import {
  buildDriverWhatsAppMessage,
  collectDriverNotifyItems,
  v5cRecordsFromExtractionRows,
} from "./notify-driver";
import { expiryState } from "./expiry";
import { bestRecordField, resolveMotOperatorDue } from "@/lib/compliance/mot-due";
import { resolveDocumentAuthority } from "@/lib/compliance/evidence-resolution";
import { VEHICLE_COLOR_LABELS } from "@/lib/vehicles/colors";
import { VEHICLE_MODELS } from "@/lib/vehicles/catalog";
import { derivedCommercialCategory, reviewV5cIdentity } from "./v5c-review";
import { findDocumentForPhotoSlot, REQUIRED_VEHICLE_PHOTO_SLOTS } from "./photo-slots";
import { resolveDocumentStatusDimensions } from "./document-status-dimensions";
import {
  identityAlternativeEvidenceReview,
  reviewOptionalSupportingEvidence,
  reviewProofOfAddressEvidence,
} from "./supporting-evidence";

function asFields(value: unknown, documentType: string): StructuredFields {
  const empty = emptyFieldsForType(documentType);
  if (!value || typeof value !== "object" || Array.isArray(value)) return empty;
  return omitMotTestNumber({ ...empty, ...(value as StructuredFields) });
}

function findLayer(
  rows: FieldSetRow[],
  documentType: string,
  documentId: string | null,
  layer: DataLayer
) {
  return rows.find((row) => {
    if (row.layer !== layer || row.document_type !== documentType) return false;
    if (documentType === "operator_licence") return row.entity_type === "operator_licence";
    return row.document_id === documentId;
  });
}

function seedDeclaredFromExisting(input: {
  documentType: string;
  licenceNumber?: string | null;
  issuingAuthority?: string | null;
  expiryDate?: string | null;
  vehicleRegistration?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
}): StructuredFields {
  const fields = emptyFieldsForType(input.documentType);
  if ("licence_number" in fields) fields.licence_number = input.licenceNumber ?? null;
  if ("issuing_authority" in fields) fields.issuing_authority = input.issuingAuthority ?? null;
  if ("expiry_date" in fields) fields.expiry_date = input.expiryDate ? String(input.expiryDate).slice(0, 10) : null;
  if ("vehicle_registration" in fields && input.vehicleRegistration) {
    fields.vehicle_registration = input.vehicleRegistration;
  }
  if ("vehicle_make" in fields && input.vehicleMake) fields.vehicle_make = input.vehicleMake;
  if ("vehicle_model" in fields && input.vehicleModel) fields.vehicle_model = input.vehicleModel;
  return fields;
}

function fillEmptyFields(current: StructuredFields, seeded: StructuredFields): {
  fields: StructuredFields;
  changed: boolean;
} {
  const fields = { ...current };
  let changed = false;
  for (const [key, value] of Object.entries(seeded)) {
    if (!fields[key] && value) {
      fields[key] = value;
      changed = true;
    }
  }
  return { fields, changed };
}

function toPublicCheck(row: any): DvlaCheckPublic {
  const expires = new Date(row.code_expires_at).getTime();
  return {
    id: row.id,
    documentId: row.document_id,
    codeExpiresAt: row.code_expires_at,
    usedAt: row.used_at,
    verificationDate: row.verification_date,
    verificationResult: row.verification_result,
    createdAt: row.created_at,
    expired: Number.isFinite(expires) ? expires < Date.now() : false,
    used: Boolean(row.used_at),
  };
}

function readDeclaredSet(input: {
  documentType: string;
  seeded: StructuredFields;
  existing: FieldSetRow | undefined;
}) {
  if (input.existing) {
    const current = asFields(input.existing.fields, input.documentType);
    return fillEmptyFields(current, input.seeded).fields;
  }
  return input.seeded;
}

function buildRecord(input: {
  entityType: DocumentEntityType;
  documentId: string | null;
  documentType: string;
  driverId: string;
  vehicleId: string | null;
  status: string | null;
  fileUrl: string | null;
  mimeType?: string | null;
  declaredExpiry: string | null;
  declared: StructuredFields;
  extractedRow?: FieldSetRow;
  confirmedRow?: FieldSetRow;
  officialRow?: FieldSetRow;
  lastVerificationDate: string | null;
  officialStatus: string | null;
}): DocumentComplianceRecord {
  const extracted = input.extractedRow
    ? asFields(input.extractedRow.fields, input.documentType)
    : emptyFieldsForType(input.documentType);
  const confirmed = input.confirmedRow
    ? asFields(input.confirmedRow.fields, input.documentType)
    : emptyFieldsForType(input.documentType);
  const official = input.officialRow
    ? asFields(input.officialRow.fields, input.documentType)
    : emptyFieldsForType(input.documentType);

  return {
    entityType: input.entityType,
    documentId: input.documentId,
    documentType: input.documentType,
    driverId: input.driverId,
    vehicleId: input.vehicleId,
    status: input.status,
    fileUrl: input.fileUrl,
    mimeType: input.mimeType ?? null,
    declaredExpiry: input.declaredExpiry,
    fields: compareFieldLayers({
      documentType: input.documentType,
      declared: input.declared,
      extracted,
      confirmed,
      official,
      currentDocumentId: input.documentId,
      officialSourceDocumentId: input.officialRow?.source_document_id ?? null,
      documentReplaced: Boolean(
        input.officialRow?.source_document_id &&
          input.documentId &&
          input.officialRow.source_document_id !== input.documentId
      ),
      ocrConfidence: (() => {
        const raw = input.extractedRow?.fields?._ocr_confidence;
        const value = raw == null ? NaN : Number(raw);
        return Number.isFinite(value) ? value : null;
      })(),
    }),
    adminConfirmed: Boolean(input.confirmedRow?.confirmed_at),
    confirmedAt: input.confirmedRow?.confirmed_at ?? null,
    officialStatus: input.officialStatus,
    lastVerificationDate: input.lastVerificationDate,
    extractedAt: input.extractedRow?.extracted_at ?? null,
    sourceDocumentId: input.documentId,
    ocrConfidence: (() => {
      const raw = input.extractedRow?.fields?._ocr_confidence;
      const value = raw == null ? NaN : Number(raw);
      return Number.isFinite(value) ? value : null;
    })(),
    classificationMismatch:
      (input.extractedRow?.fields as Record<string, unknown> | undefined)?._classification_mismatch === "true",
    classifiedAs:
      typeof (input.extractedRow?.fields as Record<string, unknown> | undefined)?._classified_as === "string"
        ? String((input.extractedRow?.fields as Record<string, unknown>)._classified_as)
        : null,
  };
}

function recordFieldMap(record: DocumentComplianceRecord | undefined) {
  return Object.fromEntries((record?.fields ?? []).map((field) => [field.key, field.operational || field.extracted || field.declared || null]));
}

function attachPhase3ReviewContext(
  documents: DocumentComplianceRecord[],
  vehicles: Array<{
    id: string;
    license_plate: string | null;
    make: string | null;
    model: string | null;
    year?: number | null;
    model_id?: string | null;
    color_id?: string | null;
  }>,
  driverName: string | null
) {
  const drivingLicence = documents.find((item) => item.documentType === "driving_licence" && item.fileUrl);
  for (const record of documents) {
    if (record.documentType === "proof_of_identity") {
      record.identitySatisfiedByDrivingLicence = Boolean(drivingLicence?.fileUrl);
      const alternative = identityAlternativeEvidenceReview({
        identity: record,
        drivingLicence,
      });
      record.identityAlternativeEvidence = alternative
        ? {
            evidenceSource: alternative.evidenceSource,
            verificationState: alternative.verificationState,
            reason: alternative.reason,
            autoApprove: false,
            requestReplacement: false,
          }
        : null;
    }
    if (record.documentType === "proof_of_address") {
      const addressReview = reviewProofOfAddressEvidence({ record });
      record.supportingEvidenceReview = addressReview;
    }
    if (record.documentType === "electronic_counterpart" || record.documentType === "hire_agreement") {
      record.supportingEvidenceReview = reviewOptionalSupportingEvidence({ record });
    }
    const vehicle = vehicles.find((item) => item.id === record.vehicleId);
    const catalogModel = vehicle?.model_id ? VEHICLE_MODELS.find((item) => item.id === vehicle.model_id) : null;
    const declaredMake = vehicle?.make || catalogModel?.label || null;
    const declaredModel = vehicle?.model || catalogModel?.label || null;
    if (vehicle) {
      const category = derivedCommercialCategory(declaredMake, declaredModel);
      record.vehicleContext = {
        plate: vehicle.license_plate,
        make: declaredMake,
        model: declaredModel,
        modelId: vehicle.model_id ?? category?.modelId ?? null,
        year: vehicle.year ?? null,
        colour: vehicle.color_id ? VEHICLE_COLOR_LABELS[vehicle.color_id] || vehicle.color_id : null,
        categoryLabel: category?.categoryLabel ?? null,
      };
    }
    if (record.documentType !== "v5c_logbook") continue;
    const phv = documents.find((item) => item.documentType === "phv_licence" && item.vehicleId === record.vehicleId);
    const mot = documents.find((item) => item.documentType === "mot_certificate" && item.vehicleId === record.vehicleId);
    const insurance = documents.find(
      (item) => item.documentType === "insurance_certificate" && item.vehicleId === record.vehicleId
    );
    record.v5cReview = reviewV5cIdentity({
      v5c: recordFieldMap(record),
      declared: {
        plate: vehicle?.license_plate,
        make: declaredMake,
        model: declaredModel,
        modelId: vehicle?.model_id,
        year: vehicle?.year ?? null,
        colour: vehicle?.color_id ? VEHICLE_COLOR_LABELS[vehicle.color_id] || vehicle.color_id : null,
      },
      phv: recordFieldMap(phv),
      mot: recordFieldMap(mot),
      insurance: recordFieldMap(insurance),
      driverName,
    });
  }
  for (const record of documents) {
    record.statusDimensions = resolveDocumentStatusDimensions({
      documentType: record.documentType,
      status: record.status,
      fileUrl: record.fileUrl,
      expiryDate: record.declaredExpiry,
      fields: record.fields,
      extractedAt: record.extractedAt,
      classificationMismatch: record.classificationMismatch,
      classifiedAs: record.classifiedAs,
      adminConfirmed: record.adminConfirmed,
      officialStatus: record.officialStatus,
      motDue: record.motDue,
    });
  }
}

function resolvedRecordAuthority(record: DocumentComplianceRecord | undefined) {
  const field = record?.fields.find((item) => item.key === "issuing_authority");
  return readableLicenceAuthority(
    resolveDocumentAuthority({
      official: field?.official,
      confirmed: field?.confirmed,
      declared: field?.declared,
      ocr: field?.extracted,
    }).value
  );
}

function attachMotOperatorDue(documents: DocumentComplianceRecord[]) {
  const pco = documents.find((item) => item.documentType === "pco_licence");
  for (const mot of documents.filter((item) => item.documentType === "mot_certificate")) {
    const phv = documents.find(
      (item) => item.documentType === "phv_licence" && item.vehicleId === mot.vehicleId
    );
    const v5c = documents.find(
      (item) => item.documentType === "v5c_logbook" && item.vehicleId === mot.vehicleId
    );
    mot.motDue = resolveMotOperatorDue({
      driverAuthority: resolvedRecordAuthority(pco),
      vehicleAuthority: resolvedRecordAuthority(phv),
      testDate: bestRecordField(mot, "test_date"),
      certificateExpiry: mot.declaredExpiry || bestRecordField(mot, "expiry_date"),
      firstRegistrationDate: bestRecordField(v5c, "first_registration_date"),
      licenceGrantDate: bestRecordField(phv, "grant_date"),
    });
  }
}

export async function getDriverCompliancePayload(
  supabase: any,
  driverId: string,
  options: { withReview?: boolean } = {}
): Promise<DriverCompliancePayload> {
  const driver = await getDriverOperatorRow(supabase, driverId);
  if (!driver) throw new Error("Driver not found");
  const eligibilityPromise = options.withReview ? loadSqlEligibility(driverId) : Promise.resolve(null);

  const [driverDocs, vehicles, fieldSets, dvlaRows, autoReviewRows] = await Promise.all([
    listDriverDocuments(supabase, driverId),
    listVehicles(supabase, driverId),
    listFieldSets(supabase, driverId),
    listDvlaChecks(supabase, driverId),
    supabase
      .from("document_auto_review_jobs")
      .select("document_id, status, reason")
      .eq("driver_id", driverId)
      .then((result: { data: Array<{ document_id: string; status: string; reason: string | null }> | null; error: { message: string } | null }) => {
        if (result.error) return [];
        return result.data ?? [];
      }),
  ]);
  const autoReviewByDocument = new Map<string, { status: string; reason: string | null }>(
    autoReviewRows.map((row: { document_id: string; status: string; reason: string | null }) => [
      row.document_id,
      { status: row.status, reason: row.reason },
    ])
  );
  const vehicleDocs = await listVehicleDocuments(
    supabase,
    vehicles.map((vehicle) => vehicle.id)
  );

  const documents: DocumentComplianceRecord[] = [];
  const latestDvla = dvlaRows[0] ? toPublicCheck(dvlaRows[0]) : null;

  for (const doc of driverDocs) {
    if (!isStructuredDocumentType(doc.document_type)) continue;
    const declared = readDeclaredSet({
      documentType: doc.document_type,
      seeded: seedDeclaredFromExisting({
        documentType: doc.document_type,
        licenceNumber: doc.licence_number,
        issuingAuthority: doc.issuing_authority,
        expiryDate: doc.expiry_date,
      }),
      existing: findLayer(fieldSets, doc.document_type, doc.id, "declared"),
    });
    documents.push(
      buildRecord({
        entityType: "driver_document",
        documentId: doc.id,
        documentType: doc.document_type,
        driverId,
        vehicleId: null,
        status: doc.status,
        fileUrl: doc.file_url,
        mimeType: doc.mime_type,
        declaredExpiry: doc.expiry_date,
        declared,
        extractedRow: findLayer(fieldSets, doc.document_type, doc.id, "ocr_extracted"),
        confirmedRow: findLayer(fieldSets, doc.document_type, doc.id, "admin_confirmed"),
        officialRow: findLayer(fieldSets, doc.document_type, doc.id, "officially_verified"),
        lastVerificationDate:
          doc.document_type === "driving_licence" ? latestDvla?.verificationDate ?? null : null,
        officialStatus:
          doc.document_type === "driving_licence"
            ? latestDvla?.verificationResult ?? "not_checked"
            : "not_checked",
      })
    );
  }

  const { data: profileRow } = await supabase
    .from("drivers")
    .select("profile_photo_url, profile_photo_status")
    .eq("id", driverId)
    .maybeSingle();
  documents.push(
    buildRecord({
      entityType: "driver_document",
      documentId: null,
      documentType: "profile_photo",
      driverId,
      vehicleId: null,
      status: profileRow?.profile_photo_status || (profileRow?.profile_photo_url ? "pending" : "missing"),
      fileUrl: profileRow?.profile_photo_url || null,
      mimeType: null,
      declaredExpiry: null,
      declared: {},
      lastVerificationDate: null,
      officialStatus: "not_checked",
    })
  );

  for (const doc of vehicleDocs) {
    if (!isStructuredDocumentType(doc.document_type)) continue;
    const vehicle = vehicles.find((item) => item.id === doc.vehicle_id);
    const declared = readDeclaredSet({
      documentType: doc.document_type,
      seeded: seedDeclaredFromExisting({
        documentType: doc.document_type,
        licenceNumber: doc.licence_number,
        issuingAuthority: doc.issuing_authority,
        expiryDate: doc.expiry_date,
        vehicleRegistration: vehicle?.license_plate,
        vehicleMake: vehicle?.make,
        vehicleModel: vehicle?.model,
      }),
      existing: findLayer(fieldSets, doc.document_type, doc.id, "declared"),
    });
    documents.push(
      buildRecord({
        entityType: "vehicle_document",
        documentId: doc.id,
        documentType: doc.document_type,
        driverId,
        vehicleId: doc.vehicle_id,
        status: doc.status,
        fileUrl: doc.file_url,
        mimeType: doc.mime_type,
        declaredExpiry: doc.expiry_date,
        declared,
        extractedRow: findLayer(fieldSets, doc.document_type, doc.id, "ocr_extracted"),
        confirmedRow: findLayer(fieldSets, doc.document_type, doc.id, "admin_confirmed"),
        officialRow: findLayer(fieldSets, doc.document_type, doc.id, "officially_verified"),
        lastVerificationDate: null,
        officialStatus: "not_checked",
      })
    );
  }

  const eligibility = await eligibilityPromise;
  if (eligibility?.vehicleId) {
    vehicles.sort((a, b) => Number(b.id === eligibility.vehicleId) - Number(a.id === eligibility.vehicleId));
  }
  const photoVehicles = options.withReview && vehicles.length ? vehicles.map((vehicle) => vehicle.id as string | null) : [vehicles[0]?.id || null];
  for (const primaryVehicleId of photoVehicles) for (const slot of REQUIRED_VEHICLE_PHOTO_SLOTS) {
    const photo = findDocumentForPhotoSlot(
      vehicleDocs.filter((doc) => !primaryVehicleId || doc.vehicle_id === primaryVehicleId),
      slot
    );
    documents.push(
      buildRecord({
        entityType: "vehicle_document",
        documentId: photo?.id || null,
        documentType: slot,
        driverId,
        vehicleId: photo?.vehicle_id || primaryVehicleId,
        status: photo?.status || "missing",
        fileUrl: photo?.file_url || null,
        mimeType: photo?.mime_type || null,
        declaredExpiry: null,
        declared: {},
        lastVerificationDate: null,
        officialStatus: "not_checked",
      })
    );
  }

  for (const record of documents) {
    const review = record.documentId ? autoReviewByDocument.get(record.documentId) : null;
    record.autoReviewStatus = review?.status ?? null;
    record.autoReviewReason = review?.reason ?? null;
  }

  const operatorDeclared = readDeclaredSet({
    documentType: "operator_licence",
    seeded: {
      ...emptyFieldsForType("operator_licence"),
      licence_number: driver.operator_licence_number,
      issuing_authority: driver.operator_licence_authority,
      holder_name: driver.operator_licence_holder_name,
      operating_address: driver.operator_licence_operating_address,
      issue_date: driver.operator_licence_issue_date,
      expiry_date: driver.operator_licence_expiry,
    },
    existing: findLayer(fieldSets, "operator_licence", null, "declared"),
  });
  operatorDeclared.licence_number =
    driver.operator_licence_number ?? operatorDeclared.licence_number;
  operatorDeclared.issuing_authority =
    driver.operator_licence_authority ?? operatorDeclared.issuing_authority;
  operatorDeclared.holder_name =
    driver.operator_licence_holder_name ?? operatorDeclared.holder_name;
  operatorDeclared.operating_address =
    driver.operator_licence_operating_address ?? operatorDeclared.operating_address;
  operatorDeclared.issue_date =
    driver.operator_licence_issue_date ?? operatorDeclared.issue_date;
  operatorDeclared.expiry_date =
    driver.operator_licence_expiry ?? operatorDeclared.expiry_date;

  documents.push(
    buildRecord({
      entityType: "operator_licence",
      documentId: null,
      documentType: "operator_licence",
      driverId,
      vehicleId: null,
      status: driver.operator_licence_number ? "recorded" : "optional",
      fileUrl: null,
      mimeType: null,
      declaredExpiry: driver.operator_licence_expiry,
      declared: operatorDeclared,
      extractedRow: findLayer(fieldSets, "operator_licence", null, "ocr_extracted"),
      confirmedRow: findLayer(fieldSets, "operator_licence", null, "admin_confirmed"),
      officialRow: findLayer(fieldSets, "operator_licence", null, "officially_verified"),
      lastVerificationDate: null,
      officialStatus: "not_checked",
    })
  );

  const pco = documents.find((item) => item.documentType === "pco_licence");
  const phv = documents.find((item) => item.documentType === "phv_licence");
  const operator = documents.find((item) => item.documentType === "operator_licence");
  const fieldValue = (record: DocumentComplianceRecord | undefined, key: string) =>
    record?.fields.find((field) => field.key === key)?.operational ??
    record?.fields.find((field) => field.key === key)?.confirmed ??
    record?.fields.find((field) => field.key === key)?.declared ??
    null;

  const pcoConfirmed = findLayer(fieldSets, "pco_licence", pco?.documentId ?? null, "admin_confirmed");
  const pcoDeclared = pco
    ? Object.fromEntries(pco.fields.map((field) => [field.key, field.declared]))
    : emptyFieldsForType("pco_licence");

  const vehicleReports = vehicles.map((vehicle) => {
    const licence = documents.find(
      (item) => item.documentType === "phv_licence" && item.vehicleId === vehicle.id
    );
    const declared = licence
      ? Object.fromEntries(licence.fields.map((field) => [field.key, field.declared]))
      : emptyFieldsForType("phv_licence");
    if (!declared.vehicle_registration && vehicle.license_plate) {
      declared.vehicle_registration = vehicle.license_plate;
    }
    if (!declared.vehicle_make && vehicle.make) {
      declared.vehicle_make = vehicle.make;
    }
    const confirmedRow = findLayer(
      fieldSets,
      "phv_licence",
      licence?.documentId ?? null,
      "admin_confirmed"
    );
    const officialRow = findLayer(
      fieldSets,
      "phv_licence",
      licence?.documentId ?? null,
      "officially_verified"
    );
    return buildTflWeeklyVehicleRecord({
      vehicleId: vehicle.id,
      driverId,
      declared,
      confirmed: confirmedRow ? asFields(confirmedRow.fields, "phv_licence") : {},
      official:
        officialRow &&
        (!officialRow.source_document_id || officialRow.source_document_id === licence?.documentId)
          ? asFields(officialRow.fields, "phv_licence")
          : {},
    });
  });

  attachMotOperatorDue(documents);
  const driverName = [driver.first_name, driver.last_name].filter(Boolean).join(" ") || null;
  attachPhase3ReviewContext(documents, vehicles, driverName);

  let reviewResult: ReturnType<typeof buildDriverReview> | null = null;
  if (options.withReview) {
    const rows = new Map<string, { issuing_authority: string | null; licence_number: string | null }>(
      [...driverDocs, ...vehicleDocs].map((doc) => [doc.id, doc])
    );
    const reviewDocs: ReviewDocument[] = documents
      .filter((record) => record.documentType !== "operator_licence")
      .map((record) => {
        const layer = (name: DataLayer) => (record.documentId ? findLayer(fieldSets, record.documentType, record.documentId, name) : undefined);
        const row = record.documentId ? rows.get(record.documentId) : undefined;
        return {
          documentId: record.documentId,
          documentType: record.documentType,
          vehicleId: record.vehicleId,
          status: record.status,
          fileUrl: record.fileUrl,
          expiry: record.declaredExpiry,
          tableAuthority: row?.issuing_authority,
          tableLicence: row?.licence_number,
          declared: Object.fromEntries(record.fields.map((field) => [field.key, field.declared])),
          ocr: layer("ocr_extracted")?.fields || {},
          confirmed: layer("admin_confirmed")?.fields || {},
          official: layer("officially_verified")?.fields || {},
          confirmedAt: record.confirmedAt,
          extractedAt: record.extractedAt,
          fields: record.fields,
        };
      });
    for (const doc of [...driverDocs, ...vehicleDocs]) {
      if (isStructuredDocumentType(doc.document_type) || doc.document_type === "profile_photo") continue;
      if ((REQUIRED_VEHICLE_PHOTO_SLOTS as readonly string[]).includes(doc.document_type)) continue;
      reviewDocs.push({
        documentId: doc.id, documentType: doc.document_type, vehicleId: "vehicle_id" in doc ? doc.vehicle_id : null,
        status: doc.status, fileUrl: doc.file_url, expiry: doc.expiry_date, declared: {}, ocr: {}, confirmed: {}, official: {},
      });
    }
    const otherEligibility = await Promise.all(
      vehicles.filter((vehicle) => eligibility && vehicle.id !== eligibility.vehicleId).map((vehicle) => loadSqlEligibility(driverId, vehicle.id))
    );
    reviewResult = buildDriverReview({
      documents: reviewDocs,
      eligibility,
      vehicles: vehicles.map((vehicle) => {
        const mot = documents.find((item) => item.documentType === "mot_certificate" && item.vehicleId === vehicle.id)?.motDue;
        const own = vehicle.id === eligibility?.vehicleId ? eligibility : otherEligibility.find((item) => item?.vehicleId === vehicle.id);
        if (own && mot) {
          mot.exempt = own.motExempt;
          if (own.motRule) mot.rule = own.motRule;
          if (own.motExempt) { mot.needsDateCheck = false; mot.needsRuleReview = false; }
        }
        return { id: vehicle.id, plate: vehicle.license_plate, year: vehicle.year, model: [vehicle.make, vehicle.model].filter(Boolean).join(" ") || null, motExempt: own ? own.motExempt : mot?.exempt, motDue: mot?.complianceDue };
      }),
    });
    for (const reviewed of reviewResult.documents) {
      const record = documents.find((item) => item.documentType === reviewed.document.documentType && item.documentId === reviewed.document.documentId && item.vehicleId === reviewed.document.vehicleId);
      if (record) attachReview(record, reviewed, reviewResult.review);
    }
  }
  const authorityValue = (record: DocumentComplianceRecord | undefined, resolved?: string | null) => {
    const value = fieldValue(record, "issuing_authority");
    if (!options.withReview) return value;
    return canonicalAuthority(value, record?.documentType) || (resolved && resolved !== "Other" ? resolved : null);
  };
  const notifyItems = collectDriverNotifyItems({
    driverDocuments: driverDocs,
    vehicles,
    vehicleDocuments: vehicleDocs,
    v5cRecords: documents.filter((item) => item.documentType === "v5c_logbook"),
    motDueByVehicle: Object.fromEntries(
      documents
        .filter((item) => item.documentType === "mot_certificate" && item.vehicleId && item.motDue)
        .map((item) => [item.vehicleId as string, item.motDue!])
    ),
  });
  return {
    ...(reviewResult ? { dossier: reviewResult.dossier, review: reviewResult.review } : {}),
    driverId,
    driverName,
    phone: driver.phone ?? null,
    notifyItems,
    whatsappMessage: buildDriverWhatsAppMessage({ driverName, items: notifyItems }),
    summary: {
      driverLicence: {
        number: fieldValue(pco, "licence_number"),
        authority: authorityValue(pco, eligibility?.driverAuthority),
        expiry: fieldValue(pco, "expiry_date"),
        fullName: fieldValue(pco, "full_name"),
        forenames: fieldValue(pco, "forenames"),
        surname: fieldValue(pco, "surname"),
      },
      vehicleLicence: {
        number: fieldValue(phv, "licence_number"),
        authority: authorityValue(phv, phv?.vehicleId === eligibility?.vehicleId ? eligibility?.vehicleAuthority : null),
        registration: fieldValue(phv, "vehicle_registration"),
        make: fieldValue(phv, "vehicle_make"),
        expiry: fieldValue(phv, "expiry_date"),
      },
      operatorLicence: {
        number: fieldValue(operator, "licence_number"),
        authority: fieldValue(operator, "issuing_authority"),
        holderName: fieldValue(operator, "holder_name"),
        expiry: fieldValue(operator, "expiry_date"),
        required: false,
      },
    },
    documents,
    dvlaChecks: dvlaRows.map(toPublicCheck),
    tflWeeklyDrivers: buildTflWeeklyDriverRecord({
      driverId,
      declared: pcoDeclared,
      confirmed: pcoConfirmed ? asFields(pcoConfirmed.fields, "pco_licence") : {},
      official: pco
        ? Object.fromEntries(
            pco.fields.map((field) => [field.key, field.staleOfficial ? null : field.official])
          )
        : {},
    }),
    tflWeeklyVehicles: vehicleReports,
    ocrEnabled: process.env.DOCUMENT_OCR_DISABLED !== "1",
  };
}

async function resolveDocumentContext(
  supabase: any,
  driverId: string,
  entityType: DocumentEntityType,
  documentId: string | null,
  documentType: string
) {
  const driver = await getDriverOperatorRow(supabase, driverId);
  if (!driver) throw new Error("Driver not found");

  if (entityType === "operator_licence") {
    return {
      driver,
      vehicleId: null as string | null,
      documentType: "operator_licence",
      currentColumns: {
        licence_number: driver.operator_licence_number,
        issuing_authority: driver.operator_licence_authority,
        expiry_date: driver.operator_licence_expiry,
      },
    };
  }

  if (!documentId) throw new Error("documentId is required");

  if (entityType === "driver_document") {
    const docs = await listDriverDocuments(supabase, driverId);
    const doc = docs.find((item) => item.id === documentId);
    if (!doc) throw new Error("Document not found");
    return {
      driver,
      vehicleId: null as string | null,
      documentType: doc.document_type,
      currentColumns: {
        licence_number: doc.licence_number,
        issuing_authority: doc.issuing_authority,
        expiry_date: doc.expiry_date,
      },
    };
  }

  const vehicles = await listVehicles(supabase, driverId);
  const docs = await listVehicleDocuments(
    supabase,
    vehicles.map((vehicle) => vehicle.id)
  );
  const doc = docs.find((item) => item.id === documentId);
  if (!doc) throw new Error("Document not found");
  return {
    driver,
    vehicleId: doc.vehicle_id,
    documentType: doc.document_type,
    currentColumns: {
      licence_number: doc.licence_number,
      issuing_authority: doc.issuing_authority,
      expiry_date: doc.expiry_date,
    },
  };
}

async function projectOperationalColumns(
  supabase: any,
  input: {
    driverId: string;
    entityType: DocumentEntityType;
    documentId: string | null;
    documentType: string;
  }
) {
  const fieldSets = await listFieldSets(supabase, input.driverId);
  const declaredRow = findLayer(fieldSets, input.documentType, input.documentId, "declared");
  const extractedRow = findLayer(fieldSets, input.documentType, input.documentId, "ocr_extracted");
  const confirmedRow = findLayer(fieldSets, input.documentType, input.documentId, "admin_confirmed");
  const officialRow = findLayer(fieldSets, input.documentType, input.documentId, "officially_verified");
  const operational = resolveOperationalFields(
    {
      declared: declaredRow ? asFields(declaredRow.fields, input.documentType) : emptyFieldsForType(input.documentType),
      extracted: extractedRow ? asFields(extractedRow.fields, input.documentType) : {},
      confirmed: confirmedRow ? asFields(confirmedRow.fields, input.documentType) : {},
      official: officialRow ? asFields(officialRow.fields, input.documentType) : {},
    },
    {
      documentType: input.documentType,
      currentDocumentId: input.documentId,
      officialSourceDocumentId: officialRow?.source_document_id ?? null,
      documentReplaced: Boolean(
        officialRow?.source_document_id &&
          input.documentId &&
          officialRow.source_document_id !== input.documentId
      ),
    }
  );
  const projection = compatibilityProjection(input.documentType, operational);

  if (input.entityType === "driver_document" && input.documentId) {
    await updateDriverDocumentColumns(supabase, input.documentId, {
      licence_number: projection.licence_number,
      issuing_authority: projection.issuing_authority,
      expiry_date: projection.expiry_date,
    });
  }
  if (input.entityType === "vehicle_document" && input.documentId) {
    await updateVehicleDocumentColumns(supabase, input.documentId, {
      licence_number: projection.licence_number,
      issuing_authority: projection.issuing_authority,
      expiry_date: projection.expiry_date,
    });
  }
  if (input.entityType === "operator_licence") {
    await updateOperatorLicenceColumns(supabase, input.driverId, {
      operator_licence_number: projection.licence_number,
      operator_licence_authority: projection.issuing_authority,
      operator_licence_holder_name: projection.holder_name,
      operator_licence_operating_address: projection.operating_address,
      operator_licence_issue_date: projection.issue_date,
      operator_licence_expiry: projection.expiry_date,
    });
  }
}

export async function saveDeclaredFields(
  supabase: any,
  input: {
    driverId: string;
    actorId: string | null;
    entityType: DocumentEntityType;
    documentId: string | null;
    documentType: string;
    fields: unknown;
  }
) {
  const context = await resolveDocumentContext(
    supabase,
    input.driverId,
    input.entityType,
    input.documentId,
    input.documentType
  );
  if (!isStructuredDocumentType(context.documentType)) {
    throw new Error("This document type does not support structured fields");
  }

  const parsed = parseStructuredFields(context.documentType, input.fields);
  if (!parsed.ok) throw new Error(parsed.error);

  const existingSets = await listFieldSets(supabase, input.driverId);
  const previous =
    findLayer(existingSets, context.documentType, input.documentId, "declared")?.fields ??
    emptyFieldsForType(context.documentType);

  await upsertFieldSet(supabase, {
    organization_id: context.driver.organization_id,
    driver_id: input.driverId,
    vehicle_id: context.vehicleId,
    entity_type: input.entityType,
    document_id: input.documentId,
    document_type: context.documentType,
    layer: "declared",
    fields: parsed.fields,
    source_document_id: input.documentId,
    extracted_at: null,
    confirmed_by: null,
    confirmed_at: null,
  });

  const auditRows = fieldsForDocumentType(context.documentType)
    .filter((field) => (previous[field.key] ?? null) !== (parsed.fields[field.key] ?? null))
    .map((field) => ({
      organization_id: context.driver.organization_id,
      driver_id: input.driverId,
      document_id: input.documentId,
      entity_type: input.entityType,
      document_type: context.documentType,
      layer: "declared",
      field_key: field.key,
      old_value: previous[field.key] ?? null,
      new_value: parsed.fields[field.key] ?? null,
      actor_id: input.actorId,
    }));
  await insertFieldAudit(supabase, auditRows);

  await projectOperationalColumns(supabase, {
    driverId: input.driverId,
    entityType: input.entityType,
    documentId: input.documentId,
    documentType: context.documentType,
  });

  return getDriverCompliancePayload(supabase, input.driverId);
}

export async function confirmDeclaredFields(
  supabase: any,
  input: {
    driverId: string;
    actorId: string | null;
    entityType: DocumentEntityType;
    documentId: string | null;
    documentType: string;
  }
) {
  const payload = await getDriverCompliancePayload(supabase, input.driverId);
  const record = payload.documents.find((item) => {
    if (input.entityType === "operator_licence") return item.documentType === "operator_licence";
    return item.documentId === input.documentId;
  });
  if (!record) throw new Error("Document not found");

  const declared = Object.fromEntries(
    record.fields.map((field) => [field.key, field.confirmed || field.declared])
  ) as StructuredFields;
  if (declared.issuing_authority && !record.fields.find((field) => field.key === "issuing_authority")?.confirmed) {
    declared.issuing_authority = canonicalAuthority(declared.issuing_authority, record.documentType);
  }
  const previousConfirmed = findLayer(await listFieldSets(supabase, input.driverId), record.documentType, record.documentId, "admin_confirmed");
  for (const [key, value] of Object.entries(previousConfirmed?.fields || {})) {
    if (key.startsWith("_")) declared[key] = value;
  }

  const driver = await getDriverOperatorRow(supabase, input.driverId);
  if (!driver) throw new Error("Driver not found");

  await upsertFieldSet(supabase, {
    organization_id: driver.organization_id,
    driver_id: input.driverId,
    vehicle_id: record.vehicleId,
    entity_type: record.entityType,
    document_id: record.documentId,
    document_type: record.documentType,
    layer: "admin_confirmed",
    fields: declared,
    source_document_id: record.documentId,
    extracted_at: null,
    confirmed_by: input.actorId,
    confirmed_at: new Date().toISOString(),
  });

  await insertFieldAudit(supabase, [
    {
      organization_id: driver.organization_id,
      driver_id: input.driverId,
      document_id: record.documentId,
      entity_type: record.entityType,
      document_type: record.documentType,
      layer: "admin_confirmed",
      field_key: "*",
      old_value: null,
      new_value: "confirmed",
      actor_id: input.actorId,
    },
  ]);

  await projectOperationalColumns(supabase, {
    driverId: input.driverId,
    entityType: record.entityType,
    documentId: record.documentId,
    documentType: record.documentType,
  });

  return getDriverCompliancePayload(supabase, input.driverId);
}

export async function applyAdminCorrection(
  supabase: any,
  input: {
    driverId: string;
    actorId: string | null;
    entityType: DocumentEntityType;
    documentId: string | null;
    documentType: string;
    fields: unknown;
    partial?: boolean;
    onlyIncoming?: boolean;
  }
) {
  const context = await resolveDocumentContext(
    supabase,
    input.driverId,
    input.entityType,
    input.documentId,
    input.documentType
  );
  if (!isStructuredDocumentType(context.documentType)) {
    throw new Error("This document type does not support structured fields");
  }

  const existingSets = await listFieldSets(supabase, input.driverId);
  const declared =
    findLayer(existingSets, context.documentType, input.documentId, "declared")?.fields ??
    emptyFieldsForType(context.documentType);
  const extracted =
    findLayer(existingSets, context.documentType, input.documentId, "ocr_extracted")?.fields ??
    emptyFieldsForType(context.documentType);
  const confirmed =
    findLayer(existingSets, context.documentType, input.documentId, "admin_confirmed")?.fields ??
    emptyFieldsForType(context.documentType);
  const official =
    findLayer(existingSets, context.documentType, input.documentId, "officially_verified")?.fields ??
    emptyFieldsForType(context.documentType);

  const incoming =
    input.fields && typeof input.fields === "object" && !Array.isArray(input.fields)
      ? { ...(input.fields as Record<string, unknown>) }
      : null;
  if (incoming && typeof incoming.issuing_authority === "string" && incoming.issuing_authority.trim()) {
    const canonical = canonicalAuthority(incoming.issuing_authority, context.documentType);
    const unchanged = incoming.issuing_authority.trim() === (confirmed.issuing_authority || declared.issuing_authority || context.currentColumns.issuing_authority);
    if (canonical) incoming.issuing_authority = canonical;
    else if (unchanged && !input.onlyIncoming) {
      // An untouched historical value must not stop another field being saved.
      if (input.partial) delete incoming.issuing_authority;
    } else throw new Error("Choose a recognised issuing authority from the list");
  }

  const merged = mergeAdminCorrectionFields({
    onlyIncoming: input.onlyIncoming,
    documentType: context.documentType,
    layers: {
      declared: asFields(declared, context.documentType),
      extracted: asFields(extracted, context.documentType),
      confirmed: asFields(confirmed, context.documentType),
      official: asFields(official, context.documentType),
    },
    incoming: incoming ?? input.fields,
    partial: input.partial,
  });

  const now = new Date().toISOString();
  const reviewedKeys = incoming ? Object.keys(incoming).filter((key) => key in merged.confirmed) : [];
  const storedConfirmed: StructuredFields = { ...merged.confirmed };
  for (const [key, value] of Object.entries(confirmed)) {
    if (key.startsWith("_")) storedConfirmed[key] = value;
  }
  storedConfirmed[REVIEWED_KEY] = JSON.stringify(
    recordReviewedEvidence(readReviewedEvidence(confirmed), reviewedKeys, { ocr: extracted, declared }, now)
  );
  const auditBase = {
    organization_id: context.driver.organization_id,
    driver_id: input.driverId,
    document_id: input.documentId,
    entity_type: input.entityType,
    document_type: context.documentType,
    actor_id: input.actorId,
  };
  const evidenceAudit: Array<typeof auditBase & { layer: string; field_key: string; old_value: string | null; new_value: string | null }> = [];
  const plate = context.vehicleId && reviewedKeys.some((key) => VRM_KEYS.has(key))
    ? (await listVehicles(supabase, input.driverId)).find((vehicle) => vehicle.id === context.vehicleId)?.license_plate
    : null;
  for (const key of reviewedKeys) {
    const accepted = merged.confirmed[key] ?? null;
    if (plate && VRM_KEYS.has(key)) {
      const compare = key === "covered_vehicle_registrations" ? compareVrmList : compareVrm;
      const candidates = [
        compare(confirmed[key], plate, { source: "admin_confirmed" }),
        compare(declared[key], plate, { source: "declared" }),
        compare(extracted[key], plate, { source: "ocr_extracted" }),
      ].filter((item) => item.raw);
      const source = candidates.find((item) => !vrmMatches(item.result)) || candidates[0];
      if (source) {
        evidenceAudit.push({ ...auditBase, layer: "vrm_review", field_key: key, old_value: source.raw, new_value: JSON.stringify(vrmAuditEntry(source, { accepted, actorId: input.actorId, at: now })) });
      }
    }
    const differs = [declared[key], extracted[key]].some((value) => value && accepted && value !== accepted);
    if (differs || !merged.changedKeys.includes(key)) {
      evidenceAudit.push({ ...auditBase, layer: "field_review", field_key: key, old_value: JSON.stringify({ declared: declared[key] ?? null, ocr: extracted[key] ?? null, confirmed: confirmed[key] ?? null }), new_value: accepted });
    }
  }

  await upsertFieldSet(supabase, {
    organization_id: context.driver.organization_id,
    driver_id: input.driverId,
    vehicle_id: context.vehicleId,
    entity_type: input.entityType,
    document_id: input.documentId,
    document_type: context.documentType,
    layer: "admin_confirmed",
    fields: storedConfirmed,
    source_document_id: input.documentId,
    extracted_at: null,
    confirmed_by: input.actorId,
    confirmed_at: new Date().toISOString(),
  });

  await insertFieldAudit(
    supabase,
    merged.changedKeys.map((key) => ({
      organization_id: context.driver.organization_id,
      driver_id: input.driverId,
      document_id: input.documentId,
      entity_type: input.entityType,
      document_type: context.documentType,
      layer: "admin_confirmed",
      field_key: key,
      old_value: confirmed[key] ?? declared[key] ?? null,
      new_value: merged.confirmed[key] ?? null,
      actor_id: input.actorId,
    }))
  );

  await insertFieldAudit(supabase, evidenceAudit);

  await projectOperationalColumns(supabase, {
    driverId: input.driverId,
    entityType: input.entityType,
    documentId: input.documentId,
    documentType: context.documentType,
  });

  return getDriverCompliancePayload(supabase, input.driverId);
}

export async function lookupDocumentCorrectionTarget(
  supabase: any,
  entityType: "driver_document" | "vehicle_document",
  documentId: string
) {
  if (entityType === "driver_document") {
    const { data, error } = await supabase
      .from("driver_documents")
      .select("id, driver_id, document_type, licence_number, issuing_authority, expiry_date")
      .eq("id", documentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Document not found");
    return {
      driverId: data.driver_id as string,
      documentType: data.document_type as string,
      document: data,
    };
  }

  const { data, error } = await supabase
    .from("vehicle_documents")
    .select("id, vehicle_id, document_type, licence_number, issuing_authority, expiry_date")
    .eq("id", documentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Document not found");
  const { data: vehicle, error: vehicleError } = await supabase
    .from("vehicles")
    .select("id, driver_id")
    .eq("id", data.vehicle_id)
    .maybeSingle();
  if (vehicleError) throw new Error(vehicleError.message);
  if (!vehicle?.driver_id) throw new Error("Vehicle driver not found");
  return {
    driverId: vehicle.driver_id as string,
    documentType: data.document_type as string,
    document: data,
  };
}

export async function storeDvlaCheckCode(
  supabase: any,
  input: {
    driverId: string;
    actorId: string;
    documentId: string | null;
    checkCode: unknown;
  }
) {
  const code = parseDvlaCheckCode(input.checkCode);
  if (code === "invalid") throw new Error("Check code is invalid");
  const driver = await getDriverOperatorRow(supabase, input.driverId);
  if (!driver) throw new Error("Driver not found");

  const expires = new Date();
  expires.setDate(expires.getDate() + 21);

  const row = await insertDvlaCheck(supabase, {
    organization_id: driver.organization_id,
    driver_id: input.driverId,
    document_id: input.documentId,
    code_ciphertext: encryptSensitiveValue(code),
    code_expires_at: expires.toISOString(),
    created_by: input.actorId,
  });

  return toPublicCheck(row);
}

export async function recordDvlaCheckResult(
  supabase: any,
  input: {
    driverId: string;
    checkId: string;
    verificationResult: unknown;
    verificationDate: unknown;
    notes: unknown;
  }
) {
  const allowed = ["valid", "invalid", "expired", "failed"];
  if (typeof input.verificationResult !== "string" || !allowed.includes(input.verificationResult)) {
    throw new Error("verification_result is invalid");
  }
  const date =
    typeof input.verificationDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.verificationDate)
      ? input.verificationDate
      : new Date().toISOString().slice(0, 10);

  const { getDvlaCheck } = await import("./repositories/compliance.repository");
  const existing = await getDvlaCheck(supabase, input.checkId);
  if (!existing || existing.driver_id !== input.driverId) {
    throw new Error("Check not found");
  }
  if (existing.used_at) throw new Error("Check code has already been used");
  if (new Date(existing.code_expires_at).getTime() < Date.now()) {
    throw new Error("Check code has expired");
  }

  const updated = await markDvlaCheckUsed(supabase, input.checkId, {
    used_at: new Date().toISOString(),
    verification_date: date,
    verification_result: input.verificationResult,
    notes: typeof input.notes === "string" ? input.notes.trim() || null : null,
  });
  if (!updated) throw new Error("Check code has already been used");
  return toPublicCheck(updated);
}

export async function runOcrPreparationCheck(documentType: string) {
  const provider = createOcrProvider();
  return provider.recognize({
    bytes: Buffer.from(""),
    mimeType: "text/plain",
    documentType,
  });
}

async function findDocumentForOcr(
  supabase: any,
  driverId: string,
  entityType: DocumentEntityType,
  documentId: string
) {
  if (entityType === "driver_document") {
    const docs = await listDriverDocuments(supabase, driverId);
    return docs.find((doc) => doc.id === documentId) ?? null;
  }
  if (entityType === "vehicle_document") {
    const vehicles = await listVehicles(supabase, driverId);
    const docs = await listVehicleDocuments(
      supabase,
      vehicles.map((vehicle) => vehicle.id)
    );
    return docs.find((doc) => doc.id === documentId) ?? null;
  }
  return null;
}

export async function scanDocumentOcr(
  supabase: any,
  input: {
    driverId: string;
    actorId: string | null;
    entityType: DocumentEntityType;
    documentId: string | null;
    documentType: string;
  }
) {
  if (!documentOcrEnabled() || !documentExtractionEnabled()) {
    throw new Error("Document OCR is disabled");
  }
  if (input.entityType === "operator_licence" || !input.documentId) {
    throw new Error("This record has no uploaded file to scan");
  }
  if (!isStructuredDocumentType(input.documentType)) {
    throw new Error("OCR is not allowed for this document type");
  }

  const driver = await getDriverOperatorRow(supabase, input.driverId);
  if (!driver) throw new Error("Driver not found");
  const document = await findDocumentForOcr(
    supabase,
    input.driverId,
    input.entityType,
    input.documentId
  );
  if (!document?.file_url) throw new Error("Document file is missing");
  const fileUrl = document.file_url;

  const latestJob = await findLatestOcrJob(supabase, input.documentId);
  if (latestJob?.status === "processing" && !isStaleOcrJob(latestJob.updated_at)) {
    throw new Error("OCR is already processing this document");
  }
  if (latestJob && (latestJob.status === "failed" || latestJob.status === "processing") && !canRetryOcrJob(latestJob.attempt)) {
    throw new Error("OCR retry limit reached for this document version");
  }
  if (latestJob?.status === "processing" && isStaleOcrJob(latestJob.updated_at)) {
    await updateOcrJob(supabase, latestJob.id, {
      status: "failed",
      error_message: "OCR job timed out while processing",
    });
  }
  const attempt =
    latestJob && (latestJob.status === "failed" || latestJob.status === "processing")
      ? nextOcrAttempt(latestJob.attempt)
      : 1;

  const job = await insertOcrJob(supabase, {
    organization_id: driver.organization_id,
    driver_id: input.driverId,
    document_id: input.documentId,
    entity_type: input.entityType,
    document_type: input.documentType,
    provider_id: createOcrProvider().id,
    status: "processing",
    attempt,
    error_message: null,
  });

  const heartbeat = setInterval(() => {
    void heartbeatOcrJob(supabase, job.id).catch((error) => {
      console.error("[document-ocr-heartbeat]", error instanceof Error ? error.message : error);
    });
  }, OCR_HEARTBEAT_MS);

  try {
    const recognized = await withHeavyWorkSlot(async () => {
      const { mkdtemp, rm } = await import("node:fs/promises");
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      const dir = await mkdtemp(join(tmpdir(), "vl-ocr-src-"));
      const filePath = join(dir, "document.bin");
      try {
        await downloadDocumentToFile(fileUrl, filePath);
        const { readFile } = await import("node:fs/promises");
        const bytes = await readFile(filePath);
        const mimeType = detectMimeType(bytes, document.mime_type);
        const provider = createOcrProvider();
        return await withOcrTimeout(
          provider.recognize({
            bytes,
            mimeType,
            documentType: input.documentType,
            filePath,
          })
        );
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });

    if (recognized.skipped) {
      await updateOcrJob(supabase, job.id, {
        status: "skipped",
        error_message: recognized.reason,
        provider_id: recognized.providerId,
      });
      const skipped = new Error(recognized.reason || "OCR skipped this document");
      skipped.name = "OcrSkippedError";
      throw skipped;
    }

    const latestDocument = await findDocumentForOcr(
      supabase,
      input.driverId,
      input.entityType,
      input.documentId
    );
    if (!latestDocument?.file_url || latestDocument.file_url !== fileUrl) {
      await updateOcrJob(supabase, job.id, {
        status: "skipped",
        error_message: "Document file changed before OCR finished",
      });
      const skipped = new Error("Document file changed before OCR finished");
      skipped.name = "OcrSkippedError";
      throw skipped;
    }

    const extraction = extractDocument({
      slotType: input.documentType,
      text: recognized.text,
      pageCount: recognized.pageCount,
    });
    const extracted = extraction.fields;
    const classification = documentTypeMismatch(input.documentType, recognized.text);
    const vrmKey = [...VRM_KEYS].find((key) => extracted[key]);
    let vrmMeta: string | null = null;
    if (vrmKey) {
      const vehicle = "vehicle_id" in document ? (await listVehicles(supabase, input.driverId)).find((item) => item.id === document.vehicle_id) : null;
      const compare = vrmKey === "covered_vehicle_registrations" ? compareVrmList : compareVrm;
      const comparison = vehicle?.license_plate ? compare(extracted[vrmKey], vehicle.license_plate) : null;
      vrmMeta = JSON.stringify(
        comparison
          ? vrmAuditEntry(comparison, { accepted: null, actorId: null, at: new Date().toISOString() })
          : { raw: extracted[vrmKey], normalised: normaliseVrm(extracted[vrmKey]), proposed: proposeVrmCorrection(extracted[vrmKey]), source: "ocr_extracted" }
      );
    }
    const priorConfirmed = findLayer(await listFieldSets(supabase, input.driverId), input.documentType, input.documentId, "admin_confirmed");
    const classificationDecision = readClassificationDecision(priorConfirmed?.fields, fileUrl, input.documentType);
    const extractedWithMeta = applyClassificationDecision({
      ...(vrmMeta ? { _vrm_check: vrmMeta } : {}),
      ...extracted,
      _ocr_confidence:
        recognized.confidence == null ? null : recognized.confidence.toFixed(4),
      _classification_mismatch: classification.mismatch ? "true" : "false",
      _classified_as: extraction.classification.documentType,
      _classification_authority: extraction.classification.authority,
      _classification_template: extraction.template,
      _classification_confidence: extraction.classification.confidence.toFixed(4),
      _classification_evidence: extraction.classification.evidence.join(" | "),
      _supporting_documents: extraction.classification.supportingDocuments.join(","),
      _template_version: extraction.templateVersion,
      _ocr_engine: extraction.ocrEngineVersion,
      _field_evidence: JSON.stringify(extraction.evidence),
      _ocr_page_count: recognized.pageCount == null ? null : String(recognized.pageCount),
      _ocr_pages: recognized.pages ? JSON.stringify(recognized.pages) : null,
      _ocr_quality_flags: recognized.qualityFlags?.length ? recognized.qualityFlags.join(",") : null,
    }, classificationDecision);
    await upsertFieldSet(supabase, {
      organization_id: driver.organization_id,
      driver_id: input.driverId,
      vehicle_id: "vehicle_id" in document ? document.vehicle_id : null,
      entity_type: input.entityType,
      document_id: input.documentId,
      document_type: input.documentType,
      layer: "ocr_extracted",
      fields: extractedWithMeta,
      source_document_id: input.documentId,
      extracted_at: new Date().toISOString(),
      confirmed_by: null,
      confirmed_at: null,
    });

    await insertFieldAudit(supabase, [
      {
        organization_id: driver.organization_id,
        driver_id: input.driverId,
        document_id: input.documentId,
        entity_type: input.entityType,
        document_type: input.documentType,
        layer: "ocr_extracted",
        field_key: "*",
        old_value: null,
        new_value: "extracted",
        actor_id: input.actorId,
      },
    ]);

    await updateOcrJob(supabase, job.id, {
      status: "completed",
      error_message: null,
      provider_id: recognized.providerId,
    });

    try {
      const { documentAutoApprovalEnabled } = await import("./document-pipeline-flags");
      if (documentAutoApprovalEnabled()) {
        const { reviewScannedDocument, rememberAutoReviewReason } = await import("./auto-review-runner");
        const decision = await reviewScannedDocument(supabase, {
          driverId: input.driverId,
          actorId: input.actorId,
          entityType: input.entityType,
          documentId: input.documentId,
          documentType: input.documentType,
        });
        await rememberAutoReviewReason(
          supabase,
          input.documentId,
          input.entityType,
          decision.reason
        );
      }
    } catch (reviewError) {
      console.error(
        "[document-auto-review]",
        reviewError instanceof Error ? reviewError.message : reviewError
      );
    }
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "OcrSkippedError") {
      await updateOcrJob(supabase, job.id, {
        status: "failed",
        error_message: error instanceof Error ? error.message : "OCR failed",
      });
    }
    throw error;
  } finally {
    clearInterval(heartbeat);
  }

  return getDriverCompliancePayload(supabase, input.driverId);
}

const AUTO_CONFIRM_CONFIDENCE = 0.98;

export async function scanDriverDocumentsOcr(
  supabase: any,
  input: { driverId: string; actorId: string }
) {
  const payload = await getDriverCompliancePayload(supabase, input.driverId);
  const targets = payload.documents.filter(
    (record) =>
      record.documentId &&
      record.fileUrl &&
      record.entityType !== "operator_licence" &&
      isStructuredDocumentType(record.documentType)
  );

  const failures: string[] = [];
  for (const record of targets) {
    try {
      await scanDocumentOcr(supabase, {
        driverId: input.driverId,
        actorId: input.actorId,
        entityType: record.entityType,
        documentId: record.documentId,
        documentType: record.documentType,
      });
    } catch (error) {
      failures.push(
        `${record.documentType}: ${error instanceof Error ? error.message : "scan failed"}`
      );
    }
  }

  const next = await getDriverCompliancePayload(supabase, input.driverId);
  return { ...next, scanFailures: failures };
}

export async function scanOrgDocumentsOcr(
  supabase: any,
  input: {
    organizationId: string;
    actorId: string;
    onProgress?: (progress: {
      driversDone: number;
      driversTotal: number;
      scanned: number;
      failed: number;
    }) => void;
  }
) {
  const { data: drivers, error } = await supabase
    .from("admin_drivers_list_v4")
    .select("id")
    .eq("organization_id", input.organizationId);
  if (error) throw new Error(error.message);

  const summary = {
    drivers: 0,
    scanned: 0,
    failed: 0,
    failures: [] as string[],
  };

  for (const driver of drivers ?? []) {
    summary.drivers += 1;
    console.log(`OCR scan progress: driver ${summary.drivers}/${(drivers ?? []).length}`);
    const result = await scanDriverDocumentsOcr(supabase, {
      driverId: driver.id,
      actorId: input.actorId,
    });
    const failures = Array.isArray(result.scanFailures) ? result.scanFailures : [];
    summary.failed += failures.length;
    summary.scanned += Math.max(
      result.documents.filter(
        (record: { documentId: string | null; fileUrl: string | null; entityType: string }) =>
          record.documentId && record.fileUrl && record.entityType !== "operator_licence"
      ).length - failures.length,
      0
    );
    summary.failures.push(...failures.map((item: string) => `${driver.id}: ${item}`));
    input.onProgress?.({
      driversDone: summary.drivers,
      driversTotal: (drivers ?? []).length,
      scanned: summary.scanned,
      failed: summary.failed,
    });
  }

  return summary;
}

type ExtractionListFilter =
  | "all"
  | "review"
  | "confirmed"
  | "mismatch"
  | "expired"
  | "expiring";

function asJsonFields(value: unknown): StructuredFields {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return omitMotTestNumber(value as StructuredFields);
}

function applyExtractionListFilters(query: any, input: {
  organizationId: string;
  filter: ExtractionListFilter;
  documentType: string;
  q: string;
  driverId?: string;
  driverIds?: string[];
}) {
  let next = query.eq("organization_id", input.organizationId);
  if (input.driverId) {
    next = next.eq("driver_id", input.driverId);
  } else if (input.driverIds) {
    next = next.in("driver_id", input.driverIds.length ? input.driverIds : ["00000000-0000-0000-0000-000000000000"]);
  }
  if (input.documentType && input.documentType !== "all") {
    next = next.eq("document_type", input.documentType);
  }
  if (input.q) {
    const escaped = input.q.replace(/[%_,]/g, "\\$&");
    next = next.ilike("driver_name", `%${escaped}%`);
  }
  if (input.filter === "review") {
    next = next.gt("extracted_count", 0).eq("admin_confirmed", false);
  } else if (input.filter === "confirmed") {
    next = next.eq("admin_confirmed", true);
  } else if (input.filter === "mismatch") {
    next = next.gt("mismatch_count", 0);
  } else if (input.filter === "expired") {
    next = next.eq("expiry_state", "expired");
  } else if (input.filter === "expiring") {
    next = next.eq("expiry_state", "expiring");
  }
  return next;
}

export async function getOrgOcrExtractionPage(
  supabase: any,
  input: {
    organizationId: string;
    page?: number;
    pageSize?: number;
    filter?: string;
    documentType?: string;
    q?: string;
    driverId?: string;
    driverIds?: string[];
  }
) {
  const page = Math.max(1, Number(input.page) || 1);
  const pageSize = Math.min(Math.max(5, Number(input.pageSize) || 20), 100);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const filter = (
    ["all", "review", "confirmed", "mismatch", "expired", "expiring"] as const
  ).includes(input.filter as ExtractionListFilter)
    ? (input.filter as ExtractionListFilter)
    : "all";
  const documentType = input.documentType || "all";
  const q = (input.q || "").trim();
  const filters = {
    organizationId: input.organizationId,
    filter,
    documentType,
    q,
    driverId: input.driverId,
    driverIds: input.driverIds,
  };

  const listQuery = applyExtractionListFilters(
    supabase
      .from("admin_document_extraction_v1")
      .select("*", { count: "exact" })
      .order("driver_name", { ascending: true })
      .order("document_type", { ascending: true })
      .range(from, to),
    filters
  );

  const totalsQuery = applyExtractionListFilters(
    supabase
      .from("admin_document_extraction_v1")
      .select("extracted_count, admin_confirmed, mismatch_count, expiry_state"),
    { ...filters, filter: "all", documentType: "all", q: input.driverId ? "" : q }
  );

  const [listResult, totalsResult] = await Promise.all([
    listQuery,
    totalsQuery,
  ]);

  if (listResult.error) throw new Error(listResult.error.message);
  if (totalsResult.error) throw new Error(totalsResult.error.message);

  const totalsRows = (totalsResult.data ?? []) as Array<{
    extracted_count: number | null;
    admin_confirmed: boolean | null;
    mismatch_count: number | null;
    expiry_state: string | null;
  }>;

  const rows = ((listResult.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    driverId: String(row.driver_id),
    driverName: (row.driver_name as string | null) || null,
    documentId: String(row.document_id),
    entityType: String(row.entity_type),
    documentType: String(row.document_type),
    status: (row.status as string | null) ?? null,
    adminConfirmed: Boolean(row.admin_confirmed),
    confidence:
      row.ocr_confidence == null || row.ocr_confidence === ""
        ? null
        : Number(row.ocr_confidence),
    fileUrl: (row.file_url as string | null) ?? null,
    mimeType: (row.mime_type as string | null) ?? null,
    declaredExpiry: (row.declared_expiry as string | null) ?? null,
    expiryState: (row.expiry_state as string) || "missing",
    motTestDate: (row.mot_test_date as string | null) ?? null,
    motCertificateExpiry: (row.mot_certificate_expiry as string | null) ?? null,
    motOperatorDue: (row.mot_operator_due as string | null) ?? null,
    motComplianceDue: (row.mot_compliance_due as string | null) ?? null,
    motRule: (row.mot_rule as string | null) ?? null,
    extracted: (() => {
      const fields = asJsonFields(row.extracted_fields);
      if ("issuing_authority" in fields) {
        fields.issuing_authority = readableLicenceAuthority(fields.issuing_authority);
      }
      return fields;
    })(),
    declared: asJsonFields(row.declared_fields),
    mismatchCount: Number(row.mismatch_count) || 0,
    extractedCount: Number(row.extracted_count) || 0,
  }));

  return {
    generatedAt: new Date().toISOString(),
    autoConfirmConfidence: AUTO_CONFIRM_CONFIDENCE,
    page,
    pageSize,
    total: listResult.count ?? rows.length,
    rows,
    totals: {
      documents: totalsRows.length,
      extracted: totalsRows.filter((row) => Number(row.extracted_count) > 0).length,
      confirmed: totalsRows.filter((row) => row.admin_confirmed).length,
      needsReview: totalsRows.filter(
        (row) => Number(row.extracted_count) > 0 && !row.admin_confirmed
      ).length,
      mismatches: totalsRows.filter((row) => Number(row.mismatch_count) > 0).length,
      expired: totalsRows.filter((row) => row.expiry_state === "expired").length,
      expiring: totalsRows.filter((row) => row.expiry_state === "expiring").length,
    },
  };
}

type ReviewQueueFilter = "check" | "ready" | "incomplete" | "expired" | "all";
type ReviewAuthorityFilter = "all" | AuthorityBucket;

function driverNeedsCheck(row: { needsReviewDocs: number; mismatchDocs: number }) {
  return row.needsReviewDocs > 0 || row.mismatchDocs > 0;
}

function matchesQueue(row: {
  can_receive_jobs: boolean | null;
  compliance_status: string | null;
  needs_review_docs?: number | null;
  mismatch_docs?: number | null;
}, queue: ReviewQueueFilter) {
  const canReceiveJobs = Boolean(row.can_receive_jobs);
  const needsCheck = (Number(row.needs_review_docs) || 0) > 0 || (Number(row.mismatch_docs) || 0) > 0;
  if (queue === "check") return canReceiveJobs && needsCheck;
  if (queue === "ready") return canReceiveJobs && !needsCheck;
  if (queue === "expired") return row.compliance_status === "expired";
  if (queue === "incomplete") {
    return row.compliance_status === "missing" || row.compliance_status === "no_vehicle";
  }
  return true;
}

export async function getOrgDriverReviewQueue(
  supabase: any,
  input: {
    organizationId: string;
    page?: number;
    pageSize?: number;
    queue?: string;
    authority?: string;
    q?: string;
  }
) {
  const page = Math.max(1, Number(input.page) || 1);
  const pageSize = Math.min(Math.max(5, Number(input.pageSize) || 20), 100);
  const queue = (["check", "ready", "incomplete", "expired", "all"] as const).includes(
    input.queue as ReviewQueueFilter
  )
    ? (input.queue as ReviewQueueFilter)
    : "check";
  const authorityFilters = ["all", ...AUTHORITY_BUCKETS] as const;
  const authority = authorityFilters.includes(input.authority as ReviewAuthorityFilter)
    ? (input.authority as ReviewAuthorityFilter)
    : "all";
  const q = (input.q || "").trim().toLowerCase();

  const { data, error } = await supabase
    .from("admin_driver_review_queue_v1")
    .select("*")
    .eq("organization_id", input.organizationId)
    .order("driver_name", { ascending: true });
  if (error) throw new Error(error.message);

  const { loadFleetDriverStatuses } = await import("@/lib/compliance/fleet-driver-status");
  const fleet = await loadFleetDriverStatuses({ allowStale: true });
  const fleetById = new Map(fleet.map((row) => [row.driverId, row]));
  const mapped = ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const driverAuthority = (row.driver_licence_authority as string | null) ?? null;
    const vehicleAuthority = (row.vehicle_licence_authority as string | null) ?? null;
    const authorityBucket = driverAuthorityBucket(driverAuthority, vehicleAuthority);
    const status = fleetById.get(String(row.driver_id));
    return {
      driverId: String(row.driver_id),
      driverName: (row.driver_name as string | null) || "Driver",
      canReceiveJobs: status ? status.jobEligibility === "Ready" : false,
      complianceStatus: status?.complianceStatus || String(row.compliance_status || "missing"),
      driverLicenceAuthority: formatAuthorityLabel(normalizeLicenceAuthority(driverAuthority)),
      vehicleLicenceAuthority: formatAuthorityLabel(normalizeLicenceAuthority(vehicleAuthority)),
      authorityBucket,
      uploadedDocs: Number(row.uploaded_docs) || 0,
      needsReviewDocs: Number(row.needs_review_docs) || 0,
      mismatchDocs: Number(row.mismatch_docs) || 0,
      expiredDocs: Number(row.expired_docs) || 0,
    };
  });

  const searched = q
    ? mapped.filter((row) => row.driverName.toLowerCase().includes(q))
    : mapped;
  const queued = searched.filter((row) =>
    matchesQueue(
      {
        can_receive_jobs: row.canReceiveJobs,
        compliance_status: row.complianceStatus,
        needs_review_docs: row.needsReviewDocs,
        mismatch_docs: row.mismatchDocs,
      },
      queue
    )
  );
  const filtered =
    authority === "all"
      ? queued
      : queued.filter((row) => row.authorityBucket === authority);

  const from = (page - 1) * pageSize;
  const pageRows = filtered.slice(from, from + pageSize);
  const rows = await attachQueueNotify(supabase, pageRows);
  return {
    generatedAt: new Date().toISOString(),
    page,
    pageSize,
    total: filtered.length,
    driverIds: filtered.map((row) => row.driverId),
    rows,
    totals: {
      drivers: searched.length,
      ready: searched.filter((row) => row.canReceiveJobs && !driverNeedsCheck(row)).length,
      needsChecking: searched.filter((row) => row.canReceiveJobs && driverNeedsCheck(row)).length,
      incomplete: searched.filter(
        (row) => row.complianceStatus === "missing" || row.complianceStatus === "no_vehicle"
      ).length,
      expired: searched.filter((row) => row.complianceStatus === "expired").length,
      tfl: searched.filter((row) => row.authorityBucket === "TfL").length,
      hertsmere: searched.filter((row) => row.authorityBucket === "Hertsmere").length,
      castlePoint: searched.filter((row) => row.authorityBucket === "Castle Point").length,
      needsAuthority: searched.filter(
        (row) => row.authorityBucket === "missing" || row.authorityBucket === "unclear"
      ).length,
      needsReview: searched
        .filter((row) => row.canReceiveJobs)
        .reduce((sum, row) => sum + row.needsReviewDocs, 0),
    },
  };
}

async function attachQueueNotify(
  supabase: any,
  rows: Array<{
    driverId: string;
    driverName: string;
    canReceiveJobs: boolean;
    complianceStatus: string;
    driverLicenceAuthority: string;
    vehicleLicenceAuthority: string;
    authorityBucket: string;
    uploadedDocs: number;
    needsReviewDocs: number;
    mismatchDocs: number;
    expiredDocs: number;
  }>
) {
  const driverIds = rows.map((row) => row.driverId);
  if (driverIds.length === 0) return rows;

  const [driversResult, driverDocsResult, vehiclesResult] = await Promise.all([
    supabase.from("drivers").select("id, phone").in("id", driverIds),
    supabase
      .from("driver_documents")
      .select("driver_id, document_type, status, expiry_date, file_url")
      .in("driver_id", driverIds),
    supabase.from("vehicles").select("id, driver_id, license_plate").in("driver_id", driverIds).is("deleted_at", null),
  ]);
  if (driversResult.error) throw new Error(driversResult.error.message);
  if (driverDocsResult.error) throw new Error(driverDocsResult.error.message);
  if (vehiclesResult.error) throw new Error(vehiclesResult.error.message);

  const vehicles = (vehiclesResult.data ?? []) as Array<{
    id: string;
    driver_id: string;
    license_plate: string | null;
  }>;
  const vehicleIds = vehicles.map((vehicle) => vehicle.id);
  const vehicleDocsResult = vehicleIds.length
    ? await supabase
        .from("vehicle_documents")
        .select("vehicle_id, document_type, status, expiry_date, file_url")
        .in("vehicle_id", vehicleIds)
    : { data: [], error: null };
  if (vehicleDocsResult.error) throw new Error(vehicleDocsResult.error.message);

  const v5cResult = await supabase
    .from("admin_document_extraction_v1")
    .select("driver_id, vehicle_id, document_type, declared_fields, extracted_fields")
    .in("driver_id", driverIds)
    .eq("document_type", "v5c_logbook");
  if (v5cResult.error) throw new Error(v5cResult.error.message);

  const motRegisterResult = vehicleIds.length
    ? await supabase
        .from("admin_vehicle_register_v1")
        .select("vehicle_id, mot_expiry, mot_exempt, mot_needs_date_check")
        .in("vehicle_id", vehicleIds)
    : { data: [], error: null };
  if (motRegisterResult.error) throw new Error(motRegisterResult.error.message);
  const motDueByVehicle = Object.fromEntries(
    ((motRegisterResult.data ?? []) as Array<{
      vehicle_id: string;
      mot_expiry: string | null;
      mot_exempt: boolean | null;
      mot_needs_date_check: boolean | null;
    }>).map((row) => [
      row.vehicle_id,
      {
        complianceDue: row.mot_expiry ? String(row.mot_expiry).slice(0, 10) : null,
        exempt: Boolean(row.mot_exempt),
        needsDateCheck: Boolean(row.mot_needs_date_check),
      },
    ])
  );

  const phones = new Map(
    ((driversResult.data ?? []) as Array<{ id: string; phone: string | null }>).map((row) => [row.id, row.phone])
  );

  return rows.map((row) => {
    const driverVehicles = vehicles.filter((vehicle) => vehicle.driver_id === row.driverId);
    const vehicleIdSet = new Set(driverVehicles.map((vehicle) => vehicle.id));
    const notifyItems = collectDriverNotifyItems({
      driverDocuments: ((driverDocsResult.data ?? []) as Array<Record<string, unknown>>)
        .filter((doc) => doc.driver_id === row.driverId)
        .map((doc) => ({
          document_type: String(doc.document_type),
          status: (doc.status as string | null) ?? null,
          expiry_date: (doc.expiry_date as string | null) ?? null,
          file_url: (doc.file_url as string | null) ?? null,
        })),
      vehicles: driverVehicles.map((vehicle) => ({
        id: vehicle.id,
        license_plate: vehicle.license_plate,
      })),
      vehicleDocuments: ((vehicleDocsResult.data ?? []) as Array<Record<string, unknown>>)
        .filter((doc) => vehicleIdSet.has(String(doc.vehicle_id)))
        .map((doc) => ({
          vehicle_id: String(doc.vehicle_id),
          document_type: String(doc.document_type),
          status: (doc.status as string | null) ?? null,
          expiry_date: (doc.expiry_date as string | null) ?? null,
          file_url: (doc.file_url as string | null) ?? null,
        })),
      v5cRecords: v5cRecordsFromExtractionRows(
        (v5cResult.data ?? []) as Array<{
          driver_id?: string;
          vehicle_id?: string | null;
          document_type?: string;
          declared_fields?: Record<string, unknown> | null;
          extracted_fields?: Record<string, unknown> | null;
        }>,
        row.driverId
      ),
      motDueByVehicle: Object.fromEntries(
        Object.entries(motDueByVehicle).filter(([vehicleId]) => vehicleIdSet.has(vehicleId))
      ),
    });
    return {
      ...row,
      phone: phones.get(row.driverId) ?? null,
      notifyItems,
      whatsappMessage: buildDriverWhatsAppMessage({
        driverName: row.driverName,
        items: notifyItems,
      }),
    };
  });
}

export async function getOrgOcrExtractionReport(supabase: any, organizationId: string) {
  const { data: drivers, error } = await supabase
    .from("admin_drivers_list_v4")
    .select("id, first_name, last_name, email, organization_id")
    .eq("organization_id", organizationId)
    .order("first_name", { ascending: true });
  if (error) throw new Error(error.message);

  const rows = [];
  for (const driver of drivers ?? []) {
    const payload = await getDriverCompliancePayload(supabase, driver.id);
    const driverName =
      [driver.first_name, driver.last_name].filter(Boolean).join(" ") || driver.email;
    for (const record of payload.documents) {
      if (record.entityType === "operator_licence" || !record.documentId) continue;
      const extracted = Object.fromEntries(
        record.fields.map((field) => [field.key, field.extracted])
      ) as StructuredFields;
      const declared = Object.fromEntries(
        record.fields.map((field) => [field.key, field.declared])
      ) as StructuredFields;
      const mismatches = record.fields.filter(
        (field) => field.extracted && field.declared && field.matchStatus === "mismatch"
      );
      rows.push({
        driverId: driver.id,
        driverName,
        documentId: record.documentId,
        entityType: record.entityType,
        documentType: record.documentType,
        status: record.status,
        adminConfirmed: record.adminConfirmed,
        confidence: record.ocrConfidence,
        fileUrl: record.fileUrl,
        mimeType: record.mimeType,
        declaredExpiry: record.declaredExpiry,
        expiryState: record.motDue
          ? record.motDue.exempt
            ? "valid"
            : record.motDue.needsDateCheck
              ? "missing"
              : expiryState(record.motDue.complianceDue, record.status)
          : expiryState(record.declaredExpiry, record.status),
        motTestDate: record.motDue?.testDate ?? null,
        motCertificateExpiry: record.motDue?.certificateExpiry ?? null,
        motOperatorDue: record.motDue?.operatorDue ?? null,
        motComplianceDue:
          record.motDue?.needsRuleReview || record.motDue?.needsDateCheck
            ? record.motDue?.operatorDue ?? null
            : record.motDue?.complianceDue ?? null,
        motRule: record.motDue?.rule ?? null,
        extracted,
        declared,
        mismatchCount: mismatches.length,
        extractedCount: Object.entries(extracted).filter(
          ([key, value]) => !key.startsWith("_") && Boolean(value)
        ).length,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    autoConfirmConfidence: AUTO_CONFIRM_CONFIDENCE,
    rows,
    totals: {
      documents: rows.length,
      extracted: rows.filter((row) => row.extractedCount > 0).length,
      confirmed: rows.filter((row) => row.adminConfirmed).length,
      needsReview: rows.filter((row) => row.extractedCount > 0 && !row.adminConfirmed).length,
      mismatches: rows.filter((row) => row.mismatchCount > 0).length,
      expired: rows.filter((row) => row.expiryState === "expired").length,
      expiring: rows.filter((row) => row.expiryState === "expiring").length,
    },
  };
}

export async function getOrgDocumentExpiryReport(supabase: any, organizationId: string) {
  const { data: drivers, error } = await supabase
    .from("admin_drivers_list_v4")
    .select("id, first_name, last_name, email, operator_licence_expiry")
    .eq("organization_id", organizationId);
  if (error) throw new Error(error.message);

  const driverRows = (drivers ?? []) as Array<{
    id: string;
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    operator_licence_expiry: string | null;
  }>;
  const driverIds = driverRows.map((driver) => driver.id);
  const names = new Map<string, string>(
    driverRows.map((driver) => [
      driver.id,
      [driver.first_name, driver.last_name].filter(Boolean).join(" ") || driver.email || "Driver",
    ])
  );

  const items: Array<{
    driverId: string;
    driverName: string;
    documentId: string | null;
    entityType: string;
    documentType: string;
    expiryDate: string | null;
    status: string | null;
    expiryState: "expired" | "expiring";
  }> = [];

  if (driverIds.length > 0) {
    const { data: driverDocs, error: driverDocsError } = await supabase
      .from("driver_documents")
      .select("id, driver_id, document_type, status, expiry_date")
      .in("driver_id", driverIds);
    if (driverDocsError) throw new Error(driverDocsError.message);

    for (const doc of (driverDocs ?? []) as Array<{
      id: string;
      driver_id: string;
      document_type: string;
      status: string | null;
      expiry_date: string | null;
    }>) {
      if (doc.document_type === "electronic_counterpart") continue;
      const state = expiryState(doc.expiry_date, doc.status);
      if (state !== "expired" && state !== "expiring") continue;
      items.push({
        driverId: doc.driver_id,
        driverName: names.get(doc.driver_id) || "Driver",
        documentId: doc.id,
        entityType: "driver_document",
        documentType: doc.document_type,
        expiryDate: doc.expiry_date,
        status: doc.status,
        expiryState: state,
      });
    }

    const { data: vehicles, error: vehiclesError } = await supabase
      .from("vehicles")
      .select("id, driver_id")
      .in("driver_id", driverIds)
      .is("deleted_at", null);
    if (vehiclesError) throw new Error(vehiclesError.message);

    const vehicleDriver = new Map<string, string>(
      ((vehicles ?? []) as Array<{ id: string; driver_id: string }>).map((vehicle) => [
        vehicle.id,
        vehicle.driver_id,
      ])
    );
    const vehicleIds = [...vehicleDriver.keys()];
    if (vehicleIds.length > 0) {
      const { data: vehicleDocs, error: vehicleDocsError } = await supabase
        .from("vehicle_documents")
        .select("id, vehicle_id, document_type, status, expiry_date")
        .in("vehicle_id", vehicleIds);
      if (vehicleDocsError) throw new Error(vehicleDocsError.message);

      const { data: motRegister, error: motRegisterError } = await supabase
        .from("admin_vehicle_register_v1")
        .select("vehicle_id, mot_expiry, mot_exempt, mot_needs_date_check")
        .in("vehicle_id", vehicleIds);
      if (motRegisterError) throw new Error(motRegisterError.message);
      const motByVehicle = new Map(
        ((motRegister ?? []) as Array<{
          vehicle_id: string;
          mot_expiry: string | null;
          mot_exempt: boolean | null;
          mot_needs_date_check: boolean | null;
        }>).map((row) => [row.vehicle_id, row])
      );

      for (const doc of (vehicleDocs ?? []) as Array<{
        id: string;
        vehicle_id: string;
        document_type: string;
        status: string | null;
        expiry_date: string | null;
      }>) {
        const mot = doc.document_type === "mot_certificate" ? motByVehicle.get(doc.vehicle_id) : null;
        if (mot?.mot_exempt || mot?.mot_needs_date_check) continue;
        const expiryDate = mot?.mot_expiry || doc.expiry_date;
        const state = expiryState(expiryDate, mot ? null : doc.status);
        if (state !== "expired" && state !== "expiring") continue;
        const driverId = vehicleDriver.get(doc.vehicle_id);
        if (!driverId) continue;
        items.push({
          driverId,
          driverName: names.get(driverId) || "Driver",
          documentId: doc.id,
          entityType: "vehicle_document",
          documentType: doc.document_type,
          expiryDate,
          status: doc.status,
          expiryState: state,
        });
      }
    }
  }

  for (const driver of driverRows) {
    const state = expiryState(driver.operator_licence_expiry, null);
    if (state !== "expired" && state !== "expiring") continue;
    items.push({
      driverId: driver.id,
      driverName: names.get(driver.id) || "Driver",
      documentId: null,
      entityType: "operator_licence",
      documentType: "operator_licence",
      expiryDate: driver.operator_licence_expiry,
      status: "recorded",
      expiryState: state,
    });
  }

  items.sort((a, b) => {
    if (a.expiryState !== b.expiryState) return a.expiryState === "expired" ? -1 : 1;
    return String(a.expiryDate || "").localeCompare(String(b.expiryDate || ""));
  });

  return {
    generatedAt: new Date().toISOString(),
    expiredCount: items.filter((item) => item.expiryState === "expired").length,
    expiringCount: items.filter((item) => item.expiryState === "expiring").length,
    items,
  };
}

export async function getOrgTflWeeklyReport(supabase: any, organizationId: string) {
  const { data: drivers, error } = await supabase
    .from("admin_drivers_list_v4")
    .select("id, first_name, last_name, email, organization_id")
    .eq("organization_id", organizationId)
    .order("first_name", { ascending: true });
  if (error) throw new Error(error.message);

  const driverRows = [];
  const vehicleRows = [];

  for (const driver of drivers ?? []) {
    const payload = await getDriverCompliancePayload(supabase, driver.id);
    driverRows.push({
      ...payload.tflWeeklyDrivers,
      driverName: [driver.first_name, driver.last_name].filter(Boolean).join(" ") || driver.email,
    });
    for (const vehicle of payload.tflWeeklyVehicles) {
      vehicleRows.push({
        ...vehicle,
        driverName: [driver.first_name, driver.last_name].filter(Boolean).join(" ") || driver.email,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    drivers: driverRows,
    vehicles: vehicleRows,
    driverErrorCount: driverRows.filter((row) => row.errors.length > 0).length,
    vehicleErrorCount: vehicleRows.filter((row) => row.errors.length > 0).length,
  };
}
