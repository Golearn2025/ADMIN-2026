import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { evaluateAutoApproval, type AutoApprovalContext } from "../lib/document-intelligence/auto-approval-evaluator";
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
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Range: `${from}-${from + 999}`,
        Prefer: "count=exact",
      },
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
  for (const [key, value] of Object.entries(raw)) {
    next[key] = value == null ? null : String(value);
  }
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

function text(value: unknown): string | null {
  if (value == null) return null;
  const next = String(value).trim();
  return next || null;
}

function countBy<T>(rows: T[], key: (row: T) => string) {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[key(row)] = (counts[key(row)] || 0) + 1;
  return counts;
}

async function main() {
  loadEnv();
  const [
    driverDocs,
    vehicleDocs,
    fieldSets,
    drivers,
    register,
    vehicles,
  ] = await Promise.all([
    rest("driver_documents?select=id,driver_id,document_type,status,file_url,licence_number,issuing_authority,expiry_date"),
    rest("vehicle_documents?select=id,vehicle_id,document_type,status,file_url,licence_number,issuing_authority,expiry_date"),
    rest("document_field_sets?select=document_id,driver_id,vehicle_id,document_type,layer,fields"),
    rest("drivers?select=id,first_name,last_name"),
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

  const docs: Array<Json & { entityType: string; vehicleId: string | null }> = [
    ...driverDocs.map((row) => ({ ...row, entityType: "driver_document", vehicleId: null as string | null })),
    ...vehicleDocs.map((row) => {
      const vehicle = vehicleById.get(String(row.vehicle_id));
      return {
        ...row,
        entityType: "vehicle_document",
        driver_id: vehicle?.driver_id || null,
        vehicleId: text(row.vehicle_id),
      };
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

  const evaluations = [];
  for (const doc of docs) {
    if (!doc.file_url) continue;
    const documentId = String(doc.id);
    const driverId = text(doc.driver_id);
    const vehicleId = text(doc.vehicleId);
    const vehicle = (vehicleId && vehicleById.get(vehicleId)) || (driverId && vehicleByDriver.get(driverId)) || null;
    const driver = driverId ? driverById.get(driverId) : null;
    const profile = driverId ? registerByDriver.get(driverId) : null;
    const ocrRow = layers.get(documentId)?.ocr_extracted;
    const ocr = fieldsOf(ocrRow);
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
        String(dl.expiry_date).slice(0, 10) >= "2026-12-30"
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
      driverAuthority: text(pco?.issuing_authority) || text(driverDocs.find((row) => String(row.driver_id) === driverId && row.document_type === "pco_licence")?.issuing_authority),
      vehicleAuthority: text(phv?.issuing_authority),
      vehiclePlate: text(vehicle?.license_plate),
      firstRegistrationDate: text(v5c?.first_registration_date),
      licenceGrantDate: text(phv?.grant_date),
      declaredVehicleYear: text(vehicle?.year),
      drivingLicenceSatisfiesIdentity: dlReady,
      today: "2026-12-30",
    };

    const evaluation = evaluateAutoApproval(context);
    evaluations.push({
      ...evaluation,
      status: context.status,
      template: context.template || "",
      authority: normalizeAuthorityLabel(context),
      hasOcr: Boolean(ocrRow),
      historicalConfirmed: Boolean(layers.get(documentId)?.admin_confirmed),
    });
  }

  const pending = evaluations.filter((row) => row.pending);
  const withOcr = evaluations.filter((row) => row.hasOcr);
  const pendingStructured = pending.filter((row) => row.hasOcr || row.lane !== "admin_decision" || !String(row.documentType).includes("photo"));

  const summary = {
    executedApprovals: 0,
    today: "30/12/2026",
    universe: {
      liveDocumentsWithFile: evaluations.length,
      withOcr: withOcr.length,
      pending: pending.length,
      pendingWithOcr: pending.filter((row) => row.hasOcr).length,
      photosPending: pending.filter((row) => String(row.documentType).includes("photo")).length,
    },
    pendingLanes: countBy(pending, (row) => row.lane),
    allLanes: countBy(evaluations, (row) => row.lane),
    ocrLanes: countBy(withOcr, (row) => row.lane),
    pendingAutoApprovable: pending.filter((row) => row.autoApprovable).length,
    pendingNeedAdmin: pending.filter((row) => row.lane === "admin_decision").length,
    pendingNeedDriver: pending.filter((row) => row.lane === "driver_action").length,
    pendingOptionalOrLimit: pending.filter((row) => row.lane === "optional_or_ocr_limitation").length,
    pendingAdminPhotos: pending.filter((row) => row.lane === "admin_decision" && String(row.documentType).includes("photo")).length,
    pendingAdminOcrLimitation: pending.filter(
      (row) => row.lane === "admin_decision" && row.reasons.some((reason) => /OCR limitation|could not be read|incomplete|missing/i.test(reason))
    ).length,
    pendingAdminRealExceptions: pending.filter(
      (row) =>
        row.lane === "admin_decision" &&
        !String(row.documentType).includes("photo") &&
        !row.reasons.some((reason) => /OCR limitation|could not be read|incomplete|missing/i.test(reason))
    ).length,
    ownerInterventionPending:
      pending.filter((row) => row.lane === "admin_decision").length,
    allOcrAutoApprovable: withOcr.filter((row) => row.autoApprovable).length,
    allOcrNeedAdmin: withOcr.filter((row) => row.lane === "admin_decision").length,
    officialOutstandingAmongAuto: evaluations.filter((row) => row.autoApprovable && row.officialVerificationOutstanding).length,
    pendingOfficialOutstanding: pending.filter((row) => row.officialVerificationOutstanding).length,
    historicalConfirmedNotUsedAsTruth: evaluations.filter((row) => row.historicalConfirmed).length,
    byTypePending: Object.fromEntries(
      [...new Set(pending.map((row) => row.documentType))].sort().map((type) => {
        const rows = pending.filter((row) => row.documentType === type);
        return [
          type,
          {
            total: rows.length,
            autoApprovable: rows.filter((row) => row.autoApprovable).length,
            autoNormalize: rows.filter((row) => row.lane === "auto_normalize").length,
            driver: rows.filter((row) => row.lane === "driver_action").length,
            admin: rows.filter((row) => row.lane === "admin_decision").length,
            optional: rows.filter((row) => row.lane === "optional_or_ocr_limitation").length,
          },
        ];
      })
    ),
    byTypeAllOcr: Object.fromEntries(
      [...new Set(withOcr.map((row) => row.documentType))].sort().map((type) => {
        const rows = withOcr.filter((row) => row.documentType === type);
        return [
          type,
          {
            total: rows.length,
            autoApprovable: rows.filter((row) => row.autoApprovable).length,
            driver: rows.filter((row) => row.lane === "driver_action").length,
            admin: rows.filter((row) => row.lane === "admin_decision").length,
            optional: rows.filter((row) => row.lane === "optional_or_ocr_limitation").length,
          },
        ];
      })
    ),
    byAuthorityOcr: Object.fromEntries(
      [...new Set(withOcr.map((row) => row.authority))].sort().map((authority) => {
        const rows = withOcr.filter((row) => row.authority === authority);
        return [
          authority,
          {
            total: rows.length,
            autoApprovable: rows.filter((row) => row.autoApprovable).length,
            admin: rows.filter((row) => row.lane === "admin_decision").length,
            driver: rows.filter((row) => row.lane === "driver_action").length,
          },
        ];
      })
    ),
    topPendingAdminReasons: Object.entries(
      countBy(
        pending.filter((row) => row.lane === "admin_decision").flatMap((row) => row.reasons),
        (reason) => reason
      )
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12),
    topOcrAdminReasons: Object.entries(
      countBy(
        withOcr.filter((row) => row.lane === "admin_decision").flatMap((row) => row.reasons),
        (reason) => reason
      )
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15),
    topOcrDriverReasons: Object.entries(
      countBy(
        withOcr.filter((row) => row.lane === "driver_action").flatMap((row) => row.reasons),
        (reason) => reason
      )
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12),
    note: "Dry-run only. No document was approved. Historical confirmations were not treated as ground truth.",
    unusedPendingStructuredHint: pendingStructured.length,
  };

  console.log(JSON.stringify(summary, null, 2));
}

function normalizeAuthorityLabel(context: AutoApprovalContext) {
  const raw = context.ocrFields.issuing_authority || context.driverAuthority || context.vehicleAuthority || "";
  const value = String(raw);
  if (/tfl|transport for london/i.test(value)) return "TfL";
  if (/hertsmere/i.test(value)) return "Hertsmere";
  if (/castle point/i.test(value)) return "Castle Point";
  if (/surrey heath/i.test(value)) return "Surrey Heath";
  if (/reigate/i.test(value)) return "Reigate and Banstead";
  if (!value) return "missing";
  return "other_or_unclear";
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
