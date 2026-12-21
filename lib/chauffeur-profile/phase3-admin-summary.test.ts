import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAdminAnswerPreview } from "./questionnaire/admin-summary";

describe("Phase 3 admin answer preview", () => {
  it("builds list preview labels from submitted answers", () => {
    const preview = buildAdminAnswerPreview({
      q01: { value: "years_10_14" },
      q05: {
        languages: [
          { code: "ro", proficiency: "native" },
          { code: "en", proficiency: "professional" },
        ],
      },
      q11: { town: "Harrow", postcodeDistrict: "HA8" },
      q17: {
        vehicleCategoryIds: ["luxury"],
        ratesByCategory: {
          luxury: { heathrow_central_london: 10000 },
        },
        vatRegistered: false,
      },
      q19: { value: "weekly_max" },
    });

    assert.equal(preview.experienceLabel, "10–14 years");
    assert.equal(preview.languagesLabel, "Romanian (Native), English (Professional)");
    assert.equal(preview.locationLabel, "Harrow · HA8");
    assert.equal(preview.vehicleCategoriesLabel, "Luxury");
    assert.equal(preview.heathrowLuxuryLabel, "£100.00");
    assert.equal(preview.vatRegistered, false);
    assert.match(
      preview.weeklyVolumeLabel ?? "",
      /as many as possible/i
    );
  });
});
