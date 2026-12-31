import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { evaluateAutoApproval, type AutoApprovalContext } from "../lib/document-intelligence/auto-approval-evaluator";
import { evaluateOperationalCompliance, type OperationalDocument } from "../lib/compliance/operational-engine";
import { looksUnreadable, normalizeDateValue, normalizeRegistration, normaliseComparable } from "../lib/document-intelligence/normalize";
import { normalizeIdentity } from "../lib/document-intelligence/auto-review";
import { authorityMatchStatus, normalizeLicenceAuthority } from "../lib/document-intelligence/authority";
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

function iso(value: string | null | undefined) {
  if (!value) return null;
  return normalizeDateValue(value) || (/^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);
}

function present(fields: StructuredFields, key: string) {
  const value = fields[key];
  return Boolean(value && String(value).trim() && !looksUnreadable(String(value)));
}

async function main() {
  loadEnv();
  const [
    driverDocs,
    vehicleDocs,
    fieldSets,
    drivers,
    register,
    extended,
    vehicles,
    compliance,
    profiles,
  ] = await Promise.all([
    rest("driver_documents?select=id,driver_id,document_type,status,file_url,licence_number,issuing_authority,expiry_date"),
    rest("vehicle_documents?select=id,vehicle_id,document_type,status,file_url,licence_number,issuing_authority,expiry_date"),
    rest("document_field_sets?select=document_id,driver_id,vehicle_id,document_type,layer,fields"),
    rest("drivers?select=id,status,first_name,last_name,email,phone,driver_code,profile_photo_status"),
    rest("compliance_driver_register?select=driver_id,date_of_birth,address,postcode"),
    rest("driver_profile_extended?select=driver_id,date_of_birth,home_address,deleted_at"),
    rest("vehicles?select=id,driver_id,license_plate,year"),
    rest("driver_compliance_v3?select=driver_id,can_receive_jobs,compliance_status"),
    rest("chauffeur_profiles?select=driver_id,current_status"),
  ]);

  const driverById = new Map(drivers.map((row) => [String(row.id), row]));
  const registerByDriver = new Map(register.map((row) => [String(row.driver_id), row]));
  const extendedByDriver = new Map(extended.filter((row) => !row.deleted_at).map((row) => [String(row.driver_id), row]));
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
      return { ...row, entityType: "vehicle_document", driver_id: vehicle?.driver_id || null, vehicleId: text(row.vehicle_id) };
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
    const confirmedKeys = Object.keys(confirmed).filter((key) => !key.startsWith("_") && confirmed[key]);
    const contradictions = confirmedKeys.filter((key) => {
      const ocrValue = ocr[key];
      if (!ocrValue || !confirmed[key]) return false;
      const left = key === "licence_number" ? normalizeIdentity(confirmed[key]) : normaliseComparable(confirmed[key], key);
      const right = key === "licence_number" ? normalizeIdentity(ocrValue) : normaliseComparable(ocrValue, key);
      return Boolean(left && right && left !== right);
    });
    evaluations.push({
      documentId,
      driverCode: text(driver?.driver_code) || "UNCODED",
      documentType: context.documentType,
      entityType: doc.entityType,
      status: context.status,
      pending: evaluation.pending,
      lane: evaluation.lane,
      autoApprovable: evaluation.autoApprovable,
      officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
      reasons: evaluation.reasons,
      historicalConfirmed: Boolean(layers.get(documentId)?.admin_confirmed),
      contradictions,
      template: context.template,
      checks: individualChecks(context),
    });
  }

  const pendingAuto = evaluations.filter((row) => row.pending && row.autoApprovable);
  const optionalPending = evaluations.filter((row) => row.pending && row.lane === "optional_or_ocr_limitation");
  const ocrLimitPending = evaluations.filter(
    (row) =>
      row.pending &&
      (row.lane === "optional_or_ocr_limitation" ||
        row.reasons.some((reason) => /OCR limitation|could not be read|incomplete/i.test(reason)))
  );
  const passMatrix = evaluations.filter((row) => row.autoApprovable);
  const historical = evaluations.filter((row) => row.historicalConfirmed);
  const historicalContradictions = historical.filter((row) => row.contradictions.length);

  const submitted = new Set(
    profiles
      .filter((row) => ["SUBMITTED", "REVIEWED", "ACCEPTED"].includes(String(row.current_status || "").toUpperCase()))
      .map((row) => String(row.driver_id))
  );
  const complianceByDriver = new Map(compliance.map((row) => [String(row.driver_id), row]));

  const fleet = drivers.map((driver) => {
    const driverId = String(driver.id);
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
    const live = complianceByDriver.get(driverId);
    const legal = evaluated.reasons.filter((reason) => reason.legal || reason.scope === "driver" || reason.scope === "vehicle");
    const internal = evaluated.reasons.filter((reason) => reason.scope === "activation" || reason.remediableInternal);
    return {
      driverCode: text(driver.driver_code) || "UNCODED",
      accountStatus: text(driver.status),
      liveCanReceiveJobs: live?.can_receive_jobs === true,
      currentlyCompliant: evaluated.currentlyCompliant,
      activationReady: evaluated.eligibleForActivation,
      legalReasons: [...new Set(legal.map((reason) => reason.code))],
      internalReasons: [...new Set(internal.map((reason) => reason.code))],
      legalMessages: legal.map((reason) => reason.message),
      internalMessages: internal.map((reason) => reason.message),
    };
  });

  const liveReady = fleet.filter((row) => row.liveCanReceiveJobs);
  const lost = liveReady.filter((row) => !row.currentlyCompliant);
  const activationBlockers: Record<string, number> = {};
  for (const row of fleet) {
    for (const code of row.internalReasons) activationBlockers[code] = (activationBlockers[code] || 0) + 1;
  }

  console.log(
    JSON.stringify(
      {
        today: "30/12/2026",
        pendingAuto: pendingAuto.map((row) => ({
          documentId: row.documentId,
          driverCode: row.driverCode,
          documentType: row.documentType,
          entityType: row.entityType,
          lane: row.lane,
          officialVerificationOutstanding: row.officialVerificationOutstanding,
          reasons: row.reasons,
          checks: row.checks,
          allChecksPass: Object.values(row.checks).every(Boolean),
        })),
        pendingAutoCount: pendingAuto.length,
        pendingAutoAllPass: pendingAuto.every((row) => Object.values(row.checks).every(Boolean)),
        optionalAndOcrLimitPending: ocrLimitPending.map((row) => ({
          driverCode: row.driverCode,
          documentType: row.documentType,
          lane: row.lane,
          reasons: row.reasons,
          documentLikelyValid: row.lane === "optional_or_ocr_limitation" || /OCR limitation/i.test(row.reasons.join(" ")),
        })),
        optionalPendingCount: optionalPending.length,
        ocrLimitPendingCount: ocrLimitPending.length,
        matrixPass: {
          total: passMatrix.length,
          alreadyApproved: passMatrix.filter((row) => row.status === "approved").length,
          pending: passMatrix.filter((row) => row.status === "pending").length,
          otherStatus: passMatrix.filter((row) => row.status !== "approved" && row.status !== "pending").length,
          officialOutstanding: passMatrix.filter((row) => row.officialVerificationOutstanding).length,
          alreadyApprovedAndOfficialOutstanding: passMatrix.filter(
            (row) => row.status === "approved" && row.officialVerificationOutstanding
          ).length,
        },
        historical: {
          confirmedDocuments: historical.length,
          withContradictions: historicalContradictions.length,
          byType: Object.fromEntries(
            [...new Set(historicalContradictions.map((row) => row.documentType))].sort().map((type) => [
              type,
              historicalContradictions.filter((row) => row.documentType === type).length,
            ])
          ),
          sampleFields: Object.entries(
            historicalContradictions.reduce<Record<string, number>>((acc, row) => {
              for (const key of row.contradictions) acc[key] = (acc[key] || 0) + 1;
              return acc;
            }, {})
          )
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12),
        },
        activation: {
          activationReady: fleet.filter((row) => row.activationReady).length,
          currentlyCompliant: fleet.filter((row) => row.currentlyCompliant).length,
          blockers: Object.entries(activationBlockers)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 15),
        },
        liveReady: {
          total: liveReady.length,
          stillCompliant: liveReady.filter((row) => row.currentlyCompliant).length,
          lost: lost.length,
          lostDrivers: lost.map((row) => ({
            driverCode: row.driverCode,
            legalReasons: row.legalReasons,
            legalMessages: row.legalMessages,
            verify: row.legalReasons,
          })),
        },
      },
      null,
      2
    )
  );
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
    checks.profileSurname = !context.profileSurname || normaliseComparable(fields.surname || "", "surname") === normaliseComparable(context.profileSurname, "surname") || String(fields.surname || "").toUpperCase().includes(String(context.profileSurname).toUpperCase());
    checks.profileDob = !context.profileDateOfBirth || iso(fields.date_of_birth || null) === iso(context.profileDateOfBirth);
  }
  if (context.documentType === "phv_licence") {
    checks.licence = present(fields, "licence_number");
    checks.authority = present(fields, "issuing_authority");
    checks.plate = Boolean(context.vehiclePlate && fields.vehicle_registration && normalizeRegistration(fields.vehicle_registration) === normalizeRegistration(context.vehiclePlate));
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
    checks.plate = Boolean(context.vehiclePlate && fields.vehicle_registration && normalizeRegistration(fields.vehicle_registration) === normalizeRegistration(context.vehiclePlate));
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
    checks.plate = Boolean(context.vehiclePlate && fields.vehicle_registration && normalizeRegistration(fields.vehicle_registration) === normalizeRegistration(context.vehiclePlate));
    checks.make = present(fields, "vehicle_make");
    checks.model = present(fields, "vehicle_model");
    checks.colour = present(fields, "vehicle_colour");
    checks.firstRegistration = Boolean(iso(fields.first_registration_date || null));
    checks.pages = !context.exceptions.some((item) => item.category === "missing_page");
  }
  if (context.documentType === "pco_licence") {
    checks.licence = present(fields, "licence_number");
    checks.authority = ["TfL", "Hertsmere", "Castle Point", "Surrey Heath", "Reigate and Banstead", "Other"].includes(
      normalizeLicenceAuthority(fields.issuing_authority)
    );
    checks.expiry = Boolean(expiry && expiry >= today);
  }
  return checks;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
