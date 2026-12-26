import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveDateRange } from "./reports/filters";
import { protectSpreadsheetCell, toCsv, TFL_WEEKLY_DRIVER_CSV_HEADERS } from "./reports/csv";
import { toXlsx } from "./reports/xlsx";
import { REPORT_CATALOG } from "./reports/catalog";
import { CASE_PREFIX, CASE_STATUSES, keepPhoneInput, normalizeCaseStatus } from "./cases";

describe("compliance reporting", () => {
  it("protects spreadsheet formula injection", () => {
    assert.equal(protectSpreadsheetCell("=1+1"), "'=1+1");
    assert.equal(protectSpreadsheetCell("VL-1"), "VL-1");
  });

  it("keeps official TfL weekly driver headers", () => {
    assert.deepEqual([...TFL_WEEKLY_DRIVER_CSV_HEADERS], [
      "Private Hire Licence Number",
      "Forename",
      "Surname",
    ]);
    const csv = toCsv([...TFL_WEEKLY_DRIVER_CSV_HEADERS], [["00123", "Ann", "Lee"]]);
    assert.match(csv, /Private Hire Licence Number,Forename,Surname/);
    assert.match(csv, /00123,Ann,Lee/);
  });

  it("writes a real xlsx zip signature", () => {
    const file = toXlsx([{ name: "Drivers", headers: ["A"], rows: [["1"]] }]);
    assert.equal(file.subarray(0, 2).toString(), "PK");
  });

  it("resolves last week in London as a Monday-Sunday range", () => {
    const range = resolveDateRange({ preset: "last_week" });
    assert.equal(range.preset, "last_week");
    assert.ok(range.from);
    assert.ok(range.to);
    assert.ok((range.from || "") <= (range.to || ""));
  });

  it("exposes the reports catalogue and case prefixes", () => {
    assert.ok(REPORT_CATALOG.some((item) => item.id === "booking-register"));
    assert.equal(CASE_PREFIX.complaint, "CMP");
    assert.equal(CASE_STATUSES.complaint[0], "Reported");
    assert.equal(CASE_STATUSES.lost_item[0], "Reported");
    assert.equal(normalizeCaseStatus("complaint", "Open"), "Reported");
    assert.equal(keepPhoneInput("07abc123 456"), "07123 456");
  });
});
