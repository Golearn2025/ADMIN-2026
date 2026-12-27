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

function valuesCompatible(left: string, right: string, key: string) {
  const a = normaliseComparable(left, key);
  const b = normaliseComparable(right, key);
  if (a && b && a === b) return true;
  if (key === "address" || key === "keeper_address") {
    const ca = compact(left);
    const cb = compact(right);
    return Boolean(ca && cb && (ca.includes(cb) || cb.includes(ca)));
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
