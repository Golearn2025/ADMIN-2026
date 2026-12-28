export const APPROVED_VEHICLE_COLORS = [
  { id: "black", name: "Black", hex: "#000000" },
  { id: "white", name: "White", hex: "#FFFFFF" },
  { id: "silver", name: "Silver", hex: "#C0C0C0" },
  { id: "grey", name: "Grey", hex: "#808080" },
  { id: "blue", name: "Blue", hex: "#2563EB" },
  { id: "green", name: "Green", hex: "#16A34A" },
  { id: "brown", name: "Brown", hex: "#92400E" },
  { id: "champagne", name: "Champagne", hex: "#F7E7CE" },
  { id: "red", name: "Red", hex: "#DC2626" },
] as const;

export type ApprovedVehicleColorId = (typeof APPROVED_VEHICLE_COLORS)[number]["id"];

const COLOR_ALIASES: Record<string, ApprovedVehicleColorId> = {
  black: "black",
  white: "white",
  silver: "silver",
  grey: "grey",
  gray: "grey",
  blue: "blue",
  green: "green",
  brown: "brown",
  champagne: "champagne",
  red: "red",
};

export const VEHICLE_COLOR_LABELS: Record<string, string> = Object.fromEntries(
  APPROVED_VEHICLE_COLORS.map((color) => [color.id, color.name])
);

export function normalizeVehicleColorId(value: string | null | undefined): ApprovedVehicleColorId | null {
  if (!value) return null;
  const key = value.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (COLOR_ALIASES[key]) return COLOR_ALIASES[key];
  if (key === "dark grey" || key === "dark gray" || key === "light grey" || key === "light gray") {
    return "grey";
  }
  return COLOR_ALIASES[key.replace(/\s+/g, "")] ?? null;
}

export function vehicleColorLabel(value: string | null | undefined): string {
  const normalized = normalizeVehicleColorId(value);
  if (normalized) return VEHICLE_COLOR_LABELS[normalized];
  return value?.trim() || "—";
}

export type ColorComparisonResult = "match" | "review" | "unknown";

export function compareDeclaredColorToEvidence(
  declared: string | null | undefined,
  evidence: string | null | undefined
): ColorComparisonResult {
  const declaredId = normalizeVehicleColorId(declared);
  const evidenceId = normalizeVehicleColorId(evidence);
  if (!declaredId || !evidenceId) return "unknown";
  return declaredId === evidenceId ? "match" : "review";
}
