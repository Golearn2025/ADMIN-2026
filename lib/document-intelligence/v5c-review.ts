import { VEHICLE_CATEGORY_LABELS, VEHICLE_MODELS } from "@/lib/vehicles/catalog";
import { isCatalogFullyElectric } from "@/lib/vehicles/electric";
import { compareVrm } from "@/lib/vehicles/vrm";
import { normaliseComparable } from "./normalize";
import type { FieldValue } from "./types";

export type VehicleIdentityContext = {
  plate?: string | null;
  make?: string | null;
  model?: string | null;
  modelId?: string | null;
  year?: number | null;
  colour?: string | null;
  firstRegistrationDate?: string | null;
};

export type V5cDiscrepancy = {
  code: string;
  message: string;
  fieldKey: string | null;
};

function same(left: FieldValue | string | number | null | undefined, right: FieldValue | string | number | null | undefined, key?: string) {
  const a = normaliseComparable(left == null ? null : String(left), key);
  const b = normaliseComparable(right == null ? null : String(right), key);
  return Boolean(a && b && a === b);
}

export function catalogueMatch(make?: string | null, model?: string | null) {
  const haystack = `${make || ""} ${model || ""}`.toLowerCase();
  return (
    VEHICLE_MODELS.find((item) => haystack.includes(item.label.toLowerCase())) ||
    VEHICLE_MODELS.find((item) => model && item.label.toLowerCase().includes(String(model).toLowerCase())) ||
    null
  );
}

export function derivedCommercialCategory(make?: string | null, model?: string | null) {
  const match = catalogueMatch(make, model);
  if (!match) return null;
  return {
    modelId: match.id,
    modelLabel: match.label,
    categoryId: match.category_id,
    categoryLabel: VEHICLE_CATEGORY_LABELS[match.category_id] || match.category_id,
    electric: match.is_electric,
    printedOnV5c: false as const,
  };
}

export function reviewV5cIdentity(input: {
  v5c: Record<string, string | null | undefined>;
  declared: VehicleIdentityContext;
  phv?: Record<string, string | null | undefined>;
  mot?: Record<string, string | null | undefined>;
  insurance?: Record<string, string | null | undefined>;
  driverName?: string | null;
}) {
  const discrepancies: V5cDiscrepancy[] = [];
  const registration = input.v5c.vehicle_registration || null;
  const make = input.v5c.vehicle_make || null;
  const model = input.v5c.vehicle_model || null;
  const colour = input.v5c.vehicle_colour || null;
  const firstRegistration = input.v5c.first_registration_date || null;
  const manufactureYear = input.v5c.year_of_manufacture || null;
  const fuel = input.v5c.fuel_type || null;
  const keeper = input.v5c.keeper_name || null;

  if (registration && input.declared.plate && !same(registration, input.declared.plate, "vehicle_registration")) {
    discrepancies.push({ code: "registration_mismatch", message: `V5C registration differs from the declared vehicle. ${compareVrm(registration, input.declared.plate).message}`, fieldKey: "vehicle_registration" });
  }
  if (input.phv?.vehicle_registration && registration && !same(registration, input.phv.vehicle_registration, "vehicle_registration")) {
    discrepancies.push({ code: "phv_registration_mismatch", message: "V5C registration differs from the PHV licence.", fieldKey: "vehicle_registration" });
  }
  if (input.mot?.vehicle_registration && registration && !same(registration, input.mot.vehicle_registration, "vehicle_registration")) {
    discrepancies.push({ code: "mot_registration_mismatch", message: "V5C registration differs from the MOT certificate.", fieldKey: "vehicle_registration" });
  }
  if (make && input.declared.make && !same(make, input.declared.make)) {
    discrepancies.push({ code: "make_mismatch", message: "V5C make differs from the declared vehicle.", fieldKey: "vehicle_make" });
  }
  if (model && input.declared.model && !same(model, input.declared.model)) {
    discrepancies.push({
      code: "model_mismatch",
      message: "Declared vehicle model differs from V5C evidence.",
      fieldKey: "vehicle_model",
    });
  }
  const catalogue = derivedCommercialCategory(make || input.declared.make, model || input.declared.model);
  if ((make || model) && !catalogue) {
    discrepancies.push({ code: "unsupported_model", message: "V5C model is not in the approved catalogue.", fieldKey: "vehicle_model" });
  }
  if (colour && input.declared.colour && !same(colour, input.declared.colour, "vehicle_colour")) {
    discrepancies.push({ code: "colour_mismatch", message: "V5C colour differs from the declared vehicle colour.", fieldKey: "vehicle_colour" });
  }
  if (manufactureYear && input.declared.year && String(manufactureYear) !== String(input.declared.year)) {
    discrepancies.push({
      code: "declared_year_mismatch",
      message: "Declared manufacturing year differs from the year printed on V5C.",
      fieldKey: "year_of_manufacture",
    });
  }
  if (firstRegistration && manufactureYear && firstRegistration.slice(0, 4) !== String(manufactureYear)) {
    discrepancies.push({
      code: "first_registration_vs_manufacture_year",
      message: "First registration date is distinct from manufacturing year and must stay separate.",
      fieldKey: "first_registration_date",
    });
  }
  if (fuel && catalogue?.electric && !/electric|electricity/i.test(fuel) && !/hybrid|plug/i.test(fuel)) {
    discrepancies.push({
      code: "electric_classification_mismatch",
      message: "Catalogue marks this model as fully electric, but V5C fuel type does not.",
      fieldKey: "fuel_type",
    });
  }
  if (fuel && /hybrid|plug/i.test(fuel) && catalogue && isCatalogFullyElectric(catalogue.modelId)) {
    discrepancies.push({
      code: "hybrid_not_full_electric",
      message: "Hybrid or plug-in fuel is not classified as fully electric.",
      fieldKey: "fuel_type",
    });
  }

  const keeperDiffers =
    Boolean(keeper && input.driverName) &&
    !same(keeper, input.driverName);
  const identityKeys = ["vehicle_registration", "vehicle_make", "vehicle_model", "vehicle_colour", "first_registration_date", "fuel_type", "vin", "vehicle_variant"];
  const identityPresent = identityKeys.filter((key) => Boolean(input.v5c[key])).length;

  const declaredCatalogue = derivedCommercialCategory(input.declared.make, input.declared.model);
  const extractedCatalogue = derivedCommercialCategory(make, model);
  const comparison = {
    registration: {
      declared: input.declared.plate ?? null,
      v5c: registration,
      phv: input.phv?.vehicle_registration ?? null,
      mot: input.mot?.vehicle_registration ?? null,
      insurance: input.insurance?.covered_vehicle_registrations ?? input.insurance?.vehicle_registration ?? null,
    },
    make: {
      declared: input.declared.make ?? null,
      v5c: make,
      phv: input.phv?.vehicle_make ?? null,
      mot: input.mot?.vehicle_make ?? null,
    },
    declaredModel: input.declared.model ?? null,
    extractedModel: model,
    catalogueModel: declaredCatalogue?.modelLabel ?? extractedCatalogue?.modelLabel ?? null,
    colour: {
      declared: input.declared.colour ?? null,
      v5c: colour,
      phv: input.phv?.vehicle_colour ?? null,
    },
    declaredYear: input.declared.year ?? null,
    manufactureYear,
    firstRegistrationDate: firstRegistration,
    keeper: {
      v5cNamePresent: Boolean(keeper),
      differsFromDriver: keeperDiffers,
      addressPresent: Boolean(input.v5c.keeper_address),
      automaticFailure: false as const,
    },
    unavailableOcrIsNotConfirmedDiscrepancy: true as const,
    silentOverwrite: false as const,
  };

  return {
    derivedCategory: catalogue,
    declaredYear: input.declared.year ?? null,
    declaredYearIsExtractedV5cField: false as const,
    commercialCategoryPrintedOnV5c: false as const,
    firstRegistrationDate: firstRegistration,
    manufactureYear,
    keeperDiffers,
    keeperIsAutomaticFailure: false as const,
    v5cIsProofOfOwnership: false as const,
    hireAgreementRequiredBecauseKeeperDiffers: false as const,
    identityPresent,
    identityRequired: 4,
    keeperSectionNeedsReview: !keeper || !input.v5c.keeper_address,
    missingRequiredPages: !registration || !make || !keeper,
    discrepancies,
    comparison,
  };
}
