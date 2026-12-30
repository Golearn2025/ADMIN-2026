import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  aliasesForPhotoSlot,
  findDocumentForPhotoSlot,
  photoSlotForDocumentType,
  photoSlotSatisfiedByTypes,
} from "./photo-slots";
import { validateUploadContent } from "./upload-content-validation";
import { emptyAccountMustNotOcr, shouldEnqueueOcrForUpload } from "./ocr-upload-trigger";
import {
  buildDriverConfirmationPrefill,
  declaredFieldsFromDriverConfirmation,
  driverConfirmationTouchesProtectedLayer,
  profilePrefillFromOcr,
} from "./driver-confirmation";
import { REQUIRED_VEHICLE_PHOTO_TYPES } from "@/lib/features/drivers/compliance.utils";
import { isRequiredPhotographType } from "./document-standards";

test("VL-DEC-005 Admin photograph slots are Front Rear Interior Front Interior Rear", () => {
  assert.deepEqual([...REQUIRED_VEHICLE_PHOTO_TYPES], [
    "vehicle_photo_exterior_front",
    "vehicle_photo_exterior_rear",
    "vehicle_photo_interior_front",
    "vehicle_photo_interior_rear",
  ]);
  assert.equal(isRequiredPhotographType("vehicle_photo_exterior_side"), false);
  assert.equal(isRequiredPhotographType("vehicle_photo_interior"), false);
  assert.equal(isRequiredPhotographType("vehicle_photo_interior_front"), true);
  assert.equal(isRequiredPhotographType("vehicle_photo_interior_rear"), true);
});

test("original interior photographs stay independent slots and Side is not required", () => {
  assert.equal(photoSlotForDocumentType("vehicle_photo_interior_front"), "vehicle_photo_interior_front");
  assert.equal(photoSlotForDocumentType("vehicle_photo_interior_rear"), "vehicle_photo_interior_rear");
  assert.equal(photoSlotForDocumentType("vehicle_photo_exterior_side"), null);
  assert.equal(photoSlotSatisfiedByTypes(["vehicle_photo_interior_front"], "vehicle_photo_interior_front"), true);
  assert.equal(photoSlotSatisfiedByTypes(["vehicle_photo_interior_front"], "vehicle_photo_interior_rear"), false);
  assert.deepEqual(aliasesForPhotoSlot("vehicle_photo_interior_rear"), ["vehicle_photo_interior_rear"]);
  const match = findDocumentForPhotoSlot(
    [{ document_type: "vehicle_photo_interior_rear" }],
    "vehicle_photo_interior_rear"
  );
  assert.equal(match?.document_type, "vehicle_photo_interior_rear");
});

test("OCR upload trigger skips empty files, photos and empty accounts", () => {
  assert.equal(shouldEnqueueOcrForUpload({ fileUrl: null, documentType: "driving_licence" }), false);
  assert.equal(
    shouldEnqueueOcrForUpload({
      fileUrl: "https://example.invalid/front.jpg",
      documentType: "vehicle_photo_exterior_front",
    }),
    false
  );
  assert.equal(
    shouldEnqueueOcrForUpload({
      fileUrl: "https://example.invalid/v5c.pdf",
      documentType: "v5c_logbook",
    }),
    true
  );
  assert.equal(
    shouldEnqueueOcrForUpload({
      fileUrl: "https://example.invalid/id.jpg",
      documentType: "proof_of_identity",
    }),
    true
  );
  assert.equal(emptyAccountMustNotOcr(0), true);
});

test("driver confirmation prefill uses OCR then stores declared values only", () => {
  const prefill = buildDriverConfirmationPrefill("driving_licence", {
    ocr_extracted: { date_of_birth: "1990-01-15", surname: "SAMPLE" },
    admin_confirmed: { surname: "CONFIRMED" },
    officially_verified: { licence_number: "OFFICIAL" },
  });
  assert.equal(prefill.date_of_birth.value, "1990-01-15");
  assert.equal(prefill.date_of_birth.source, "ocr_extracted");
  assert.equal(prefill.surname.protectedValue, "CONFIRMED");
  assert.equal(prefill.licence_number.protectedValue, "OFFICIAL");
  const declared = declaredFieldsFromDriverConfirmation("driving_licence", {
    date_of_birth: "1990-01-15",
    surname: "SAMPLE",
  });
  assert.equal(declared.date_of_birth, "1990-01-15");
  assert.equal(driverConfirmationTouchesProtectedLayer("declared"), false);
  assert.equal(driverConfirmationTouchesProtectedLayer("admin_confirmed"), true);
  const profile = profilePrefillFromOcr({
    drivingLicence: { forenames: "ALEX JOHN", surname: "SAMPLE", date_of_birth: "1990-01-15" },
  });
  assert.equal(profile.middleNames, "JOHN");
});

test("Admin upload validation accepts verified HEIC and rejects empty files", () => {
  const heic = validateUploadContent({
    fileName: "licence.heic",
    mimeType: "image/heic",
    sizeBytes: 2048,
    documentType: "driving_licence",
    heicConversionVerified: true,
  });
  assert.equal(heic.ok, true);
  const empty = validateUploadContent({
    fileName: "licence.jpg",
    mimeType: "image/jpeg",
    sizeBytes: 0,
    documentType: "driving_licence",
    heicConversionVerified: true,
  });
  assert.equal(empty.ok, false);
  const driverHeic = validateUploadContent({
    fileName: "licence.heic",
    mimeType: "image/heic",
    sizeBytes: 2048,
    documentType: "driving_licence",
    heicConversionVerified: false,
  });
  assert.equal(driverHeic.ok, false);
});

test("prepared Phase 4 migrations stay unapplied instructions and do not relabel interior as side", () => {
  const photoSql = readFileSync(
    join(process.cwd(), "supabase/migrations/20261229120000_phase4_photo_slots_and_profile_v1.sql"),
    "utf8"
  );
  const rlsSql = readFileSync(
    join(process.cwd(), "supabase/migrations/20261229133000_phase4_driver_declared_and_ocr_rls_v1.sql"),
    "utf8"
  );
  assert.match(photoSql, /DO NOT APPLY/);
  assert.match(photoSql, /not relabelled as side/);
  assert.match(rlsSql, /DO NOT APPLY/);
  assert.match(rlsSql, /layer = 'declared'/);
  assert.doesNotMatch(photoSql, /vehicle_photo_interior_front'\s*,\s*'vehicle_photo_exterior_side/);
});

test("prepared National Insurance migration reuses the canonical register field and stays unapplied", () => {
  const sql = readFileSync(
    join(process.cwd(), "supabase/migrations/20261229150000_phase4_national_insurance_v1.sql"),
    "utf8"
  );
  assert.match(sql, /DO NOT APPLY/);
  assert.match(sql, /compliance_driver_register/);
  assert.match(sql, /driver_declare_national_insurance/);
  assert.match(sql, /national_insurance_number/);
  assert.doesNotMatch(sql, /policy_number/);
});
