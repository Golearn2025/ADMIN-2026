import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createAdminClient } from "../lib/supabase/admin";
import { evaluateAutoApproval, type AutoApprovalContext } from "../lib/document-intelligence/auto-approval-evaluator";
import { approveDocumentWithAudit } from "../lib/document-intelligence/approve-document";
import { looksUnreadable, normalizeDateValue, normalizeRegistration, normaliseComparable } from "../lib/document-intelligence/normalize";
import { authorityMatchStatus } from "../lib/document-intelligence/authority";
import { resolveMotOperatorDue } from "../lib/compliance/mot-due";
import type { ShadowException } from "../lib/document-intelligence/shadow/types";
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

function parseExceptions(fields: StructuredFields): ShadowException[] {
  try {
    const parsed = JSON.parse(fields._exceptions || "[]");
    return Array.isArray(parsed) ? (parsed as ShadowException[]) : [];
  } catch {
    return [];
  }
}

function text(value: unknown) {
  if (value == null) return null;
  const next = String(value).trim();
  return next && next !== "[object Object]" ? next : null;
}

function iso(value: string | null | undefined) {
  if (!value) return null;
  return normalizeDateValue(value) || (/^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);
}

function present(fields: StructuredFields, key: string) {
  const value = fields[key];
  return Boolean(value && String(value).trim() && !looksUnreadable(String(value)));
}

function individualChecks(context: AutoApprovalContext): Record<string, boolean> {
  const fields = context.ocrFields;
  const today = "2026-12-30";
  const expiry = iso(fields.expiry_date || null);
  const checks: Record<string, boolean> = {
    pending: context.status === "pending",
    typeMatch: context.classificationMismatch !== true,
    notExpired: !expiry || expiry >= today || context.documentType === "mot_certificate" || context.documentType === "v5c_logbook",
  };
  if (context.documentType === "driving_licence") {
    checks.licence = present(fields, "licence_number");
    checks.surname = present(fields, "surname");
    checks.dob = Boolean(iso(fields.date_of_birth || null));
    checks.expiry = Boolean(expiry && expiry >= today);
  }
  if (context.documentType === "phv_licence") {
    checks.licence = present(fields, "licence_number");
    checks.authority = present(fields, "issuing_authority");
    checks.plate = Boolean(
      context.vehiclePlate &&
        fields.vehicle_registration &&
        normalizeRegistration(fields.vehicle_registration) === normalizeRegistration(context.vehiclePlate)
    );
    checks.expiry = Boolean(expiry && expiry >= today);
    checks.authorityMatch =
      !context.driverAuthority ||
      !fields.issuing_authority ||
      authorityMatchStatus(fields.issuing_authority, context.driverAuthority) !== "mismatch";
  }
  if (context.documentType === "insurance_certificate") {
    const hr = String(fields.hire_and_reward || "").toLowerCase();
    checks.expiry = Boolean(expiry && expiry >= today);
    checks.hireAndReward = hr === "yes" || hr === "true";
    checks.plateCovered = Boolean(
      context.vehiclePlate &&
        fields.covered_vehicle_registrations &&
        normalizeRegistration(fields.covered_vehicle_registrations).includes(normalizeRegistration(context.vehiclePlate))
    );
  }
  if (context.documentType === "mot_certificate") {
    checks.plate = Boolean(
      context.vehiclePlate &&
        fields.vehicle_registration &&
        normalizeRegistration(fields.vehicle_registration) === normalizeRegistration(context.vehiclePlate)
    );
    checks.testDate = Boolean(iso(fields.test_date || null));
    checks.pass = /pass/i.test(String(fields.test_result || ""));
    const due = resolveMotOperatorDue({
      driverAuthority: context.driverAuthority,
      vehicleAuthority: context.vehicleAuthority,
      testDate: fields.test_date,
      certificateExpiry: fields.expiry_date,
      firstRegistrationDate: context.firstRegistrationDate,
      today,
    });
    checks.operatorRule = Boolean(!due.needsDateCheck && due.complianceDue && due.complianceDue >= today);
  }
  if (context.documentType === "v5c_logbook") {
    checks.plate = Boolean(
      context.vehiclePlate &&
        fields.vehicle_registration &&
        normalizeRegistration(fields.vehicle_registration) === normalizeRegistration(context.vehiclePlate)
    );
    checks.make = present(fields, "vehicle_make");
    checks.model = present(fields, "vehicle_model");
    checks.colour = present(fields, "vehicle_colour");
    checks.firstRegistration = Boolean(iso(fields.first_registration_date || null));
  }
  return checks;
}

async function main() {
  loadEnv();
  const execute = process.argv.includes("--execute");
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");

  const [driverDocs, vehicleDocs, fieldSets, drivers, register, vehicles] = await Promise.all([
    rest("driver_documents?select=id,driver_id,document_type,status,file_url,licence_number,issuing_authority,expiry_date"),
    rest("vehicle_documents?select=id,vehicle_id,document_type,status,file_url,licence_number,issuing_authority,expiry_date"),
    rest("document_field_sets?select=document_id,driver_id,vehicle_id,document_type,layer,fields"),
    rest("drivers?select=id,driver_code,first_name,last_name"),
    rest("compliance_driver_register?select=driver_id,date_of_birth,address,postcode"),
    rest("vehicles?select=id,driver_id,license_plate,year"),
  ]);

  const driverById = new Map(drivers.map((row) => [String(row.id), row]));
  const registerByDriver = new Map(register.map((row) => [String(row.driver_id), row]));
  const vehicleById = new Map(vehicles.map((row) => [String(row.id), row]));
  const vehicleByDriver = new Map<string, Json>();
  for (const row of vehicles) {
    if (row.driver_id && !vehicleByDriver.has(String(row.driver_id))) vehicleByDriver.set(String(row.driver_id), row);
  }
  const layers = new Map<string, Record<string, Json>>();
  for (const row of fieldSets) {
    if (!row.document_id) continue;
    const id = String(row.document_id);
    if (!layers.has(id)) layers.set(id, {});
    layers.get(id)![String(row.layer)] = row;
  }

  const docs: Array<Json & { entityType: "driver_document" | "vehicle_document"; vehicleId: string | null }> = [
    ...driverDocs.map((row) => ({ ...row, entityType: "driver_document" as const, vehicleId: null as string | null })),
    ...vehicleDocs.map((row) => {
      const vehicle = vehicleById.get(String(row.vehicle_id));
      return { ...row, entityType: "vehicle_document" as const, driver_id: vehicle?.driver_id || null, vehicleId: text(row.vehicle_id) };
    }),
  ];

  const ocrByDriverType = new Map<string, StructuredFields>();
  const ocrByVehicleType = new Map<string, StructuredFields>();
  for (const doc of docs) {
    const ocr = fieldsOf(layers.get(String(doc.id))?.ocr_extracted);
    if (!Object.keys(ocr).length) continue;
    if (doc.driver_id) ocrByDriverType.set(`${doc.driver_id}:${doc.document_type}`, ocr);
    if (doc.vehicleId) ocrByVehicleType.set(`${doc.vehicleId}:${doc.document_type}`, ocr);
  }

  const pendingAuto = [];
  for (const doc of docs) {
    if (!doc.file_url || String(doc.status) !== "pending") continue;
    const documentId = String(doc.id);
    const driverId = text(doc.driver_id);
    const vehicleId = text(doc.vehicleId);
    const vehicle = (vehicleId && vehicleById.get(vehicleId)) || (driverId && vehicleByDriver.get(driverId)) || null;
    const driver = driverId ? driverById.get(driverId) : null;
    const profile = driverId ? registerByDriver.get(driverId) : null;
    const ocr = fieldsOf(layers.get(documentId)?.ocr_extracted);
    const declared = fieldsOf(layers.get(documentId)?.declared);
    const confirmed = fieldsOf(layers.get(documentId)?.admin_confirmed);
    const pco = driverId ? ocrByDriverType.get(`${driverId}:pco_licence`) : undefined;
    const phvVehicleId = vehicleId || text(vehicle?.id);
    const phv = phvVehicleId ? ocrByVehicleType.get(`${phvVehicleId}:phv_licence`) : undefined;
    const v5c = phvVehicleId ? ocrByVehicleType.get(`${phvVehicleId}:v5c_logbook`) : undefined;
    const dl = driverId ? ocrByDriverType.get(`${driverId}:driving_licence`) : undefined;
    const dlDoc = driverDocs.find((row) => String(row.driver_id) === driverId && row.document_type === "driving_licence");
    const dlReady = Boolean(
      dl &&
        (dl.licence_number || dlDoc?.licence_number) &&
        dl.surname &&
        dl.date_of_birth &&
        dl.expiry_date &&
        String(iso(String(dl.expiry_date)) || "").slice(0, 10) >= "2026-12-30"
    );
    const context: AutoApprovalContext = {
      documentId,
      documentType: String(doc.document_type),
      status: text(doc.status),
      template: ocr._classification_template || null,
      classifiedAs: ocr._classified_as || null,
      classificationMismatch: ocr._classification_mismatch === "true",
      ocrFields: ocr,
      declaredFields: declared,
      confirmedFields: confirmed,
      exceptions: parseExceptions(ocr),
      profileSurname: text(driver?.last_name),
      profileForenames: text(driver?.first_name),
      profileDateOfBirth: text(profile?.date_of_birth),
      profileAddress: text(profile?.address),
      profilePostcode: text(profile?.postcode),
      driverLicenceNumber: text(dlDoc?.licence_number) || text(dl?.licence_number),
      driverAuthority:
        text(pco?.issuing_authority) ||
        text(driverDocs.find((row) => String(row.driver_id) === driverId && row.document_type === "pco_licence")?.issuing_authority),
      vehicleAuthority: text(phv?.issuing_authority),
      vehiclePlate: text(vehicle?.license_plate),
      firstRegistrationDate: text(v5c?.first_registration_date),
      licenceGrantDate: text(phv?.grant_date),
      declaredVehicleYear: text(vehicle?.year),
      drivingLicenceSatisfiesIdentity: dlReady,
      today: "2026-12-30",
    };
    const evaluation = evaluateAutoApproval(context);
    if (!evaluation.pending || !evaluation.autoApprovable) continue;
    const checks = individualChecks(context);
    pendingAuto.push({
      documentId,
      driverId,
      driverCode: text(driver?.driver_code) || "UNCODED",
      documentType: context.documentType,
      entityType: doc.entityType,
      lane: evaluation.lane,
      officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
      reasons: evaluation.reasons,
      checks,
      allChecksPass: Object.values(checks).every(Boolean),
    });
  }

  const results = [];
  for (const row of pendingAuto) {
    if (!row.allChecksPass) {
      results.push({ ...row, documentId: row.documentId.slice(-6), executed: false, skipReason: "Individual checks failed" });
      continue;
    }
    if (!execute) {
      results.push({
        driverCode: row.driverCode,
        documentType: row.documentType,
        lane: row.lane,
        officialVerificationOutstanding: row.officialVerificationOutstanding,
        allChecksPass: row.allChecksPass,
        executed: false,
      });
      continue;
    }
    const officialNote = row.officialVerificationOutstanding ? " Official DVLA verification remains outstanding." : "";
    const outcome = await approveDocumentWithAudit(supabase, {
      entityType: row.entityType,
      documentId: row.documentId,
      actorId: null,
      reason: `Auto-approved: ${row.reasons.join(" ")}${officialNote}`.trim(),
    });
    results.push({
      driverCode: row.driverCode,
      documentType: row.documentType,
      approved: outcome.approved,
      skipped: outcome.skipped,
      skipReason: outcome.skipReason,
      officialVerificationOutstanding: row.officialVerificationOutstanding,
    });
  }

  console.log(
    JSON.stringify(
      {
        execute,
        pendingAutoCount: pendingAuto.length,
        allChecksPass: pendingAuto.every((row) => row.allChecksPass),
        approved: results.filter((row) => "approved" in row && row.approved).length,
        results,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
