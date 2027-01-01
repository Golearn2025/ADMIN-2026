import { vehicleMatchesCommercialCatalogue } from "@/lib/vehicles/catalog";

const COMPATIBLE_MODEL_GROUPS = [["bmw-7-series", "bmw-i7"]] as const;

export { vehicleMatchesCommercialCatalogue };

export function modelsAreCompatible(requestedModelId: string | null | undefined, vehicleModelId: string | null | undefined): boolean {
  if (!requestedModelId) return true;
  if (!vehicleModelId) return false;
  if (requestedModelId === vehicleModelId) return true;
  return COMPATIBLE_MODEL_GROUPS.some(
    (group) => group.includes(requestedModelId as never) && group.includes(vehicleModelId as never)
  );
}

export function vehicleMatchesBooking(input: {
  requestedModelId?: string | null;
  requestedCategoryId?: string | null;
  vehicleModelId?: string | null;
  vehicleCategoryId?: string | null;
}): boolean {
  if (!vehicleMatchesCommercialCatalogue({ modelId: input.vehicleModelId, categoryId: input.vehicleCategoryId })) {
    return false;
  }
  if (input.requestedModelId) return modelsAreCompatible(input.requestedModelId, input.vehicleModelId);
  if (input.requestedCategoryId) return input.vehicleCategoryId === input.requestedCategoryId;
  return true;
}
