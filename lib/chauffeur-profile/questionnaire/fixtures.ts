import type { QuestionnaireAnswers } from "./types";
import { QUESTIONNAIRE_VERSION } from "./types";

export function completeQuestionnaireFixture(): QuestionnaireAnswers {
  return {
    version: QUESTIONNAIRE_VERSION,
    revision: 1,
    currentQuestion: 20,
    q01: { value: "years_5_9" },
    q02: { values: ["blacklane", "wheely"] },
    q03: { values: ["corporate_executives", "hnwi"] },
    q04: { values: ["airport_transfers", "corporate_travel", "private_aviation_fbo"] },
    q05: { languages: [{ code: "en", proficiency: "native" }, { code: "ro", proficiency: "fluent" }] },
    q06: { values: ["advanced_driving", "first_aid"] },
    q07: { values: ["quiet_discreet", "calm_reassuring"] },
    q08: {
      ratings: {
        central_london: 5,
        luxury_hotels: 4,
        private_members_clubs: 4,
        fine_dining: 4,
        luxury_shopping: 3,
        commercial_airports: 5,
        private_aviation_fbo: 4,
        financial_districts: 4,
        sporting_entertainment: 3,
        tourist_landmarks: 4,
        countryside: 3,
      },
    },
    q09: { values: ["meet_greet", "shopping_luggage"] },
    q10: {
      text: "I prepare every journey carefully, remain discreet throughout and adapt the cabin experience to the client.",
    },
    q11: { town: "London", postcodeDistrict: "TW6" },
    q12: { values: ["chauffeur_companies", "private_clients"] },
    q13: { values: ["insufficient_fare", "short_notice"] },
    q14: { value: "notice_1_hour" },
    q15: { values: ["early_morning", "weekends"] },
    q16: { value: "miles_15" },
    q17: {
      vehicleCategoryIds: ["luxury"],
      ratesByCategory: {
        luxury: {
          heathrow_central_london: 9500,
          hourly_rate: 5500,
        },
      },
      vatRegistered: false,
    },
    q18: { values: ["return_home", "weekly_payments"] },
    q19: { value: "weekly_8_12" },
    q20: { ranked: ["fast_payments", "premium_clientele", "professional_communication"] },
  };
}
