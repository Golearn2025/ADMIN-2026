import assert from "node:assert/strict";
import test from "node:test";
import {
  acceptedVehicleYearBounds,
  acceptedVehicleYears,
  canKeepExistingVehicleYear,
  isAcceptedVehicleYear,
  londonCalendarYear,
  yearsForVehicleEdit,
} from "./year-policy";
import { compareDeclaredColorToEvidence, normalizeVehicleColorId } from "./colors";
import { classifyFullyElectric, isCatalogFullyElectric } from "./electric";
import { VEHICLE_MODELS } from "./catalog";

test("London calendar year uses Europe/London around the 2027 boundary", () => {
  assert.equal(londonCalendarYear(new Date("2026-12-31T23:30:00.000Z")), 2026);
  assert.equal(londonCalendarYear(new Date("2026-12-31T00:30:00.000Z")), 2026);
  assert.equal(londonCalendarYear(new Date("2027-01-01T00:30:00.000Z")), 2027);
});

test("until 31 December 2026 accepted years remain 2023-2026", () => {
  const asOf = new Date("2026-12-31T12:00:00.000Z");
  assert.deepEqual(acceptedVehicleYearBounds(asOf), {
    asOfYear: 2026,
    minYear: 2023,
    maxYear: 2026,
    lookbackYears: 3,
    policy: "legacy-3-year",
  });
  assert.deepEqual(acceptedVehicleYears(asOf), [2026, 2025, 2024, 2023]);
  assert.equal(isAcceptedVehicleYear(2022, asOf), false);
  assert.equal(isAcceptedVehicleYear(2023, asOf), true);
  assert.equal(isAcceptedVehicleYear(2027, asOf), false);
});

test("from 1 January 2027 accepted years are 2023-2027", () => {
  const asOf = new Date("2027-01-01T00:30:00.000Z");
  assert.deepEqual(acceptedVehicleYears(asOf), [2027, 2026, 2025, 2024, 2023]);
  assert.equal(isAcceptedVehicleYear(2023, asOf), true);
  assert.equal(isAcceptedVehicleYear(2022, asOf), false);
});

test("from 1 January 2028 accepted years are 2024-2028", () => {
  const asOf = new Date("2028-01-01T00:30:00.000Z");
  assert.deepEqual(acceptedVehicleYears(asOf), [2028, 2027, 2026, 2025, 2024]);
  assert.equal(isAcceptedVehicleYear(2023, asOf), false);
  assert.equal(isAcceptedVehicleYear(2024, asOf), true);
});

test("switching immediately to a four-year lookback would incorrectly allow 2022 in 2026", () => {
  const asOf = new Date("2026-06-15T12:00:00.000Z");
  assert.equal(acceptedVehicleYearBounds(asOf).minYear, 2023);
  assert.equal(isAcceptedVehicleYear(2022, asOf), false);
});

test("over-age vehicles can keep their existing year during administrative updates", () => {
  const asOf = new Date("2028-03-01T12:00:00.000Z");
  assert.equal(canKeepExistingVehicleYear(2023, 2023, asOf), true);
  assert.equal(canKeepExistingVehicleYear(2022, 2023, asOf), false);
  assert.deepEqual(yearsForVehicleEdit(2023, asOf)[0], 2023);
});

test("Grey and Gray normalize to the approved grey catalogue value", () => {
  assert.equal(normalizeVehicleColorId("Gray"), "grey");
  assert.equal(normalizeVehicleColorId("grey"), "grey");
  assert.equal(normalizeVehicleColorId("Dark Gray"), "grey");
  assert.equal(compareDeclaredColorToEvidence("Gray", "Grey"), "match");
  assert.equal(compareDeclaredColorToEvidence("Black", "White"), "review");
});

test("approved catalogue keeps EQS Executive and classifies only the five fully electric models", () => {
  const eqs = VEHICLE_MODELS.find((model) => model.id === "mercedes-eqs");
  const seven = VEHICLE_MODELS.find((model) => model.id === "bmw-7-series");
  assert.equal(eqs?.category_id, "executive");
  assert.equal(eqs?.is_electric, true);
  assert.equal(seven?.is_electric, false);
  assert.equal(VEHICLE_MODELS.length, 19);
  assert.equal(isCatalogFullyElectric("bmw-i7"), true);
  assert.equal(isCatalogFullyElectric("bmw-7-series"), false);
  assert.deepEqual(classifyFullyElectric({ modelId: "bmw-7-series", fuelType: "Hybrid" }), {
    fullyElectric: false,
    source: "hybrid-excluded",
  });
  assert.deepEqual(classifyFullyElectric({ modelId: "bmw-i7", fuelType: "Electric" }), {
    fullyElectric: true,
    source: "verified-fuel",
  });
});
