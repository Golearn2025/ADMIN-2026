import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { evaluateOperationalCompliance, type OperationalDocument } from "../lib/compliance/operational-engine";
import { normalizeLicenceAuthority, authorityMatchStatus } from "../lib/document-intelligence/authority";
import { resolveMotOperatorDue } from "../lib/compliance/mot-due";
import type { StructuredFields } from "../lib/document-intelligence/types";

type Json = Record<string, unknown>;

function loadEnv() {
  const text = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index);
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

async function rest(path: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured");
  const rows: Json[] = [];
  for (let from = 0; from < 40000; from += 1000) {
    const response = await fetch(`${url}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` },
    });
    if (!response.ok) throw new Error(`${path} ${response.status}`);
    const chunk = (await response.json()) as Json[];
    rows.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return rows;
}

function fieldsOf(row: Json | undefined): StructuredFields {
  const raw = (row?.fields || {}) as Record<string, unknown>;
  const next: StructuredFields = {};
  for (const [key, value] of Object.entries(raw)) next[key] = value == null ? null : String(value);
  return next;
}

function text(value: unknown) {
  if (value == null) return null;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const joined = [record.line1, record.address, record.formatted, record.postcode]
      .map((part) => (part == null ? "" : String(part).trim()))
      .filter(Boolean)
      .join(", ");
    return joined || null;
  }
  const next = String(value).trim();
  return next && next !== "[object Object]" ? next : null;
}

function asDoc(row: Json, layers: Map<string, Record<string, Json>>): OperationalDocument {
  const ocr = fieldsOf(layers.get(String(row.id))?.ocr_extracted);
  return {
    documentType: String(row.document_type),
    status: text(row.status),
    expiryDate: text(row.expiry_date) || ocr.expiry_date || null,
    fileUrl: text(row.file_url),
    issuingAuthority: text(row.issuing_authority) || ocr.issuing_authority || null,
    testDate: ocr.test_date || null,
    firstRegistrationDate: ocr.first_registration_date || null,
  };
}

async function main() {
  loadEnv();
  const [driverDocs, vehicleDocs, fieldSets, drivers, register, extended, vehicles, compliance, profiles] = await Promise.all([
    rest("driver_documents?select=id,driver_id,document_type,status,file_url,licence_number,issuing_authority,expiry_date"),
    rest("vehicle_documents?select=id,vehicle_id,document_type,status,file_url,licence_number,issuing_authority,expiry_date"),
    rest("document_field_sets?select=document_id,layer,fields"),
    rest("drivers?select=id,status,first_name,last_name,email,phone,driver_code,profile_photo_status"),
    rest("compliance_driver_register?select=driver_id,date_of_birth,address,postcode"),
    rest("driver_profile_extended?select=driver_id,date_of_birth,home_address,deleted_at"),
    rest("vehicles?select=id,driver_id,license_plate,year"),
    rest("driver_compliance_v3?select=driver_id,can_receive_jobs"),
    rest("chauffeur_profiles?select=driver_id,current_status"),
  ]);

  const layers = new Map<string, Record<string, Json>>();
  for (const row of fieldSets) {
    if (!row.document_id) continue;
    const id = String(row.document_id);
    if (!layers.has(id)) layers.set(id, {});
    layers.get(id)![String(row.layer)] = row;
  }
  const registerByDriver = new Map(register.map((row) => [String(row.driver_id), row]));
  const extendedByDriver = new Map(extended.filter((row) => !row.deleted_at).map((row) => [String(row.driver_id), row]));
  const complianceByDriver = new Map(compliance.map((row) => [String(row.driver_id), row]));
  const submitted = new Set(
    profiles
      .filter((row) => ["SUBMITTED", "REVIEWED", "ACCEPTED"].includes(String(row.current_status || "").toUpperCase()))
      .map((row) => String(row.driver_id))
  );

  const lost = [];
  for (const driver of drivers) {
    const driverId = String(driver.id);
    if (complianceByDriver.get(driverId)?.can_receive_jobs !== true) continue;
    const profile = registerByDriver.get(driverId);
    const extra = extendedByDriver.get(driverId);
    const docsForDriver = driverDocs.filter((row) => String(row.driver_id) === driverId);
    const driverVehicles = vehicles.filter((row) => String(row.driver_id) === driverId);
    const evaluated = evaluateOperationalCompliance({
      driverId,
      accountStatus: text(driver.status),
      firstName: text(driver.first_name),
      lastName: text(driver.last_name),
      email: text(driver.email),
      phone: text(driver.phone),
      dateOfBirth: text(profile?.date_of_birth) || text(extra?.date_of_birth),
      address: text(profile?.address) || text(extra?.home_address),
      postcode: text(profile?.postcode),
      profilePhotoApproved: String(driver.profile_photo_status || "") === "approved",
      assessmentAccepted: submitted.has(driverId),
      documents: docsForDriver.map((row) => asDoc(row, layers)),
      vehicles: driverVehicles.map((vehicle) => ({
        vehicleId: String(vehicle.id),
        year: vehicle.year == null ? null : Number(vehicle.year),
        plate: text(vehicle.license_plate),
        documents: vehicleDocs.filter((row) => String(row.vehicle_id) === String(vehicle.id)).map((row) => asDoc(row, layers)),
      })),
      today: "2026-12-30",
    });
    if (evaluated.currentlyCompliant) continue;

    const pco = docsForDriver.find((row) => row.document_type === "pco_licence");
    const pcoAuth = text(pco?.issuing_authority) || fieldsOf(layers.get(String(pco?.id))?.ocr_extracted).issuing_authority || null;
    const vehicle = driverVehicles[0];
    const vdocs = vehicle ? vehicleDocs.filter((row) => String(row.vehicle_id) === String(vehicle.id)) : [];
    const phv = vdocs.find((row) => row.document_type === "phv_licence");
    const mot = vdocs.find((row) => row.document_type === "mot_certificate");
    const v5c = vdocs.find((row) => row.document_type === "v5c_logbook");
    const phvAuth = text(phv?.issuing_authority) || fieldsOf(layers.get(String(phv?.id))?.ocr_extracted).issuing_authority || null;
    const motOcr = fieldsOf(layers.get(String(mot?.id))?.ocr_extracted);
    const v5cOcr = fieldsOf(layers.get(String(v5c?.id))?.ocr_extracted);
    const motDue = resolveMotOperatorDue({
      driverAuthority: pcoAuth,
      vehicleAuthority: phvAuth,
      testDate: motOcr.test_date,
      certificateExpiry: text(mot?.expiry_date) || motOcr.expiry_date,
      firstRegistrationDate: v5cOcr.first_registration_date,
      today: "2026-12-30",
    });
    const legal = evaluated.reasons.filter((reason) => reason.legal || reason.scope === "driver" || reason.scope === "vehicle");
    lost.push({
      driverCode: text(driver.driver_code) || "UNCODED",
      legalReasons: [...new Set(legal.map((reason) => reason.code))],
      pcoAuthority: normalizeLicenceAuthority(pcoAuth),
      phvAuthority: normalizeLicenceAuthority(phvAuth),
      authorityMatch: authorityMatchStatus(pcoAuth, phvAuth),
      motTestDatePresent: Boolean(motOcr.test_date),
      motExpiryPresent: Boolean(text(mot?.expiry_date) || motOcr.expiry_date),
      v5cFirstRegistrationPresent: Boolean(v5cOcr.first_registration_date),
      motNeedsDateCheck: motDue.needsDateCheck,
      motComplianceDue: motDue.complianceDue,
      missingVehiclePapers: ["phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook"].filter(
        (type) => !vdocs.some((row) => row.document_type === type && row.file_url)
      ),
      verify: [
        legal.some((reason) => reason.code === "authority_mismatch")
          ? "Confirm PCO and PHV issuing authorities after normalisation"
          : null,
        legal.some((reason) => reason.code === "authority_needs_check")
          ? "Read the PCO or PHV issuing authority from the document image"
          : null,
        legal.some((reason) => reason.code === "mot_needs_date_check")
          ? "Confirm MOT test date and V5C first registration date"
          : null,
        legal.some((reason) => reason.code === "mot_overdue")
          ? "Confirm MOT operator due date against test date, authority and first registration"
          : null,
        legal.some((reason) => String(reason.code).includes("_missing"))
          ? "Confirm whether the missing vehicle papers exist outside the current file slots"
          : null,
      ].filter(Boolean),
    });
  }

  console.log(JSON.stringify({ liveReadyLost: lost.length, drivers: lost }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
