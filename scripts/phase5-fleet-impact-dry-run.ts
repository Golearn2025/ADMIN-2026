import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { evaluateOperationalCompliance, type OperationalDocument } from "../lib/compliance/operational-engine";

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
    if (!response.ok) throw new Error(`${path} ${response.status} ${await response.text()}`);
    const chunk = (await response.json()) as Json[];
    rows.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return rows;
}

function text(value: unknown) {
  if (value == null) return null;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const joined = [record.line1, record.line_1, record.address, record.formatted, record.postcode]
      .map((part) => (part == null ? "" : String(part).trim()))
      .filter(Boolean)
      .join(", ");
    return joined || null;
  }
  const next = String(value).trim();
  return next && next !== "[object Object]" ? next : null;
}

function asDoc(row: Json, extras?: Partial<OperationalDocument>): OperationalDocument {
  return {
    documentType: String(row.document_type),
    status: text(row.status),
    expiryDate: text(row.expiry_date),
    fileUrl: text(row.file_url),
    issuingAuthority: text(row.issuing_authority),
    ...extras,
  };
}

async function main() {
  loadEnv();
  const [drivers, register, extended, driverDocs, vehicles, vehicleDocs, compliance, profiles, fieldSets] = await Promise.all([
    rest("drivers?select=id,status,first_name,last_name,email,phone,is_active,profile_photo_status"),
    rest("compliance_driver_register?select=driver_id,date_of_birth,address,postcode"),
    rest("driver_profile_extended?select=driver_id,date_of_birth,home_address,deleted_at"),
    rest("driver_documents?select=id,driver_id,document_type,status,file_url,expiry_date,issuing_authority"),
    rest("vehicles?select=id,driver_id,year,license_plate,status"),
    rest("vehicle_documents?select=id,vehicle_id,document_type,status,file_url,expiry_date,issuing_authority"),
    rest("driver_compliance_v3?select=driver_id,can_receive_jobs,compliance_status"),
    rest("chauffeur_profiles?select=driver_id,current_status,last_submitted_at"),
    rest("document_field_sets?select=document_id,layer,fields&layer=eq.ocr_extracted"),
  ]);

  const registerByDriver = new Map(register.map((row) => [String(row.driver_id), row]));
  const extendedByDriver = new Map(
    extended.filter((row) => !row.deleted_at).map((row) => [String(row.driver_id), row])
  );
  const complianceByDriver = new Map(compliance.map((row) => [String(row.driver_id), row]));
  const submitted = new Set(
    profiles
      .filter((row) => ["SUBMITTED", "REVIEWED", "ACCEPTED"].includes(String(row.current_status || "").toUpperCase()))
      .map((row) => String(row.driver_id))
  );
  const ocrByDoc = new Map(fieldSets.map((row) => [String(row.document_id), (row.fields || {}) as Record<string, string | null>]));

  const results = drivers.map((driver) => {
    const driverId = String(driver.id);
    const profile = registerByDriver.get(driverId);
    const extra = extendedByDriver.get(driverId);
    const docs = driverDocs
      .filter((row) => String(row.driver_id) === driverId)
      .map((row) => {
        const ocr = ocrByDoc.get(String(row.id)) || {};
        return asDoc(row, { issuingAuthority: text(row.issuing_authority) || ocr.issuing_authority || null });
      });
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
      documents: docs,
      vehicles: driverVehicles.map((vehicle) => ({
        vehicleId: String(vehicle.id),
        year: vehicle.year == null ? null : Number(vehicle.year),
        plate: text(vehicle.license_plate),
        documents: vehicleDocs
          .filter((row) => String(row.vehicle_id) === String(vehicle.id))
          .map((row) => {
            const ocr = ocrByDoc.get(String(row.id)) || {};
            return asDoc(row, {
              testDate: ocr.test_date || null,
              firstRegistrationDate: ocr.first_registration_date || null,
              issuingAuthority: text(row.issuing_authority) || ocr.issuing_authority || null,
            });
          }),
      })),
      today: "2026-12-30",
    });
    const live = complianceByDriver.get(driverId);
    return {
      accountStatus: text(driver.status),
      liveCanReceiveJobs: live?.can_receive_jobs === true,
      currentlyCompliant: evaluated.currentlyCompliant,
      jobEligibleIfEnforced: evaluated.jobEligibleIfEnforced,
      activationReady: evaluated.eligibleForActivation,
        legalReasons: evaluated.reasons.filter((reason) => reason.legal).length,
      internalReasons: evaluated.reasons.filter((reason) => reason.remediableInternal).length,
      legalBlocked: evaluated.reasons.some((reason) => reason.legal),
      internalOnly:
        evaluated.reasons.some((reason) => reason.remediableInternal) &&
        !evaluated.reasons.some((reason) => reason.legal),
      reasonCodes: [...new Set(evaluated.reasons.map((reason) => reason.code))],
    };
  });

  const reasonCounts: Record<string, number> = {};
  const liveReadyLegalCounts: Record<string, number> = {};
  for (const row of results) {
    for (const code of row.reasonCodes) reasonCounts[code] = (reasonCounts[code] || 0) + 1;
    if (row.liveCanReceiveJobs) {
      for (const code of row.reasonCodes) {
        if (
          /expired|missing|overdue|mismatch|identity|no_vehicle|mot_|pco_|driving_|phv_|insurance_|v5c_/.test(code) &&
          !/photo|profile|assessment|bank_statement|proof_of_address/.test(code)
        ) {
          liveReadyLegalCounts[code] = (liveReadyLegalCounts[code] || 0) + 1;
        }
      }
    }
  }

  const liveReady = results.filter((row) => row.liveCanReceiveJobs).length;
  const wouldRemain = results.filter((row) => row.liveCanReceiveJobs && row.jobEligibleIfEnforced).length;
  const wouldLose = results.filter((row) => row.liveCanReceiveJobs && !row.jobEligibleIfEnforced).length;
  const wouldGain = results.filter((row) => !row.liveCanReceiveJobs && row.jobEligibleIfEnforced).length;

  console.log(
    JSON.stringify(
      {
        today: "30/12/2026",
        enforcementActivated: false,
        drivers: results.length,
        liveCanReceiveJobs: liveReady,
        currentlyCompliant: results.filter((row) => row.currentlyCompliant).length,
        activationReady: results.filter((row) => row.activationReady).length,
        jobEligibleIfEnforced: results.filter((row) => row.jobEligibleIfEnforced).length,
        liveReadyWouldRemain: wouldRemain,
        liveReadyWouldLose: wouldLose,
        liveBlockedWouldGain: wouldGain,
        liveReadyLegalBlock: results.filter((row) => row.liveCanReceiveJobs && row.legalBlocked).length,
        liveReadyInternalOnly: results.filter((row) => row.liveCanReceiveJobs && row.internalOnly).length,
        approvedDrivers: results.filter((row) => row.accountStatus === "approved").length,
        approvedInternalRemediation: results.filter((row) => row.accountStatus === "approved" && row.internalOnly).length,
        topReasons: Object.entries(reasonCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 20),
        liveReadyBlockingReasons: Object.entries(liveReadyLegalCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 20),
        note: "Dry-run only. No restriction, notification or booking change was executed.",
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
