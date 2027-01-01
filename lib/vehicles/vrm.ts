/**
 * Central UK vehicle registration mark (VRM) normaliser.
 *
 * Formats follow DVLA INF104 "Vehicle registration numbers and number plates":
 * current (2-letter memory tag without I, Q, Z + 2-digit age identifier + 3 letters),
 * prefix (1983-2001), suffix (1963-1983), dateless and Northern Ireland (I or Z in the
 * letter group). Personalised marks reuse these same formats.
 *
 * This module only compares and proposes. It never rewrites stored values.
 * A matching format or value is not proof of insurance cover.
 */

export type VrmFormat = "current" | "prefix" | "suffix" | "dateless" | "northern_ireland";

export type VrmMatchResult =
  | "exact_match"
  | "normalised_match"
  | "probable_ocr_error"
  | "ambiguous_match"
  | "genuine_mismatch"
  | "invalid_format";

export const VRM_MATCH_LABELS: Record<VrmMatchResult, string> = {
  exact_match: "Exact Match",
  normalised_match: "Normalised Match",
  probable_ocr_error: "Probable OCR Character Error",
  ambiguous_match: "Ambiguous Match",
  genuine_mismatch: "Genuine Mismatch",
  invalid_format: "Invalid Format",
};

export type VrmConfusion = { position: number; read: string; expected: string; pair: string };

export type VrmComparison = {
  result: VrmMatchResult;
  label: string;
  raw: string | null;
  normalised: string | null;
  expectedRaw: string | null;
  expected: string | null;
  format: VrmFormat | null;
  personalised: boolean;
  proposed: string | null;
  candidates: string[];
  confusions: VrmConfusion[];
  source: string;
  confidence: number;
  requiresConfirmation: boolean;
  provesInsuranceCover: false;
  message: string;
};

const CONFUSIONS: Record<string, string> = {
  O: "0",
  "0": "O",
  I: "1",
  "1": "I",
  B: "8",
  "8": "B",
  S: "5",
  "5": "S",
  Z: "2",
  "2": "Z",
};

/** Upper-case and strip spaces and common separators. Characters are never substituted here. */
export function normaliseVrm(value: string | null | undefined): string {
  return String(value ?? "")
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[\s\-_.·•/\\|:]+/g, "");
}

const PREFIX_AGE = "A-HJ-NPR-TV-Y";
const SUFFIX_AGE = "A-HJ-NPR-TV-Y";

export function vrmFormat(value: string | null | undefined): VrmFormat | null {
  const vrm = normaliseVrm(value);
  if (vrm.length < 2 || vrm.length > 7 || !/^[A-Z0-9]+$/.test(vrm)) return null;
  if (/^[A-HJ-PR-Y]{2}(0[2-9]|[1-9][0-9])[A-HJ-PR-Z]{3}$/.test(vrm)) return "current";
  if (new RegExp(`^[${PREFIX_AGE}][1-9][0-9]{0,2}[A-HJ-PR-Y]{3}$`).test(vrm)) return "prefix";
  if (new RegExp(`^[A-HJ-PR-Y]{3}[1-9][0-9]{0,2}[${SUFFIX_AGE}]$`).test(vrm)) return "suffix";
  if (/^([A-Z]{0,2}[IZ]|[A-Z]?[IZ][A-Z]|[IZ][A-Z]{1,2})[1-9][0-9]{0,3}$/.test(vrm) || /^[1-9][0-9]{0,3}[A-Z]{0,2}[IZ]$/.test(vrm)) {
    return "northern_ireland";
  }
  if (/^[A-Z]{1,3}[1-9][0-9]{0,3}$/.test(vrm) || /^[1-9][0-9]{0,3}[A-Z]{1,3}$/.test(vrm)) return "dateless";
  return null;
}

export function isValidVrm(value: string | null | undefined): boolean {
  return vrmFormat(value) !== null;
}

/** Heuristic only: DVLA sells personalised marks in every format. */
export function looksPersonalisedVrm(value: string | null | undefined): boolean {
  const vrm = normaliseVrm(value);
  const format = vrmFormat(vrm);
  if (!format || format === "current") return false;
  if (format === "dateless" || format === "northern_ireland") return true;
  const digits = vrm.replace(/\D/g, "");
  return digits.length < 3 || /^(\d)\1+$/.test(digits);
}

export function formatVrm(value: string | null | undefined): string {
  const vrm = normaliseVrm(value);
  const format = vrmFormat(vrm);
  if (format === "current") return `${vrm.slice(0, 4)} ${vrm.slice(4)}`;
  if (format === "prefix") return vrm.replace(/^([A-Z]\d+)([A-Z]+)$/, "$1 $2");
  if (format === "suffix") return vrm.replace(/^([A-Z]+)(\d+[A-Z])$/, "$1 $2");
  if (format) return vrm.replace(/^([A-Z]+)(\d+)$/, "$1 $2").replace(/^(\d+)([A-Z]+)$/, "$1 $2");
  return vrm;
}

export function splitVrmList(value: string | null | undefined): string[] {
  return String(value ?? "")
    .split(/[,;&\n]|\band\b/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function vrmConfusionPair(left: string, right: string): string | null {
  if (!left || !right || CONFUSIONS[left] !== right) return null;
  return /[A-Z]/.test(left) ? `${left}/${right}` : `${right}/${left}`;
}

/** Valid UK marks reachable by flipping confusable characters, with the fewest flips first. */
export function vrmOcrVariants(value: string | null | undefined, maxFlips = 4): Array<{ vrm: string; flips: number }> {
  const vrm = normaliseVrm(value);
  if (vrm.length < 2 || vrm.length > 7) return [];
  const positions = [...vrm].map((char, index) => (CONFUSIONS[char] ? index : -1)).filter((index) => index >= 0);
  const found: Array<{ vrm: string; flips: number }> = [];
  const total = 1 << positions.length;
  for (let mask = 1; mask < total; mask += 1) {
    const chars = [...vrm];
    let flips = 0;
    positions.forEach((position, bit) => {
      if (mask & (1 << bit)) {
        chars[position] = CONFUSIONS[chars[position]];
        flips += 1;
      }
    });
    if (flips > maxFlips) continue;
    const candidate = chars.join("");
    if (isValidVrm(candidate)) found.push({ vrm: candidate, flips });
  }
  return found.sort((a, b) => a.flips - b.flips || a.vrm.localeCompare(b.vrm));
}

function confusionsBetween(read: string, expected: string): VrmConfusion[] | null {
  if (read.length !== expected.length) return null;
  const list: VrmConfusion[] = [];
  for (let index = 0; index < read.length; index += 1) {
    if (read[index] === expected[index]) continue;
    const pair = vrmConfusionPair(read[index], expected[index]);
    if (!pair) return null;
    list.push({ position: index, read: read[index], expected: expected[index], pair });
  }
  return list;
}

function build(
  result: VrmMatchResult,
  base: Pick<VrmComparison, "raw" | "normalised" | "expectedRaw" | "expected" | "source">,
  extra: Partial<VrmComparison> & { message: string; confidence: number }
): VrmComparison {
  const reference = extra.proposed || base.normalised;
  return {
    result,
    label: VRM_MATCH_LABELS[result],
    ...base,
    format: vrmFormat(reference),
    personalised: looksPersonalisedVrm(reference),
    proposed: null,
    candidates: [],
    confusions: [],
    requiresConfirmation: result === "probable_ocr_error" || result === "ambiguous_match",
    provesInsuranceCover: false,
    ...extra,
  };
}

/**
 * Compare a value read from a document with the vehicle's registration.
 * `otherVehicles` lets the comparison flag a read that could belong to more than one vehicle.
 */
export function compareVrm(
  read: string | null | undefined,
  expectedValue: string | null | undefined,
  options: { source?: string; otherVehicles?: Array<string | null | undefined> } = {}
): VrmComparison {
  const raw = String(read ?? "").trim() || null;
  const expectedRaw = String(expectedValue ?? "").trim() || null;
  const normalised = normaliseVrm(raw) || null;
  const expected = normaliseVrm(expectedRaw) || null;
  const base = { raw, normalised, expectedRaw, expected, source: options.source || "ocr_extracted" };

  if (!normalised || !expected) {
    return build("invalid_format", base, { confidence: 0, message: "Registration is missing." });
  }
  if (raw === expectedRaw) return build("exact_match", base, { confidence: 1, message: "Registration matches." });
  if (normalised === expected) {
    return build("normalised_match", base, {
      confidence: 1,
      message: "Registration matches once spacing and case are ignored.",
    });
  }

  const confusions = confusionsBetween(normalised, expected);
  if (confusions && confusions.length > 0 && isValidVrm(expected)) {
    const others = (options.otherVehicles || [])
      .map(normaliseVrm)
      .filter((other) => other && other !== expected && confusionsBetween(normalised, other) !== null);
    if (others.length) {
      return build("ambiguous_match", base, {
        confusions,
        candidates: [expected, ...new Set(others)],
        confidence: 0.5,
        message: "This registration could match more than one vehicle. Check the original.",
      });
    }
    if (isValidVrm(normalised)) {
      return build("ambiguous_match", base, {
        confusions,
        proposed: expected,
        candidates: [expected, normalised],
        confidence: 0.6,
        message: "Both registrations are valid UK formats. Check the original before correcting.",
      });
    }
    return build("probable_ocr_error", base, {
      confusions,
      proposed: expected,
      candidates: [expected],
      confidence: Math.max(0.7, 0.95 - 0.05 * (confusions.length - 1)),
      message: `Likely OCR misread (${[...new Set(confusions.map((item) => item.pair))].join(", ")}). Check the original and confirm.`,
    });
  }

  if (!isValidVrm(normalised)) {
    return build("invalid_format", base, {
      candidates: vrmOcrVariants(normalised).slice(0, 3).map((item) => item.vrm),
      confidence: 0,
      message: "This is not a recognised UK registration format.",
    });
  }
  return build("genuine_mismatch", base, {
    confidence: 0.95,
    message: "The registration on this document belongs to a different vehicle.",
  });
}

const RANK: VrmMatchResult[] = [
  "exact_match",
  "normalised_match",
  "probable_ocr_error",
  "ambiguous_match",
  "genuine_mismatch",
  "invalid_format",
];

/** For lists such as covered vehicles on an insurance certificate: the best match wins. */
export function compareVrmList(
  read: string | null | undefined,
  expected: string | null | undefined,
  options: { source?: string; otherVehicles?: Array<string | null | undefined> } = {}
): VrmComparison {
  const parts = splitVrmList(read);
  if (parts.length <= 1) return compareVrm(read, expected, options);
  const results = parts.map((part) => compareVrm(part, expected, options));
  const best = [...results].sort((a, b) => RANK.indexOf(a.result) - RANK.indexOf(b.result))[0];
  if (!best.proposed) return best;
  return {
    ...best,
    proposed: parts.map((part, index) => (results[index] === best ? best.proposed : normaliseVrm(part))).join(", "),
  };
}

export function vrmMatches(result: VrmMatchResult) {
  return result === "exact_match" || result === "normalised_match";
}

/** Without a reference vehicle, propose only when exactly one valid mark is reachable. */
export function proposeVrmCorrection(read: string | null | undefined): string | null {
  if (isValidVrm(read)) return null;
  const variants = vrmOcrVariants(read);
  if (!variants.length) return null;
  const best = variants.filter((item) => item.flips === variants[0].flips);
  return best.length === 1 ? best[0].vrm : null;
}

export function vrmAuditEntry(comparison: VrmComparison, decision: { accepted: string | null; actorId: string | null; at: string }) {
  return {
    raw: comparison.raw,
    normalised: comparison.normalised,
    proposed: comparison.proposed,
    expected: comparison.expected,
    result: comparison.result,
    source: comparison.source,
    confidence: comparison.confidence,
    confusions: comparison.confusions.map((item) => item.pair),
    accepted: decision.accepted,
    actorId: decision.actorId,
    at: decision.at,
  };
}
