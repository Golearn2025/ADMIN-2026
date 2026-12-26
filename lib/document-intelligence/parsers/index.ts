import { authorityFromDocumentText } from "../authority";
import { emptyFieldsForType, isStructuredDocumentType } from "../field-catalog";
import type { StructuredFields } from "../types";
import { firstDateAfter, parseUkDate } from "./dates";
import { applyInsuranceFields } from "./insurance";
import { applyMotFields } from "./mot";
import { applyV5cFields } from "./v5c";

function capture(text: string, pattern: RegExp): string | null {
  const match = pattern.exec(text);
  const value = match?.[1]?.trim();
  return value ? value : null;
}

function setIfPresent(fields: StructuredFields, key: string, value: string | null) {
  if (value) fields[key] = value;
}

function dateAfter(text: string, label: RegExp) {
  return firstDateAfter(text, label) || parseUkDate(capture(text, new RegExp(`${label.source}[:\\s]+([^\\n]+)`, "i")));
}

export function parseDocumentText(
  documentType: string,
  text: string
): StructuredFields {
  const fields = emptyFieldsForType(documentType);
  if (!isStructuredDocumentType(documentType) || !text.trim()) {
    return fields;
  }

  const source = text.replace(/\r/g, "");

  if (documentType === "pco_licence") {
    setIfPresent(fields, "licence_number", capture(source, /licence\s*(?:no|number)[:\s]+([A-Z0-9-]+)/i));
    setIfPresent(fields, "issuing_authority", parseLicenceAuthority(source));
    setIfPresent(fields, "forenames", capture(source, /forenames?[:\s]+([A-Za-z '-]+)/i));
    setIfPresent(fields, "surname", capture(source, /surname[:\s]+([A-Za-z '-]+)/i));
    setIfPresent(fields, "address", capture(source, /address[:\s]+(.+)/i));
    setIfPresent(fields, "issue_date", dateAfter(source, /(?:issue(?:d)?\s*date|date of issue|start date)/i));
    setIfPresent(fields, "expiry_date", dateAfter(source, /expir(?:y|es|ation)\s*date/i));
  }

  if (documentType === "driving_licence") {
    setIfPresent(fields, "licence_number", capture(source, /(?:driving\s+)?licence\s*(?:no|number)[:\s]+([A-Z0-9]+)/i));
    setIfPresent(fields, "forenames", capture(source, /forenames?[:\s]+([A-Za-z '-]+)/i));
    setIfPresent(fields, "surname", capture(source, /surname[:\s]+([A-Za-z '-]+)/i));
    setIfPresent(fields, "date_of_birth", parseUkDate(capture(source, /date of birth[:\s]+([0-9\/.\-]+)/i)));
    setIfPresent(fields, "address", capture(source, /address[:\s]+(.+)/i));
    setIfPresent(fields, "postcode", capture(source, /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i));
    setIfPresent(fields, "issuing_authority", /dvla/i.test(source) ? "DVLA" : null);
    setIfPresent(fields, "categories", capture(source, /(?:categor(?:y|ies)|entitlement)[:\s]+([A-Z0-9, /]+)/i));
    setIfPresent(fields, "issue_date", dateAfter(source, /issue(?:d)?\s*date/i));
    setIfPresent(fields, "expiry_date", dateAfter(source, /expir(?:y|es|ation)\s*date/i));
    applyUkPhotocardFields(source, fields);
  }

  if (documentType === "phv_licence") {
    setIfPresent(fields, "licence_number", capture(source, /licence\s*(?:no|number)?[:\s-]+([A-Z0-9-]+)/i));
    setIfPresent(fields, "issuing_authority", parseLicenceAuthority(source));
    setIfPresent(
      fields,
      "vehicle_registration",
      capture(source, /(?:vrm|reg(?:istration)?)[:\s]+([A-Z0-9 ]+)/i)
    );
    setIfPresent(fields, "vehicle_make", capture(source, /(?:manufacturer'?s\s+)?make[:\s]+([A-Za-z0-9 -]+)/i));
    setIfPresent(fields, "vehicle_model", capture(source, /(?:manufacturer'?s\s+)?model[:\s]+([A-Za-z0-9 -]+)/i));
    setIfPresent(fields, "vehicle_colour", capture(source, /colou?r[:\s]+([A-Za-z]+)/i));
    setIfPresent(fields, "passenger_capacity", capture(source, /(?:passenger|seating)\s*(?:capacity|seats?)[:\s]+(\d+)/i));
    setIfPresent(fields, "issue_date", dateAfter(source, /(?:issue(?:d)?\s*date|date of issue|date of grant|start date)/i));
    setIfPresent(fields, "licence_start_date", dateAfter(source, /(?:licence\s*)?start date/i));
    setIfPresent(fields, "expiry_date", dateAfter(source, /expir(?:y|es|ation)\s*date/i));
  }

  if (documentType === "insurance_certificate") {
    applyInsuranceFields(source, fields);
  }

  if (documentType === "mot_certificate") {
    applyMotFields(source, fields);
  }

  if (documentType === "v5c_logbook") {
    applyV5cFields(source, fields);
    setIfPresent(fields, "vehicle_registration", fields.vehicle_registration || capture(source, /registration[:\s]+([A-Z0-9 ]+)/i));
    setIfPresent(fields, "vehicle_make", fields.vehicle_make || capture(source, /make[:\s]+([A-Za-z0-9 -]+)/i));
    setIfPresent(fields, "vehicle_model", fields.vehicle_model || capture(source, /model[:\s]+([A-Za-z0-9 -]+)/i));
    setIfPresent(fields, "vehicle_colour", fields.vehicle_colour || capture(source, /colou?r[:\s]+([A-Za-z]+)/i));
    setIfPresent(fields, "year_of_manufacture", capture(source, /(?:year of manufacture|year)[:\s]+(\d{4})/i));
    setIfPresent(fields, "fuel_type", capture(source, /fuel(?: type)?[:\s]+([A-Za-z]+)/i));
    setIfPresent(fields, "keeper_name", fields.keeper_name || capture(source, /^keeper[:\s]+([A-Za-z][A-Za-z '-]+)$/im));
    setIfPresent(fields, "keeper_address", fields.keeper_address || capture(source, /^address[:\s]+(.+)$/im));
  }

  if (documentType === "operator_licence") {
    setIfPresent(fields, "licence_number", capture(source, /licence\s*(?:no|number)[:\s]+([A-Z0-9-]+)/i));
    setIfPresent(fields, "issuing_authority", parseLicenceAuthority(source));
    setIfPresent(fields, "holder_name", capture(source, /(?:holder|company)[:\s]+([A-Za-z0-9 &.'-]+)/i));
    setIfPresent(fields, "operating_address", capture(source, /address[:\s]+(.+)/i));
    setIfPresent(fields, "issue_date", dateAfter(source, /issue(?:d)?\s*date/i));
    setIfPresent(fields, "expiry_date", dateAfter(source, /expir(?:y|es|ation)\s*date/i));
  }

  applyFallbacks(documentType, source, fields);
  return fields;
}

function parseLicenceAuthority(text: string): string | null {
  const labelled = capture(text, /(?:issuing\s+)?authority[:\s]+([A-Za-z][A-Za-z .'-]{1,40})/i);
  return authorityFromDocumentText(labelled || "") || authorityFromDocumentText(text);
}

function firstMatch(text: string, pattern: RegExp): string | null {
  const match = pattern.exec(text);
  return match?.[1]?.replace(/\s+/g, " ").trim() || match?.[0]?.replace(/\s+/g, " ").trim() || null;
}

function stripTitle(value: string): string {
  return value.replace(/^(MR|MRS|MS|MISS|DR)\.?\s+/i, "").trim();
}

function applyUkPhotocardFields(source: string, fields: StructuredFields) {
  const lines = source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const surname = capture(line, /^1\.\s*([A-Za-z][A-Za-z '-]+)$/);
    if (surname) setIfPresent(fields, "surname", surname);

    const forenames = capture(line, /^2\.\s*(.+)$/);
    if (forenames) setIfPresent(fields, "forenames", stripTitle(forenames));

    const dob = capture(line, /^3\.\s*(\d{2}[./-]\d{2}[./-]\d{4})/);
    if (dob) setIfPresent(fields, "date_of_birth", parseUkDate(dob));

    const issue = capture(line, /4a\.?\s*(\d{2}[./-]\d{2}[./-]\d{4})/i);
    if (issue) setIfPresent(fields, "issue_date", parseUkDate(issue));

    const expiry = capture(line, /4b\.?\s*(\d{2}[./-]\d{2}[./-]\d{4})/i);
    if (expiry) setIfPresent(fields, "expiry_date", parseUkDate(expiry));

    const licence = capture(line, /^5\.\s*([A-Z0-9]{16})/i);
    if (licence) setIfPresent(fields, "licence_number", licence.toUpperCase());

    if (/^8\./.test(line) && !fields.address) {
      const first = line.replace(/^8\.\s*/, "").trim();
      const extra: string[] = [];
      for (let next = index + 1; next < lines.length; next += 1) {
        if (/^9\./.test(lines[next])) break;
        extra.push(lines[next]);
      }
      const address = [first, ...extra].filter(Boolean).join(", ");
      setIfPresent(fields, "address", address || null);
    }
  }
}

function applyFallbacks(documentType: string, text: string, fields: StructuredFields) {
  const upper = text.toUpperCase();

  if (!fields.vehicle_registration && "vehicle_registration" in fields) {
    setIfPresent(
      fields,
      "vehicle_registration",
      firstMatch(upper, /\b([A-Z]{2}\d{2}\s?[A-Z]{3})\b/)
    );
  }

  if (documentType === "driving_licence" && !fields.licence_number) {
    setIfPresent(
      fields,
      "licence_number",
      firstMatch(upper.replace(/\s+/g, ""), /\b([A-Z9]{5}\d{6}[A-Z0-9]{2}\d[A-Z]{2})\b/)
    );
  }

  if (documentType === "mot_certificate") {
    applyMotFields(text, fields);
  }

  if (!fields.expiry_date && "expiry_date" in fields && documentType !== "mot_certificate") {
    setIfPresent(fields, "expiry_date", dateAfter(text, /(?:expir(?:y|es|ation)\s*date|valid until)/i));
  }
}
