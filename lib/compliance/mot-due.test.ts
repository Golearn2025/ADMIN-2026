import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addMonthsIso, resolveMotOperatorDue } from "./mot-due";

describe("MOT operator due dates", () => {
  it("uses TfL second MOT 6 months from grant, not test date plus 6 months", () => {
    const result = resolveMotOperatorDue({
      driverAuthority: "TfL",
      vehicleAuthority: "TfL",
      testDate: "2026-01-01",
      certificateExpiry: "2026-12-31",
      firstRegistrationDate: "2019-04-01",
      licenceGrantDate: "2026-01-10",
      today: "2026-03-01",
    });
    assert.equal(result.rule, "tfl_grant_6_months");
    assert.equal(result.secondMotDue, "2026-07-10");
    assert.equal(result.operatorDue, "2026-07-10");
    assert.equal(result.certificateExpiry, "2026-12-31");
  });

  it("marks the TfL second MOT complete when a later test exists in the same grant cycle", () => {
    const result = resolveMotOperatorDue({
      driverAuthority: "TfL",
      vehicleAuthority: "TfL",
      testDate: "2026-07-12",
      certificateExpiry: "2027-07-11",
      firstRegistrationDate: "2019-04-01",
      licenceGrantDate: "2026-01-10",
      today: "2026-08-01",
    });
    assert.equal(result.rule, "tfl_second_mot_complete");
    assert.equal(result.secondMotCompleted, true);
    assert.equal(result.operatorDue, "2027-07-11");
  });

  it("requires grant date review instead of treating start or issue as grant", () => {
    const result = resolveMotOperatorDue({
      driverAuthority: "TfL",
      vehicleAuthority: "TfL",
      testDate: "2026-08-01",
      certificateExpiry: "2027-07-31",
      firstRegistrationDate: "2019-04-01",
      today: "2026-12-31",
    });
    assert.equal(result.rule, "needs_rule_review");
    assert.equal(result.needsRuleReview, true);
    assert.equal(result.operatorDue, null);
    assert.equal(result.complianceDue, null);
    assert.equal(result.certificateExpiry, "2027-07-31");
  });

  it("exempts a new TfL PHV until 12 months from first registration", () => {
    const result = resolveMotOperatorDue({
      vehicleAuthority: "this licence authorises the vehicle specified below to be",
      testDate: null,
      certificateExpiry: null,
      firstRegistrationDate: "2026-03-15",
      today: "2026-12-26",
    });
    assert.equal(result.rule, "tfl_new_exempt");
    assert.equal(result.exempt, true);
    assert.equal(result.operatorDue, "2027-03-15");
    assert.equal(result.exemptionUntil, "2027-03-15");
  });

  it("requires the first MOT after exemption when MOT was not required at grant", () => {
    const result = resolveMotOperatorDue({
      vehicleAuthority: "TfL",
      testDate: null,
      certificateExpiry: null,
      firstRegistrationDate: "2026-03-15",
      licenceGrantDate: "2026-04-01",
      today: "2027-03-20",
    });
    assert.equal(result.exempt, false);
    assert.equal(result.rule, "needs_rule_review");
    assert.equal(result.needsRuleReview, true);
    assert.equal(result.needsDateCheck, true);
  });

  it("uses Hertsmere annual MOT under 6 years and grant plus 6 months after that", () => {
    const young = resolveMotOperatorDue({
      vehicleAuthority: "Hertsmere",
      testDate: "2026-06-01",
      certificateExpiry: "2027-05-31",
      firstRegistrationDate: "2022-01-01",
      today: "2026-12-26",
    });
    const older = resolveMotOperatorDue({
      vehicleAuthority: "Hertsmere",
      testDate: "2026-06-01",
      certificateExpiry: "2027-05-31",
      firstRegistrationDate: "2018-01-01",
      licenceGrantDate: "2026-06-15",
      today: "2026-12-26",
    });
    assert.equal(young.rule, "hertsmere_annual");
    assert.equal(young.operatorDue, "2027-06-01");
    assert.equal(older.rule, "hertsmere_6_months");
    assert.equal(older.operatorDue, "2026-12-15");
  });

  it("uses Castle Point intervals by vehicle age", () => {
    const mid = resolveMotOperatorDue({
      vehicleAuthority: "Castle Point Borough Council",
      testDate: "2026-06-01",
      certificateExpiry: "2027-05-31",
      firstRegistrationDate: "2018-01-01",
      today: "2026-12-26",
    });
    const old = resolveMotOperatorDue({
      vehicleAuthority: "Castle Point",
      testDate: "2026-06-01",
      certificateExpiry: "2027-05-31",
      firstRegistrationDate: "2014-01-01",
      today: "2026-12-26",
    });
    assert.equal(mid.rule, "castle_point_6_months");
    assert.equal(old.rule, "castle_point_4_months");
    assert.equal(old.operatorDue, "2026-10-01");
  });

  it("does not treat manufacture year as first registration", () => {
    const result = resolveMotOperatorDue({
      vehicleAuthority: "TfL",
      testDate: null,
      certificateExpiry: null,
      firstRegistrationDate: null,
      today: "2026-12-31",
    });
    assert.equal(result.exempt, false);
    assert.equal(result.needsDateCheck, true);
  });

  it("adds calendar months without inventing a missing test date", () => {
    assert.equal(addMonthsIso("2026-01-31", 1), "2026-02-28");
    const missing = resolveMotOperatorDue({
      driverAuthority: "TfL",
      certificateExpiry: "2027-01-01",
      today: "2026-12-26",
    });
    assert.equal(missing.needsDateCheck, true);
    assert.equal(missing.operatorDue, null);
  });
});
