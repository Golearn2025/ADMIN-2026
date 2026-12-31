const names = [
  ["ch-01", "Amelia Hart", "Mercedes E-Class", "executive"],
  ["ch-02", "James Calder", "BMW 7 Series", "luxury"],
  ["ch-03", "Priya Shah", "Range Rover", "suv"],
  ["ch-04", "Owen Blake", "Mercedes V-Class", "mpv"],
  ["ch-05", "Sofia Marin", "Mercedes S-Class", "luxury"],
  ["ch-06", "Daniel Okoye", "BMW 5 Series", "executive"],
  ["ch-07", "Hannah Cole", "Bentley Flying Spur", "elite"],
  ["ch-08", "Marcus Reid", "Mercedes EQE", "executive"],
  ["ch-09", "Leila Nasser", "Rolls-Royce Ghost", "elite"],
  ["ch-10", "Tom Whitaker", "Mercedes Sprinter", "sprinter"],
  ["ch-11", "Elena Vasquez", "BMW i7", "luxury"],
  ["ch-12", "Noah Bennett", "Range Rover", "suv"],
  ["ch-13", "Grace Holloway", "Mercedes V-Class", "mpv"],
  ["ch-14", "Ibrahim Saleh", "Mercedes E-Class", "executive"],
  ["ch-15", "Charlotte Ames", "Bentley Bentayga", "elite_suv"],
  ["ch-16", "Victor Lang", "Mercedes S-Class", "luxury"],
  ["ch-17", "Maya Quinn", "BMW 5 Series", "executive"],
  ["ch-18", "Samuel Crowe", "Mercedes EQV", "mpv"],
];

const statuses = [
  "not_started", "in_progress", "submitted", "reviewed", "requires_review",
  "in_progress", "submitted", "not_started", "reviewed", "requires_review",
  "submitted", "in_progress", "reviewed", "not_started", "submitted",
  "requires_review", "in_progress", "reviewed",
];

export const EXISTING_V1_PARTIAL = {
  q01: "years_5_9",
  q02: ["blacklane", "wheely"],
  q03: ["corporate_executives", "hnwi"],
  q04: ["airport_transfers", "corporate_travel"],
  q05: [
    { id: "en", proficiency: "native" },
    { id: "fr", proficiency: "professional" },
  ],
  q07: ["quiet_discreet", "proactive_attentive"],
  q08: {
    central_london: 4,
    luxury_hotels: 4,
    private_members_clubs: 3,
    fine_dining: 4,
    luxury_shopping: 3,
    commercial_airports: 4,
    private_aviation_fbo: 2,
    financial_districts: 4,
    sporting_entertainment: 3,
    tourist_landmarks: 4,
    countryside: 3,
  },
  q09: ["meet_greet", "pa_coordination"],
  q11: { town: "Harrow", district: "HA8" },
  q14: "notice_2_3_hours",
  q17: {
    ratePreference: "industry",
    vehicleCategoryIds: ["luxury"],
    vatRegistered: false,
    ratesByCategory: {},
  },
};

function chauffeurRow(index) {
  const [id, name, vehicle, vehicleCategory] = names[index];
  const profileStatus = statuses[index];
  return {
    id,
    name,
    vehicle,
    vehicleCategory,
    profileStatus,
    experience: ["years_5_9", "years_10_14", "years_3_4", "years_15_plus", "years_1_2"][index % 5],
    languages: index % 2 === 0 ? ["en", "fr"] : ["en", "ro"],
    specialisations: index % 3 === 0 ? ["airport_transfers", "corporate_travel"] : ["vip_red_carpet"],
    availability: index % 4 === 0 ? "Flexible" : "Weekday daytime",
    requestedRatesStatus: profileStatus === "not_started" ? "not_started" : index % 2 === 0 ? "operator" : "own",
    integrityStatus: profileStatus === "requires_review" ? "requires_review" : profileStatus === "not_started" ? "not_submitted" : "clear",
    lastUpdated: `2026-12-${String(10 + (index % 18)).padStart(2, "0")}T10:00:00.000Z`,
    answers: {},
    integrity: {},
    notes: [],
    history: [{ at: "2026-12-10T09:00:00.000Z", action: "Profile created", actor: "System" }],
  };
}

export function createSeedState(scenarioId = "new") {
  const existing = scenarioId === "existing";
  return {
    scenarioId,
    updatedAt: new Date().toISOString(),
    driverSession: {
      scenarioId,
      chauffeurId: existing ? "ch-02" : "ch-new",
      displayName: existing ? "James Calder" : "Alex Morgan",
      vehicle: existing ? "BMW 7 Series" : "Mercedes E-Class",
      vehicleCategory: existing ? "luxury" : "executive",
      view: "welcome",
      sectionId: "background",
      answers: existing ? {} : {},
      integrity: {},
      submitted: false,
      reusedFromV1: existing,
      v1Answers: existing ? EXISTING_V1_PARTIAL : null,
      academy: {
        completedCount: 8,
        totalLessons: 25,
        completedLessonIds: [],
        currentLessonId: "vip-discretion",
        selectedAnswer: null,
        result: null,
        attempts: 0,
      },
    },
    chauffeurs: names.map((_, index) => {
      const row = chauffeurRow(index);
      if (row.id === "ch-05") {
        row.experience = "years_10_14";
        row.languages = ["en", "fr"];
        row.answers = {
          q21: "years_10_14",
          q01: "years_5_9",
          q05: [{ id: "en", proficiency: "native" }, { id: "fr", proficiency: "professional" }],
          q24: { lhr_t5: "advanced", lgw_n: "good" },
          q25: "regular",
          q06: { selected: ["advanced_driving"], evidence: {} },
          q17: { ratePreference: "operator", vatRegistered: false },
        };
        row.integrity = {
          s01: { choice: "share_and_invite" },
          s02: { choice: "never" },
          s03: { choice: "decline_and_report" },
          s04: { choice: "contact_dispatch" },
          s05: { choice: "decline_personal" },
        };
      }
      if (row.id === "ch-16") {
        row.requestedRatesStatus = "own";
        row.answers = {
          q17: {
            ratePreference: "own",
            vatRegistered: false,
            vehicleCategoryIds: ["luxury"],
            ratesByCategory: {
              luxury: { hourly_rate: 5000, half_day_5_hours: 25000, standard_rate_per_mile: 300 },
            },
          },
        };
      }
      return row;
    }),
  };
}

export const SCENARIOS = [
  { id: "new", label: "New chauffeur completing onboarding" },
  { id: "existing", label: "Existing chauffeur with a partially completed v1 profile" },
];
