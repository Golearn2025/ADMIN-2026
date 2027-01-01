export const VEHICLE_CATEGORIES = [
  { id: "executive", label: "Executive" },
  { id: "luxury", label: "Luxury" },
  { id: "elite", label: "Elite" },
  { id: "suv", label: "SUV" },
  { id: "elite_suv", label: "Elite SUV" },
  { id: "mpv", label: "MPV" },
  { id: "jet", label: "Jet Class" },
  { id: "sprinter", label: "Sprinter" },
] as const;

export type VehicleCategoryId = (typeof VEHICLE_CATEGORIES)[number]["id"];

export const VEHICLE_MODELS = [
  { id: "mercedes-e-class", label: "Mercedes E-Class", category_id: "executive", is_electric: false },
  { id: "bmw-5-series", label: "BMW 5 Series", category_id: "executive", is_electric: false },
  { id: "mercedes-eqe", label: "Mercedes EQE", category_id: "executive", is_electric: true },
  { id: "mercedes-eqs", label: "Mercedes EQS", category_id: "executive", is_electric: true },
  { id: "bmw-i5", label: "BMW i5", category_id: "executive", is_electric: true },
  { id: "mercedes-s-class", label: "Mercedes S-Class", category_id: "luxury", is_electric: false },
  { id: "bmw-7-series", label: "BMW 7 Series", category_id: "luxury", is_electric: false },
  { id: "bmw-i7", label: "BMW i7", category_id: "luxury", is_electric: true },
  { id: "rolls-royce-ghost", label: "Rolls-Royce Ghost", category_id: "elite", is_electric: false },
  { id: "rolls-royce-phantom", label: "Rolls-Royce Phantom", category_id: "elite", is_electric: false },
  { id: "bentley-flying-spur", label: "Bentley Flying Spur", category_id: "elite", is_electric: false },
  { id: "mercedes-maybach-s-class", label: "Mercedes-Maybach S-Class", category_id: "elite", is_electric: false },
  { id: "range-rover", label: "Range Rover", category_id: "suv", is_electric: false },
  { id: "rolls-royce-cullinan", label: "Rolls-Royce Cullinan", category_id: "elite_suv", is_electric: false },
  { id: "bentley-bentayga", label: "Bentley Bentayga", category_id: "elite_suv", is_electric: false },
  { id: "mercedes-v-class", label: "Mercedes V-Class", category_id: "mpv", is_electric: false },
  { id: "mercedes-eqv", label: "Mercedes EQV", category_id: "mpv", is_electric: true },
  { id: "mercedes-jet-class", label: "Mercedes Jet Class", category_id: "jet", is_electric: false },
  { id: "mercedes-sprinter", label: "Mercedes Sprinter", category_id: "sprinter", is_electric: false },
] as const;

export const VEHICLE_CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  VEHICLE_CATEGORIES.map((category) => [category.id, category.label])
);

export const VEHICLE_MODEL_LABELS: Record<string, string> = Object.fromEntries(
  VEHICLE_MODELS.map((model) => [model.id, model.label])
);

export function vehicleMatchesCommercialCatalogue(input: {
  modelId?: string | null;
  categoryId?: string | null;
}): boolean {
  if (!input.modelId || !input.categoryId) return false;
  const model = VEHICLE_MODELS.find((item) => item.id === input.modelId);
  return Boolean(model && model.category_id === input.categoryId);
}

export const VEHICLE_MODELS_BY_CATEGORY: Record<string, { id: string; label: string }[]> =
  VEHICLE_CATEGORIES.reduce(
    (acc, category) => {
      acc[category.id] = VEHICLE_MODELS.filter((model) => model.category_id === category.id).map(
        (model) => ({ id: model.id, label: model.label })
      );
      return acc;
    },
    {} as Record<string, { id: string; label: string }[]>
  );
