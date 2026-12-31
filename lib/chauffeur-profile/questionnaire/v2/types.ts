export const QUESTIONNAIRE_V2_VERSION = "v2";
export const QUESTIONNAIRE_V2_ACTIVE_IN_PRODUCTION = false;

export type V2QuestionType =
  | "single"
  | "multiple"
  | "max_three"
  | "languages"
  | "ratings"
  | "airports"
  | "qualifications"
  | "text"
  | "location"
  | "availability"
  | "rates"
  | "ranking"
  | "single_with_text";

export type V2QuestionOption = {
  id: string;
  label: string;
  exclusive?: boolean;
  other?: boolean;
};

export type V2VisibleWhen = {
  questionId: string;
  notEquals?: string;
  equals?: string;
};

export type V2QuestionDefinition = {
  id: string;
  number: string;
  sectionId: string;
  sectionLabel: string;
  prompt: string;
  supportingText?: string;
  hint?: string;
  type: V2QuestionType;
  required: boolean;
  options?: V2QuestionOption[];
  maxSelections?: number;
  categories?: Array<{ id: string; label: string }>;
  minLength?: number;
  maxLength?: number;
  visibleWhen?: V2VisibleWhen;
};

export type V2IntegrityScenario = {
  id: string;
  title: string;
  prompt: string;
  type: "single" | "single_with_text";
  options: V2QuestionOption[];
};

export const EXPERIENCE_OPTIONS_V2: V2QuestionOption[] = [
  { id: "no_experience", label: "No previous experience" },
  { id: "less_than_1", label: "Less than 1 year" },
  { id: "years_1_2", label: "1–2 years" },
  { id: "years_3_4", label: "3–4 years" },
  { id: "years_5_9", label: "5–9 years" },
  { id: "years_10_14", label: "10–14 years" },
  { id: "years_15_plus", label: "15+ years" },
];

export const AIRPORT_LOCATIONS_V2 = [
  { id: "lhr_t2", label: "Heathrow Terminal 2" },
  { id: "lhr_t3", label: "Heathrow Terminal 3" },
  { id: "lhr_t4", label: "Heathrow Terminal 4" },
  { id: "lhr_t5", label: "Heathrow Terminal 5" },
  { id: "lgw_n", label: "Gatwick North" },
  { id: "lgw_s", label: "Gatwick South" },
  { id: "lcy", label: "London City" },
  { id: "ltn", label: "Luton" },
  { id: "stn", label: "Stansted" },
  { id: "fab", label: "Farnborough" },
  { id: "bq_biggin", label: "Biggin Hill" },
  { id: "nht", label: "Northolt" },
  { id: "other_fbo", label: "Other airports and FBOs" },
] as const;

export const AIRPORT_LEVELS_V2 = [
  { id: "none", label: "No previous experience" },
  { id: "limited", label: "Limited" },
  { id: "basic", label: "Basic" },
  { id: "good", label: "Good" },
  { id: "advanced", label: "Advanced" },
  { id: "expert", label: "Expert" },
] as const;

export const WEEK_DAYS_V2 = [
  { id: "mon", label: "Monday" },
  { id: "tue", label: "Tuesday" },
  { id: "wed", label: "Wednesday" },
  { id: "thu", label: "Thursday" },
  { id: "fri", label: "Friday" },
  { id: "sat", label: "Saturday" },
  { id: "sun", label: "Sunday" },
] as const;

export const DAY_PERIODS_V2 = [
  { id: "early_morning", label: "Early morning" },
  { id: "daytime", label: "Daytime" },
  { id: "evening", label: "Evening" },
  { id: "night", label: "Night" },
] as const;

export const V1_RATE_FIELD_IDS = [
  "heathrow_central_london",
  "gatwick_central_london",
  "stansted_central_london",
  "luton_central_london",
  "london_city_central_london",
  "farnborough_central_london",
  "biggin_hill_central_london",
  "minimum_local_transfer",
  "hourly_rate",
  "half_day_5_hours",
  "full_day_10_hours",
  "additional_hour",
  "additional_mileage",
  "overnight_allowance",
] as const;

export const V2_EXTRA_RATE_FIELDS = [
  { id: "minimum_hourly_booking", label: "Minimum hourly booking", unit: "gbp" },
  { id: "standard_rate_per_mile", label: "Standard rate per mile", unit: "gbp_per_mile" },
  { id: "empty_return_mileage", label: "Empty return mileage", unit: "gbp_per_mile" },
  { id: "waiting_time_per_hour", label: "Waiting time per hour", unit: "gbp_per_hour" },
  { id: "additional_stops", label: "Additional stops", unit: "gbp" },
  { id: "early_morning_surcharge", label: "Early morning surcharge", unit: "gbp" },
  { id: "night_surcharge", label: "Night surcharge", unit: "gbp" },
  { id: "bank_holiday_surcharge", label: "Bank holiday surcharge", unit: "gbp" },
  { id: "christmas_surcharge", label: "Christmas and New Year surcharge", unit: "gbp" },
  { id: "overnight_accommodation", label: "Overnight accommodation", unit: "gbp" },
] as const;
