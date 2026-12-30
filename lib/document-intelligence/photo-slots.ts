/**
 * Phase 4 vehicle photograph slots: Front / Rear / Side / Interior.
 * Legacy interior_front / interior_rear remain valid interior evidence.
 * Interior photographs are never treated as Side.
 */

export const REQUIRED_VEHICLE_PHOTO_SLOTS = [
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_exterior_side",
  "vehicle_photo_interior",
] as const;

export type RequiredVehiclePhotoSlot = (typeof REQUIRED_VEHICLE_PHOTO_SLOTS)[number];

export const LEGACY_INTERIOR_PHOTO_TYPES = [
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
] as const;

export const VEHICLE_PHOTO_SLOT_LABELS: Record<string, string> = {
  vehicle_photo_exterior_front: "Exterior Front Photo",
  vehicle_photo_exterior_rear: "Exterior Rear Photo",
  vehicle_photo_exterior_side: "Exterior Side Photo",
  vehicle_photo_interior: "Interior Photo",
  vehicle_photo_interior_front: "Interior Front Photo",
  vehicle_photo_interior_rear: "Interior Rear Photo",
};

const INTERIOR_ALIASES = [
  "vehicle_photo_interior",
  ...LEGACY_INTERIOR_PHOTO_TYPES,
] as const;

export function aliasesForPhotoSlot(slot: string): string[] {
  if (slot === "vehicle_photo_interior") return [...INTERIOR_ALIASES];
  return [slot];
}

export function isLegacyInteriorPhotoType(documentType: string): boolean {
  return (LEGACY_INTERIOR_PHOTO_TYPES as readonly string[]).includes(documentType);
}

export function isVehiclePhotographType(documentType: string): boolean {
  return (
    (REQUIRED_VEHICLE_PHOTO_SLOTS as readonly string[]).includes(documentType) ||
    isLegacyInteriorPhotoType(documentType)
  );
}

export function photoSlotForDocumentType(documentType: string): RequiredVehiclePhotoSlot | null {
  if (documentType === "vehicle_photo_exterior_front") return "vehicle_photo_exterior_front";
  if (documentType === "vehicle_photo_exterior_rear") return "vehicle_photo_exterior_rear";
  if (documentType === "vehicle_photo_exterior_side") return "vehicle_photo_exterior_side";
  if (documentType === "vehicle_photo_interior" || isLegacyInteriorPhotoType(documentType)) {
    return "vehicle_photo_interior";
  }
  return null;
}

export function findDocumentForPhotoSlot<T extends { document_type: string | null }>(
  documents: T[],
  slot: string
): T | undefined {
  for (const alias of aliasesForPhotoSlot(slot)) {
    const match = documents.find((item) => item.document_type === alias);
    if (match) return match;
  }
  return undefined;
}

export function photoSlotSatisfiedByTypes(types: Iterable<string>, slot: string): boolean {
  const present = new Set(types);
  return aliasesForPhotoSlot(slot).some((alias) => present.has(alias));
}

export function unmatchedLegacyInteriorDocuments<T extends { document_type: string }>(
  documents: T[],
  used: Set<string>
): T[] {
  return documents.filter(
    (item) => isLegacyInteriorPhotoType(item.document_type) && !used.has(item.document_type)
  );
}
