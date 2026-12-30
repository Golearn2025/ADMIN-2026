/**
 * VL-DEC-005: the four original mandatory vehicle photographs.
 * Exterior Side is not required. Existing Side or generic Interior uploads are kept
 * as optional evidence and are never requested from drivers who already have 4/4.
 */

export const REQUIRED_VEHICLE_PHOTO_SLOTS = [
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
] as const;

export type RequiredVehiclePhotoSlot = (typeof REQUIRED_VEHICLE_PHOTO_SLOTS)[number];

export const OPTIONAL_VEHICLE_PHOTO_TYPES = [
  "vehicle_photo_exterior_side",
  "vehicle_photo_interior",
] as const;

export const VEHICLE_PHOTO_SLOT_LABELS: Record<string, string> = {
  vehicle_photo_exterior_front: "Exterior Front Photo",
  vehicle_photo_exterior_rear: "Exterior Rear Photo",
  vehicle_photo_interior_front: "Interior Front Photo",
  vehicle_photo_interior_rear: "Interior Rear Photo",
  vehicle_photo_exterior_side: "Exterior Side Photo",
  vehicle_photo_interior: "Interior Photo",
};

export function aliasesForPhotoSlot(slot: string): string[] {
  return [slot];
}

export function isOptionalVehiclePhotoType(documentType: string): boolean {
  return (OPTIONAL_VEHICLE_PHOTO_TYPES as readonly string[]).includes(documentType);
}

export function isVehiclePhotographType(documentType: string): boolean {
  return (
    (REQUIRED_VEHICLE_PHOTO_SLOTS as readonly string[]).includes(documentType) ||
    isOptionalVehiclePhotoType(documentType)
  );
}

export function photoSlotForDocumentType(documentType: string): RequiredVehiclePhotoSlot | null {
  if ((REQUIRED_VEHICLE_PHOTO_SLOTS as readonly string[]).includes(documentType)) {
    return documentType as RequiredVehiclePhotoSlot;
  }
  return null;
}

export function findDocumentForPhotoSlot<T extends { document_type: string | null }>(
  documents: T[],
  slot: string
): T | undefined {
  return documents.find((item) => item.document_type === slot);
}

export function photoSlotSatisfiedByTypes(types: Iterable<string>, slot: string): boolean {
  const present = new Set(types);
  return present.has(slot);
}

export function unmatchedOptionalVehiclePhotos<T extends { document_type: string }>(
  documents: T[],
  used: Set<string>
): T[] {
  return documents.filter(
    (item) => isOptionalVehiclePhotoType(item.document_type) && !used.has(item.document_type)
  );
}
