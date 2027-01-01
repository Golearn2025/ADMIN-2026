export type BlockerCategory =
  | "LEGAL"
  | "COMMERCIAL"
  | "OPERATIONAL"
  | "ADMIN_REVIEW"
  | "INTERNAL"
  | "INFORMATIONAL";

export type BlockerSeverity = "block" | "review" | "info";

export type BlockerDefinition = {
  code: string;
  category: BlockerCategory;
  severity: BlockerSeverity;
  blocksReady: boolean;
  blocksAcceptance: boolean;
  blocksPickup: boolean;
  requiresAdminAction: boolean;
  requiresDriverAction: boolean;
  recommendedAction: string;
};

const LEGAL_BLOCK: Omit<BlockerDefinition, "code" | "recommendedAction"> = {
  category: "LEGAL",
  severity: "block",
  blocksReady: true,
  blocksAcceptance: true,
  blocksPickup: true,
  requiresAdminAction: true,
  requiresDriverAction: true,
};

const LEGAL_REVIEW: Omit<BlockerDefinition, "code" | "recommendedAction"> = {
  category: "ADMIN_REVIEW",
  severity: "review",
  blocksReady: true,
  blocksAcceptance: true,
  blocksPickup: true,
  requiresAdminAction: true,
  requiresDriverAction: false,
};

const COMMERCIAL_BLOCK: Omit<BlockerDefinition, "code" | "recommendedAction"> = {
  category: "COMMERCIAL",
  severity: "block",
  blocksReady: true,
  blocksAcceptance: true,
  blocksPickup: true,
  requiresAdminAction: true,
  requiresDriverAction: true,
};

const COMMERCIAL_REVIEW: Omit<BlockerDefinition, "code" | "recommendedAction"> = {
  category: "COMMERCIAL",
  severity: "review",
  blocksReady: true,
  blocksAcceptance: true,
  blocksPickup: true,
  requiresAdminAction: true,
  requiresDriverAction: true,
};

const OPERATIONAL_BLOCK: Omit<BlockerDefinition, "code" | "recommendedAction"> = {
  category: "OPERATIONAL",
  severity: "block",
  blocksReady: true,
  blocksAcceptance: true,
  blocksPickup: true,
  requiresAdminAction: true,
  requiresDriverAction: false,
};

const INFORMATIONAL: Omit<BlockerDefinition, "code" | "recommendedAction"> = {
  category: "INFORMATIONAL",
  severity: "info",
  blocksReady: false,
  blocksAcceptance: false,
  blocksPickup: false,
  requiresAdminAction: false,
  requiresDriverAction: false,
};

const INTERNAL_REVIEW: Omit<BlockerDefinition, "code" | "recommendedAction"> = {
  category: "INTERNAL",
  severity: "review",
  blocksReady: false,
  blocksAcceptance: false,
  blocksPickup: false,
  requiresAdminAction: true,
  requiresDriverAction: true,
};

function define(
  code: string,
  base: Omit<BlockerDefinition, "code" | "recommendedAction">,
  recommendedAction: string
): BlockerDefinition {
  return { code, ...base, recommendedAction };
}

function add(
  catalog: Record<string, BlockerDefinition>,
  code: string,
  base: Omit<BlockerDefinition, "code" | "recommendedAction">,
  recommendedAction: string
) {
  catalog[code] = define(code, base, recommendedAction);
}

function addDocumentFamily(
  catalog: Record<string, BlockerDefinition>,
  type: string,
  label: string,
  options?: { expiry?: boolean; pendingCode?: boolean }
) {
  add(catalog, `${type}_missing`, LEGAL_BLOCK, `Upload an approved ${label}.`);
  add(catalog, `${type}_expired`, LEGAL_BLOCK, `Replace the expired ${label}.`);
  add(catalog, `${type}_wrong_document`, LEGAL_BLOCK, `Upload the correct ${label}.`);
  add(catalog, `${type}_not_approved`, LEGAL_REVIEW, `Review the ${label}.`);
  add(catalog, `${type}_not_currently_compliant`, LEGAL_BLOCK, `Replace or approve a current ${label}.`);
  if (options?.pendingCode !== false) {
    add(catalog, `${type}_pending`, LEGAL_REVIEW, `Review the pending ${label}.`);
  }
  if (options?.expiry === false) {
    delete catalog[`${type}_expired`];
  }
}

const CATALOG: Record<string, BlockerDefinition> = {};

add(CATALOG, "FORBIDDEN", { ...LEGAL_BLOCK, requiresDriverAction: false }, "Use the authenticated driver identity.");
add(CATALOG, "DRIVER_REQUIRED", LEGAL_BLOCK, "Provide a driver.");
add(CATALOG, "DRIVER_NOT_FOUND", LEGAL_BLOCK, "Use an existing driver account.");
add(CATALOG, "DRIVING_LICENCE_MISSING", LEGAL_BLOCK, "Upload an approved driving licence.");
add(CATALOG, "DRIVING_LICENCE_PENDING", LEGAL_REVIEW, "Review the pending driving licence.");
add(CATALOG, "DRIVING_LICENCE_NOT_CURRENT", LEGAL_BLOCK, "Replace or approve a current driving licence.");
add(CATALOG, "DRIVING_LICENCE_EXPIRED", LEGAL_BLOCK, "Replace the expired driving licence.");
add(CATALOG, "DRIVING_LICENCE_WRONG_DOCUMENT", LEGAL_BLOCK, "Upload the correct driving licence document.");
add(CATALOG, "PCO_LICENCE_MISSING", LEGAL_BLOCK, "Upload an approved PCO licence.");
add(CATALOG, "PCO_LICENCE_PENDING", LEGAL_REVIEW, "Review the pending PCO licence.");
add(CATALOG, "PCO_LICENCE_NOT_CURRENT", LEGAL_BLOCK, "Replace or approve a current PCO licence.");
add(CATALOG, "PCO_LICENCE_EXPIRED", LEGAL_BLOCK, "Replace the expired PCO licence.");
add(CATALOG, "PCO_LICENCE_WRONG_DOCUMENT", LEGAL_BLOCK, "Upload the correct PCO licence document.");
add(CATALOG, "IDENTITY_UNSATISFIED", LEGAL_BLOCK, "Approve a UK photocard driving licence or a separate identity document.");
add(CATALOG, "NO_ACTIVE_VEHICLE", LEGAL_BLOCK, "Assign an active vehicle.");
add(CATALOG, "VEHICLE_NOT_ASSOCIATED", OPERATIONAL_BLOCK, "Use a vehicle associated with this driver.");
add(CATALOG, "VEHICLE_INACTIVE", OPERATIONAL_BLOCK, "Activate the selected vehicle or choose another.");
add(CATALOG, "PHV_LICENCE_MISSING", LEGAL_BLOCK, "Upload an approved vehicle PHV licence.");
add(CATALOG, "PHV_LICENCE_EXPIRED", LEGAL_BLOCK, "Replace the expired vehicle PHV licence.");
add(CATALOG, "PHV_LICENCE_WRONG_DOCUMENT", LEGAL_BLOCK, "Upload the correct PHV licence document.");
add(CATALOG, "INSURANCE_MISSING", LEGAL_BLOCK, "Upload an approved insurance certificate.");
add(CATALOG, "INSURANCE_EXPIRED", LEGAL_BLOCK, "Replace the expired insurance certificate.");
add(CATALOG, "INSURANCE_WRONG_DOCUMENT", LEGAL_BLOCK, "Upload the correct insurance document.");
add(CATALOG, "INSURANCE_HIRE_AND_REWARD_UNCONFIRMED", LEGAL_REVIEW, "Confirm Hire and Reward cover.");
add(CATALOG, "V5C_MISSING", LEGAL_BLOCK, "Upload an approved V5C logbook.");
add(CATALOG, "V5C_WRONG_DOCUMENT", LEGAL_BLOCK, "Upload the correct V5C document.");
add(CATALOG, "MOT_MISSING", LEGAL_BLOCK, "Upload an approved MOT certificate.");
add(CATALOG, "MOT_PENDING", LEGAL_REVIEW, "Review the pending MOT certificate.");
add(CATALOG, "MOT_NOT_CURRENT", LEGAL_BLOCK, "Replace or approve a current MOT certificate.");
add(CATALOG, "MOT_WRONG_DOCUMENT", LEGAL_BLOCK, "Upload the correct MOT certificate.");
add(CATALOG, "MOT_FAILED", LEGAL_BLOCK, "Replace the failed MOT with a confirmed pass.");
add(CATALOG, "MOT_RESULT_UNKNOWN", LEGAL_REVIEW, "Confirm the MOT result as PASS.");
add(CATALOG, "MOT_NEEDS_RULE_REVIEW", LEGAL_REVIEW, "Confirm the current PHV grant date.");
add(CATALOG, "MOT_NEEDS_DATE_CHECK", LEGAL_REVIEW, "Confirm the first registration date.");
add(CATALOG, "MOT_OPERATOR_DUE_EXPIRED", LEGAL_BLOCK, "Complete the overdue MOT.");
add(CATALOG, "AUTHORITY_MISMATCH", LEGAL_BLOCK, "Align driver and vehicle licensing authorities.");
add(CATALOG, "AUTHORITY_NEEDS_CHECK", LEGAL_REVIEW, "Verify the licensing authority evidence.");
add(CATALOG, "VEHICLE_YEAR_POLICY", COMMERCIAL_BLOCK, "Use a vehicle inside the approved 2023–2027 age policy.");
add(CATALOG, "PROFILE_PHOTO_UNAPPROVED", COMMERCIAL_REVIEW, "Approve the profile photograph.");
add(CATALOG, "VEHICLE_PHOTOS_UNAPPROVED", COMMERCIAL_REVIEW, "Approve the four mandatory vehicle photographs.");
add(CATALOG, "CAPACITY_EXCEEDED", OPERATIONAL_BLOCK, "Assign a vehicle with enough passenger capacity.");
add(CATALOG, "VEHICLE_BOOKING_MISMATCH", COMMERCIAL_BLOCK, "Assign a vehicle that matches the booking model or category.");
add(CATALOG, "BOOKING_CONFLICT", OPERATIONAL_BLOCK, "Resolve the overlapping booking before dispatch.");
add(CATALOG, "MOT_EXEMPT", INFORMATIONAL, "No MOT action is required while the exemption is confirmed.");
add(CATALOG, "MOT_SLOT_IRRELEVANT", INFORMATIONAL, "Keep the unused MOT-slot file in the audit trail.");
add(CATALOG, "ACCOUNT_INACTIVE", LEGAL_BLOCK, "Restore an active approved account.");
add(CATALOG, "DRIVER_NOT_APPROVED", LEGAL_BLOCK, "Approve the driver account.");
add(CATALOG, "DRIVER_SUSPENDED_OR_INACTIVE", LEGAL_BLOCK, "Restore an active approved account.");
add(CATALOG, "DRIVER_ID_MISMATCH", { ...LEGAL_BLOCK, requiresDriverAction: false }, "Use the authenticated driver identity.");
add(CATALOG, "MISSING_REQUIRED_DOCUMENTS", LEGAL_BLOCK, "Upload the missing required documents.");
add(CATALOG, "EXPIRED_REQUIRED_DOCUMENTS", LEGAL_BLOCK, "Replace the expired required documents.");
add(CATALOG, "INSURANCE_NOT_HIRE_AND_REWARD", LEGAL_BLOCK, "Provide insurance with confirmed Hire and Reward cover.");
add(CATALOG, "INSURANCE_COVER_UNVERIFIED", LEGAL_REVIEW, "Confirm Hire and Reward cover.");
add(CATALOG, "VEHICLE_MODEL_MISMATCH", COMMERCIAL_BLOCK, "Assign a vehicle that matches the booking model.");
add(CATALOG, "VEHICLE_CATEGORY_MISMATCH", COMMERCIAL_BLOCK, "Assign a vehicle that matches the booking category.");
add(CATALOG, "identity_unsatisfied", LEGAL_BLOCK, "Approve a UK photocard driving licence or a separate identity document.");
add(CATALOG, "profile_incomplete", INTERNAL_REVIEW, "Complete the driver profile.");
add(CATALOG, "profile_photo_unapproved", COMMERCIAL_REVIEW, "Approve the profile photograph.");
add(CATALOG, "assessment_incomplete", { ...INTERNAL_REVIEW, requiresAdminAction: false }, "Complete the professional assessment without treating it as job eligibility.");
add(CATALOG, "mot_certificate_missing", LEGAL_BLOCK, "Upload an approved MOT certificate.");
add(CATALOG, "mot_result_unknown", LEGAL_REVIEW, "Confirm the MOT result as PASS.");
add(CATALOG, "mot_needs_date_check", LEGAL_REVIEW, "Confirm the first registration date.");
add(CATALOG, "mot_needs_rule_review", LEGAL_REVIEW, "Confirm the current PHV grant date.");
add(CATALOG, "mot_overdue", LEGAL_BLOCK, "Complete the overdue MOT.");
add(CATALOG, "mot_failed", LEGAL_BLOCK, "Replace the failed MOT with a confirmed pass.");
add(CATALOG, "vehicle_year_policy", COMMERCIAL_BLOCK, "Use a vehicle inside the approved 2023–2027 age policy.");
add(CATALOG, "authority_mismatch", LEGAL_BLOCK, "Align driver and vehicle licensing authorities.");
add(CATALOG, "authority_needs_check", LEGAL_REVIEW, "Verify the licensing authority evidence.");
add(CATALOG, "insurance_hire_and_reward_unconfirmed", LEGAL_REVIEW, "Confirm Hire and Reward cover.");
add(CATALOG, "no_vehicle", LEGAL_BLOCK, "Assign an active vehicle.");
add(CATALOG, "mot_slot_irrelevant", INFORMATIONAL, "Keep the unused MOT-slot file in the audit trail.");
add(CATALOG, "official_licence_verification_outstanding", INFORMATIONAL, "Complete the official driving licence verification.");
add(CATALOG, "classification_needs_review", LEGAL_REVIEW, "Review the document classification against the uploaded file.");
add(CATALOG, "administrator_review_required", LEGAL_REVIEW, "Complete the outstanding administrator review.");
add(CATALOG, "OFFICIAL_LICENCE_VERIFICATION_OUTSTANDING", INFORMATIONAL, "Complete the official driving licence verification.");
add(CATALOG, "CLASSIFICATION_NEEDS_REVIEW", LEGAL_REVIEW, "Review the document classification against the uploaded file.");
add(CATALOG, "ADMINISTRATOR_REVIEW_REQUIRED", LEGAL_REVIEW, "Complete the outstanding administrator review.");

addDocumentFamily(CATALOG, "driving_licence", "driving licence");
addDocumentFamily(CATALOG, "pco_licence", "PCO licence");
addDocumentFamily(CATALOG, "phv_licence", "vehicle PHV licence");
addDocumentFamily(CATALOG, "insurance_certificate", "insurance certificate");
addDocumentFamily(CATALOG, "mot_certificate", "MOT certificate");
addDocumentFamily(CATALOG, "v5c_logbook", "V5C logbook", { expiry: false });
add(CATALOG, "proof_of_address_missing", INTERNAL_REVIEW, "Upload the proof of address.");
add(CATALOG, "proof_of_address_not_currently_compliant", INTERNAL_REVIEW, "Approve a current proof of address.");
add(CATALOG, "bank_statement_missing", INTERNAL_REVIEW, "Upload the bank statement.");
add(CATALOG, "bank_statement_not_currently_compliant", INTERNAL_REVIEW, "Approve a current bank statement.");

for (const slot of [
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
]) {
  add(CATALOG, `${slot}_missing`, COMMERCIAL_REVIEW, "Upload the mandatory vehicle photograph.");
  add(CATALOG, `${slot}_unapproved`, COMMERCIAL_REVIEW, "Approve the mandatory vehicle photograph.");
}

const CATALOG_BY_LOWER = new Map(
  Object.values(CATALOG).map((entry) => [entry.code.toLowerCase(), entry])
);

const UNKNOWN: BlockerDefinition = {
  code: "UNKNOWN",
  category: "ADMIN_REVIEW",
  severity: "review",
  blocksReady: true,
  blocksAcceptance: true,
  blocksPickup: true,
  requiresAdminAction: true,
  requiresDriverAction: false,
  recommendedAction: "Send the unknown reason for administrator review. Do not invent a classification.",
};

export function classifyBlocker(code: string | null | undefined): BlockerDefinition {
  const raw = String(code || "").trim();
  if (!raw) return { ...UNKNOWN, code: "UNKNOWN" };
  if (CATALOG[raw]) return CATALOG[raw];
  const matched = CATALOG_BY_LOWER.get(raw.toLowerCase());
  if (matched) return { ...matched, code: raw };
  return { ...UNKNOWN, code: raw };
}

export function isLegalBlocker(code: string | null | undefined) {
  return classifyBlocker(code).category === "LEGAL";
}

export function isCommercialBlocker(code: string | null | undefined) {
  return classifyBlocker(code).category === "COMMERCIAL";
}

export function blockerBlocksPickup(code: string | null | undefined) {
  return classifyBlocker(code).blocksPickup;
}

export function listKnownBlockerCodes() {
  return Object.keys(CATALOG);
}

export function listBlockerCatalog() {
  return Object.values(CATALOG);
}
