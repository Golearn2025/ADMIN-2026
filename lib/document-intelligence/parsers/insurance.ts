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
    /(?:registration(?:\s*mark)?(?:\s*\/\s*vin)?(?:\s+of\s+vehicle)?|description of vehicle(?:\(s\))?|covered vehicles?)[:.\s]+([A-Z0-9 ]{5,12})/i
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

function limitationsClause(text: string) {
  const labelled = /limitations as to use[:.\s]*([\s\S]{0,700})/i.exec(text);
  if (labelled?.[1] && /hire and reward|private hire|social,? domestic/i.test(labelled[1])) {
    return labelled[1];
  }
  const fallback = /(?:^|\n)\s*(?:\d+\.\s*)?limitations(?: as to use)?[:.\s]*([\s\S]{0,700})/i.exec(text);
  if (fallback?.[1] || labelled?.[1]) return fallback?.[1] || labelled?.[1] || "";
  const printedUse = /use for social[\s\S]{0,500}(?:private hire|public hire|hire and reward|hire or reward)[\s\S]{0,240}/i.exec(text);
  return printedUse?.[0] || "";
}

export function evaluateHireAndReward(text: string): {
  value: "yes" | "no" | null;
  permittedUse: string | null;
  status: "EXTRACTED" | "NEEDS_REVIEW" | "NOT_PRESENT";
} {
  const clause = limitationsClause(text).replace(/\s+/g, " ").trim();
  if (!clause) {
    return { value: null, permittedUse: null, status: "NEEDS_REVIEW" };
  }

  const denied =
    /(?:does not cover|does not include|excluding|not cover(?:ed)?|not for)[\s\S]{0,120}hire (?:and|or) reward/i.test(
      `${clause} ${text}`
    ) || /use for social,? domestic and pleasure purposes only/i.test(clause);
  const allowedDespiteDenial =
    /carriage of passengers for hire and reward/i.test(clause) ||
    /private hire or public hire as permitted/i.test(clause) ||
    /hire and reward by prior appointment only/i.test(clause);
  if (denied && !allowedDespiteDenial) {
    return { value: "no", permittedUse: clause.slice(0, 280), status: "EXTRACTED" };
  }

  const privateHireAllowed =
    /hire and reward by prior appointment only/i.test(clause) ||
    /private hire or public hire as permitted/i.test(clause) ||
    /private hire driver or operator including[\s\S]{0,80}hire and reward/i.test(clause) ||
    /carriage of passengers for hire and reward/i.test(clause);

  if (privateHireAllowed) {
    return { value: "yes", permittedUse: clause.slice(0, 280), status: "EXTRACTED" };
  }

  if (/social,? domestic/i.test(clause) && !/hire and reward|private hire/i.test(clause)) {
    return { value: "no", permittedUse: clause.slice(0, 280), status: "EXTRACTED" };
  }

  return { value: null, permittedUse: clause.slice(0, 280), status: "NEEDS_REVIEW" };
}

export function applyInsuranceFields(text: string, fields: StructuredFields) {
  setIfPresent(
    fields,
    "policy_number",
    capture(text, /certificate\s*(?:no\.?|number)\s*[:.]?\s*([A-Z0-9][A-Z0-9\-\/]{3,})/i) ||
      capture(text, /certificate number\/policy number[:\s]+([A-Z0-9\-\/]+)/i) ||
      capture(text, /policy\s*(?:no|number)[:\s]+([A-Z0-9\-\/]+)/i)
  );

  if (/\bhaven\b/i.test(text)) {
    setIfPresent(fields, "insurance_provider", "Haven");
    setIfPresent(fields, "insurer", "Haven Insurance Company Limited");
  } else if (/\bnelson\b/i.test(text)) {
    setIfPresent(fields, "insurance_provider", "Nelson");
    setIfPresent(fields, "insurer", "Nelson Insurance Company Ltd");
  } else if (/\binshur\b|\bwakam\b/i.test(text)) {
    setIfPresent(fields, "insurance_provider", "INSHUR");
    setIfPresent(fields, "insurer", /wakam/i.test(text) ? "Wakam" : "INSHUR");
    setIfPresent(fields, "underwriter", /wakam uk limited/i.test(text) ? "Wakam UK Limited" : "Wakam");
  } else {
    setIfPresent(
      fields,
      "insurance_provider",
      capture(text, /(?:insurer|provider)[:\s]+([A-Za-z0-9 &.-]+)/i)
    );
  }

  setIfPresent(
    fields,
    "underwriter",
    fields.underwriter || capture(text, /underwriters?[:\s]+([A-Za-z0-9 &.,'-]+)/i)
  );
  setIfPresent(
    fields,
    "broker",
    capture(text, /(?:broker|insurance services limited|headway insurance)[:\s]*([A-Za-z0-9 &.,'-]*)/i) ||
      (/\bheadway\b/i.test(text) ? "Headway Insurance Services Limited" : null) ||
      (/\bdirect chauffeur line\b/i.test(text) ? "Direct Chauffeur Line Ltd" : null)
  );
  setIfPresent(
    fields,
    "policyholder",
    capture(text, /(?:name of policyholder|policyholder)[:.\s]+(.+)/i)
  );
  setIfPresent(
    fields,
    "covered_driver_names",
    capture(
      text,
      /(?:persons or classes of persons entitled to drive|covered drivers?)[:.\s]+(.+)/i
    ) || fields.policyholder
  );
  setIfPresent(fields, "covered_vehicle_registrations", plateFrom(text));

  const coverage = evaluateHireAndReward(text);
  setIfPresent(fields, "permitted_use", coverage.permittedUse);
  if (coverage.value) fields.hire_and_reward = coverage.value;
  setIfPresent(
    fields,
    "exclusions",
    capture(text, /this policy does not cover[:.\s]*([\s\S]{0,220})/i)
  );
  setIfPresent(fields, "restrictions", coverage.permittedUse);
  setIfPresent(
    fields,
    "schedule_reference",
    capture(text, /(?:schedule(?: number| reference)?|certificate schedule)[:\s]+([A-Z0-9\/-]{3,})/i)
  );

  setIfPresent(
    fields,
    "policy_start_date",
    firstDateAfter(text, /(?:effective date of the commencement|commencement of insurance|period of cover[:\s]*from|start date)/i)
  );
  setIfPresent(
    fields,
    "expiry_date",
    firstDateAfter(text, /(?:date of(?: the)? expiry of insurance|policy expiry date|expiry date|period of cover[\s\S]{0,40}\bto\b)/i)
  );
}
