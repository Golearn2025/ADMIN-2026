import { collapseText, normaliseComparable } from "../normalize";
import type { StructuredFields } from "../types";
import { catalogKeys } from "./exceptions";
import type { FieldDiffKind, ShadowFieldDiff } from "./types";

function raw(value: string | null | undefined) {
  const text = String(value || "").trim();
  return text || null;
}

function compact(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;

function addressParts(value: string) {
  const upper = value.toUpperCase();
  const postcode = upper.match(POSTCODE)?.[1]?.replace(/\s+/g, "") || null;
  const flat = upper.match(/\b(?:FLAT|APARTMENT|APT|UNIT)\s*([A-Z0-9]+)/)?.[1] || null;
  const numbers = [...upper.matchAll(/\b(\d+[A-Z]?)\b/g)]
    .map((match) => match[1])
    .filter((token) => token !== postcode);
  return { postcode, flat, numbers, compact: compact(value) };
}

export function addressesCompatible(left: string, right: string) {
  const a = addressParts(left);
  const b = addressParts(right);
  if (a.compact && a.compact === b.compact) return true;
  if (a.postcode && b.postcode && a.postcode !== b.postcode) return false;
  if (a.flat && b.flat && a.flat !== b.flat) return false;
  if ((a.flat && !b.flat) || (!a.flat && b.flat)) return false;
  if (a.numbers.length && b.numbers.length) {
    const leftNumbers = [...a.numbers].sort().join(",");
    const rightNumbers = [...b.numbers].sort().join(",");
    if (leftNumbers !== rightNumbers) return false;
  }
  return Boolean(a.compact && b.compact && (a.compact.includes(b.compact) || b.compact.includes(a.compact)));
}

function valuesCompatible(left: string, right: string, key: string) {
  const a = normaliseComparable(left, key);
  const b = normaliseComparable(right, key);
  if (a && b && a === b) return true;
  if (key === "address" || key === "keeper_address") {
    return addressesCompatible(left, right);
  }
  return false;
}

function diffKind(previous: string | null, next: string | null, key: string): FieldDiffKind {
  if (!previous && !next) return "same";
  if (!previous && next) return "previous_missing";
  if (previous && !next) return "new_missing";
  const left = normaliseComparable(previous, key);
  const right = normaliseComparable(next, key);
  if (left && right && left === right) {
    return collapseText(previous || "") === collapseText(next || "") ? "same" : "formatting_only";
  }
  return "genuine";
}

export function compareShadowFields(input: {
  documentType: string;
  previous: StructuredFields;
  next: StructuredFields;
  confirmed: StructuredFields;
  declared: StructuredFields;
}): ShadowFieldDiff[] {
  const keys = new Set([
    ...catalogKeys(input.documentType),
    ...Object.keys(input.previous || {}),
    ...Object.keys(input.next || {}),
    ...Object.keys(input.confirmed || {}),
  ]);

  return [...keys]
    .filter((key) => key && !key.startsWith("_"))
    .map((key) => {
      const previous = raw(input.previous[key]);
      const next = raw(input.next[key]);
      const confirmed = raw(input.confirmed[key]);
      const declared = raw(input.declared[key]);
      const confirmedContradiction = Boolean(
        confirmed && next && !valuesCompatible(confirmed, next, key)
      );
      return {
        key,
        previous,
        next,
        confirmed,
        declared,
        kind: diffKind(previous, next, key),
        confirmedContradiction,
      };
    });
}
