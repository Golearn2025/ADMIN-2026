import type { StructuredFields } from "../types";
import { parseUkDate } from "./dates";

function capture(text: string, pattern: RegExp): string | null {
  const match = pattern.exec(text);
  const value = match?.[1]?.replace(/\s+/g, " ").trim();
  return value || null;
}

function setIfPresent(fields: StructuredFields, key: string, value: string | null) {
  if (value) fields[key] = value;
}

function postcodeFrom(text: string) {
  return capture(text, /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i);
}

function maskAccountIdentifier(text: string) {
  const labelled =
    capture(text, /(?:account(?: number)?|sort code and account)[:\s]+([0-9\- ]{4,20})/i) ||
    capture(text, /\b(\d{2}-\d{2}-\d{2}\s+\d{6,8})\b/);
  if (!labelled) return null;
  const digits = labelled.replace(/\D/g, "");
  if (digits.length < 4) return null;
  return `****${digits.slice(-4)}`;
}

export function applyPersonalDocumentFields(documentType: string, source: string, fields: StructuredFields) {
  if (documentType === "proof_of_identity") {
    if (/passport/i.test(source)) setIfPresent(fields, "identity_document_type", "Passport");
    else if (/driving licence|photocard/i.test(source)) setIfPresent(fields, "identity_document_type", "UK photocard driving licence");
    else setIfPresent(fields, "identity_document_type", capture(source, /(?:document type|identity document)[:\s]+([A-Za-z ]{3,40})/i));
    setIfPresent(
      fields,
      "full_name",
      capture(source, /(?:full name|holder|surname and given names|name)[:\s]+([A-Za-z][A-Za-z .'\-]{3,60})/i)
    );
    setIfPresent(fields, "date_of_birth", parseUkDate(capture(source, /(?:date of birth|dob)[:\s]+([0-9A-Za-z\/.\- ]{8,20})/i)));
    setIfPresent(fields, "expiry_date", parseUkDate(capture(source, /(?:date of expiry|expiry|valid until)[:\s]+([0-9A-Za-z\/.\- ]{8,20})/i)));
    setIfPresent(fields, "nationality", capture(source, /nationality[:\s]+([A-Za-z ]{3,40})/i));
    return;
  }

  if (documentType === "proof_of_address") {
    if (/council tax/i.test(source)) setIfPresent(fields, "address_document_type", "Council tax");
    else if (/utility|electricity|gas bill|water/i.test(source)) setIfPresent(fields, "address_document_type", "Utility bill");
    else if (/bank/i.test(source)) setIfPresent(fields, "address_document_type", "Bank letter");
    else setIfPresent(fields, "address_document_type", capture(source, /(?:document type)[:\s]+([A-Za-z ]{3,40})/i));
    setIfPresent(fields, "full_name", capture(source, /(?:name|account holder|customer)[:\s]+([A-Za-z][A-Za-z .'\-]{3,60})/i));
    setIfPresent(fields, "address", capture(source, /(?:address)[:\s]+(.+)/i));
    setIfPresent(fields, "postcode", postcodeFrom(source));
    setIfPresent(fields, "document_date", parseUkDate(capture(source, /(?:date|issued|statement date)[:\s]+([0-9A-Za-z\/.\- ]{8,20})/i)));
    return;
  }

  if (documentType === "bank_statement") {
    setIfPresent(
      fields,
      "account_holder",
      capture(source, /(?:account holder|account name|customer name)[:\s]+([A-Za-z][A-Za-z .'\-]{3,60})/i)
    );
    setIfPresent(fields, "account_identifier", maskAccountIdentifier(source));
    setIfPresent(
      fields,
      "evidence_date",
      parseUkDate(capture(source, /(?:statement date|date of statement|issued)[:\s]+([0-9A-Za-z\/.\- ]{8,20})/i))
    );
  }
}
