import type { StructuredDocumentType } from "./types";

export const DOCUMENT_STANDARDS_VERSION = "2026-12-29.phase3.v2";

export type DocumentRequirement = "mandatory" | "optional" | "conditional" | "supporting";

export const REQUIRED_PHOTOGRAPH_TYPES = [
  "profile_photo",
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
] as const;

export const OPTIONAL_PHOTOGRAPH_TYPES = [
  "vehicle_photo_exterior_side",
  "vehicle_photo_interior",
] as const;

export type RequiredPhotographType = (typeof REQUIRED_PHOTOGRAPH_TYPES)[number];
export type OptionalPhotographType = (typeof OPTIONAL_PHOTOGRAPH_TYPES)[number];
export type PhotographStandardType = RequiredPhotographType | OptionalPhotographType;

export type DocumentStandardType = StructuredDocumentType | PhotographStandardType;

export type DocumentStandard = {
  documentType: DocumentStandardType;
  version: string;
  entity: "driver" | "vehicle" | "operator";
  requirement: DocumentRequirement;
  conditionalApplicability: string | null;
  requiredFields: string[];
  optionalFields: string[];
  operationallyCriticalFields: string[];
  requiredPagesOrSections: string[];
  acceptedEvidence: string[];
  applicableAuthority: string;
  expiryRequired: boolean;
  verificationRequirements: string[];
  ocrTemplate: string;
  frontendDisplay: {
    title: string;
    subtitle: string;
    showAllFields: true;
    progressiveEvidence: true;
  };
  reviewActions: string[];
  uploadGuidance: {
    requiredSections: string[];
    requiredPages: string[];
    acceptedDocumentTypes: string[];
    commonMistakes: string[];
    photographAngles: string[];
    specimenAssetRef: string | null;
  };
};

const REVIEW_ACTIONS = [
  "confirm_value",
  "correct_value",
  "confirm_legitimate_difference",
  "request_missing_page",
  "request_replacement",
  "request_supporting_evidence",
  "mark_for_review",
  "record_verification_evidence",
  "targeted_rescan",
  "save_and_next",
];

function guidance(
  sections: string[],
  pages: string[],
  accepted: string[],
  mistakes: string[],
  angles: string[] = []
): DocumentStandard["uploadGuidance"] {
  return {
    requiredSections: sections,
    requiredPages: pages,
    acceptedDocumentTypes: accepted,
    commonMistakes: mistakes,
    photographAngles: angles,
    specimenAssetRef: null,
  };
}

export const DOCUMENT_STANDARDS: Record<StructuredDocumentType, DocumentStandard> = {
  driving_licence: {
    documentType: "driving_licence",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "driver",
    requirement: "mandatory",
    conditionalApplicability: "A UK photocard may also satisfy proof of identity.",
    requiredFields: ["licence_number", "surname", "expiry_date"],
    optionalFields: ["forenames", "date_of_birth", "address", "postcode", "issue_date", "issuing_authority", "categories"],
    operationallyCriticalFields: ["licence_number", "expiry_date"],
    requiredPagesOrSections: ["photocard front", "photocard back where categories are printed"],
    acceptedEvidence: ["UK photocard driving licence"],
    applicableAuthority: "DVLA",
    expiryRequired: true,
    verificationRequirements: ["OCR is not DVLA verification"],
    ocrTemplate: "dvla-photocard",
    frontendDisplay: { title: "Driving Licence", subtitle: "Driver documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(
      ["photocard"],
      ["front", "back if categories are not visible on the front"],
      ["UK photocard"],
      ["Uploading only a paper counterpart", "Cropped licence number"]
    ),
  },
  pco_licence: {
    documentType: "pco_licence",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "driver",
    requirement: "mandatory",
    conditionalApplicability: null,
    requiredFields: ["licence_number", "issuing_authority", "expiry_date"],
    optionalFields: ["full_name", "forenames", "surname", "address", "issue_date"],
    operationallyCriticalFields: ["licence_number", "issuing_authority", "expiry_date"],
    requiredPagesOrSections: ["actual driver licence document"],
    acceptedEvidence: ["PCO / private hire driver licence"],
    applicableAuthority: "TfL or licensing council",
    expiryRequired: true,
    verificationRequirements: ["Badge alone is not the licence document"],
    ocrTemplate: "pco-generic",
    frontendDisplay: { title: "PCO Driver Licence", subtitle: "Driver documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(
      ["licence document"],
      ["the licence itself, not only the badge"],
      ["TfL or council driver licence"],
      ["Uploading only the badge", "Unreadable expiry"]
    ),
  },
  phv_licence: {
    documentType: "phv_licence",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "vehicle",
    requirement: "mandatory",
    conditionalApplicability: "Colour, passenger capacity and restrictions apply only when printed by that authority.",
    requiredFields: ["licence_number", "issuing_authority", "expiry_date", "vehicle_registration"],
    optionalFields: ["vehicle_make", "vehicle_model", "vehicle_colour", "issue_date", "licence_start_date", "grant_date", "passenger_capacity", "restrictions"],
    operationallyCriticalFields: ["licence_number", "expiry_date", "vehicle_registration"],
    requiredPagesOrSections: ["vehicle licence"],
    acceptedEvidence: ["PHV vehicle licence"],
    applicableAuthority: "TfL or licensing council",
    expiryRequired: true,
    verificationRequirements: ["Do not mark authority-absent fields as missing"],
    ocrTemplate: "phv-authority",
    frontendDisplay: { title: "PHV Vehicle Licence", subtitle: "Vehicle documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(["vehicle licence"], ["full licence page"], ["PHV licence"], ["Cropped registration"]),
  },
  insurance_certificate: {
    documentType: "insurance_certificate",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "vehicle",
    requirement: "mandatory",
    conditionalApplicability: "A supporting schedule is required when the certificate does not show Hire and Reward.",
    requiredFields: ["policy_number", "expiry_date", "hire_and_reward"],
    optionalFields: [
      "certificate_number",
      "insurance_provider",
      "insurer",
      "underwriter",
      "broker",
      "policyholder",
      "covered_driver_names",
      "covered_vehicle_registrations",
      "permitted_use",
      "restrictions",
      "exclusions",
      "policy_start_date",
      "schedule_reference",
    ],
    operationallyCriticalFields: ["expiry_date", "hire_and_reward", "covered_vehicle_registrations"],
    requiredPagesOrSections: ["certificate", "schedule when coverage is not explicit"],
    acceptedEvidence: ["motor insurance certificate", "schedule"],
    applicableAuthority: "insurer",
    expiryRequired: true,
    verificationRequirements: ["Hire and Reward must be explicit", "Uncertain coverage stays unconfirmed"],
    ocrTemplate: "insurer-specific",
    frontendDisplay: { title: "Insurance Certificate", subtitle: "Vehicle documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(
      ["certificate", "schedule"],
      ["certificate page", "schedule if H&R is not on the certificate"],
      ["certificate", "schedule"],
      ["Uploading only a cover note", "Assuming H&R from isolated keywords"]
    ),
  },
  mot_certificate: {
    documentType: "mot_certificate",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "vehicle",
    requirement: "mandatory",
    conditionalApplicability: null,
    requiredFields: ["vehicle_registration", "test_date", "expiry_date", "test_result"],
    optionalFields: ["mot_test_number", "mileage"],
    operationallyCriticalFields: ["test_date", "expiry_date", "test_result"],
    requiredPagesOrSections: ["MOT certificate"],
    acceptedEvidence: ["VT20 or digital MOT certificate"],
    applicableAuthority: "DVSA; operator deadline uses licensing authority",
    expiryRequired: true,
    verificationRequirements: ["Keep certificate expiry separate from operator deadline"],
    ocrTemplate: "mot-vt20",
    frontendDisplay: { title: "MOT Certificate", subtitle: "Vehicle documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(["MOT certificate"], ["full certificate"], ["VT20", "digital MOT"], ["Uploading a V5C into the MOT slot"]),
  },
  v5c_logbook: {
    documentType: "v5c_logbook",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "vehicle",
    requirement: "mandatory",
    conditionalApplicability: "A different registered keeper is not automatic failure. V5C is not proof of ownership.",
    requiredFields: ["vehicle_registration", "vehicle_make", "vehicle_model", "vehicle_colour"],
    optionalFields: [
      "vehicle_variant",
      "first_registration_date",
      "year_of_manufacture",
      "fuel_type",
      "vin",
      "keeper_name",
      "keeper_address",
    ],
    operationallyCriticalFields: ["vehicle_registration", "vehicle_make", "vehicle_model", "vehicle_colour", "first_registration_date"],
    requiredPagesOrSections: ["page 2", "page 3"],
    acceptedEvidence: ["PDF", "two clear photos", "one photo showing both pages"],
    applicableAuthority: "DVLA",
    expiryRequired: false,
    verificationRequirements: ["Compare with declared vehicle, catalogue, PHV, MOT, insurance and photographs"],
    ocrTemplate: "v5c-registration-certificate",
    frontendDisplay: { title: "V5C Logbook", subtitle: "Vehicle documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(
      ["vehicle identity", "registered keeper"],
      ["page 2", "page 3"],
      ["V5C PDF", "pages 2 and 3"],
      ["Uploading only page 1", "Missing keeper page"]
    ),
  },
  proof_of_identity: {
    documentType: "proof_of_identity",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "driver",
    requirement: "conditional",
    conditionalApplicability: "Not required as a duplicate upload when an accepted UK photocard driving licence is present.",
    requiredFields: ["identity_document_type", "full_name"],
    optionalFields: ["date_of_birth", "expiry_date", "nationality"],
    operationallyCriticalFields: ["full_name"],
    requiredPagesOrSections: ["identity page"],
    acceptedEvidence: ["passport", "UK photocard driving licence", "other accepted photo ID"],
    applicableAuthority: "issuing authority",
    expiryRequired: false,
    verificationRequirements: ["Driving licence may satisfy identity"],
    ocrTemplate: "identity-generic",
    frontendDisplay: { title: "Proof of Identity", subtitle: "Driver documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(["identity page"], ["photo page"], ["passport", "photocard"], ["Unnecessary duplicate of the driving licence"]),
  },
  proof_of_address: {
    documentType: "proof_of_address",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "driver",
    requirement: "mandatory",
    conditionalApplicability: null,
    requiredFields: ["full_name", "address", "postcode"],
    optionalFields: ["address_document_type", "document_date"],
    operationallyCriticalFields: ["address", "postcode"],
    requiredPagesOrSections: ["name and address page"],
    acceptedEvidence: ["utility bill", "bank letter", "council tax", "other accepted proof"],
    applicableAuthority: "n/a",
    expiryRequired: false,
    verificationRequirements: [
      "Collect only identity and address evidence",
      "A photocard is not accepted or rejected solely because it is a photocard",
      "Master Business Rules do not define a separate recency window for address evidence",
    ],
    ocrTemplate: "address-generic",
    frontendDisplay: { title: "Proof of Address", subtitle: "Driver documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(["name", "address", "date"], ["page showing name and address"], ["accepted proof of address"], ["Cropped postcode"]),
  },
  bank_statement: {
    documentType: "bank_statement",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "driver",
    requirement: "mandatory",
    conditionalApplicability: "Account ownership evidence is accepted. Payment details remain a later operational step.",
    requiredFields: ["account_holder", "evidence_date"],
    optionalFields: ["account_identifier", "ownership_confirmed"],
    operationallyCriticalFields: ["account_holder"],
    requiredPagesOrSections: ["account holder and date"],
    acceptedEvidence: ["bank statement header", "account ownership letter"],
    applicableAuthority: "n/a",
    expiryRequired: false,
    verificationRequirements: ["Do not extract transactions, balances or unrelated financial information"],
    ocrTemplate: "bank-ownership",
    frontendDisplay: { title: "Bank Statement", subtitle: "Driver documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(
      ["account holder", "date"],
      ["header page"],
      ["statement", "ownership letter"],
      ["Uploading full transaction pages when the header is sufficient"]
    ),
  },
  electronic_counterpart: {
    documentType: "electronic_counterpart",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "driver",
    requirement: "optional",
    conditionalApplicability: "Absence is not a mandatory-document failure. This is not official DVLA verification.",
    requiredFields: [],
    optionalFields: ["licence_number", "driver_name", "check_code", "issue_number", "valid_from", "valid_to", "penalty_points", "endorsements"],
    operationallyCriticalFields: [],
    requiredPagesOrSections: ["counterpart or DVLA check summary"],
    acceptedEvidence: ["electronic counterpart", "UK photocard in this optional slot"],
    applicableAuthority: "DVLA",
    expiryRequired: false,
    verificationRequirements: ["Not official DVLA verification"],
    ocrTemplate: "dvla-electronic-counterpart",
    frontendDisplay: { title: "Electronic Counterpart", subtitle: "Optional supporting document", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(["counterpart"], ["summary page"], ["DVLA counterpart"], ["Treating the counterpart as a mandatory licence"]),
  },
  hire_agreement: {
    documentType: "hire_agreement",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "vehicle",
    requirement: "optional",
    conditionalApplicability: "Not required solely because the V5C keeper differs from the driver.",
    requiredFields: [],
    optionalFields: ["rental_company", "hirer_name", "vehicle_registration", "agreement_reference", "start_date", "end_date", "ongoing_agreement", "permitted_use"],
    operationallyCriticalFields: [],
    requiredPagesOrSections: ["agreement parties and vehicle"],
    acceptedEvidence: ["hire agreement", "permission letter"],
    applicableAuthority: "n/a",
    expiryRequired: false,
    verificationRequirements: ["Optional supporting evidence"],
    ocrTemplate: "hire-agreement",
    frontendDisplay: { title: "Hire Agreement", subtitle: "Optional supporting document", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(["parties", "vehicle"], ["signature page if present"], ["hire agreement", "permission letter"], ["Requiring hire solely because keeper differs"]),
  },
  operator_licence: {
    documentType: "operator_licence",
    version: DOCUMENT_STANDARDS_VERSION,
    entity: "operator",
    requirement: "optional",
    conditionalApplicability: "Optional in Driver App.",
    requiredFields: [],
    optionalFields: ["licence_number", "issuing_authority", "holder_name", "operating_address", "issue_date", "expiry_date"],
    operationallyCriticalFields: ["licence_number", "expiry_date"],
    requiredPagesOrSections: ["operator licence"],
    acceptedEvidence: ["operator licence record"],
    applicableAuthority: "TfL or licensing council",
    expiryRequired: false,
    verificationRequirements: ["Use the unified correction service"],
    ocrTemplate: "operator-licence",
    frontendDisplay: { title: "Operator Licence", subtitle: "Optional operator documentation", showAllFields: true, progressiveEvidence: true },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(["operator licence"], ["licence page"], ["operator licence"], ["Treating operator licence as a Driver App mandatory upload"]),
  },
};

function photographStandard(input: {
  documentType: PhotographStandardType;
  entity: "driver" | "vehicle";
  title: string;
  angle: string;
  activationRule: string;
  requirement?: DocumentRequirement;
}): DocumentStandard {
  return {
    documentType: input.documentType,
    version: DOCUMENT_STANDARDS_VERSION,
    entity: input.entity,
    requirement: input.requirement ?? "mandatory",
    conditionalApplicability: `${input.activationRule} Photographs stay separate from the 5+4 document counters. Full activation enforcement remains Phase 5.`,
    requiredFields: [],
    optionalFields: [],
    operationallyCriticalFields: [],
    requiredPagesOrSections: [input.angle],
    acceptedEvidence: [input.title],
    applicableAuthority: "n/a",
    expiryRequired: false,
    verificationRequirements: ["Manual photograph review. OCR is not applicable."],
    ocrTemplate: "not-applicable",
    frontendDisplay: {
      title: input.title,
      subtitle:
        (input.requirement ?? "mandatory") === "mandatory"
          ? "Required photograph, separate from the 5+4 document counters"
          : "Optional photograph kept as existing evidence",
      showAllFields: true,
      progressiveEvidence: true,
    },
    reviewActions: REVIEW_ACTIONS,
    uploadGuidance: guidance(
      [input.angle],
      [input.angle],
      ["photograph"],
      ["Treating a required photograph as optional"],
      [input.angle]
    ),
  };
}

export const PHOTOGRAPH_STANDARDS: Record<PhotographStandardType, DocumentStandard> = {
  profile_photo: photographStandard({
    documentType: "profile_photo",
    entity: "driver",
    title: "Driver Profile Photograph",
    angle: "approved profile photograph",
    activationRule: "VL-DEC-006: an approved driver profile photograph is required before driver activation.",
  }),
  vehicle_photo_exterior_front: photographStandard({
    documentType: "vehicle_photo_exterior_front",
    entity: "vehicle",
    title: "Exterior Front Photo",
    angle: "front",
    activationRule: "VL-DEC-005: all four vehicle photographs are required, including Front.",
  }),
  vehicle_photo_exterior_rear: photographStandard({
    documentType: "vehicle_photo_exterior_rear",
    entity: "vehicle",
    title: "Exterior Rear Photo",
    angle: "rear",
    activationRule: "VL-DEC-005: all four vehicle photographs are required, including Rear.",
  }),
  vehicle_photo_interior_front: photographStandard({
    documentType: "vehicle_photo_interior_front",
    entity: "vehicle",
    title: "Interior Front Photo",
    angle: "interior front",
    activationRule: "VL-DEC-005: all four original vehicle photographs are required, including Interior Front.",
  }),
  vehicle_photo_interior_rear: photographStandard({
    documentType: "vehicle_photo_interior_rear",
    entity: "vehicle",
    title: "Interior Rear Photo",
    angle: "interior rear",
    activationRule: "VL-DEC-005: all four original vehicle photographs are required, including Interior Rear.",
  }),
  vehicle_photo_exterior_side: photographStandard({
    documentType: "vehicle_photo_exterior_side",
    entity: "vehicle",
    title: "Exterior Side Photo",
    angle: "side",
    activationRule: "VL-DEC-005 correction: Exterior Side is not required. Existing Side uploads are kept and are not requested.",
    requirement: "optional",
  }),
  vehicle_photo_interior: photographStandard({
    documentType: "vehicle_photo_interior",
    entity: "vehicle",
    title: "Interior Photo",
    angle: "interior",
    activationRule: "Generic interior uploads are kept as optional evidence. Required slots remain Interior Front and Interior Rear.",
    requirement: "optional",
  }),
};

export function isRequiredPhotographType(documentType: string): documentType is RequiredPhotographType {
  return (REQUIRED_PHOTOGRAPH_TYPES as readonly string[]).includes(documentType);
}

export function isPhotographStandardType(documentType: string): documentType is PhotographStandardType {
  return (
    isRequiredPhotographType(documentType) ||
    (OPTIONAL_PHOTOGRAPH_TYPES as readonly string[]).includes(documentType)
  );
}

export function standardForDocumentType(documentType: string): DocumentStandard | null {
  return (
    (DOCUMENT_STANDARDS as Record<string, DocumentStandard>)[documentType] ??
    (PHOTOGRAPH_STANDARDS as Record<string, DocumentStandard>)[documentType] ??
    null
  );
}

export function isOptionalDocumentType(documentType: string) {
  const standard = standardForDocumentType(documentType);
  return standard?.requirement === "optional";
}
