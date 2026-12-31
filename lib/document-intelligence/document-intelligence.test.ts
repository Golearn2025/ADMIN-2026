import assert from "node:assert/strict";
import test from "node:test";
import { compareFieldLayers, matchStatus } from "./comparison";
import { decryptSensitiveValue, encryptSensitiveValue } from "./crypto";
import { isOcrSupportedDocumentType, omitMotTestNumber } from "./field-catalog";
import { disabledOcrProvider } from "./ocr/provider";
import { syntheticOcrProvider } from "./ocr/synthetic-provider";
import { parseDocumentText } from "./parsers";
import { buildTflWeeklyDriverRecord, buildTflWeeklyVehicleRecord } from "./reporting/tfl-weekly";
import { collectJourneySnapshotErrors } from "./reporting/journey-snapshot";
import { SYNTHETIC_DOCUMENTS } from "./synthetic-documents";
import { parseStructuredFields } from "./validation";
import { formatDocumentIdentityLine, mergeDocumentIdentityFields } from "./document-identity";
import { expiryState } from "./expiry";
import {
  authorityMatchStatus,
  driverAuthorityBucket,
  normalizeLicenceAuthority,
  readableLicenceAuthority,
} from "./authority";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildDriverWhatsAppMessage,
  collectDriverNotifyItems,
} from "./notify-driver";

process.env.DOCUMENT_COMPLIANCE_SECRET = "phase-2b-test-secret";

test("document identity lines show stored numbers and never invent missing ones", () => {
  assert.equal(
    formatDocumentIdentityLine({
      documentType: "pco_licence",
      issuingAuthority: "TfL",
      licenceNumber: "PCO-1",
    }),
    "TfL · PCO-1"
  );
  assert.equal(
    formatDocumentIdentityLine({
      documentType: "insurance_certificate",
      fields: { policy_number: null },
    }),
    "Certificate number not set"
  );
  assert.equal(
    formatDocumentIdentityLine({
      documentType: "vehicle_photo_exterior_front",
    }),
    null
  );
  assert.equal(
    formatDocumentIdentityLine({
      documentType: "insurance_certificate",
      fields: mergeDocumentIdentityFields(
        { policy_number: null },
        { policy_number: "POL-9" }
      ),
    }),
    "Certificate POL-9"
  );
  assert.equal(
    formatDocumentIdentityLine({
      documentType: "mot_certificate",
      vehiclePlate: "VL22TST",
    }),
    "VL22TST"
  );
});

test("OCR is limited to structured compliance documents", () => {
  assert.equal(isOcrSupportedDocumentType("pco_licence"), true);
  assert.equal(isOcrSupportedDocumentType("vehicle_photo_exterior_front"), false);
  assert.equal(isOcrSupportedDocumentType("profile_photo"), false);
  assert.equal(isOcrSupportedDocumentType("proof_of_identity"), false);
});

test("disabled OCR provider does not process document bytes", async () => {
  const result = await disabledOcrProvider.recognize({
    bytes: Buffer.from("REAL DOCUMENT"),
    mimeType: "image/jpeg",
    documentType: "pco_licence",
  });
  assert.equal(result.skipped, true);
  assert.equal(result.text, "");
});

test("synthetic parsers extract only printed fields and never invent missing values", async () => {
  for (const [documentType, text] of Object.entries(SYNTHETIC_DOCUMENTS)) {
    const ocr = await syntheticOcrProvider.recognize({
      bytes: Buffer.from(text),
      mimeType: "text/plain",
      documentType,
    });
    const fields = parseDocumentText(documentType, ocr.text);
    const values = Object.values(fields);
    assert.ok(values.some((value) => value), `${documentType} should extract at least one field`);
    if (documentType === "v5c_logbook") {
      assert.equal(fields.expiry_date, undefined);
    }
  }

  const incomplete = parseDocumentText("mot_certificate", "MOT CERTIFICATE\nRegistration: VL22 TST");
  assert.equal(incomplete.mot_test_number, null);
  assert.equal(
    parseDocumentText("mot_certificate", "MOT CERTIFICATE\nTest number: 1234 5678 9012\nRegistration: VL22 TST")
      .mot_test_number,
    "123456789012"
  );
  assert.equal(incomplete.vehicle_registration, "VL22 TST");
  assert.equal(incomplete.expiry_date, null);

  const realMot = parseDocumentText(
    "mot_certificate",
    [
      "MOT test certificate",
      "2a Registration number",
      "VL22TST",
      "Make and model",
      "MERCEDES-BENZ E CLASS",
      "Pass",
      "3b Date of the test",
      "8 Expiry date",
      "27.08.2026",
      "26.08.2027",
      "MOT test number",
      "1234 5678 9012",
    ].join("\n")
  );
  assert.equal(realMot.vehicle_registration?.replace(/\s+/g, ""), "VL22TST");
  assert.equal(realMot.test_date, "2026-08-27");
  assert.equal(realMot.expiry_date, "2027-08-26");
  assert.equal(realMot.mot_test_number, "123456789012");

  const haven = parseDocumentText(
    "insurance_certificate",
    [
      "HAVEN",
      "CERTIFICATE OF MOTOR INSURANCE",
      "Certificate No. HVNTX-1001",
      "1. Registration/VIN of vehicle. VL22TST",
      "3. Policyholder. ALEX SAMPLE",
      "4. Effective date of the commencement of insurance",
      "for the purpose of the relevant law. 10/08/2026 11:00",
      "5. Date of the expiry of insurance.",
      "27/07/2027 23:59",
      "7. Limitations as to use.",
      "carriage of passengers for hire and reward by prior appointment only (private hire)",
    ].join("\n")
  );
  assert.equal(haven.policy_number, "HVNTX-1001");
  assert.equal(haven.insurance_provider, "Haven");
  assert.equal(haven.policy_start_date, "2026-08-10");
  assert.equal(haven.expiry_date, "2027-07-27");
  assert.equal(haven.hire_and_reward, "yes");
  assert.equal(haven.covered_vehicle_registrations, "VL22TST");

  const nelson = parseDocumentText(
    "insurance_certificate",
    [
      "NELSON",
      "CERTIFICATE OF MOTOR INSURANCE",
      "Certificate Number NEL/DCL/M3/1001",
      "3 Effective date of the commencement ofJanuary 20 2026 00:00:01",
      "insurance for the purpose of the relevant",
      "4 Date of expiry of Insurance",
      "January 19 2027 23:59:59",
      "Use for private hire",
    ].join("\n")
  );
  assert.equal(nelson.policy_number, "NEL/DCL/M3/1001");
  assert.equal(nelson.insurance_provider, "Nelson");
  assert.equal(nelson.policy_start_date, "2026-01-20");
  assert.equal(nelson.expiry_date, "2027-01-19");

  const licence = parseDocumentText(
    "driving_licence",
    "DVLA\n5. MORGA657054SM9IJ\n4b. 04.05.2030"
  );
  assert.equal(licence.licence_number, "MORGA657054SM9IJ");

  const photocard = parseDocumentText(
    "driving_licence",
    [
      "UK",
      "DRIVING LICENCE",
      "1. SAMPLE",
      "2. MR ALEX",
      "3. 02.03.1990 UNITED KINGDOM",
      "4a. 04.05.2020 4c. DVLA",
      "4b. 04.05.2030",
      "5. SAMPL903020A99AB 12",
      "8. 1 TEST STREET",
      "LONDON",
      "9. AM/B",
    ].join("\n")
  );
  assert.equal(photocard.surname, "SAMPLE");
  assert.equal(photocard.forenames, "ALEX");
  assert.equal(photocard.date_of_birth, "1990-03-02");
  assert.equal(photocard.issue_date, "2020-05-04");
  assert.equal(photocard.expiry_date, "2030-05-04");
  assert.equal(photocard.licence_number, "SAMPL903020A99AB");
  assert.equal(photocard.address, "1 TEST STREET, LONDON");
  assert.equal(photocard.categories, "AM/B");

  const splitPhotocard = parseDocumentText(
    "driving_licence",
    [
      "UK DRIVING LICENCE",
      "1. SAMPLE",
      "2. MR ALEX",
      "3. 02.03.1990 UNITED KINGDOM",
      "4a. 04.05.2020",
      "4b. 04.05.2030",
      "5.",
      "SAMPL903020A99AB 12",
    ].join("\n")
  );
  assert.equal(splitPhotocard.licence_number, "SAMPL903020A99AB");

  const licenceBeforeLabel = parseDocumentText(
    "driving_licence",
    [
      "UK DRIVING LICENCE",
      "4b. 04.05.2030",
      "SAMPL903020A99AB 12",
      "5.",
      "7.",
    ].join("\n")
  );
  assert.equal(licenceBeforeLabel.licence_number, "SAMPL903020A99AB");
});

test("V5C parser reads vehicle details and registered keeper as two separate parts", () => {
  const v5c = parseDocumentText(
    "v5c_logbook",
    [
      "V5C",
      "Registration number",
      "VL22 TST",
      "Registered keeper",
      "ALEX SAMPLE",
      "1 TEST STREET",
      "LONDON",
      "TW8 0AT",
      "D.1: Make Mercedes",
      "D.3: Model E-Class",
      "R: Colour BLACK",
      "Surname:",
      "First and middle names written in full:",
      "New UK address (house number, street name, town or city):",
    ].join("\n")
  );
  assert.equal(v5c.vehicle_registration?.replace(/\s+/g, ""), "VL22TST");
  assert.equal(v5c.vehicle_make, "Mercedes");
  assert.equal(v5c.vehicle_model, "E-Class");
  assert.equal(v5c.vehicle_colour, "BLACK");
  assert.equal(v5c.keeper_name, "ALEX SAMPLE");
  assert.equal(v5c.keeper_address, "1 TEST STREET, LONDON, TW8 0AT");

  const keeperNoise = parseDocumentText(
    "v5c_logbook",
    [
      "UNITED KINGDOM REGISTRATION CERTIFICATE",
      "Registration number",
      "NO08 RYS",
      "Registered keeper",
      "You must make sure that the name and address printed here is correct.",
      "D.1: Make MERCEDES-BENZ",
    ].join("\n")
  );
  assert.equal(keeperNoise.vehicle_registration, "N008RYS");
  assert.equal(keeperNoise.vehicle_make, "MERCEDES-BENZ");

  const vehiclePage = parseDocumentText(
    "v5c_logbook",
    [
      "A Registration number",
      "VL22 TST",
      "B: Date of first registration 30 04 2026",
      "D.1: Make BMW",
      "D.3: Model 750E",
      "R: Colour BLACK",
    ].join("\n")
  );
  assert.equal(vehiclePage.first_registration_date, "2026-04-30");
  assert.equal(vehiclePage.vehicle_make, "BMW");

  const splitUkFirstRegistration = parseDocumentText(
    "v5c_logbook",
    [
      "Vehicle details",
      "registration in the UK",
      "[B.1]: Date of frst 05 03 2025",
      "D.1: Make BMW",
    ].join("\n")
  );
  assert.equal(splitUkFirstRegistration.first_registration_uk_date, "2025-03-05");
  assert.equal(splitUkFirstRegistration.first_registration_date, "2025-03-05");

  const garbledFirstRegistration = parseDocumentText(
    "v5c_logbook",
    [
      "Vehicle details",
      "B: Date of ret mglttion 31 05 2024",
      "registration in the UK",
      "(B.1]: Dte f fet 31 05 2024",
      "D.1: Make BMW",
      "P.3: Type of fuel ELEC/DIESEL",
    ].join("\n")
  );
  assert.equal(garbledFirstRegistration.first_registration_date, "2024-05-31");
  assert.equal(garbledFirstRegistration.fuel_type, "ELEC/DIESEL");

  const vehiclePageOnly = parseDocumentText(
    "v5c_logbook",
    ["D.1: Make BMW", "D.3: Model 750E", "R:", "BLACK"].join("\n")
  );
  assert.equal(vehiclePageOnly.vehicle_make, "BMW");
  assert.equal(vehiclePageOnly.vehicle_model, "750E");
  assert.equal(vehiclePageOnly.vehicle_colour, "BLACK");
  assert.equal(vehiclePageOnly.keeper_name, null);
  assert.equal(vehiclePageOnly.keeper_address, null);
});

test("licence parsers read month-name expiry dates from TfL and council certificates", () => {
  const pco = parseDocumentText(
    "pco_licence",
    "Transport for London\nLicence number: PCO-22\nExpiry date: 25 November 2028"
  );
  assert.equal(pco.expiry_date, "2028-11-25");
  assert.equal(pco.issuing_authority, "TfL");

  const phv = parseDocumentText(
    "phv_licence",
    "HERTSMERE\nPrivate Hire Vehicle Licence - 6404\nEXPIRY DATE: 4 January 2027\nReg: VL22 TST\nMake: Mercedes\nModel: V300\nDate of grant: 5 January 2026"
  );
  assert.equal(phv.expiry_date, "2027-01-04");
  assert.equal(phv.grant_date, "2026-01-05");
  assert.equal(phv.issue_date, null);
  assert.equal(phv.licence_start_date, null);
  assert.equal(phv.vehicle_make, "Mercedes");
});

test("MOT payloads sent to Admin keep the MOT test number", () => {
  assert.deepEqual(
    omitMotTestNumber({
      mot_test_number: "123456789012",
      vehicle_registration: "VL22TST",
    }),
    {
      mot_test_number: "123456789012",
      vehicle_registration: "VL22TST",
    }
  );
});

test("MOT review compares dates, registration and MOT test number", () => {
  const compared = compareFieldLayers({
    documentType: "mot_certificate",
    declared: {
      mot_test_number: "1111",
      vehicle_registration: "VL22TST",
      test_date: "2026-08-27",
      expiry_date: "2027-08-26",
    },
    extracted: {
      mot_test_number: "123456789012",
      vehicle_registration: "VL22TST",
      test_date: "2026-08-27",
      expiry_date: "2027-08-26",
    },
    confirmed: {},
    official: {},
  });
  assert.equal(compared.some((field) => field.key === "mot_test_number"), true);
  assert.equal(compared.find((field) => field.key === "vehicle_registration")?.matchStatus, "match");
  assert.equal(compared.find((field) => field.key === "expiry_date")?.matchStatus, "match");
});

test("declared values are not overwritten by comparison helpers", () => {
  const compared = compareFieldLayers({
    documentType: "pco_licence",
    declared: { licence_number: "PCO-DECLARED", issuing_authority: "TfL" },
    extracted: { licence_number: "PCO-OCR", issuing_authority: "TfL" },
    confirmed: {},
    official: {},
  });
  const number = compared.find((field) => field.key === "licence_number");
  assert.equal(number?.declared, "PCO-DECLARED");
  assert.equal(number?.extracted, "PCO-OCR");
  assert.equal(number?.matchStatus, "mismatch");

  const accepted = compareFieldLayers({
    documentType: "v5c_logbook",
    declared: { vehicle_colour: "BLACK" },
    extracted: { vehicle_colour: "DATE" },
    confirmed: { vehicle_colour: "BLACK" },
    official: {},
  });
  assert.equal(accepted.find((field) => field.key === "vehicle_colour")?.matchStatus, "accepted");
  assert.equal(accepted.find((field) => field.key === "vehicle_colour")?.declared, "BLACK");
  assert.equal(accepted.find((field) => field.key === "vehicle_colour")?.extracted, "DATE");
  assert.equal(matchStatus("TfL", null), "not_checked");
  assert.equal(matchStatus("MANUAL-LICENCE", null), "not_checked");
});

test("licence authority text maps to TfL or council buckets without inventing a council", () => {
  assert.equal(normalizeLicenceAuthority("TfL"), "TfL");
  assert.equal(normalizeLicenceAuthority("licensed driver on the TfL website"), "TfL");
  assert.equal(normalizeLicenceAuthority("Licensed London"), "TfL");
  assert.equal(normalizeLicenceAuthority("Hertsmere"), "Hertsmere");
  assert.equal(normalizeLicenceAuthority("Castle Point Borough Council"), "Castle Point");
  assert.equal(normalizeLicenceAuthority("Please note the following important"), "unclear");
  assert.equal(normalizeLicenceAuthority("LARA VI"), "unclear");
  assert.equal(readableLicenceAuthority("LARA VI"), null);
  assert.equal(normalizeLicenceAuthority(""), "missing");
  assert.equal(driverAuthorityBucket("TfL", "Needs checking"), "TfL");
  assert.equal(
    readableLicenceAuthority("licensee with the provisions of the Private Hire"),
    "TfL"
  );
  assert.equal(readableLicenceAuthority("Please note the following important"), null);
  assert.equal(
    authorityMatchStatus("TfL", "licensee with the provisions of the Private Hire"),
    "match"
  );
  assert.equal(authorityMatchStatus("TfL", "Please note the following important"), "not_checked");
  assert.equal(authorityMatchStatus("TfL", "Hertsmere"), "mismatch");
});

test("authority comparison treats TfL boilerplate as TfL and ignores unreadable OCR text", () => {
  const compared = compareFieldLayers({
    documentType: "phv_licence",
    declared: { issuing_authority: "TfL" },
    extracted: { issuing_authority: "licensee with the provisions of the Private Hire" },
    confirmed: { issuing_authority: "TfL" },
    official: {},
  });
  const authority = compared.find((field) => field.key === "issuing_authority");
  assert.equal(authority?.declared, "TfL");
  assert.equal(authority?.extracted, "TfL");
  assert.equal(authority?.confirmed, "TfL");
  assert.equal(authority?.matchStatus, "match");
});

test("structured field validation rejects invented date formats", () => {
  const invalid = parseStructuredFields("pco_licence", { expiry_date: "01/02/2027" });
  assert.equal(invalid.ok, false);
  const valid = parseStructuredFields("pco_licence", {
    licence_number: "PCO-1",
    expiry_date: "2027-02-01",
  });
  assert.equal(valid.ok, true);
});

test("TfL weekly reporting keeps incomplete records and exposes missing-data errors", () => {
  const driver = buildTflWeeklyDriverRecord({
    driverId: "driver-1",
    declared: { licence_number: "PCO-1", forenames: null, surname: "Sample" },
    confirmed: {},
  });
  assert.equal(driver.included, true);
  assert.ok(driver.errors.includes("Missing Forename"));
  assert.equal(driver.fields.find((field) => field.key === "licence_number")?.value, "PCO-1");

  const vehicle = buildTflWeeklyVehicleRecord({
    vehicleId: "vehicle-1",
    driverId: "driver-1",
    declared: { vehicle_registration: "VL22TST", vehicle_make: "Mercedes", licence_number: null },
    confirmed: { licence_number: "PHV-1" },
  });
  assert.equal(vehicle.included, true);
  assert.equal(vehicle.fields.find((field) => field.key === "licence_number")?.value, "PHV-1");
  assert.equal(vehicle.errors.length, 0);
});

test("journey snapshot architecture reports missing subcontract operator data", () => {
  const errors = collectJourneySnapshotErrors({
    bookingId: "booking-1",
    capturedAt: "2026-12-23T00:00:00.000Z",
    driverId: "driver-1",
    assignedVehicleId: "vehicle-1",
    operationType: "licensed_subcontract",
    driverLicenceNumber: "PCO-1",
    driverForename: "Alex",
    driverSurname: "Sample",
    vehicleRegistration: "VL22TST",
    vehicleMake: "Mercedes",
    vehicleLicenceNumber: "PHV-1",
    operatorLicenceNumber: null,
    licenceValidAtJourney: true,
    missingDataErrors: [],
  });
  assert.ok(errors.includes("Missing operator licence number for subcontracted journey"));
});

test("expiry state treats past dates and expired status as expired", () => {
  const now = new Date("2026-12-24T10:00:00.000Z");
  assert.equal(expiryState("2026-12-23", "approved", now), "expired");
  assert.equal(expiryState("2027-01-10", "approved", now), "expiring");
  assert.equal(expiryState("2027-06-01", "approved", now), "valid");
  assert.equal(expiryState(null, "expired", now), "expired");
  assert.equal(expiryState(null, "approved", now), "missing");
});

test("new compliance routes require document staff checks", () => {
  const files = [
    "app/api/admin/drivers/[id]/document-compliance/route.ts",
    "app/api/admin/drivers/[id]/document-compliance/fields/route.ts",
    "app/api/admin/drivers/[id]/document-compliance/confirm/route.ts",
    "app/api/admin/drivers/[id]/document-compliance/ocr/route.ts",
    "app/api/admin/drivers/[id]/dvla-check/route.ts",
    "app/api/admin/drivers/[id]/tfl-report-fields/route.ts",
    "app/api/admin/reports/tfl-weekly/route.ts",
    "app/api/admin/reports/ocr-extraction/route.ts",
    "app/api/admin/reports/document-expiry/route.ts",
  ];

  const extractionRoute = readFileSync(
    join(process.cwd(), "app/api/admin/reports/ocr-extraction/route.ts"),
    "utf8"
  );
  assert.match(extractionRoute, /getOrgOcrExtractionPage/);
  assert.doesNotMatch(extractionRoute, /getOrgOcrExtractionReport/);

  const extractionView = readFileSync(
    join(process.cwd(), "supabase/migrations/20261224090000_admin_document_extraction_v1.sql"),
    "utf8"
  );
  assert.match(extractionView, /admin_document_extraction_v1/);
  assert.match(extractionView, /security_invoker = true/);

  const queueView = readFileSync(
    join(process.cwd(), "supabase/migrations/20261224093000_admin_driver_review_queue_v1.sql"),
    "utf8"
  );
  assert.match(queueView, /admin_driver_review_queue_v1/);
  assert.match(queueView, /can_receive_jobs/);

  for (const file of files) {
    const source = readFileSync(join(process.cwd(), file), "utf8");
    assert.match(source, /requireDocumentStaff|requireDriverDocumentScope/);
  }
});

test("WhatsApp notify message lists a missing V5C keeper page", () => {
  const items = collectDriverNotifyItems({
    driverDocuments: [
      { document_type: "driving_licence", file_url: "file", status: "approved" },
      { document_type: "electronic_counterpart", file_url: "file", status: "approved" },
      { document_type: "pco_licence", file_url: "file", status: "approved" },
      { document_type: "bank_statement", file_url: "file", status: "approved" },
      { document_type: "proof_of_identity", file_url: "file", status: "approved" },
      { document_type: "proof_of_address", file_url: "file", status: "approved" },
    ],
    vehicles: [{ id: "veh-1", license_plate: "AB12 CDE" }],
    vehicleDocuments: [
      { vehicle_id: "veh-1", document_type: "phv_licence", file_url: "file", status: "approved" },
      { vehicle_id: "veh-1", document_type: "mot_certificate", file_url: "file", status: "approved" },
      { vehicle_id: "veh-1", document_type: "insurance_certificate", file_url: "file", status: "approved" },
      { vehicle_id: "veh-1", document_type: "v5c_logbook", file_url: "file", status: "approved" },
      { vehicle_id: "veh-1", document_type: "vehicle_photo_exterior_front", file_url: "file", status: "approved" },
      { vehicle_id: "veh-1", document_type: "vehicle_photo_exterior_rear", file_url: "file", status: "approved" },
      { vehicle_id: "veh-1", document_type: "vehicle_photo_interior_front", file_url: "file", status: "approved" },
      { vehicle_id: "veh-1", document_type: "vehicle_photo_interior_rear", file_url: "file", status: "approved" },
    ],
    v5cRecords: [
      {
        entityType: "vehicle_document",
        documentId: "doc-1",
        documentType: "v5c_logbook",
        driverId: "drv-1",
        vehicleId: "veh-1",
        status: "approved",
        fileUrl: "file",
        mimeType: null,
        declaredExpiry: null,
        fields: [
          { key: "vehicle_registration", label: "Vehicle registration mark", declared: "AB12CDE", extracted: "AB12CDE", confirmed: null, official: null, matchStatus: "match" },
          { key: "keeper_name", label: "Registered keeper name", declared: null, extracted: null, confirmed: null, official: null, matchStatus: "not_checked" },
          { key: "keeper_address", label: "Registered keeper address", declared: null, extracted: null, confirmed: null, official: null, matchStatus: "not_checked" },
        ],
        adminConfirmed: false,
        confirmedAt: null,
        officialStatus: null,
        lastVerificationDate: null,
        extractedAt: null,
        sourceDocumentId: null,
        ocrConfidence: null,
      },
    ],
  });

  assert.equal(items.length, 1);
  assert.match(items[0].message, /registered keeper name and registered keeper address/);
  const message = buildDriverWhatsAppMessage({ driverName: "Alex Sample", items });
  assert.match(message, /Hello Alex,/);
  assert.match(message, /V5C logbook/);
});

test("DVLA check codes encrypt and decrypt without storing plaintext helpers in UI", () => {
  const encrypted = encryptSensitiveValue("AB12CD34");
  assert.notEqual(encrypted, "AB12CD34");
  assert.equal(decryptSensitiveValue(encrypted), "AB12CD34");
});
