import type { StructuredFields } from "../types";
import { findDates, firstDateAfter, parseUkDate } from "./dates";

const UK_PLATE =
  /\b([A-Z]{2}\d{2}\s?[A-Z]{3}|[A-Z]\d{1,3}\s?[A-Z]{3}|[A-Z]{3}\s?\d{1,3}[A-Z])\b/;
const CURRENT_PLATE = /^[A-Z]{2}\d{2}[A-Z]{3}$/;
const PREFIX_PLATE = /^[A-Z]\d{1,3}[A-Z]{3}$/;
const UK_POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;
const DVLA_POSTCODE = /^SA99\s*1BA$/i;
const COLOURS = new Set([
  "BLACK",
  "WHITE",
  "SILVER",
  "GREY",
  "GRAY",
  "BLUE",
  "RED",
  "GREEN",
  "YELLOW",
  "ORANGE",
  "BROWN",
  "BEIGE",
  "GOLD",
  "PURPLE",
  "MAROON",
  "BURGUNDY",
]);

const FORM_NOISE =
  /\b(surname|first and middle|new keeper|email address|document reference|registered keeper|you must|dvla|swansea|gov\.uk|change my name|motor trader|former keeper)\b/i;

function setIfPresent(fields: StructuredFields, key: string, value: string | null) {
  if (value && !fields[key]) fields[key] = value;
}

function clean(value: string | null | undefined) {
  const next = String(value || "")
    .replace(/\s+/g, " ")
    .trim();
  return next || null;
}

function recoverPlateToken(value: string) {
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.length < 5 || compact.length > 8) return UK_PLATE.test(compact) ? compact : null;
  const chars = compact.split("");
  const letter = (item: string) => (item === "0" ? "O" : item === "1" ? "I" : item);
  const digit = (item: string) => (item === "O" ? "0" : item === "I" ? "1" : item);
  const prefix = [letter(chars[0]), ...chars.slice(1, -3).map(digit), letter(chars.at(-3)!), letter(chars.at(-2)!), letter(chars.at(-1)!)].join("");
  if (PREFIX_PLATE.test(prefix) && chars.slice(1, -3).every((item) => /[0-9OI]/.test(item))) {
    return prefix;
  }
  if (UK_PLATE.test(compact)) return compact;
  if (compact.length === 7) {
    const current = [
      letter(chars[0]),
      letter(chars[1]),
      digit(chars[2]),
      digit(chars[3]),
      letter(chars[4]),
      letter(chars[5]),
      letter(chars[6]),
    ].join("");
    if (CURRENT_PLATE.test(current)) return current;
  }
  return PREFIX_PLATE.test(prefix) ? prefix : null;
}

function looksLikePlate(value: string) {
  return Boolean(recoverPlateToken(value) || UK_PLATE.test(value.toUpperCase().replace(/\s+/g, " ")));
}

function plateFrom(value: string) {
  const direct = recoverPlateToken(value);
  if (direct) return direct;
  const match = UK_PLATE.exec(value.toUpperCase());
  return match?.[1] ? recoverPlateToken(match[1]) || match[1].replace(/\s+/g, "") : null;
}

function isColour(value: string) {
  return COLOURS.has(value.trim().toUpperCase());
}

function usefulLine(value: string) {
  return Boolean(value) && !FORM_NOISE.test(value) && !/^V5C\b/i.test(value);
}

export function applyV5cFields(source: string, fields: StructuredFields) {
  const lines = source
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const next = lines[index + 1] || "";

    if (!fields.vehicle_registration && /^registration number$/i.test(line) && looksLikePlate(next)) {
      setIfPresent(fields, "vehicle_registration", plateFrom(next));
    }

    const previous = lines[index - 1] || "";
    const nearby = `${previous} ${line} ${next} ${lines[index + 2] || ""}`;
    const firstDateLabel =
      /(?:\[?B(?:\.1)?\]?:?\s*)?(?:date|dete|deate) of f\w*/i.test(line) ||
      /\[B\.1\]/i.test(line) ||
      /(?:^|[\s\[\(])B(?:\.1)?[:.\s\]\}]/i.test(line) ||
      /\[8\.1\}/i.test(line) ||
      /date of .*(?:regist|megist|mglt|eton)/i.test(line) ||
      /dte f|ot t|ist megiat|ret mglttion|o of frt|finst|frst/i.test(line);
    const ukContext =
      /\[B\.1\]/i.test(line) ||
      /\[8\.1\}/i.test(line) ||
      /(?:^|[\s\[\(])B\.1/i.test(line) ||
      /in the uk/i.test(previous) ||
      /in the uk/i.test(line) ||
      /(?:megietration|reglitration|registration) in the uk/i.test(`${previous} ${line}`);
    if (firstDateLabel && ukContext && !fields.first_registration_uk_date) {
      setIfPresent(
        fields,
        "first_registration_uk_date",
        parseUkDate(line.replace(/^.*?date of f\w*/i, "")) ||
          findDates(nearby)[0] ||
          parseUkDate(next) ||
          null
      );
    }
    if (firstDateLabel && !ukContext && !fields.first_registration_date) {
      setIfPresent(
        fields,
        "first_registration_date",
        parseUkDate(line.replace(/^.*?date of f\w*(?:\s*registration)?/i, "")) ||
          findDates(`${line} ${next}`)[0] ||
          parseUkDate(next) ||
          firstDateAfter(`${line}\n${next}`, /date of f\w*/i)
      );
    }

    const make =
      /^(?:\[?D\.?1\]?:?\s*)?(?:Make|Mane)\s*[:.]?\s+(.+)$/i.exec(line) ||
      /(?:^|\b)D\.?1:?\s*(?:Make|Mane)?\s*[:.]?\s+(.+)$/i.exec(line);
    if (make?.[1] && !/motor trader|sorn|tax|sure that|circolazione/i.test(make[1])) {
      setIfPresent(fields, "vehicle_make", clean(make[1]));
    }

    const model = /(?:^|\b)(?:D\.?3:?\s*)?Model\s*[:.]?\s+(.+)$/i.exec(line);
    if (model?.[1] && !/^model$/i.test(model[1])) {
      setIfPresent(fields, "vehicle_model", clean(model[1]));
    }

    const variant = /(?:^|\b)(?:D\.?2:?\s*)?(?:Variant|Type)\s*[:.]?\s+(.+)$/i.exec(line);
    if (variant?.[1] && !/^(variant|type)$/i.test(variant[1])) {
      setIfPresent(fields, "vehicle_variant", clean(variant[1]));
    }

    const vin =
      /(?:^|\b)(?:E:?\s*)?(?:VIN|Chassis(?:\s+number)?|Vehicle identification number)\s*[:.]?\s+([A-HJ-NPR-Z0-9]{11,17})\b/i.exec(
        line
      );
    if (vin?.[1]) setIfPresent(fields, "vin", vin[1].toUpperCase());

    const colourSameLine = /(?:^|\b)(?:R:?\s*)?Colou?r\s*[:.]?\s+(.+)$/i.exec(line);
    if (colourSameLine?.[1] && isColour(colourSameLine[1])) {
      setIfPresent(fields, "vehicle_colour", clean(colourSameLine[1])?.toUpperCase() ?? null);
    } else if (/^(?:R:?\s*)?(?:Colou?r)?$/i.test(line) && isColour(next)) {
      setIfPresent(fields, "vehicle_colour", next.toUpperCase());
    } else if (/^R:?$/i.test(line) && isColour(next)) {
      setIfPresent(fields, "vehicle_colour", next.toUpperCase());
    }
  }

  if (!fields.vehicle_registration) {
    const labelled = source.match(
      /(?:\[?A\]?\s*)?registration(?:\s*number)?[:\s]+([A-Z0-9]{2,4}\s?[A-Z0-9]{3,4})/i
    );
    if (labelled?.[1]) setIfPresent(fields, "vehicle_registration", plateFrom(labelled[1]));
  }

  if (!fields.vehicle_make && /vehicle details|registration number/i.test(source)) {
    const printedMake = source.match(/\b(MERCEDES[-\s]?BENZ|BMW|AUDI|TOYOTA|FORD|VOLKSWAGEN|KIA|HYUNDAI|NISSAN|TESLA)\b/i);
    if (printedMake?.[1]) setIfPresent(fields, "vehicle_make", printedMake[1].replace(/\s+/g, "-").toUpperCase());
  }

  if (!fields.vehicle_registration) {
    const withoutReference = source.replace(/document reference number[\s\S]{0,40}/gi, " ");
    setIfPresent(fields, "vehicle_registration", plateFrom(withoutReference.toUpperCase()));
  }

  if (!fields.first_registration_date && fields.first_registration_uk_date) {
    setIfPresent(fields, "first_registration_date", fields.first_registration_uk_date);
  }

  if (!fields.first_registration_date) {
    const detailsIndex = lines.findIndex((line) => /vehicle details/i.test(line));
    const window = detailsIndex >= 0 ? lines.slice(detailsIndex, detailsIndex + 24) : lines.slice(0, 24);
    for (const line of window) {
      if (!/(?:^|[\s\[\(])B(?:\.1)?|date of|dte f|frt |finst|megiat|mglt|\[8\.1/i.test(line)) continue;
      const recovered = findDates(line)[0] || null;
      if (!recovered) continue;
      if (/\[B\.1\]|\[8\.1|B\.1|in the uk/i.test(line) && !fields.first_registration_uk_date) {
        setIfPresent(fields, "first_registration_uk_date", recovered);
      }
      if (!fields.first_registration_date) setIfPresent(fields, "first_registration_date", recovered);
    }
  }

  if (!fields.fuel_type) {
    const fuel = source.match(/(?:type of fuel|fuel type|P\.3[:\s]+(?:type of fuel)?)\s*[:.]?\s*([A-Z][A-Z\/ ]{2,20})/i);
    if (fuel?.[1]) setIfPresent(fields, "fuel_type", clean(fuel[1])?.toUpperCase() ?? null);
  }

  applyKeeperFromRegisteredSection(lines, fields);
  if (!fields.keeper_name && !fields.keeper_address) {
    applyKeeperFromPostcode(lines, fields);
  }
}

function applyKeeperFromRegisteredSection(lines: string[], fields: StructuredFields) {
  const keeperIndex = findKeeperHeading(lines);
  if (keeperIndex < 0) return;
  const block: string[] = [];
  for (let index = keeperIndex + 1; index < lines.length && block.length < 8; index += 1) {
    const line = lines[index];
    if (/document reference|this document is not proof|special notes|registration certificate translations/i.test(line)) {
      break;
    }
    if (/you must make sure|don't share|keep it safe/i.test(line)) continue;
    if (!usefulLine(line)) continue;
    block.push(line);
  }
  if (!block.length) return;
  const postcodeIndex = block.findIndex((line) => UK_POSTCODE.test(line) && !DVLA_POSTCODE.test(line));
  const name = block.find((line) => !/\d/.test(line) && !UK_POSTCODE.test(line) && usefulLine(line)) || null;
  const addressLines =
    postcodeIndex >= 0 ? block.slice(name ? 1 : 0, postcodeIndex + 1) : block.slice(name ? 1 : 0);
  if (name && !isColour(name)) setIfPresent(fields, "keeper_name", clean(name));
  if (addressLines.length) setIfPresent(fields, "keeper_address", clean(addressLines.join(", ")));
}

function findKeeperHeading(lines: string[]) {
  const exact = lines.findIndex((line) => /^registered keeper$/i.test(line));
  if (exact >= 0) return exact;
  return lines.findIndex(
    (line) => /registered keeper/i.test(line) && line.length <= 40
  );
}

function applyKeeperFromPostcode(lines: string[], fields: StructuredFields) {
  const keeperIndex = findKeeperHeading(lines);
  const postcodeIndexes = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => {
      const match = UK_POSTCODE.exec(line);
      return Boolean(match) && !DVLA_POSTCODE.test(match?.[1] || "");
    });

  const preferred =
    keeperIndex >= 0
      ? postcodeIndexes.find(({ index }) => index > keeperIndex && index <= keeperIndex + 16) ||
        postcodeIndexes.find(({ index }) => Math.abs(index - keeperIndex) <= 16)
      : postcodeIndexes[0];

  if (!preferred) return;

  const block: string[] = [];
  for (let index = preferred.index; index >= 0 && block.length < 5; index -= 1) {
    const line = lines[index];
    if (/registered keeper/i.test(line)) break;
    if (/new keeper|selling or transferring|document reference/i.test(line)) break;
    if (!usefulLine(line)) {
      if (block.length) break;
      continue;
    }
    if (/^(registration number|document reference|make|model|colour|v5c)\b/i.test(line)) break;
    block.unshift(line);
  }

  if (block.length < 2) return;
  const postcodeLine = block[block.length - 1];
  const nameIndex = block.findIndex((line) => !/\d/.test(line) && !UK_POSTCODE.test(line));
  const name = nameIndex >= 0 ? block[nameIndex] : null;
  const addressLines = block.filter((line, index) => index !== nameIndex);
  if (name && !fields.keeper_name) setIfPresent(fields, "keeper_name", clean(name));
  if (addressLines.length && !fields.keeper_address) {
    setIfPresent(fields, "keeper_address", clean(addressLines.join(", ")));
  } else if (!fields.keeper_address) {
    setIfPresent(fields, "keeper_address", clean(postcodeLine));
  }
}
