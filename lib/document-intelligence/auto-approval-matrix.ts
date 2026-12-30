import type { AuthorityBucket } from "./authority";

export const AUTO_APPROVAL_LANES = [
  "auto_approve",
  "auto_normalize",
  "driver_action",
  "admin_decision",
  "official_verification",
  "optional_or_ocr_limitation",
] as const;

export type AutoApprovalLane = (typeof AUTO_APPROVAL_LANES)[number];

export type AutoApprovalPolicy = {
  documentType: string;
  requirement: "mandatory" | "optional" | "conditional" | "photograph";
  autoApproveWhen: string;
  humanOrOfficialRemainsMandatory: string;
  officialCheck: "none" | "dvla_manual" | "authority_manual_when_required" | "human_visual";
  knownTemplates: string[];
  acceptedWrongSlotTemplates: string[];
  rejectedTemplates: string[];
  criticalFields: string[];
};

export const KNOWN_AUTHORITY_TEMPLATES: Record<string, AuthorityBucket | "DVLA" | "insurer" | "DVSA"> = {
  "dvla-photocard": "DVLA",
  "dvla-electronic-counterpart": "DVLA",
  "tfl-driver-certificate": "TfL",
  "tfl-driver-badge": "TfL",
  "tfl-phv": "TfL",
  "hertsmere-badge": "Hertsmere",
  "hertsmere-driver-paper": "Hertsmere",
  "hertsmere-driver-certificate": "Hertsmere",
  "hertsmere-phv": "Hertsmere",
  "castle-point-restricted-driver": "Castle Point",
  "castle-point-restricted-phv": "Castle Point",
  "surrey-heath-driver": "Surrey Heath",
  "surrey-heath-phv": "Surrey Heath",
  "reigate-banstead-driver": "Reigate and Banstead",
  "reigate-banstead-phv": "Reigate and Banstead",
  "pco-generic": "Other",
  "nelson-certificate": "insurer",
  "haven-certificate": "insurer",
  "inshur-wakam-certificate": "insurer",
  "insurance-generic": "insurer",
  "insurance-schedule": "insurer",
  "mot-vt20": "DVSA",
};

export const AUTO_APPROVAL_MATRIX: Record<string, AutoApprovalPolicy> = {
  driving_licence: {
    documentType: "driving_licence",
    requirement: "mandatory",
    autoApproveWhen:
      "Slot matches a UK photocard, licence number, surname, date of birth and expiry are readable, the document is not expired, and those identity fields are consistent with the driver record after normalisation.",
    humanOrOfficialRemainsMandatory:
      "A human reviews genuine mismatches, unreadable critical fields and unknown layouts. Official DVLA verification stays mandatory and separate from document auto-approval.",
    officialCheck: "dvla_manual",
    knownTemplates: ["dvla-photocard"],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: ["tfl-driver-badge", "tfl-phv", "mot-vt20"],
    criticalFields: ["licence_number", "surname", "date_of_birth", "expiry_date"],
  },
  pco_licence: {
    documentType: "pco_licence",
    requirement: "mandatory",
    autoApproveWhen:
      "The file is the driver licence itself, not only a badge, licence number, issuing authority and expiry are readable, the document is not expired, and the authority matches the vehicle licence after normalisation.",
    humanOrOfficialRemainsMandatory:
      "A badge-only upload, unknown council layout, or authority mismatch needs a human. Official licensing-authority checks remain manual when required.",
    officialCheck: "authority_manual_when_required",
    knownTemplates: [
      "tfl-driver-certificate",
      "pco-generic",
      "hertsmere-badge",
      "hertsmere-driver-paper",
      "hertsmere-driver-certificate",
      "castle-point-restricted-driver",
      "reigate-banstead-driver",
      "surrey-heath-driver",
    ],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: ["tfl-driver-badge", "dvla-photocard", "tfl-phv", "insurance-generic", "operator-licence"],
    criticalFields: ["licence_number", "issuing_authority", "expiry_date"],
  },
  phv_licence: {
    documentType: "phv_licence",
    requirement: "mandatory",
    autoApproveWhen:
      "Licence number, authority, expiry and registration are readable, the document is not expired, the registration matches the vehicle, and the authority matches the driver licence after normalisation.",
    humanOrOfficialRemainsMandatory:
      "Registration or authority mismatch, V5C uploaded in the PHV slot, or unknown layout needs a human. Dispatch stays blocked on confirmed authority incompatibility.",
    officialCheck: "authority_manual_when_required",
    knownTemplates: [
      "tfl-phv",
      "hertsmere-phv",
      "castle-point-restricted-phv",
      "reigate-banstead-phv",
      "surrey-heath-phv",
    ],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: ["v5c-keeper", "v5c-keeper-and-vehicle", "v5c-vehicle-details", "tfl-driver-certificate", "tfl-driver-badge"],
    criticalFields: ["licence_number", "issuing_authority", "vehicle_registration", "expiry_date"],
  },
  insurance_certificate: {
    documentType: "insurance_certificate",
    requirement: "mandatory",
    autoApproveWhen:
      "Policy or certificate reference, expiry, covered registration and explicit Hire and Reward are readable, the document is not expired, and the current vehicle is covered.",
    humanOrOfficialRemainsMandatory:
      "Unclear Hire and Reward, a missing schedule, or a registration mismatch needs a human. Insurer confirmation stays manual when coverage cannot be established from the certificate.",
    officialCheck: "authority_manual_when_required",
    knownTemplates: [
      "nelson-certificate",
      "haven-certificate",
      "inshur-wakam-certificate",
      "insurance-generic",
      "insurance-schedule",
    ],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: ["mot-vt20", "tfl-driver-badge", "tfl-phv"],
    criticalFields: ["expiry_date", "hire_and_reward", "covered_vehicle_registrations"],
  },
  mot_certificate: {
    documentType: "mot_certificate",
    requirement: "mandatory",
    autoApproveWhen:
      "The file is an MOT certificate, registration matches the vehicle, test date, result and certificate expiry are readable, the result is a pass, and the operator due date for the licensing authority is still in force, including the TfL new-vehicle exemption.",
    humanOrOfficialRemainsMandatory:
      "A V5C in the MOT slot, missing test date, failed result, overdue operator rule, or unknown layout needs a human. DVSA verification is not implied by OCR.",
    officialCheck: "authority_manual_when_required",
    knownTemplates: ["mot-vt20"],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: ["v5c-keeper", "v5c-keeper-and-vehicle", "v5c-vehicle-details", "tfl-phv", "dvla-photocard"],
    criticalFields: ["vehicle_registration", "test_date", "expiry_date", "test_result"],
  },
  v5c_logbook: {
    documentType: "v5c_logbook",
    requirement: "mandatory",
    autoApproveWhen:
      "Pages 2 and 3 are present, registration, make, model, colour and first registration date are readable, and the registration matches the vehicle. A different registered keeper is not a failure.",
    humanOrOfficialRemainsMandatory:
      "Missing pages, a registration mismatch, or a conflict between declared year and first registration needs a human. Keeper difference alone does not.",
    officialCheck: "none",
    knownTemplates: ["v5c-keeper-and-vehicle", "v5c-vehicle-details", "v5c-keeper"],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: ["dvla-photocard", "tfl-phv", "permission-letter"],
    criticalFields: ["vehicle_registration", "vehicle_make", "vehicle_model", "vehicle_colour", "first_registration_date"],
  },
  proof_of_identity: {
    documentType: "proof_of_identity",
    requirement: "conditional",
    autoApproveWhen:
      "A UK photocard driving licence already satisfies identity, or the uploaded identity document shows a readable holder name consistent with the driver record. A photocard in this slot is accepted evidence, not a mismatch.",
    humanOrOfficialRemainsMandatory:
      "If the driving licence does not satisfy identity and OCR cannot read the holder name, a human reviews the document. OCR limitation is not treated as a compliance failure by itself.",
    officialCheck: "none",
    knownTemplates: ["dvla-photocard"],
    acceptedWrongSlotTemplates: ["dvla-photocard"],
    rejectedTemplates: ["tfl-phv", "mot-vt20"],
    criticalFields: ["full_name"],
  },
  proof_of_address: {
    documentType: "proof_of_address",
    requirement: "mandatory",
    autoApproveWhen:
      "Holder name, address and postcode are readable and consistent with the driver record after normalisation. A photocard is not rejected solely because it is a photocard if address evidence is present.",
    humanOrOfficialRemainsMandatory:
      "Missing postcode, genuine address mismatch, or unreadable evidence needs a human or a driver replacement. No separate recency window is invented.",
    officialCheck: "none",
    knownTemplates: [],
    acceptedWrongSlotTemplates: ["dvla-photocard"],
    rejectedTemplates: ["tfl-phv", "nelson-certificate", "v5c-keeper-and-vehicle"],
    criticalFields: ["full_name", "address", "postcode"],
  },
  bank_statement: {
    documentType: "bank_statement",
    requirement: "mandatory",
    autoApproveWhen:
      "Account holder and evidence date are readable, and the holder matches the driver name after normalisation. Transactions, balances and unrelated financial data are not used.",
    humanOrOfficialRemainsMandatory:
      "If the holder cannot be read or does not match the driver, a human reviews. Bank evidence does not block job eligibility.",
    officialCheck: "none",
    knownTemplates: [],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: ["dvla-photocard"],
    criticalFields: ["account_holder", "evidence_date"],
  },
  electronic_counterpart: {
    documentType: "electronic_counterpart",
    requirement: "optional",
    autoApproveWhen:
      "Optional documents are never required for auto-approval of the driver file. If present, they may be accepted as supporting evidence when they do not contradict the driving licence.",
    humanOrOfficialRemainsMandatory:
      "A counterpart is not official DVLA verification. Contradictions with the driving licence need a human.",
    officialCheck: "none",
    knownTemplates: ["dvla-electronic-counterpart", "dvla-photocard"],
    acceptedWrongSlotTemplates: ["dvla-photocard"],
    rejectedTemplates: ["pco-generic", "mot-vt20", "hertsmere-driver-certificate", "castle-point-restricted-driver"],
    criticalFields: [],
  },
  hire_agreement: {
    documentType: "hire_agreement",
    requirement: "optional",
    autoApproveWhen:
      "Hire agreement is optional. Absence is not a failure, and a different V5C keeper does not require it. If present, it is supporting evidence when the vehicle registration matches.",
    humanOrOfficialRemainsMandatory:
      "A mismatched registration or unclear legal use needs a targeted human review. Keeper difference alone does not.",
    officialCheck: "none",
    knownTemplates: ["hire-agreement", "permission-letter"],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: ["v5c-keeper", "v5c-keeper-and-vehicle", "v5c-vehicle-details", "mot-vt20", "tfl-driver-badge"],
    criticalFields: [],
  },
  operator_licence: {
    documentType: "operator_licence",
    requirement: "optional",
    autoApproveWhen: "Operator licence is optional in Driver App and is not required for chauffeur auto-approval.",
    humanOrOfficialRemainsMandatory: "Where a specific operation legally requires an operator licence, that operation is reviewed separately.",
    officialCheck: "authority_manual_when_required",
    knownTemplates: ["operator-licence"],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: [],
    criticalFields: [],
  },
  profile_photo: {
    documentType: "profile_photo",
    requirement: "photograph",
    autoApproveWhen: "Photographs are never auto-approved from OCR confidence or field extraction.",
    humanOrOfficialRemainsMandatory: "Profile photograph approval remains a human visual decision before first activation.",
    officialCheck: "human_visual",
    knownTemplates: [],
    acceptedWrongSlotTemplates: [],
    rejectedTemplates: [],
    criticalFields: [],
  },
};

export function policyForDocumentType(documentType: string): AutoApprovalPolicy {
  return (
    AUTO_APPROVAL_MATRIX[documentType] || {
      documentType,
      requirement: documentType.includes("photo") ? "photograph" : "optional",
      autoApproveWhen: "This type is not auto-approved from OCR.",
      humanOrOfficialRemainsMandatory: "A human visual review remains mandatory.",
      officialCheck: documentType.includes("photo") ? "human_visual" : "none",
      knownTemplates: [],
      acceptedWrongSlotTemplates: [],
      rejectedTemplates: [],
      criticalFields: [],
    }
  );
}
