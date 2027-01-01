/**
 * Field reconciliation for administrator review.
 *
 * Once an administrator confirms a valid value, older declared and OCR differences become
 * history. They reopen only for newer evidence or a real contradiction with another
 * document or the vehicle record.
 */
import { compareVrm, compareVrmList, normaliseVrm, vrmMatches, type VrmComparison } from "@/lib/vehicles/vrm";
import { normalizeLicenceAuthority } from "./authority";
import { canonicalAuthority, checkAuthority, type AuthorityCheck } from "./authority-catalogue";
import { fieldRequirement } from "./document-status-dimensions";
import { fieldsForDocumentType } from "./field-catalog";
import { looksUnreadable, normaliseComparable, normalizeDateValue } from "./normalize";
import type { FieldComparison, StructuredFields } from "./types";

export type ReconciliationState =
  | "empty"
  | "match"
  | "confirmed"
  | "resolved"
  | "unconfirmed"
  | "proposal"
  | "conflict"
  | "invalid"
  | "difference";

export type FieldReconciliation = {
  state: ReconciliationState;
  kind: "layers" | "cross_document" | "vrm" | "authority" | "new_evidence" | null;
  needsAction: boolean;
  reason: string | null;
  resolution: string | null;
  authoritative: string | null;
  authoritativeSource: string | null;
  suggestion: string | null;
  suggestionLabel: string | null;
  vrm?: VrmComparison | null;
  authority?: AuthorityCheck | null;
};

export type FieldReference = { value: string; source: string };

export type ReconciliationContext = {
  documentType: string;
  approved?: boolean;
  confirmedAt?: string | null;
  extractedAt?: string | null;
  confirmedMeta?: StructuredFields | null;
  vehiclePlate?: string | null;
  otherPlates?: Array<string | null>;
  relatedAuthority?: string | null;
  references?: Record<string, FieldReference | undefined>;
  exempt?: boolean;
  /** False when the central engine reports no authority problem for this driver. */
  sqlAuthorityBlocked?: boolean;
};

export const REVIEWED_KEY = "_reviewed";
export type ReviewedEvidence = Record<string, { ocr: string | null; declared: string | null; at: string }>;

export const VRM_KEYS = new Set(["vehicle_registration", "covered_vehicle_registrations"]);
const LICENCE_TYPES = new Set(["pco_licence", "phv_licence"]);
const HIRE_YES = new Set(["yes", "true", "covered", "hire and reward", "hire & reward", "hire_and_reward"]);

const clean = (value: unknown) => {
  const text = value == null ? "" : String(value).trim();
  return text || null;
};

export function readReviewedEvidence(meta: StructuredFields | null | undefined): ReviewedEvidence {
  try {
    const parsed = JSON.parse(meta?.[REVIEWED_KEY] || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function recordReviewedEvidence(
  previous: ReviewedEvidence,
  keys: string[],
  evidence: { ocr: StructuredFields; declared: StructuredFields },
  at: string
): ReviewedEvidence {
  const next = { ...previous };
  for (const key of keys) next[key] = { ocr: clean(evidence.ocr[key]), declared: clean(evidence.declared[key]), at };
  return next;
}

const NAME_KEYS = new Set(["full_name", "forenames", "surname", "account_holder", "policyholder", "covered_driver_names", "driver_name", "hirer_name", "keeper_name"]);

/** Values that are form labels or sentence fragments picked up by OCR. */
export function looksLikeNoise(key: string, value: string | null | undefined): boolean {
  const text = clean(value);
  if (!text) return false;
  if (key === "hire_and_reward" || key === "test_result" || key === "ownership_confirmed" || key === "ongoing_agreement") {
    return /^(uncertain|unknown)$/i.test(text);
  }
  if (looksUnreadable(text)) return true;
  if (/:$/.test(text) || /^(of|the|and|or|to|for|with|must|please|information|details)\b/i.test(text)) return true;
  if (/\b(sure the|sure that|please note|the following)\b/i.test(text)) return true;
  if ((key === "vehicle_make" || key === "vehicle_model") && (/^(make|model|colou?r|type|variant|euro statu\w*)$/i.test(text) || /\b(that|the)\b/i.test(text))) return true;
  if (key === "vehicle_colour") return !/black|white|silver|gr[ae]y|blue|red|green|brown|gold|beige|bronze|yellow|orange|purple|cream|maroon|multi|other/i.test(text);
  if (key === "licence_number") return !/\d/.test(text) || text.replace(/[^A-Za-z0-9]/g, "").length < 3;
  if (key === "vehicle_make" && /^(ma|mae|mak|maks|make)\s/i.test(text)) return true;
  if (NAME_KEYS.has(key)) return /\d/.test(text) || /^(drive|driver|sort ?code|name|account|holder|policyholder|insured)$/i.test(text);
  if ((key === "address" || key === "keeper_address") && !/\d/.test(text) && text.split(/\s+/).length < 3) return true;
  return false;
}

function comparable(key: string, value: string | null, documentType: string): string | null {
  if (!value) return null;
  if (key === "issuing_authority") return canonicalAuthority(value, documentType) || value.toUpperCase();
  if (key === "covered_vehicle_registrations") {
    return value.split(/[,;&\n]/).map(normaliseVrm).filter(Boolean).sort().join(",");
  }
  if (key === "vehicle_registration") return normaliseVrm(value);
  if (key === "licence_number" || key === "postcode" || key === "policy_number" || key === "vin") {
    return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }
  if (key === "hire_and_reward") {
    const lower = value.toLowerCase();
    return HIRE_YES.has(lower) ? "YES" : ["no", "false"].includes(lower) ? "NO" : lower.toUpperCase();
  }
  if (key === "test_result") return value.toUpperCase().replace(/^PASSED$/, "PASS").replace(/^FAILED$/, "FAIL");
  return normaliseComparable(value, key);
}

export function sameEvidence(key: string, left: string | null, right: string | null, documentType: string): boolean {
  const a = comparable(key, left, documentType);
  const b = comparable(key, right, documentType);
  if (!a || !b) return false;
  if (a === b) return true;
  if (key === "covered_vehicle_registrations") {
    const left = a.split(",");
    return b.split(",").some((item) => left.includes(item));
  }
  if (key === "vehicle_model" || key === "vehicle_make") {
    const squash = (value: string) => value.replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/I/g, "1").replace(/S/g, "5");
    const [x, y] = [squash(a), squash(b)];
    const [short, long] = x.length <= y.length ? [x, y] : [y, x];
    return short.length >= 3 && (key === "vehicle_make" ? long.includes(short) : long.startsWith(short));
  }
  if (key === "licence_number" && documentType === "driving_licence") return a.length >= 16 && b.length >= 16 && a.slice(0, 16) === b.slice(0, 16);
  return false;
}

function validValue(key: string, value: string | null, documentType: string): boolean {
  if (!value) return false;
  const kind = fieldsForDocumentType(documentType).find((field) => field.key === key)?.kind;
  if (kind === "authority") return canonicalAuthority(value, documentType) !== null;
  if (kind === "date") return normalizeDateValue(value) !== null;
  if (key === "hire_and_reward") return ["YES", "NO"].includes(comparable(key, value, documentType) || "");
  if (key === "test_result") return ["PASS", "FAIL"].includes(comparable(key, value, documentType) || "");
  return true;
}

function result(state: ReconciliationState, extra: Partial<FieldReconciliation> = {}): FieldReconciliation {
  return {
    state,
    kind: null,
    needsAction: state === "conflict" || state === "invalid",
    reason: null,
    resolution: null,
    authoritative: null,
    authoritativeSource: null,
    suggestion: null,
    suggestionLabel: null,
    ...extra,
  };
}

const SOURCE_LABELS: Record<string, string> = {
  officially_verified: "Officially verified",
  admin_confirmed: "Confirmed by admin",
  declared: "Declared",
  legacy_column: "Saved on record",
};

export function reconcileField(field: FieldComparison, context: ReconciliationContext): FieldReconciliation {
  const { documentType } = context;
  const key = field.key;
  const declared = clean(field.declared);
  const ocr = clean(field.extracted);
  const confirmed = clean(field.confirmed);
  const official = field.staleOfficial ? null : clean(field.official);
  const saved = official || confirmed || declared;
  const same = (a: string | null, b: string | null) => sameEvidence(key, a, b, documentType);
  const base = {
    authoritative: saved,
    authoritativeSource: saved ? SOURCE_LABELS[field.operationalSource || (confirmed ? "admin_confirmed" : "declared")] || null : null,
  };
  if (field.hiddenFromReview || field.notApplicable || context.exempt) return result("empty", base);

  const reviewed = readReviewedEvidence(context.confirmedMeta)[key];
  const settled = Boolean(official) || (Boolean(confirmed) && validValue(key, confirmed, documentType));
  const ocrDiffers = Boolean(saved && ocr && !same(saved, ocr) && !looksLikeNoise(key, ocr));
  const declaredDiffers = Boolean(confirmed && declared && !same(confirmed, declared));
  const role = fieldRequirement(documentType, key);
  const important = role === "critical" || role === "required";
  const newEvidence =
    settled &&
    important &&
    !official &&
    // Replacing the file clears confirmations, so only evidence that changed after a recorded review reopens one.
    Boolean(reviewed) &&
    ((ocrDiffers && !same(reviewed.ocr, ocr)) || (declaredDiffers && Boolean(reviewed.declared) && !same(reviewed.declared, declared)));

  if (official && confirmed && !same(official, confirmed)) {
    return result("conflict", {
      ...base,
      kind: "layers",
      reason: "The confirmed value differs from the officially verified value",
      resolution: "Use the officially verified value or repeat the official check",
      suggestion: official,
      suggestionLabel: "Official",
    });
  }

  if (key === "issuing_authority") {
    const check = checkAuthority({ documentType, saved, ocr, related: context.relatedAuthority });
    const suggestionLabel = check.suggestionSource === "ocr" ? "OCR suggestion" : "Suggested";
    const licence = LICENCE_TYPES.has(documentType);
    if (check.state === "invalid" || (check.state === "missing" && licence)) {
      return result("invalid", {
        ...base,
        kind: "authority",
        authority: check,
        reason: check.message,
        resolution: "Verify and confirm issuing authority",
        authoritative: null,
        authoritativeSource: null,
        suggestion: check.suggestion,
        suggestionLabel: check.suggestion ? suggestionLabel : null,
      });
    }
    if (check.canonical) {
      const authorityBase = { ...base, authoritative: check.canonical, authority: check };
      const ocrCanonical = canonicalAuthority(ocr, documentType);
      const differs = Boolean(ocrCanonical && ocrCanonical !== check.canonical);
      const declaredBucket = normalizeLicenceAuthority(declared);
      const sqlConflict =
        licence &&
        !(reviewed && !newEvidence && context.sqlAuthorityBlocked === false) &&
        [ocr, declared].some((value) => {
          const bucket = normalizeLicenceAuthority(value);
          return bucket !== "missing" && bucket !== "unclear" && bucket !== normalizeLicenceAuthority(check.canonical);
        });
      if (differs && (!settled || newEvidence || sqlConflict)) {
        return result("conflict", {
          ...authorityBase,
          kind: settled && newEvidence ? "new_evidence" : "layers",
          reason: settled
            ? "OCR read a different authority. The eligibility engine still treats this as a conflict"
            : "The saved authority and the OCR reading differ",
          resolution: "Check the original and confirm the issuing authority",
          suggestion: ocrCanonical,
          suggestionLabel: "OCR suggestion",
        });
      }
      if (sqlConflict && settled) {
        return result("conflict", {
          ...authorityBase,
          kind: "layers",
          reason: `The eligibility engine still reads the older declared value as ${declaredBucket}`,
          resolution: "Check the original. This older value keeps blocking until the eligibility update is released",
        });
      }
      if (settled) return result(declaredDiffers || differs ? "resolved" : "confirmed", authorityBase);
      return result(ocrCanonical ? "match" : "unconfirmed", authorityBase);
    }
    return result(ocr ? "proposal" : "empty", { ...base, authority: check });
  }

  if (VRM_KEYS.has(key) && context.vehiclePlate) {
    const compare = key === "covered_vehicle_registrations" ? compareVrmList : compareVrm;
    const options = { otherVehicles: context.otherPlates };
    const savedCheck = saved
      ? compare(saved, context.vehiclePlate, { ...options, source: confirmed ? "admin_confirmed" : "declared" })
      : null;
    const ocrCheck = ocr ? compare(ocr, context.vehiclePlate, { ...options, source: "ocr_extracted" }) : null;
    const vrmBase = { authoritative: normaliseVrm(context.vehiclePlate), authoritativeSource: "Vehicle record" };
    const partial = Boolean(ocrCheck?.normalised && ocrCheck.normalised.length < 5 && vrmBase.authoritative.includes(ocrCheck.normalised));
    const active = savedCheck && !vrmMatches(savedCheck.result) ? savedCheck : ocrCheck && !vrmMatches(ocrCheck.result) && ocrCheck.result !== "invalid_format" && !partial && (!settled || (newEvidence && ocrCheck.result === "genuine_mismatch")) ? ocrCheck : null;
    if (active) {
      const genuine = active.result === "genuine_mismatch";
      const fallback = active.result !== "ambiguous_match" && ocrCheck && vrmMatches(ocrCheck.result) ? ocrCheck.normalised : null;
      return result(genuine ? "conflict" : "invalid", {
        ...vrmBase,
        kind: genuine ? "cross_document" : "vrm",
        vrm: active,
        reason: active.message,
        resolution: genuine
          ? "Check the original. Correct the value, or request a document for this vehicle"
          : active.proposed
            ? "Check the original and confirm the corrected registration"
            : "Read the registration from the original and enter it",
        suggestion: active.proposed || fallback,
        suggestionLabel: active.proposed ? "Suggested correction" : fallback ? "OCR suggestion" : null,
      });
    }
    const vrm = ocrCheck || savedCheck;
    if (settled) return result(declaredDiffers || (ocr && !same(saved, ocr)) ? "resolved" : "confirmed", { ...base, vrm });
    if (saved) return result(ocr ? "match" : "unconfirmed", { ...base, vrm });
    return result(ocr ? "proposal" : "empty", { ...base, vrm });
  }

  if (confirmed && (!validValue(key, confirmed, documentType) || (important && !reviewed && looksLikeNoise(key, confirmed) && ocr && !looksLikeNoise(key, ocr)))) {
    return result("invalid", {
      ...base,
      kind: "layers",
      reason: "The confirmed value is not valid",
      resolution: "Check the original and enter a valid value",
      suggestion: validValue(key, ocr, documentType) && !looksLikeNoise(key, ocr) ? ocr : null,
      suggestionLabel: "OCR suggestion",
    });
  }

  const reference = context.references?.[key];
  if (reference && saved && !same(saved, reference.value)) {
    return result("conflict", {
      kind: "cross_document",
      authoritative: reference.value,
      authoritativeSource: reference.source,
      reason: `This value differs from ${reference.source}`,
      resolution: "Compare both originals and correct the wrong value",
    });
  }

  if (settled) {
    if (newEvidence) {
      return result("conflict", {
        ...base,
        kind: "new_evidence",
        reason: "New evidence arrived after this value was confirmed",
        resolution: "Check the original and confirm the correct value",
        suggestion: ocrDiffers ? ocr : declared,
        suggestionLabel: ocrDiffers ? "OCR suggestion" : "Declared",
      });
    }
    return result(declaredDiffers || (ocr && !same(saved, ocr)) ? "resolved" : "confirmed", base);
  }

  if (declared && ocr && !same(declared, ocr)) {
    const declaredNoise = looksLikeNoise(key, declared);
    const ocrNoise = looksLikeNoise(key, ocr);
    if (!important || ocrNoise) {
      return result("difference", { ...base, kind: "layers", reason: "Minor difference between declared and OCR values" });
    }
    if (declaredNoise && !ocrNoise) {
      return result("invalid", {
        ...base,
        kind: "layers",
        reason: "The saved value does not look valid",
        resolution: "Check the original and confirm the correct value",
        suggestion: ocr,
        suggestionLabel: "OCR suggestion",
      });
    }
    return result("conflict", {
      ...base,
      kind: "layers",
      reason: "The declared value and the OCR reading differ",
      resolution: "Check the original and confirm the correct value",
      suggestion: ocr,
      suggestionLabel: "OCR suggestion",
    });
  }
  if (declared) return result(ocr ? "match" : "unconfirmed", base);
  return result(ocr ? "proposal" : "empty", base);
}

/** Apply reconciliation to the comparison flags every existing screen already reads. */
export function applyReconciliation(field: FieldComparison, context: ReconciliationContext): FieldComparison {
  const reconciliation = reconcileField(field, context);
  const next: FieldComparison = { ...field, reconciliation };
  const { state } = reconciliation;
  if (field.key === "issuing_authority" && reconciliation.authority?.canonical) next.operational = reconciliation.authority.canonical;
  if (reconciliation.needsAction) {
    next.conflict = state === "conflict";
    next.reviewRequired = true;
    next.legitimateDifference = false;
    next.mismatchReason = reconciliation.reason;
    next.reviewState = state === "conflict" ? "MISMATCH" : "NEEDS_REVIEW";
    if (state === "conflict") next.matchStatus = "mismatch";
    return next;
  }
  next.conflict = false;
  next.mismatchReason = null;
  if (next.matchStatus === "mismatch") next.matchStatus = state === "resolved" ? "accepted" : "not_checked";
  if (state === "resolved" || state === "confirmed") {
    next.reviewRequired = false;
    next.legitimateDifference = state === "resolved";
    next.reviewState = field.verified ? "OFFICIALLY_VERIFIED" : "CONFIRMED";
  } else if (state === "match") {
    next.reviewRequired = false;
    next.matchStatus = "match";
    next.reviewState = "MATCH";
  } else if (state === "difference" || state === "unconfirmed") {
    next.reviewRequired = false;
    next.reviewState = "UNCONFIRMED";
  } else if (state === "proposal") {
    const role = fieldRequirement(context.documentType, field.key);
    const needed = !context.approved && (role === "critical" || role === "required");
    next.reviewRequired = needed;
    next.reviewState = needed ? "NEEDS_REVIEW" : "UNCONFIRMED";
  } else if (state === "empty" && context.exempt && !field.notApplicable) {
    next.reviewRequired = false;
    next.reviewState = "NOT_APPLICABLE";
  }
  return next;
}
