import type { StructuredFields } from "../types";
import { firstDateAfter } from "./dates";

const PLATE =
  /\b([A-Z]{2}\d{2}\s?[A-Z]{3}|[A-Z]\d{1,3}\s?[A-Z]{3}|[A-Z]{3}\s?\d{1,3}[A-Z])\b/;

function setIfPresent(fields: StructuredFields, key: string, value: string | null) {
  if (value && !fields[key]) fields[key] = value;
}

function capture(text: string, pattern: RegExp) {
  const match = pattern.exec(text);
  const value = match?.[1]?.replace(/\s+/g, " ").trim();
  return value || null;
}

function plateFrom(text: string) {
  const labelled = capture(
    text,
    /(?:registration(?:\s*mark)?(?:\s*\/\s*vin)?(?:\s+of\s+vehicle)?|covered vehicles?)[:.\s]+([A-Z0-9 ]{5,12})/i
  );
  if (labelled) {
    const plate = PLATE.exec(labelled.toUpperCase().replace(/[^A-Z0-9]/g, " "));
    if (plate?.[1]) return plate[1].replace(/\s+/g, "");
    const compact = labelled.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (compact.length >= 5 && compact.length <= 8) return compact;
  }
  const match = PLATE.exec(text.toUpperCase());
  return match?.[1]?.replace(/\s+/g, "") ?? null;
}

export function applyInsuranceFields(text: string, fields: StructuredFields) {
  setIfPresent(
    fields,
    "policy_number",
    capture(text, /certificate\s*(?:no\.?|number)\s*[:.]?\s*([A-Z0-9][A-Z0-9\-\/]{3,})/i) ||
      capture(text, /policy\s*(?:no|number)[:\s]+([A-Z0-9\-\/]+)/i)
  );

  if (/\bhaven\b/i.test(text)) setIfPresent(fields, "insurance_provider", "Haven");
  else if (/\bnelson\b/i.test(text)) setIfPresent(fields, "insurance_provider", "Nelson");
  else {
    setIfPresent(
      fields,
      "insurance_provider",
      capture(text, /(?:insurer|provider)[:\s]+([A-Za-z0-9 &.-]+)/i)
    );
  }

  setIfPresent(
    fields,
    "covered_driver_names",
    capture(text, /(?:policyholder|persons or classes of persons entitled to drive|covered drivers?)[:.\s]+(.+)/i)
  );
  setIfPresent(fields, "covered_vehicle_registrations", plateFrom(text));

  if (/\bhire and reward\b|\bprivate hire\b/i.test(text)) {
    fields.hire_and_reward = fields.hire_and_reward || "yes";
  } else {
    const hire = capture(text, /hire and reward[:\s]+(yes|no)/i);
    if (hire) fields.hire_and_reward = hire.toLowerCase();
  }

  setIfPresent(
    fields,
    "policy_start_date",
    firstDateAfter(text, /(?:effective date of the commencement|commencement of insurance|start date)/i)
  );
  setIfPresent(
    fields,
    "expiry_date",
    firstDateAfter(text, /(?:date of(?: the)? expiry of insurance|policy expiry date|expiry date)/i)
  );
}
