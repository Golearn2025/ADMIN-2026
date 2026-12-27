import { classifyDocumentText } from "../classify";
import { parseUkDate } from "../parsers/dates";
import type { StructuredFields } from "../types";

function capture(text: string, pattern: RegExp): string | null {
  const match = pattern.exec(text);
  const value = match?.[1]?.replace(/\s+/g, " ").trim();
  return value || null;
}

export function parseShadowExtraFields(documentType: string, text: string): StructuredFields {
  const source = String(text || "");
  if (documentType === "electronic_counterpart") {
    return {
      driver_name: capture(source, /driver'?s full name[:\s]+([A-Za-z][A-Za-z .'\-]+)/i),
      licence_number: capture(source, /driving licence number[:\s]+([A-Z0-9]{8,18})/i),
      check_code:
        capture(source, /(?:your )?check code(?: is)?[:\s]+([A-Z0-9]{2}\s*[A-Z0-9]{2}\s*[A-Z0-9]{2}\s*[A-Z0-9]{2})/i) ||
        capture(source, /your check code is[:\s]*\n+\s*([A-Z0-9]{2}\s+[A-Z0-9]{2}\s+[A-Z0-9]{2}\s+[A-Z0-9]{2})/i),
      issue_number: capture(source, /licence issue number[:\s]+(\d{1,3})/i),
      valid_from: parseUkDate(capture(source, /licence valid from[:\s]+([0-9A-Za-z ]{8,20})/i)),
      valid_to: parseUkDate(capture(source, /licence valid to[:\s]+([0-9A-Za-z ]{8,20})/i)),
      endorsements: capture(source, /endorsements[:\s]+([0-9]+ offences?)/i),
      penalty_points: capture(source, /(\d+)\s+points/i),
    };
  }

  if (documentType === "hire_agreement") {
    const ongoing = /until further notice|ongoing|rolling|periodic/i.test(source) && !/end date|expiry|until\s+\d/i.test(source);
    return {
      rental_company:
        capture(source, /(?:company|rental company|hire company)[:\s]+([A-Za-z0-9 &.'-]{3,60})/i) ||
        capture(source, /(?:we|company)\s+([A-Z][A-Za-z0-9 &.'-]{2,40}(?:Ltd|LTD|Limited|LIMITED))/i) ||
        capture(source, /^([A-Z][A-Z0-9 &.'-]{3,40}(?:LTD|LIMITED))/m),
      hirer_name:
        capture(source, /(?:hirer|driver|insured)[:\s]+([A-Za-z][A-Za-z .'\-]+)/i) ||
        capture(source, /confirm that ([A-Za-z][A-Za-z .'\-]+?) of /i),
      vehicle_registration:
        capture(source, /(?:vehicle registration(?: number)?(?: \(vrm\))?|vehicle reg(?:istration)?|vrm)[:.\s]+([A-Z0-9]{2,4}\s*[A-Z0-9]{3})/i) ||
        capture(source, /\b([A-Z]{2}\d{2}\s*[A-Z]{3})\b/),
      agreement_reference: capture(source, /(?:agreement|reference|policy)(?: number| no\.?)?[:\s]+([A-Z0-9\/-]{4,})/i),
      start_date:
        parseUkDate(capture(source, /(?:start date|rental start|effect from|date)[:\s]+([0-9A-Za-z\/. -]{8,20})/i)),
      end_date: ongoing
        ? null
        : parseUkDate(capture(source, /(?:end date|rental end|until|expiry)[:\s]+([0-9A-Za-z\/. -]{8,20})/i)),
      ongoing_agreement: ongoing ? "yes" : null,
      permitted_use: capture(source, /(private hire[^\n.]{0,80}|hire and reward[^\n.]{0,80}|ride-hailing[^\n.]{0,40})/i),
    };
  }

  return {};
}

export function extraDocumentLooksWrong(slotType: string, text: string) {
  const classified = classifyDocumentText(text);
  if (slotType === "electronic_counterpart") {
    if (/licence summary|check code|view driving licence/i.test(text)) return null;
    if (
      classified.documentType === "electronic_counterpart" ||
      classified.documentType === "unknown" ||
      classified.documentType === "driving_licence"
    ) {
      return null;
    }
    return classified.documentType;
  }
  if (slotType === "hire_agreement") {
    if (/permission letter|hire agreement|rental agreement|rent-to-buy|rent to buy/i.test(text)) return null;
    if (
      classified.documentType === "hire_agreement" ||
      classified.documentType === "unknown" ||
      classified.documentType === "v5c_logbook"
    ) {
      return null;
    }
    return classified.documentType;
  }
  return null;
}
