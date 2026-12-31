import assert from "node:assert/strict";
import test from "node:test";
import { evaluateAutoApproval, type AutoApprovalContext } from "./auto-approval-evaluator";
import { AUTO_APPROVAL_MATRIX } from "./auto-approval-matrix";

const today = "2026-12-30";

function ctx(overrides: Partial<AutoApprovalContext> = {}): AutoApprovalContext {
  return {
    documentId: "doc-1",
    documentType: "driving_licence",
    status: "pending",
    template: "dvla-photocard",
    classifiedAs: "driving_licence",
    classificationMismatch: false,
    ocrFields: {},
    declaredFields: {},
    confirmedFields: {},
    exceptions: [],
    profileSurname: "Smith",
    profileForenames: "Alex",
    profileDateOfBirth: "1990-10-15",
    profileAddress: "1 High Street",
    profilePostcode: "SW1A 1AA",
    driverLicenceNumber: "SMITH901015AB9CD",
    driverAuthority: "TfL",
    vehicleAuthority: "Transport for London",
    vehiclePlate: "AB12CDE",
    firstRegistrationDate: "2020-01-10",
    licenceGrantDate: "2024-01-10",
    declaredVehicleYear: "2020",
    drivingLicenceSatisfiesIdentity: false,
    today,
    ...overrides,
  };
}

test("matrix states auto-approval and remaining human or official rules for every structured type", () => {
  for (const type of [
    "driving_licence",
    "pco_licence",
    "phv_licence",
    "insurance_certificate",
    "mot_certificate",
    "v5c_logbook",
    "proof_of_identity",
    "proof_of_address",
    "bank_statement",
    "electronic_counterpart",
    "hire_agreement",
    "operator_licence",
    "profile_photo",
  ]) {
    const policy = AUTO_APPROVAL_MATRIX[type];
    assert.ok(policy, type);
    assert.ok(policy.autoApproveWhen.length > 20, type);
    assert.ok(policy.humanOrOfficialRemainsMandatory.length > 20, type);
  }
});

test("does not auto-approve from OCR confidence when critical fields fail", () => {
  const decision = evaluateAutoApproval(
    ctx({
      ocrFields: {
        licence_number: "SMITH901015AB9CD",
        surname: "SMITH",
        date_of_birth: "1990-10-15",
        _ocr_confidence: "0.99",
      },
    })
  );
  assert.equal(decision.autoApprovable, false);
  assert.equal(decision.lane, "admin_decision");
});

test("auto-approves a consistent driving licence and keeps official DVLA outstanding", () => {
  const decision = evaluateAutoApproval(
    ctx({
      ocrFields: {
        licence_number: "SMITH 901015 AB9CD",
        surname: "SMITH",
        date_of_birth: "15/10/1990",
        expiry_date: "15/10/2030",
      },
      declaredFields: { licence_number: "SMITH901015AB9CD" },
    })
  );
  assert.equal(decision.autoApprovable, true, decision.reasons.join("; "));
  assert.equal(decision.officialVerificationOutstanding, true);
  assert.ok(decision.lane === "auto_approve" || decision.lane === "auto_normalize");
});

test("treats a historical confirmation conflict as an admin decision, not ground truth", () => {
  const decision = evaluateAutoApproval(
    ctx({
      ocrFields: {
        licence_number: "SMITH901015AB9CD",
        surname: "SMITH",
        date_of_birth: "1990-10-15",
        expiry_date: "2030-10-15",
      },
      confirmedFields: { licence_number: "JONES801010CD1EF" },
    })
  );
  assert.equal(decision.lane, "admin_decision");
  assert.match(decision.reasons.join(" "), /not treated as ground truth/);
});

test("sends expired licences and missing pages back to the driver", () => {
  const expired = evaluateAutoApproval(
    ctx({
      documentType: "pco_licence",
      template: "tfl-driver-certificate",
      ocrFields: { licence_number: "123", issuing_authority: "TfL", expiry_date: "2026-12-01" },
    })
  );
  const missingPage = evaluateAutoApproval(
    ctx({
      documentType: "v5c_logbook",
      exceptions: [{ category: "missing_page", severity: "high", fieldKey: null, reason: "missing", recommendedAction: "replace" }],
      ocrFields: {
        vehicle_registration: "AB12CDE",
        vehicle_make: "BMW",
        vehicle_model: "7 SERIES",
        vehicle_colour: "BLACK",
        first_registration_date: "2023-01-01",
      },
    })
  );
  assert.equal(expired.lane, "driver_action");
  assert.equal(missingPage.lane, "driver_action");
});

test("does not fail V5C solely because the keeper differs", () => {
  const decision = evaluateAutoApproval(
    ctx({
      documentType: "v5c_logbook",
      template: "v5c-keeper-and-vehicle",
      ocrFields: {
        vehicle_registration: "AB12 CDE",
        vehicle_make: "BMW",
        vehicle_model: "7 Series",
        vehicle_colour: "Black",
        first_registration_date: "2023-04-01",
        keeper_name: "Someone Else Ltd",
      },
      declaredVehicleYear: "2023",
    })
  );
  assert.equal(decision.autoApprovable, true);
});

test("keeps Hire and Reward uncertainty on the admin lane", () => {
  const decision = evaluateAutoApproval(
    ctx({
      documentType: "insurance_certificate",
      template: "nelson-certificate",
      ocrFields: {
        expiry_date: "2027-01-01",
        covered_vehicle_registrations: "AB12CDE",
        hire_and_reward: "unclear",
      },
    })
  );
  assert.equal(decision.lane, "admin_decision");
});

test("photos stay human and optional counterpart does not block", () => {
  const photo = evaluateAutoApproval(ctx({ documentType: "profile_photo" }));
  const counterpart = evaluateAutoApproval(
    ctx({
      documentType: "electronic_counterpart",
      template: "dvla-electronic-counterpart",
      ocrFields: { licence_number: "SMITH901015AB9CD" },
    })
  );
  const identity = evaluateAutoApproval(
    ctx({
      documentType: "proof_of_identity",
      drivingLicenceSatisfiesIdentity: true,
      ocrFields: {},
    })
  );
  assert.equal(photo.lane, "admin_decision");
  assert.equal(counterpart.lane, "optional_or_ocr_limitation");
  assert.equal(identity.lane, "optional_or_ocr_limitation");
});
