import type { StructuredFields } from "../types";
import { datesAfter, findDates, firstDateAfter, parseUkDate } from "./dates";

const TEST_LABEL = /(?:date of the test|test date)/i;
const EXPIRY_LABEL = /expiry date/i;
const PLATE =
  /\b([A-Z]{2}\d{2}\s?[A-Z]{3}|[A-Z]\d{1,3}\s?[A-Z]{3}|[A-Z]{3}\s?\d{1,3}[A-Z])\b/;
const CURRENT_PLATE = /^[A-Z]{2}\d{2}[A-Z]{3}$/;

function setIfPresent(fields: StructuredFields, key: string, value: string | null) {
  if (value) fields[key] = value;
}

function motTestNumberFrom(text: string) {
  const labelled = /mot test number|test number/i.exec(text);
  if (!labelled || labelled.index == null) return null;
  const window = text.slice(labelled.index, labelled.index + 120);
  const match = window.match(/\b(\d{4}\s?\d{4}\s?\d{4})\b/);
  return match?.[1]?.replace(/\s+/g, "") ?? null;
}

function recoverCurrentPlate(token: string) {
  const compact = token.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (PLATE.test(compact)) return compact;
  if (compact.length !== 7) return null;
  const chars = compact.split("");
  const letter = (value: string) => (value === "0" ? "O" : value === "1" ? "I" : value);
  const digit = (value: string) => (value === "O" ? "0" : value === "I" ? "1" : value);
  const recovered = [
    letter(chars[0]),
    letter(chars[1]),
    digit(chars[2]),
    digit(chars[3]),
    letter(chars[4]),
    letter(chars[5]),
    letter(chars[6]),
  ].join("");
  return CURRENT_PLATE.test(recovered) ? recovered : null;
}

function plateFrom(text: string) {
  const labelled = text.match(
    /(?:2a\s*)?registration(?:\s*number)?[:\s]*([A-Z0-9]{2,4}\s?[A-Z0-9]{3,4})/i
  );
  const labelledPlate = labelled?.[1]?.toUpperCase().replace(/\s+/g, " ").trim();
  if (labelledPlate && PLATE.test(labelledPlate.replace(/\s+/g, ""))) {
    return labelledPlate;
  }
  if (labelledPlate) {
    const recovered = recoverCurrentPlate(labelledPlate);
    if (recovered) return recovered;
  }

  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  for (let index = 0; index < lines.length; index += 1) {
    if (!/registration(?:\s*number)?/i.test(lines[index])) continue;
    for (const candidate of lines.slice(index, index + 5)) {
      if (/country of registration|^gb$/i.test(candidate) || /registration(?:\s*number)?/i.test(candidate)) {
        const sameLine = candidate.replace(/.*registration(?:\s*number)?/i, "").trim();
        const recovered = recoverCurrentPlate(sameLine);
        if (recovered) return recovered;
        continue;
      }
      const recovered = recoverCurrentPlate(candidate);
      if (recovered) return recovered;
    }
  }

  const match = PLATE.exec(text.toUpperCase());
  return match?.[1]?.replace(/\s+/g, " ").trim() ?? null;
}

export function parseMotCertificate(text: string): StructuredFields {
  const fields: StructuredFields = {
    vehicle_registration: plateFrom(text),
    test_date: null,
    expiry_date: null,
    test_result: /(?:^|[^a-z])pass(?:ed)?\d?(?:[^a-z]|$)/i.test(text)
      ? "PASS"
      : /(?:^|[^a-z])fail(?:ed)?(?:[^a-z]|$)/i.test(text)
        ? "FAIL"
        : null,
    mileage:
      text.match(/(?:mileage|odometer)[^\d]{0,40}([0-9][0-9,]*)\s*(?:miles|mi)?/i)?.[1]?.replace(/,/g, "") ?? null,
    mot_test_number: motTestNumberFrom(text),
  };

  if (fields.mot_test_number && !/^\d{12}$/.test(fields.mot_test_number)) {
    fields.mot_test_number = null;
  }
  if (fields.mot_test_number) {
    const vin = text.match(/(?:vehicle identification number|vin)[:\s]+([A-HJ-NPR-Z0-9]{11,17})/i)?.[1];
    if (vin && vin.replace(/\s+/g, "").includes(fields.mot_test_number)) {
      fields.mot_test_number = null;
    }
  }

  const stacked = /date of the test[\s\S]{0,40}expiry date/i.test(text);
  if (stacked) {
    const dates = datesAfter(text, EXPIRY_LABEL, 2);
    if (dates.length >= 2) {
      fields.test_date = dates[0];
      fields.expiry_date = dates[1];
    }
  }

  if (!fields.test_date) {
    fields.test_date =
      firstDateAfter(text, TEST_LABEL) ||
      parseUkDate(text.match(/test date[:\s]+([0-9\/.\-]+)/i)?.[1] ?? null);
  }

  if (!fields.expiry_date) {
    const afterExpiry = datesAfter(text, EXPIRY_LABEL, 2);
    if (fields.test_date && afterExpiry[0] === fields.test_date && afterExpiry[1]) {
      fields.expiry_date = afterExpiry[1];
    } else {
      fields.expiry_date = afterExpiry[0] ?? null;
    }
  }

  if (fields.test_date && fields.expiry_date && fields.expiry_date <= fields.test_date) {
    const later = findDates(text).find((date) => date > fields.test_date!);
    if (later) fields.expiry_date = later;
  }

  if (!fields.expiry_date && fields.test_date) {
    const later = findDates(text).find((date) => date > fields.test_date!);
    if (later) fields.expiry_date = later;
  }

  return fields;
}

export function applyMotFields(text: string, fields: StructuredFields) {
  const parsed = parseMotCertificate(text);
  setIfPresent(fields, "vehicle_registration", parsed.vehicle_registration);
  setIfPresent(fields, "mot_test_number", parsed.mot_test_number);
  setIfPresent(fields, "test_date", parsed.test_date);
  setIfPresent(fields, "expiry_date", parsed.expiry_date);
  setIfPresent(fields, "test_result", parsed.test_result);
  setIfPresent(fields, "mileage", parsed.mileage);
}
