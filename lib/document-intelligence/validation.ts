import { fieldsForDocumentType } from "./field-catalog";
import type { FieldValue, StructuredFields } from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseOptionalText(value: unknown): string | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseOptionalDate(value: unknown): string | null | "invalid" {
  const text = parseOptionalText(value);
  if (text === "invalid" || text === null) return text;
  if (!DATE_RE.test(text)) return "invalid";
  return text;
}

export function parseOptionalBoolean(value: unknown): string | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value !== "string") return "invalid";
  const normalised = value.trim().toLowerCase();
  if (!normalised) return null;
  if (["yes", "true", "1"].includes(normalised)) return "yes";
  if (["no", "false", "0"].includes(normalised)) return "no";
  return "invalid";
}

export function parseStructuredFields(
  documentType: string,
  input: unknown
): { ok: true; fields: StructuredFields } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "fields must be an object" };
  }

  const source = input as Record<string, unknown>;
  const fields: StructuredFields = {};

  for (const definition of fieldsForDocumentType(documentType)) {
    const raw = source[definition.key];
    let parsed: FieldValue | "invalid";
    if (definition.kind === "date") parsed = parseOptionalDate(raw);
    else if (definition.kind === "boolean") parsed = parseOptionalBoolean(raw);
    else parsed = parseOptionalText(raw);

    if (parsed === "invalid") {
      return { ok: false, error: `${definition.label} is invalid` };
    }
    fields[definition.key] = parsed;
  }

  return { ok: true, fields };
}

export function parseDvlaCheckCode(value: unknown): string | "invalid" {
  if (typeof value !== "string") return "invalid";
  const trimmed = value.trim();
  if (trimmed.length < 6 || trimmed.length > 32) return "invalid";
  return trimmed;
}
