import {
  DRIVER_DOC_LABELS,
  REQUIRED_DRIVER_DOC_TYPES,
  REQUIRED_VEHICLE_PAPER_TYPES,
  REQUIRED_VEHICLE_PHOTO_TYPES,
  VEHICLE_DOC_LABELS,
} from "@/lib/features/drivers/compliance.utils";
import { expiryState } from "./expiry";
import type { DocumentComplianceRecord, MotOperatorDue } from "./types";
import { londonToday } from "@/lib/compliance/mot-due";

export type NotifyDocumentRow = {
  document_type: string;
  status?: string | null;
  expiry_date?: string | null;
  file_url?: string | null;
  vehicle_id?: string | null;
};

export type NotifyVehicleRow = {
  id: string;
  license_plate?: string | null;
};

export type DriverNotifyItem = {
  key: string;
  message: string;
};

function labelFor(documentType: string) {
  return DRIVER_DOC_LABELS[documentType] || VEHICLE_DOC_LABELS[documentType] || documentType.replace(/_/g, " ");
}

function fieldValue(
  record: DocumentComplianceRecord | undefined,
  key: string
) {
  const field = record?.fields.find((item) => item.key === key);
  return field?.declared || field?.extracted || null;
}

function hasFile(doc: NotifyDocumentRow | undefined) {
  return Boolean(doc?.file_url);
}

function pushDocIssue(
  items: DriverNotifyItem[],
  input: {
    key: string;
    label: string;
    doc?: NotifyDocumentRow;
  }
) {
  if (!hasFile(input.doc)) {
    items.push({
      key: input.key,
      message: `${input.label} is missing. Please upload a clear copy.`,
    });
    return;
  }
  if (input.doc?.status === "rejected") {
    items.push({
      key: input.key,
      message: `${input.label} was rejected. Please upload a clear copy.`,
    });
    return;
  }
  if (expiryState(input.doc?.expiry_date, input.doc?.status) === "expired") {
    items.push({
      key: input.key,
      message: `${input.label} has expired. Please upload the renewed document.`,
    });
  }
}

export function collectDriverNotifyItems(input: {
  driverDocuments: NotifyDocumentRow[];
  vehicles: NotifyVehicleRow[];
  vehicleDocuments: NotifyDocumentRow[];
  v5cRecords?: DocumentComplianceRecord[];
  motDueByVehicle?: Record<string, Pick<MotOperatorDue, "complianceDue" | "exempt" | "needsDateCheck"> | null>;
}): DriverNotifyItem[] {
  const items: DriverNotifyItem[] = [];
  const driverByType = new Map(input.driverDocuments.map((doc) => [doc.document_type, doc]));

  for (const type of REQUIRED_DRIVER_DOC_TYPES) {
    pushDocIssue(items, {
      key: `driver-${type}`,
      label: labelFor(type),
      doc: driverByType.get(type),
    });
  }

  if (input.vehicles.length === 0) {
    items.push({
      key: "no-vehicle",
      message: "No vehicle is recorded. Please add the vehicle and upload PHV licence, MOT, insurance, V5C and vehicle photos.",
    });
    return items;
  }

  const vehicleDocsByKey = new Map(
    input.vehicleDocuments.map((doc) => [`${doc.vehicle_id}:${doc.document_type}`, doc])
  );

  for (const vehicle of input.vehicles) {
    const plate = vehicle.license_plate ? ` (${vehicle.license_plate})` : "";
    const motDue = input.motDueByVehicle?.[vehicle.id];
    for (const type of [...REQUIRED_VEHICLE_PAPER_TYPES, ...REQUIRED_VEHICLE_PHOTO_TYPES]) {
      if (type === "mot_certificate" && motDue?.exempt) continue;
      const doc = vehicleDocsByKey.get(`${vehicle.id}:${type}`);
      if (type === "mot_certificate" && motDue && hasFile(doc) && doc?.status !== "rejected") {
        if (motDue.complianceDue && motDue.complianceDue < londonToday()) {
          items.push({
            key: `vehicle-${vehicle.id}-${type}`,
            message: `${labelFor(type)}${plate} is due under the operator MOT rule. Please upload the renewed MOT certificate.`,
          });
        }
        continue;
      }
      pushDocIssue(items, {
        key: `vehicle-${vehicle.id}-${type}`,
        label: `${labelFor(type)}${plate}`,
        doc,
      });
    }

    const v5c = vehicleDocsByKey.get(`${vehicle.id}:v5c_logbook`);
    if (!hasFile(v5c)) continue;
    const record = (input.v5cRecords || []).find(
      (item) => item.documentType === "v5c_logbook" && item.vehicleId === vehicle.id
    );
    if (!record) continue;
    const keeperName = fieldValue(record, "keeper_name");
    const keeperAddress = fieldValue(record, "keeper_address");
    const extractedVehiclePage = record.fields.some(
      (field) =>
        ["vehicle_registration", "vehicle_make", "vehicle_model", "vehicle_colour"].includes(field.key) &&
        Boolean(field.extracted)
    );
    if (extractedVehiclePage && (!keeperName || !keeperAddress)) {
      const missing = [
        !keeperName ? "registered keeper name" : null,
        !keeperAddress ? "registered keeper address" : null,
      ].filter(Boolean);
      items.push({
        key: `vehicle-${vehicle.id}-v5c-owner`,
        message: `V5C logbook${plate}: the vehicle page is received, but the ${missing.join(" and ")} page is missing. Please upload the V5C page showing the registered keeper name and address.`,
      });
    }
  }

  return items;
}

export function firstNameFromDriverName(driverName: string | null | undefined) {
  const first = String(driverName || "").trim().split(/\s+/)[0];
  return first || "there";
}

export function buildDriverWhatsAppMessage(input: {
  driverName: string | null | undefined;
  items: DriverNotifyItem[];
}) {
  const name = firstNameFromDriverName(input.driverName);
  if (input.items.length === 0) {
    return [
      `Hello ${name},`,
      "",
      "We are reviewing your Vantage Lane documents. Please check the Driver App if we need anything else.",
      "",
      "Thank you,",
      "Vantage Lane",
    ].join("\n");
  }

  return [
    `Hello ${name},`,
    "",
    "Please upload or complete the following for Vantage Lane:",
    "",
    ...input.items.map((item) => `- ${item.message}`),
    "",
    "Thank you,",
    "Vantage Lane",
  ].join("\n");
}

export function v5cRecordsFromExtractionRows(
  rows: Array<{
    driver_id?: string;
    vehicle_id?: string | null;
    document_type?: string;
    declared_fields?: Record<string, unknown> | null;
    extracted_fields?: Record<string, unknown> | null;
  }>,
  driverId: string
): DocumentComplianceRecord[] {
  return rows
    .filter((row) => row.driver_id === driverId && row.document_type === "v5c_logbook")
    .map((row) => {
      const declared = row.declared_fields || {};
      const extracted = row.extracted_fields || {};
      const keys = ["vehicle_registration", "vehicle_make", "vehicle_model", "keeper_name", "keeper_address"];
      return {
        entityType: "vehicle_document",
        documentId: null,
        documentType: "v5c_logbook",
        driverId,
        vehicleId: row.vehicle_id ? String(row.vehicle_id) : null,
        status: null,
        fileUrl: "present",
        mimeType: null,
        declaredExpiry: null,
        fields: keys.map((key) => ({
          key,
          label: key,
          declared: declared[key] ? String(declared[key]) : null,
          extracted: extracted[key] ? String(extracted[key]) : null,
          confirmed: null,
          official: null,
          matchStatus: "not_checked" as const,
        })),
        adminConfirmed: false,
        confirmedAt: null,
        officialStatus: null,
        lastVerificationDate: null,
        extractedAt: null,
        sourceDocumentId: null,
        ocrConfidence: null,
      };
    });
}
