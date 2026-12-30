import {
  REQUIRED_DRIVER_DOC_TYPES,
  REQUIRED_VEHICLE_PAPER_TYPES,
  REQUIRED_VEHICLE_PHOTO_TYPES,
} from "@/lib/features/drivers/compliance.utils";
import { photoSlotSatisfiedByTypes } from "./photo-slots";

type QueryClient = {
  from: (table: string) => any;
};

export type MissingDocumentRow = {
  id: string;
  driver_id: string | null;
  vehicle_id: string | null;
  document_type: string;
  status: "missing";
  expiry_date: null;
  entity_type: "driver_document" | "vehicle_document";
  driver_name: string | null;
  driver_phone: string | null;
  vehicle_plate: string | null;
};

export async function listMissingDocumentRows(
  client: QueryClient,
  driverIds: string[],
  vehicleIds: string[]
): Promise<MissingDocumentRow[]> {
  if (driverIds.length === 0 && vehicleIds.length === 0) return [];

  const [{ data: drivers }, { data: vehicles }, { data: driverDocs }, { data: vehicleDocs }] =
    await Promise.all([
      driverIds.length
        ? client
            .from("drivers")
            .select("id, first_name, last_name, phone, profile_photo_url")
            .in("id", driverIds)
            .is("deleted_at", null)
        : Promise.resolve({ data: [] }),
      vehicleIds.length
        ? client
            .from("vehicles")
            .select("id, driver_id, license_plate")
            .in("id", vehicleIds)
            .is("deleted_at", null)
        : Promise.resolve({ data: [] }),
      driverIds.length
        ? client.from("driver_documents").select("driver_id, document_type").in("driver_id", driverIds)
        : Promise.resolve({ data: [] }),
      vehicleIds.length
        ? client.from("vehicle_documents").select("vehicle_id, document_type").in("vehicle_id", vehicleIds)
        : Promise.resolve({ data: [] }),
    ]);

  const driverName = new Map<string, { name: string; phone: string | null; profilePhotoUrl: string | null }>();
  for (const driver of drivers || []) {
    driverName.set(driver.id, {
      name: `${driver.first_name || ""} ${driver.last_name || ""}`.trim() || "Driver",
      phone: driver.phone || null,
      profilePhotoUrl: driver.profile_photo_url || null,
    });
  }

  const presentDriver = new Set(
    (driverDocs || []).map((row: { driver_id: string; document_type: string }) => `${row.driver_id}:${row.document_type}`)
  );
  const vehicleTypesById = new Map<string, string[]>();
  for (const row of vehicleDocs || []) {
    const list = vehicleTypesById.get(row.vehicle_id) || [];
    list.push(row.document_type);
    vehicleTypesById.set(row.vehicle_id, list);
  }
  const presentVehicle = new Set(
    (vehicleDocs || []).map((row: { vehicle_id: string; document_type: string }) => `${row.vehicle_id}:${row.document_type}`)
  );

  const rows: MissingDocumentRow[] = [];
  for (const driver of drivers || []) {
    const contact = driverName.get(driver.id);
    if (!contact?.profilePhotoUrl) {
      rows.push({
        id: `missing-driver-${driver.id}-profile_photo`,
        driver_id: driver.id,
        vehicle_id: null,
        document_type: "profile_photo",
        status: "missing",
        expiry_date: null,
        entity_type: "driver_document",
        driver_name: contact?.name || null,
        driver_phone: contact?.phone || null,
        vehicle_plate: null,
      });
    }
    for (const type of REQUIRED_DRIVER_DOC_TYPES) {
      if (presentDriver.has(`${driver.id}:${type}`)) continue;
      rows.push({
        id: `missing-driver-${driver.id}-${type}`,
        driver_id: driver.id,
        vehicle_id: null,
        document_type: type,
        status: "missing",
        expiry_date: null,
        entity_type: "driver_document",
        driver_name: contact?.name || null,
        driver_phone: contact?.phone || null,
        vehicle_plate: null,
      });
    }
  }

  for (const vehicle of vehicles || []) {
    const contact = vehicle.driver_id ? driverName.get(vehicle.driver_id) : null;
    for (const type of [...REQUIRED_VEHICLE_PAPER_TYPES, ...REQUIRED_VEHICLE_PHOTO_TYPES]) {
      const types = vehicleTypesById.get(vehicle.id) || [];
      const photoPresent = (REQUIRED_VEHICLE_PHOTO_TYPES as readonly string[]).includes(type)
        ? photoSlotSatisfiedByTypes(types, type)
        : presentVehicle.has(`${vehicle.id}:${type}`);
      if (photoPresent) continue;
      rows.push({
        id: `missing-vehicle-${vehicle.id}-${type}`,
        driver_id: vehicle.driver_id || null,
        vehicle_id: vehicle.id,
        document_type: type,
        status: "missing",
        expiry_date: null,
        entity_type: "vehicle_document",
        driver_name: contact?.name || null,
        driver_phone: contact?.phone || null,
        vehicle_plate: vehicle.license_plate || null,
      });
    }
  }

  return rows;
}

export function documentMatchesSearch(
  doc: {
    driver_name?: string | null;
    driver_phone?: string | null;
    driver_email?: string | null;
    vehicle_plate?: string | null;
    vehicle_model?: string | null;
    vehicle_license?: string | null;
    document_type?: string | null;
    licence_number?: string | null;
  },
  needle: string
) {
  const q = needle.toLowerCase();
  return [
    doc.driver_name,
    doc.driver_phone,
    doc.driver_email,
    doc.vehicle_plate,
    doc.vehicle_model,
    doc.vehicle_license,
    doc.document_type,
    doc.licence_number,
  ].some((value) => String(value || "").toLowerCase().includes(q));
}
