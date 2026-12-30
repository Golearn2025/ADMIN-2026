import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeLicenceAuthority } from "../lib/document-intelligence/authority";
import { resolveMotOperatorDue } from "../lib/compliance/mot-due";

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
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const rows: any[] = [];
  for (let from = 0; from < 40000; from += 1000) {
    const response = await fetch(`${url}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` },
    });
    if (!response.ok) throw new Error(`${path} ${response.status}`);
    const chunk = await response.json();
    rows.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return rows;
}

async function main() {
  loadEnv();
  const [comp, pco, vehicles, phv, mot, v5c, ocr] = await Promise.all([
    rest("driver_compliance_v3?select=driver_id,can_receive_jobs"),
    rest("driver_documents?select=id,driver_id,issuing_authority,status,expiry_date&document_type=eq.pco_licence"),
    rest("vehicles?select=id,driver_id"),
    rest("vehicle_documents?select=id,vehicle_id,issuing_authority,status,expiry_date&document_type=eq.phv_licence"),
    rest("vehicle_documents?select=id,vehicle_id,status,expiry_date&document_type=eq.mot_certificate"),
    rest("vehicle_documents?select=id,vehicle_id,status&document_type=eq.v5c_logbook"),
    rest("document_field_sets?select=document_id,fields,document_type&layer=eq.ocr_extracted"),
  ]);
  const ready = new Set(comp.filter((row) => row.can_receive_jobs).map((row) => row.driver_id));
  const ocrByDoc = new Map(ocr.map((row) => [row.document_id, row.fields || {}]));
  const vehByDriver = new Map<string, string[]>();
  for (const vehicle of vehicles) {
    const list = vehByDriver.get(vehicle.driver_id) || [];
    list.push(vehicle.id);
    vehByDriver.set(vehicle.driver_id, list);
  }
  const pcoBy = new Map(pco.map((row) => [row.driver_id, row]));
  const phvBy = new Map(phv.map((row) => [row.vehicle_id, row]));
  const motBy = new Map(mot.map((row) => [row.vehicle_id, row]));
  const v5cBy = new Map(v5c.map((row) => [row.vehicle_id, row]));

  const buckets: Record<string, number> = {};
  let mismatch = 0;
  let match = 0;
  let unclear = 0;
  let motOverdue = 0;
  let motCheck = 0;
  let motOk = 0;
  let motMissing = 0;
  let uniqueBlocked = 0;
  for (const driverId of ready) {
    const pcoRow = pcoBy.get(driverId);
    const pAuth = pcoRow?.issuing_authority || ocrByDoc.get(pcoRow?.id)?.issuing_authority || null;
    const vehicleId = (vehByDriver.get(driverId) || [])[0];
    const phvRow = vehicleId ? phvBy.get(vehicleId) : null;
    const vAuth = phvRow?.issuing_authority || ocrByDoc.get(phvRow?.id)?.issuing_authority || null;
    const left = normalizeLicenceAuthority(pAuth);
    const right = normalizeLicenceAuthority(vAuth);
    const key = `${left}|${right}`;
    buckets[key] = (buckets[key] || 0) + 1;
    if (left === "unclear" || right === "unclear" || left === "missing" || right === "missing") unclear += 1;
    else if (left !== right) mismatch += 1;
    else match += 1;

    const motRow = vehicleId ? motBy.get(vehicleId) : null;
    if (!motRow) {
      motMissing += 1;
      continue;
    }
    const fields = ocrByDoc.get(motRow.id) || {};
    const v5 = vehicleId ? v5cBy.get(vehicleId) : null;
    const v5fields = v5 ? ocrByDoc.get(v5.id) || {} : {};
    const due = resolveMotOperatorDue({
      driverAuthority: pAuth,
      vehicleAuthority: vAuth,
      testDate: fields.test_date || null,
      certificateExpiry: motRow.expiry_date || fields.expiry_date || null,
      firstRegistrationDate: v5fields.first_registration_date || null,
      today: "2026-12-30",
    });
    const motState = due.needsDateCheck ? "check" : due.complianceDue && due.complianceDue < "2026-12-30" ? "overdue" : "ok";
    if (motState === "check") motCheck += 1;
    else if (motState === "overdue") motOverdue += 1;
    else motOk += 1;
    const authorityIssue = left !== right || left === "unclear" || right === "unclear" || left === "missing" || right === "missing";
    if (motState !== "ok" || authorityIssue) uniqueBlocked += 1;
  }
  console.log(JSON.stringify({ ready: ready.size, match, mismatch, unclear, buckets, motOverdue, motCheck, motOk, motMissing, uniqueBlocked }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
