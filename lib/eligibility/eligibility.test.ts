import assert from "node:assert/strict";
import test from "node:test";
import { firstBlockingReason } from "./evaluate";
import { ELIGIBILITY_REASON_LABELS } from "./types";

test("eligibility reason codes stay stable and human readable", () => {
  assert.equal(ELIGIBILITY_REASON_LABELS.DRIVER_NOT_APPROVED, "Driver is not approved.");
  assert.equal(ELIGIBILITY_REASON_LABELS.MOT_OPERATOR_DUE_EXPIRED.includes("MOT"), true);
  assert.equal(
    firstBlockingReason({
      ok: false,
      blocking: true,
      reasons: [
        { code: "INSURANCE_COVER_UNVERIFIED", severity: "review", message: "review" },
        { code: "EXPIRED_REQUIRED_DOCUMENTS", severity: "block", message: "A required document has expired." },
      ],
    }),
    "A required document has expired."
  );
});
