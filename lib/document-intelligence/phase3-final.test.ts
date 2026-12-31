import assert from "node:assert/strict";
import test from "node:test";
import { compareFieldLayers } from "./comparison";
import {
  DOCUMENT_STANDARDS,
  DOCUMENT_STANDARDS_VERSION,
  PHOTOGRAPH_STANDARDS,
  REQUIRED_PHOTOGRAPH_TYPES,
  isOptionalDocumentType,
  isRequiredPhotographType,
  standardForDocumentType,
} from "./document-standards";
import { resolveDocumentStatusDimensions } from "./document-status-dimensions";
import { emptyFieldsForType } from "./field-catalog";
import { reviewVisibleFields } from "./pco-name-fields";
import {
  FIELD_SET_QUERY_CHUNK,
  chunkDocumentIds,
  fieldsFromIdentityCollapse,
  resolveListDocumentStatus,
} from "./list-document-status";
import { isOptionalDocument, isRequiredPhotograph } from "@/lib/features/documents/document-display";
import {
  REQUIRED_DRIVER_DOC_TYPES,
  REQUIRED_VEHICLE_PAPER_TYPES,
  REQUIRED_VEHICLE_PHOTO_TYPES,
  buildDocumentsOverviewSummary,
} from "@/lib/features/drivers/compliance.utils";
import { buildDocumentSummary } from "@/lib/features/drivers/fleet-table";
import type { Driver, DriverDocument, VehicleDocument } from "@/lib/features/drivers/drivers.types";

const VEHICLE_PHOTOS = [
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
] as const;

test("standards version reflects final Phase 3 photograph and list-status corrections", () => {
  assert.equal(DOCUMENT_STANDARDS_VERSION, "2026-12-29.phase3.v2");
  for (const documentType of Object.keys(DOCUMENT_STANDARDS)) {
    assert.equal(DOCUMENT_STANDARDS[documentType as keyof typeof DOCUMENT_STANDARDS].version, DOCUMENT_STANDARDS_VERSION);
  }
  for (const photographType of REQUIRED_PHOTOGRAPH_TYPES) {
    assert.equal(PHOTOGRAPH_STANDARDS[photographType].version, DOCUMENT_STANDARDS_VERSION);
    assert.equal(PHOTOGRAPH_STANDARDS[photographType].requirement, "mandatory");
  }
});

test("four required vehicle photographs are not optional", () => {
  assert.equal(REQUIRED_VEHICLE_PHOTO_TYPES.length, 4);
  for (const photographType of VEHICLE_PHOTOS) {
    assert.equal(isRequiredPhotographType(photographType), true);
    assert.equal(isRequiredPhotograph(photographType), true);
    assert.equal(isOptionalDocumentType(photographType), false);
    assert.equal(isOptionalDocument(photographType), false);
    assert.equal(standardForDocumentType(photographType)?.requirement, "mandatory");
  }
  assert.equal(isOptionalDocumentType("electronic_counterpart"), true);
  assert.equal(isOptionalDocumentType("hire_agreement"), true);
  assert.equal(isOptionalDocument("electronic_counterpart"), true);
});

test("missing required vehicle photograph is required missing evidence, not optional", () => {
  for (const photographType of VEHICLE_PHOTOS) {
    const dimensions = resolveDocumentStatusDimensions({
      documentType: photographType,
      status: "missing",
      fileUrl: null,
    });
    assert.equal(dimensions.optionalDocumentNotProvided, false);
    assert.equal(dimensions.missingRequiredPhotograph, true);
    assert.equal(dimensions.missingPhysicalDocument, false);
    assert.equal(dimensions.listDataCheck, "Required photograph not provided");
    assert.notEqual(dimensions.listDataCheck, "Optional document not provided");
  }
});

test("profile photograph is required and stays separate from the 5+4 counters", () => {
  assert.equal(isRequiredPhotographType("profile_photo"), true);
  assert.equal(isOptionalDocument("profile_photo"), false);
  assert.equal(standardForDocumentType("profile_photo")?.requirement, "mandatory");
  const missing = resolveDocumentStatusDimensions({
    documentType: "profile_photo",
    status: "missing",
    fileUrl: null,
  });
  assert.equal(missing.listDataCheck, "Required photograph not provided");
  assert.equal(missing.optionalDocumentNotProvided, false);

  const summary = buildDocumentsOverviewSummary(
    {} as Driver,
    [] as DriverDocument[],
    [] as VehicleDocument[],
    [{ id: "veh-1", license_plate: "TEST" }]
  );
  assert.equal(summary.driverRequired, REQUIRED_DRIVER_DOC_TYPES.length);
  assert.equal(summary.vehiclePaperRequired, REQUIRED_VEHICLE_PAPER_TYPES.length);
  assert.equal(summary.totalRequired, 9);
  assert.equal(summary.vehiclePhotoRequired, 4);
  assert.equal(summary.totalRequired, summary.driverRequired + summary.vehiclePaperRequired);
});

test("Documents Centre field-set lookup stays within a bounded identifier chunk", () => {
  const ids = Array.from({ length: 1413 }, (_, index) => `doc-${index + 1}`);
  const chunks = chunkDocumentIds(ids);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= FIELD_SET_QUERY_CHUNK));
  assert.equal(chunks.flat().length, ids.length);
});

test("Documents Centre By Document uses full status dimensions without opening review", () => {
  const confirmed = {
    licence_number: "PCO-CONFIRMED",
    issuing_authority: "TfL",
    expiry_date: "2027-01-01",
  };
  const extracted = {
    licence_number: "PCO-CONFIRMED",
    issuing_authority: "TfL",
    expiry_date: "2027-01-01",
  };
  const collapsed = fieldsFromIdentityCollapse({
    licence_number: "PCO-CONFIRMED",
    issuing_authority: "TfL",
    expiry_date: "2027-01-01",
  });
  const collapsedDimensions = resolveDocumentStatusDimensions({
    documentType: "pco_licence",
    status: "approved",
    fileUrl: "https://example.invalid/pco.jpg",
    extractedAt: "2026-12-28T00:00:00.000Z",
    fields: collapsed,
  });
  const list = resolveListDocumentStatus({
    documentId: "doc-pco",
    documentType: "pco_licence",
    status: "approved",
    fileUrl: "https://example.invalid/pco.jpg",
    expiryDate: "2027-01-01",
    declared: confirmed,
    extracted,
    confirmed,
    extractedAt: "2026-12-28T00:00:00.000Z",
    confirmedAt: "2026-12-28T00:00:00.000Z",
  });
  const profile = resolveDocumentStatusDimensions({
    documentType: "pco_licence",
    status: "approved",
    fileUrl: "https://example.invalid/pco.jpg",
    expiryDate: "2027-01-01",
    extractedAt: "2026-12-28T00:00:00.000Z",
    adminConfirmed: true,
    fields: compareFieldLayers({
      documentType: "pco_licence",
      declared: { ...emptyFieldsForType("pco_licence"), ...confirmed },
      extracted: { ...emptyFieldsForType("pco_licence"), ...extracted },
      confirmed: { ...emptyFieldsForType("pco_licence"), ...confirmed },
      official: emptyFieldsForType("pco_licence"),
    }),
  });

  assert.equal(collapsedDimensions.verification, "unconfirmed");
  assert.notEqual(collapsedDimensions.listDataCheck, profile.listDataCheck);
  assert.equal(list.dimensions.approval, profile.approval);
  assert.equal(list.dimensions.extraction, profile.extraction);
  assert.equal(list.dimensions.verification, profile.verification);
  assert.equal(list.dimensions.listDataCheck, profile.listDataCheck);
  assert.equal(list.dimensions.verification, "administrator_confirmed");
  assert.match(list.dimensions.listDataCheck, /Confirmed/);
});

test("fleet driver list does not classify missing vehicle photographs as optional", () => {
  const summary = buildDocumentSummary({
    driverDocs: [
      { document_type: "driving_licence", status: "approved", expiry_date: null },
      { document_type: "proof_of_identity", status: "approved", expiry_date: null },
      { document_type: "electronic_counterpart", status: "approved", expiry_date: null },
      { document_type: "pco_licence", status: "approved", expiry_date: null },
      { document_type: "bank_statement", status: "approved", expiry_date: null },
      { document_type: "proof_of_address", status: "approved", expiry_date: null },
    ],
    vehicleDocs: [
      { document_type: "phv_licence", status: "approved", expiry_date: null },
      { document_type: "mot_certificate", status: "approved", expiry_date: null },
      { document_type: "insurance_certificate", status: "approved", expiry_date: null },
      { document_type: "v5c_logbook", status: "approved", expiry_date: null },
    ],
    motExempt: false,
  });
  assert.equal(summary.documents_optional_missing_count, 0);
  assert.equal(summary.documents_missing_count, 4);
  assert.equal(summary.documents_photo_uploaded, 0);
  assert.equal(summary.documents_summary_label, "4 mandatory missing");
  assert.deepEqual(summary.documents_missing_labels, [
    "Exterior Front",
    "Exterior Rear",
    "Interior Front",
    "Interior Rear",
  ]);
  assert.equal(summary.documents_mandatory_valid, 9);
  assert.equal(summary.documents_mandatory_applicable, 9);
  assert.equal(summary.documents_photo_valid, 0);
});

test("operational MOT overdue reduces the currently valid mandatory counter", () => {
  const summary = buildDocumentSummary({
    driverDocs: [
      { document_type: "driving_licence", status: "approved", expiry_date: "2028-01-01" },
      { document_type: "pco_licence", status: "approved", expiry_date: "2028-01-01" },
      { document_type: "bank_statement", status: "approved", expiry_date: null },
      { document_type: "proof_of_address", status: "approved", expiry_date: null },
    ],
    vehicleDocs: [
      { document_type: "phv_licence", status: "approved", expiry_date: "2028-01-01" },
      { document_type: "mot_certificate", status: "approved", expiry_date: "2027-06-01" },
      { document_type: "insurance_certificate", status: "approved", expiry_date: "2028-01-01" },
      { document_type: "v5c_logbook", status: "approved", expiry_date: null },
    ],
    motExempt: false,
    motComplianceDue: "2020-01-01",
    identitySatisfiedByLicence: true,
  });
  assert.equal(summary.documents_mandatory_applicable, 8);
  assert.equal(summary.documents_mandatory_valid, 7);
  assert.equal(summary.documents_expired_labels.includes("MOT Certificate"), true);
});

test("a legally MOT-exempt vehicle is not penalised for a missing MOT", () => {
  const summary = buildDocumentSummary({
    driverDocs: [
      { document_type: "driving_licence", status: "approved", expiry_date: "2028-01-01" },
      { document_type: "pco_licence", status: "approved", expiry_date: "2028-01-01" },
      { document_type: "bank_statement", status: "approved", expiry_date: null },
      { document_type: "proof_of_address", status: "approved", expiry_date: null },
    ],
    vehicleDocs: [
      { document_type: "phv_licence", status: "approved", expiry_date: "2028-01-01" },
      { document_type: "insurance_certificate", status: "approved", expiry_date: "2028-01-01" },
      { document_type: "v5c_logbook", status: "approved", expiry_date: null },
    ],
    motExempt: true,
    identitySatisfiedByLicence: true,
  });
  assert.equal(summary.documents_mandatory_applicable, 7);
  assert.equal(summary.documents_mandatory_valid, 7);
  assert.equal(summary.documents_exempt_count, 1);
});

test("previous Phase 3B optional-document cases still pass and photos are no longer optional", () => {
  const optional = resolveDocumentStatusDimensions({
    documentType: "electronic_counterpart",
    status: "missing",
    fileUrl: null,
    fields: compareFieldLayers({
      documentType: "electronic_counterpart",
      declared: emptyFieldsForType("electronic_counterpart"),
      extracted: emptyFieldsForType("electronic_counterpart"),
      confirmed: emptyFieldsForType("electronic_counterpart"),
      official: emptyFieldsForType("electronic_counterpart"),
    }),
  });
  const previouslyWrongPhoto = resolveDocumentStatusDimensions({
    documentType: "vehicle_photo_exterior_front",
    status: "missing",
    fileUrl: null,
  });
  assert.equal(optional.listDataCheck, "Optional document not provided");
  assert.equal(previouslyWrongPhoto.listDataCheck, "Required photograph not provided");
  assert.notEqual(previouslyWrongPhoto.listDataCheck, "Optional document not provided");
});

test("TfL PCO with full name hides unused forenames and surname from review", () => {
  const fields = compareFieldLayers({
    documentType: "pco_licence",
    declared: {
      licence_number: "PCO-1",
      issuing_authority: "TfL",
      full_name: "ALEX SAMPLE HOLDER",
      expiry_date: "2027-01-01",
    },
    extracted: {
      licence_number: "PCO-1",
      issuing_authority: "TfL",
      full_name: "ALEX SAMPLE HOLDER",
      expiry_date: "2027-01-01",
    },
    confirmed: {},
    official: {},
  });
  const visible = reviewVisibleFields(fields).map((field) => field.key);
  assert.equal(fields.find((field) => field.key === "full_name")?.hiddenFromReview, false);
  assert.equal(fields.find((field) => field.key === "forenames")?.reviewState, "NOT_APPLICABLE");
  assert.equal(fields.find((field) => field.key === "surname")?.reviewState, "NOT_APPLICABLE");
  assert.equal(fields.find((field) => field.key === "forenames")?.hiddenFromReview, true);
  assert.equal(fields.find((field) => field.key === "surname")?.hiddenFromReview, true);
  assert.equal(visible.includes("full_name"), true);
  assert.equal(visible.includes("forenames"), false);
  assert.equal(visible.includes("surname"), false);
});

test("council PCO keeps forenames and surname when those values exist", () => {
  const fields = compareFieldLayers({
    documentType: "pco_licence",
    declared: {
      licence_number: "PCO-2",
      issuing_authority: "Hertsmere",
      full_name: "ALEX SAMPLE",
      forenames: "ALEX",
      surname: "SAMPLE",
      expiry_date: "2027-01-01",
    },
    extracted: {
      licence_number: "PCO-2",
      issuing_authority: "Hertsmere",
      forenames: "ALEX",
      surname: "SAMPLE",
    },
    confirmed: {},
    official: {},
  });
  const visible = reviewVisibleFields(fields).map((field) => field.key);
  assert.equal(fields.find((field) => field.key === "forenames")?.hiddenFromReview, false);
  assert.equal(fields.find((field) => field.key === "surname")?.hiddenFromReview, false);
  assert.equal(visible.includes("forenames"), true);
  assert.equal(visible.includes("surname"), true);
});

test("driving licence still shows forenames and surname", () => {
  const fields = compareFieldLayers({
    documentType: "driving_licence",
    declared: { licence_number: "DL-1", surname: "SAMPLE", expiry_date: "2027-01-01" },
    extracted: { licence_number: "DL-1", surname: "SAMPLE", forenames: "ALEX" },
    confirmed: {},
    official: {},
  });
  const visible = reviewVisibleFields(fields).map((field) => field.key);
  assert.equal(visible.includes("forenames"), true);
  assert.equal(visible.includes("surname"), true);
  assert.equal(Boolean(fields.find((field) => field.key === "surname")?.hiddenFromReview), false);
});

test("PCO without a full-name layout still shows empty forenames and surname", () => {
  const fields = compareFieldLayers({
    documentType: "pco_licence",
    declared: { licence_number: "PCO-3", issuing_authority: "Hertsmere", expiry_date: "2027-01-01" },
    extracted: { licence_number: "PCO-3", issuing_authority: "Hertsmere" },
    confirmed: {},
    official: {},
  });
  const visible = reviewVisibleFields(fields).map((field) => field.key);
  assert.equal(visible.includes("forenames"), true);
  assert.equal(visible.includes("surname"), true);
  assert.equal(fields.find((field) => field.key === "forenames")?.reviewState, "MISSING");
});
