export const AUTHORITY_BUCKETS = [
  "TfL",
  "Hertsmere",
  "Castle Point",
  "Surrey Heath",
  "Reigate and Banstead",
  "Other",
  "missing",
  "unclear",
] as const;

export type AuthorityBucket = (typeof AUTHORITY_BUCKETS)[number];

const TFL_PATTERNS = [
  /\btfl\b/i,
  /transport for london/i,
  /mayor of london/i,
  /\bfor london\b/i,
  /licensed driver on the tfl/i,
  /private hire vehicles are not permitted/i,
  /holder is entitled to car+y out private hire/i,
  /licensee with the provisions of the private hire/i,
  /this licence authorises the vehic/i,
  /licensed london/i,
];

export function normalizeLicenceAuthority(
  value: string | null | undefined
): AuthorityBucket {
  const raw = String(value || "").trim();
  if (!raw) return "missing";

  if (TFL_PATTERNS.some((pattern) => pattern.test(raw))) return "TfL";
  if (/hertsmere/i.test(raw)) return "Hertsmere";
  if (/castle point/i.test(raw)) return "Castle Point";
  if (/surrey heath/i.test(raw)) return "Surrey Heath";
  if (/reigate(?:\s+and\s+banstead)?/i.test(raw)) return "Reigate and Banstead";
  if (/^other$/i.test(raw)) return "Other";

  const looksLikeCouncil =
    raw.length <= 40 &&
    /\b(council|borough|district|licensing|authority)\b/i.test(raw) &&
    /^[A-Za-z][A-Za-z .'-]+$/.test(raw) &&
    !/\b(the|this|please|licence|vehicle|holder|note|following|further|important)\b/i.test(raw);
  if (looksLikeCouncil) return "Other";

  return "unclear";
}

export function authorityFromDocumentText(text: string): AuthorityBucket | null {
  const bucket = normalizeLicenceAuthority(text);
  if (
    bucket === "TfL" ||
    bucket === "Hertsmere" ||
    bucket === "Castle Point" ||
    bucket === "Surrey Heath" ||
    bucket === "Reigate and Banstead"
  ) {
    return bucket;
  }
  return null;
}

export function driverAuthorityBucket(
  driverAuthority: string | null | undefined,
  vehicleAuthority: string | null | undefined
): AuthorityBucket {
  const driver = normalizeLicenceAuthority(driverAuthority);
  const vehicle = normalizeLicenceAuthority(vehicleAuthority);
  if (driver === "TfL" || vehicle === "TfL") return "TfL";
  if (driver === "Hertsmere" || vehicle === "Hertsmere") return "Hertsmere";
  if (driver === "Castle Point" || vehicle === "Castle Point") return "Castle Point";
  if (driver === "Surrey Heath" || vehicle === "Surrey Heath") return "Surrey Heath";
  if (driver === "Reigate and Banstead" || vehicle === "Reigate and Banstead") {
    return "Reigate and Banstead";
  }
  if (driver === "Other" || vehicle === "Other") return "Other";
  if (driver === "missing" && vehicle === "missing") return "missing";
  return "unclear";
}

export function formatAuthorityLabel(bucket: AuthorityBucket): string {
  if (bucket === "missing") return "Not set";
  if (bucket === "unclear") return "Needs checking";
  return bucket;
}

export function readableLicenceAuthority(
  value: string | null | undefined
): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const bucket = normalizeLicenceAuthority(raw);
  if (
    bucket === "TfL" ||
    bucket === "Hertsmere" ||
    bucket === "Castle Point" ||
    bucket === "Surrey Heath" ||
    bucket === "Reigate and Banstead"
  ) {
    return bucket;
  }
  if (bucket === "Other") return raw;
  if (/council|borough|district/i.test(raw) && raw.length <= 40) return raw;
  return null;
}

export function authorityMatchStatus(
  declared: string | null | undefined,
  extracted: string | null | undefined
): "match" | "mismatch" | "not_checked" {
  const readableExtracted = readableLicenceAuthority(extracted);
  if (!readableExtracted) return "not_checked";
  const readableDeclared = readableLicenceAuthority(declared) || String(declared || "").trim() || null;
  if (!readableDeclared) return "not_checked";
  const left = normalizeLicenceAuthority(readableDeclared);
  const right = normalizeLicenceAuthority(readableExtracted);
  if (left === right && left !== "Other" && left !== "unclear" && left !== "missing") {
    return "match";
  }
  return readableDeclared.trim().replace(/\s+/g, " ").toUpperCase() ===
    readableExtracted.trim().replace(/\s+/g, " ").toUpperCase()
    ? "match"
    : "mismatch";
}
