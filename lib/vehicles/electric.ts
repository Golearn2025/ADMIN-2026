import { VEHICLE_MODELS } from "./catalog";

export const FULL_ELECTRIC_MODEL_IDS = [
  "bmw-i5",
  "bmw-i7",
  "mercedes-eqe",
  "mercedes-eqs",
  "mercedes-eqv",
] as const;

const FULL_ELECTRIC_MODEL_ID_SET = new Set<string>(FULL_ELECTRIC_MODEL_IDS);

export function isCatalogFullyElectric(modelId: string | null | undefined): boolean {
  if (!modelId) return false;
  const model = VEHICLE_MODELS.find((item) => item.id === modelId);
  return model?.is_electric === true && FULL_ELECTRIC_MODEL_ID_SET.has(modelId);
}

export function isHybridOrPlugInFuel(fuelType: string | null | undefined): boolean {
  if (!fuelType) return false;
  const value = fuelType.trim().toLowerCase();
  return (
    value.includes("hybrid") ||
    value.includes("plug-in") ||
    value.includes("plugin") ||
    value.includes("phev")
  );
}

export function classifyFullyElectric(input: {
  modelId?: string | null;
  fuelType?: string | null;
}): { fullyElectric: boolean; source: "catalog" | "verified-fuel" | "hybrid-excluded" | "unknown" } {
  if (isHybridOrPlugInFuel(input.fuelType)) {
    return { fullyElectric: false, source: "hybrid-excluded" };
  }
  if (input.fuelType) {
    const fuel = input.fuelType.trim().toLowerCase();
    if (fuel === "electric" || fuel === "electricity" || fuel === "battery electric") {
      return { fullyElectric: true, source: "verified-fuel" };
    }
  }
  if (isCatalogFullyElectric(input.modelId)) {
    return { fullyElectric: true, source: "catalog" };
  }
  if (input.modelId) {
    return { fullyElectric: false, source: "catalog" };
  }
  return { fullyElectric: false, source: "unknown" };
}
