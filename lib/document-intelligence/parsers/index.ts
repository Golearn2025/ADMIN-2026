import { authorityFromDocumentText } from "../authority";
import { emptyFieldsForType, isStructuredDocumentType } from "../field-catalog";
import type { StructuredFields } from "../types";
import { firstDateAfter, parseUkDate } from "./dates";
import { parseShadowExtraFields } from "../shadow/extras";
import { applyInsuranceFields } from "./insurance";
import { applyMotFields } from "./mot";
import { applyPersonalDocumentFields } from "./personal";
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
    applyPrivateHireDriverFields(source, fields);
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
    applyPrivateHireVehicleFields(source, fields);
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
    setIfPresent(
      fields,
      "vehicle_make",
      fields.vehicle_make ||
        capture(source, /(?:^|\n)\s*(?:D\.?1:?\s*)?make[:\s]+(?!sure\b)([A-Za-z0-9 -]+)/i)
    );
    setIfPresent(fields, "vehicle_model", fields.vehicle_model || capture(source, /model[:\s]+([A-Za-z0-9 -]+)/i));
    setIfPresent(fields, "vehicle_colour", fields.vehicle_colour || capture(source, /colou?r[:\s]+([A-Za-z]+)/i));
    setIfPresent(fields, "year_of_manufacture", capture(source, /(?:year of manufacture)[:\s]+(\d{4})/i));
    setIfPresent(
      fields,
      "fuel_type",
      sanitizeFuelType(
        capture(source, /(?:type of fuel|fuel(?: type)?|P\.3[:\s]+(?:type of fuel)?)\s*[:.]?\s*([A-Za-z\/ ]{3,24})/i)
      )
    );
    setIfPresent(
      fields,
      "vin",
      fields.vin ||
        capture(source, /(?:VIN|chassis(?: number)?|vehicle identification number)[:\s]+([A-HJ-NPR-Z0-9]{11,17})/i)
    );
    setIfPresent(fields, "keeper_name", fields.keeper_name || capture(source, /^keeper[:\s]+([A-Za-z][A-Za-z '-]+)$/im));
    setIfPresent(fields, "keeper_address", fields.keeper_address || capture(source, /^address[:\s]+(.+)$/im));
  }

  if (documentType === "proof_of_identity" || documentType === "proof_of_address" || documentType === "bank_statement") {
    applyPersonalDocumentFields(documentType, source, fields);
  }

  if (documentType === "electronic_counterpart" || documentType === "hire_agreement") {
    const extra = parseShadowExtraFields(documentType, source);
    for (const [key, value] of Object.entries(extra)) {
      setIfPresent(fields, key, value);
    }
  }

  if (documentType === "operator_licence") {
    setIfPresent(fields, "licence_number", capture(source, /licence\s*(?:no\.?|number)[:\s]+([A-Z0-9\/-]+)/i));
    setIfPresent(fields, "issuing_authority", parseLicenceAuthority(source));
    setIfPresent(fields, "holder_name", capture(source, /(?:holder|company)[:\s]+([A-Za-z0-9 &.'-]+)/i));
    setIfPresent(fields, "operating_address", capture(source, /address[:\s]+(.+)/i));
    setIfPresent(fields, "issue_date", dateAfter(source, /issue(?:d)?\s*date/i));
    setIfPresent(fields, "expiry_date", dateAfter(source, /expir(?:y|es|ation)\s*date/i));
  }

  applyFallbacks(documentType, source, fields);
  sanitizeExtractedFields(documentType, source, fields);
  return fields;
}

const KNOWN_FUELS = new Set([
  "PETROL",
  "DIESEL",
  "ELECTRICITY",
  "ELECTRIC",
  "HYBRID",
  "HYBRID ELECTRIC",
  "GAS",
  "LPG",
  "CNG",
  "HYDROGEN",
]);

function sanitizeFuelType(value: string | null) {
  if (!value) return null;
  const normalized = value.trim().toUpperCase();
  if (KNOWN_FUELS.has(normalized)) return normalized === "ELECTRIC" ? "ELECTRICITY" : normalized;
  if (/^(?:ELEC(?:TRICITY)?|PETROL|DIESEL)(?:\s*\/\s*(?:ELEC(?:TRICITY)?|PETROL|DIESEL))+$/.test(normalized)) {
    return normalized.replace(/\s+/g, "");
  }
  return null;
}

function sanitizeLicenceAddress(value: string | null) {
  if (!value) return null;
  if (/please note|licence holder|in the vehic|important information|of licence holder/i.test(value)) {
    return null;
  }
  return value;
}

function sanitizeVehicleRegistration(value: string | null) {
  if (!value) return null;
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.length < 5) return null;
  return value;
}

function sanitizeExtractedFields(documentType: string, source: string, fields: StructuredFields) {
  if (fields.address) fields.address = sanitizeLicenceAddress(fields.address);
  if (fields.vehicle_registration) fields.vehicle_registration = sanitizeVehicleRegistration(fields.vehicle_registration);
  if (fields.fuel_type) fields.fuel_type = sanitizeFuelType(fields.fuel_type);
  if (fields.keeper_name && /^(black|white|silver|grey|gray|blue|red|green|brown)$/i.test(fields.keeper_name)) {
    fields.keeper_name = null;
  }
  if (
    (documentType === "pco_licence" || documentType === "phv_licence") &&
    fields.expiry_date &&
    (fields.expiry_date === fields.issue_date || fields.expiry_date === fields.licence_start_date)
  ) {
    const labelled = dateAfter(source, /expir(?:y|es|ation)\s*date/i);
    fields.expiry_date = labelled && labelled !== fields.issue_date && labelled !== fields.licence_start_date ? labelled : null;
  }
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
    const surname =
      capture(line, /^1\.\s*([A-Za-z][A-Za-z '-]+)$/) ||
      (/^1\.$/.test(line) ? lines[index + 1] : null) ||
      capture(line, /^1\.\s*([A-Za-z][A-Za-z '-]+)\s+2\./);
    if (surname && /^[A-Za-z][A-Za-z '-]+$/.test(surname)) setIfPresent(fields, "surname", surname);

    const forenames = capture(line, /^2\.\s*(.+)$/) || (/^2\.$/.test(line) ? lines[index + 1] : null);
    if (forenames) setIfPresent(fields, "forenames", stripTitle(forenames));

    const dob = capture(line, /^3\.\s*(\d{2}[./-]\d{2}[./-]\d{4})/);
    if (dob) setIfPresent(fields, "date_of_birth", parseUkDate(dob));

    const issue = capture(line, /4a\.?\s*(\d{2}[./-]\d{2}[./-]\d{4})/i);
    if (issue) setIfPresent(fields, "issue_date", parseUkDate(issue));

    const expiry = capture(line, /4b\.?\s*(\d{2}[./-]\d{2}[./-]\d{4})/i);
    if (expiry) setIfPresent(fields, "expiry_date", parseUkDate(expiry));

    const licence =
      capture(line, /^5\.\s*([A-Z0-9]{16})/i) ||
      (/^5\.$/.test(line)
        ? capture(lines[index + 1] || "", /^([A-Z0-9]{16})\b/i) ||
          capture(lines[index - 1] || "", /^([A-Z0-9]{16})(?:\s+\d{1,2})?$/i)
        : null);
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

    const categories = capture(line, /^9\.\s*([A-Z0-9\/+, ]+)$/i);
    if (categories) setIfPresent(fields, "categories", categories.replace(/\s+/g, ""));
  }

  if (!fields.surname) {
    const twoIndex = lines.findIndex((line) => /^2\./.test(line) || line === "2.");
    const previous = twoIndex > 0 ? lines[twoIndex - 1].replace(/^(?:1|l|I|9)\.\s*/i, "").trim() : "";
    if (previous && /^[A-Za-z][A-Za-z '-]+$/.test(previous) && !/driving|licence|dvla/i.test(previous)) {
      setIfPresent(fields, "surname", previous);
    }
  }
}

function splitCombinedName(fullName: string | null): { fullName: string | null; forenames: string | null; surname: string | null } {
  const cleaned = stripTitle(String(fullName || "").replace(/\s+/g, " ").trim());
  if (!cleaned) return { fullName: null, forenames: null, surname: null };
  const parts = cleaned.split(" ").filter(Boolean);
  if (parts.length < 2) return { fullName: cleaned, forenames: null, surname: null };
  if (parts.length === 2) {
    return { fullName: cleaned, forenames: parts[0], surname: parts[1] };
  }
  return { fullName: cleaned, forenames: null, surname: null };
}

function applyPrivateHireDriverFields(source: string, fields: StructuredFields) {
  setIfPresent(
    fields,
    "licence_number",
    capture(source, /licence\s*(?:no\.?|number)[:\s-]+([A-Z0-9]+(?:[\/ -][A-Z0-9]+)*)/i) ||
      capture(source, /private hire driver licence\s*[-–:]\s*([A-Z0-9\/-]+)/i) ||
      capture(source, /\b(PHRD\d+)\b/i) ||
      capture(source, /\b(\d{2}\/\d+\/PHD)\b/i)
  );
  setIfPresent(fields, "issuing_authority", parseLicenceAuthority(source));
  setIfPresent(fields, "forenames", capture(source, /forenames?[:\s]+([A-Za-z '-]+)/i));
  setIfPresent(fields, "surname", capture(source, /surname[:\s]+([A-Za-z '-]+)/i));

  const combined =
    capture(source, /(?:^|\n)\s*name[:\s]+([A-Za-z][A-Za-z .'\-]+)/i) ||
    capture(source, /licence holder[:\s]+([A-Za-z][A-Za-z .'\-]+)/i) ||
    capture(source, /name\s*&\s*address of licence holder[:\s]+([A-Za-z][A-Za-z .'\-]+)/i);
  const titled = combined || capture(source, /(?:^|\n)\s*((?:MR|MRS|MS|MISS)\.?\s+[A-Za-z][A-Za-z .'\-]+?)(?:\s+of\s+|\n|$)/i);
  const split = splitCombinedName(titled);
  setIfPresent(fields, "full_name", split.fullName);
  if (!fields.forenames) setIfPresent(fields, "forenames", split.forenames);
  if (!fields.surname) setIfPresent(fields, "surname", split.surname);

  if (!fields.full_name && /hertsmere/i.test(source)) {
    const lines = source.split("\n").map((line) => line.trim()).filter(Boolean);
    const licenceLine = lines.findIndex((line) => /private hire driver licence/i.test(line));
    const candidate = lines.slice(Math.max(0, licenceLine), licenceLine + 10).find((line) =>
      /^[A-Za-z][A-Za-z' \-]{4,}$/.test(line) &&
      !/LICENCE|COUNCIL|HERTSMERE|ADDRESS|MARCH|FORCE|HOLDER|BADGE|PERIOD|UNTIL|HEREBY/i.test(line) &&
      !/^(to |this |pursuant|signed|local )/i.test(line)
    );
    const hertsmereSplit = splitCombinedName(candidate || null);
    setIfPresent(fields, "full_name", hertsmereSplit.fullName);
    if (!fields.forenames) setIfPresent(fields, "forenames", hertsmereSplit.forenames);
    if (!fields.surname) setIfPresent(fields, "surname", hertsmereSplit.surname);
  }

  setIfPresent(fields, "address", sanitizeLicenceAddress(capture(source, /(?:current address of licensee|address)[:\s]+(.+)/i)));
  setIfPresent(fields, "issue_date", dateAfter(source, /(?:issue(?:d)?\s*date|date of issue)/i));
  setIfPresent(
    fields,
    "expiry_date",
    dateAfter(source, /(?:expir(?:y|es|ation)\s*date|expires|shall expire on|remain in force until(?: the expiry date of)?|\buntil\b)/i)
  );

  if (!fields.licence_number && /licensed london[\s\S]{0,80}private hire driver/i.test(source)) {
    setIfPresent(
      fields,
      "licence_number",
      capture(source, /(?:driver\s+)?licence\s*(?:no\.?|number)[:\s]+(\d{5,6})/i) ||
        capture(source, /private hire driver[\s\S]{0,40}?\b(\d{5,6})\b/i)
    );
  }
  if (!fields.full_name && /licensed london[\s\S]{0,80}private hire driver/i.test(source)) {
    const lines = source.split("\n").map((line) => line.trim()).filter(Boolean);
    const numberIndex = lines.findIndex((line) => /^\d{5,6}$/.test(line));
    if (numberIndex >= 0) {
      const nameLines = lines.slice(numberIndex + 1, numberIndex + 3).filter((line) => /^[A-Za-z][A-Za-z' \-]+$/.test(line));
      setIfPresent(fields, "full_name", nameLines.join(" ") || null);
    }
  }
  if (!fields.expiry_date && /remain in force/i.test(source)) {
    const dates = source
      .split(/remain in force/i)[1]
      ?.match(/\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}\s+\d{4}|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}/gi);
    const parsed = (dates || []).map((value) => parseUkDate(value)).filter(Boolean) as string[];
    if (parsed.length) setIfPresent(fields, "expiry_date", parsed[parsed.length - 1]);
  }
}

function applyPrivateHireVehicleFields(source: string, fields: StructuredFields) {
  setIfPresent(
    fields,
    "licence_number",
    capture(source, /licence\s*(?:no\.?|number)[:\s-]+([A-Z0-9]+(?:[\/ -][A-Z0-9]+)*)/i) ||
      capture(source, /private hire vehicle licence\s*[-–]\s*([A-Z0-9-]+)/i) ||
      capture(source, /\b(RPH\d+)\b/i) ||
      capture(source, /plate no[:\s]+([A-Z0-9-]+)/i)
  );
  setIfPresent(fields, "issuing_authority", parseLicenceAuthority(source));
  setIfPresent(
    fields,
    "vehicle_registration",
    sanitizeVehicleRegistration(
      capture(source, /(?:vrm|vehicle registration(?: no)?|registration(?: number)?|\breg)[:\s]+([A-Z]{2}\d{2}\s*[A-Z]{3}|[A-Z0-9]{2,8})/i)
    )
  );
  setIfPresent(
    fields,
    "vehicle_make",
    capture(source, /(?:manufacturer'?s\s+make|make(?: and body type)?|manufacturer)[:\s]+([A-Za-z0-9 -]+)/i)
  );
  setIfPresent(fields, "vehicle_model", capture(source, /(?:manufacturer'?s\s+)?model[:\s]+([A-Za-z0-9 -]+)/i));
  setIfPresent(fields, "vehicle_colour", capture(source, /colou?r[:\s]+([A-Za-z]+)/i));
  setIfPresent(
    fields,
    "passenger_capacity",
    capture(source, /(?:licensed to carry|maximum permitted number of passengers(?: is)?|passenger(?:s)?|seating)\s*(?:capacity|seats?)?[:\s]+(\d+)/i)
  );
  setIfPresent(fields, "issue_date", dateAfter(source, /(?:issue(?:d)?\s*date|date of issue|licence issued)/i));
  setIfPresent(fields, "licence_start_date", dateAfter(source, /(?:licence\s*)?start date|commences|effect from|valid from/i));
  setIfPresent(
    fields,
    "grant_date",
    dateAfter(source, /(?:date of grant|granted on|grant date|this licence is granted(?: on)?|licence granted(?: on)?)/i)
  );
  setIfPresent(fields, "restrictions", capture(source, /(?:restrictions?|conditions?)[:\s]+(.+)/i));
  setIfPresent(
    fields,
    "expiry_date",
    dateAfter(source, /(?:expir(?:y|es|ation)\s*date|expires|shall expire on|remain in force until(?: the expiry date of)?|\buntil\b)/i)
  );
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
      firstMatch(
        upper.replace(/\s+/g, ""),
        /(?:^|[^A-Z0-9])([A-Z9]{5}\d{6}[A-Z0-9]{2}\d[A-Z]{2})(?:\d{1,2})?(?:[^A-Z0-9]|$)/
      )
    );
  }

  if (documentType === "mot_certificate") {
    applyMotFields(text, fields);
  }

  if (!fields.expiry_date && "expiry_date" in fields && documentType !== "mot_certificate") {
    setIfPresent(fields, "expiry_date", dateAfter(text, /(?:expir(?:y|es|ation)\s*date|valid until)/i));
  }
}
