import type { DriverDocument, VehicleDocument } from "@/lib/features/drivers/drivers.types";
import { findDocumentForPhotoSlot } from "@/lib/document-intelligence/photo-slots";
import type { DocumentComplianceRecord } from "@/lib/document-intelligence/types";
import {
  DRIVER_DOCUMENT_ORDER,
  VEHICLE_DOCUMENT_ORDER,
  VEHICLE_PHOTO_ORDER,
  fallbackComplianceRecord,
} from "@/lib/features/documents/document-display";

function findCompliance(
  records: DocumentComplianceRecord[],
  documentId: string | null,
  documentType: string,
  vehicleId?: string | null
) {
  return records.find(
    (item) =>
      item.documentType === documentType &&
      (documentId ? item.documentId === documentId : true) &&
      (vehicleId ? item.vehicleId === vehicleId : true)
  );
}

export function recordForDocument(input: {
  driverId: string;
  compliance: DocumentComplianceRecord[];
  document?: DriverDocument | VehicleDocument | null;
  documentType: string;
  entityType: DocumentComplianceRecord["entityType"];
  vehicleId?: string | null;
  fileUrl?: string | null;
  status?: string | null;
  expiryDate?: string | null;
}): DocumentComplianceRecord {
  const documentId =
    input.document && !input.document.id.startsWith("missing-") ? input.document.id : null;
  const existing = findCompliance(input.compliance, documentId, input.documentType, input.vehicleId);
  if (existing) return existing;
  return fallbackComplianceRecord({
    driverId: input.driverId,
    documentId,
    documentType: input.documentType,
    entityType: input.entityType,
    vehicleId: input.vehicleId,
    status: input.document?.status || input.status || "missing",
    fileUrl: input.document?.file_url || input.fileUrl || null,
    expiryDate: input.document?.expiry_date || input.expiryDate || null,
  });
}

export function buildDriverReviewQueue(input: {
  driverId: string;
  compliance: DocumentComplianceRecord[];
  driverDocuments: DriverDocument[];
  vehicleDocuments: VehicleDocument[];
  selectedVehicleId: string | null;
  profilePhotoUrl: string | null;
  profilePhotoStatus: string | null;
}): DocumentComplianceRecord[] {
  const queue: DocumentComplianceRecord[] = [];
  queue.push(
    recordForDocument({
      driverId: input.driverId,
      compliance: input.compliance,
      documentType: "profile_photo",
      entityType: "driver_document",
      fileUrl: input.profilePhotoUrl,
      status: input.profilePhotoStatus,
    })
  );

  for (const type of DRIVER_DOCUMENT_ORDER) {
    if (type === "profile_photo") continue;
    const doc = input.driverDocuments.find((item) => item.document_type === type) || null;
    queue.push(
      recordForDocument({
        driverId: input.driverId,
        compliance: input.compliance,
        document: doc,
        documentType: type,
        entityType: "driver_document",
      })
    );
  }

  if (input.selectedVehicleId) {
    const vehicleDocs = input.vehicleDocuments.filter((item) => item.vehicle_id === input.selectedVehicleId);
    for (const type of [...VEHICLE_DOCUMENT_ORDER, ...VEHICLE_PHOTO_ORDER]) {
      const doc =
        (VEHICLE_PHOTO_ORDER as readonly string[]).includes(type)
          ? findDocumentForPhotoSlot(vehicleDocs, type) || null
          : vehicleDocs.find((item) => item.document_type === type) || null;
      if (type === "hire_agreement" && !doc) continue;
      queue.push(
        recordForDocument({
          driverId: input.driverId,
          compliance: input.compliance,
          document: doc,
          documentType: type,
          entityType: "vehicle_document",
          vehicleId: input.selectedVehicleId,
        })
      );
    }
  }

  return queue;
}
