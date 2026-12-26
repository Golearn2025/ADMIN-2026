import assert from "node:assert/strict";
import test from "node:test";
import { documentMatchesSearch } from "./missing-documents";
import { londonDatePlusDays, londonTodayIso } from "../utils/uk-date";

test("document search matches phone, plate and type before pagination", () => {
  const row = {
    driver_name: "Driver Alpha",
    driver_phone: "07000000001",
    vehicle_plate: "AB12 CDE",
    document_type: "mot_certificate",
  };
  assert.equal(documentMatchesSearch(row, "alpha"), true);
  assert.equal(documentMatchesSearch(row, "07000000001"), true);
  assert.equal(documentMatchesSearch(row, "ab12"), true);
  assert.equal(documentMatchesSearch(row, "mot_certificate"), true);
  assert.equal(documentMatchesSearch(row, "missing-name"), false);
});

test("London date helpers stay on calendar dates", () => {
  const today = londonTodayIso(new Date("2026-12-26T12:00:00Z"));
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(londonDatePlusDays(30, new Date("2026-12-26T12:00:00Z")).length, 10);
});
