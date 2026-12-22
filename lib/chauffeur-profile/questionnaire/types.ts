export const QUESTIONNAIRE_VERSION = "v1";

export type QuestionType =
  | "single"
  | "multiple"
  | "max_three"
  | "languages"
  | "ratings"
  | "text"
  | "location"
  | "rates"
  | "ranking";

export type QuestionOption = {
  id: string;
  label: string;
  exclusive?: boolean;
  other?: boolean;
};

export type RatingCategory = {
  id: string;
  label: string;
};

export type RateField = {
  id: string;
  label: string;
  unit: "gbp" | "gbp_per_hour" | "gbp_per_mile";
};

export type QuestionDefinition = {
  id: string;
  number: number;
  sectionId: string;
  sectionLabel: string;
  prompt: string;
  supportingText?: string;
  hint?: string;
  type: QuestionType;
  options?: QuestionOption[];
  maxSelections?: number;
  categories?: RatingCategory[];
  rateFields?: RateField[];
  maxLength?: number;
  minLength?: number;
};

export type LanguageAnswer = {
  code: string;
  customName?: string;
  proficiency: string;
};

export type QuestionnaireAnswers = {
  version: string;
  revision: number;
  currentQuestion: number;
  reviewMode?: boolean;
  q01?: { value?: string };
  q02?: { values?: string[]; other?: string };
  q03?: { values?: string[]; other?: string };
  q04?: { values?: string[] };
  q05?: { languages?: LanguageAnswer[] };
  q06?: { values?: string[]; other?: string };
  q07?: { values?: string[] };
  q08?: { ratings?: Record<string, number> };
  q09?: { values?: string[] };
  q10?: { text?: string };
  q11?: { town?: string; postcodeDistrict?: string };
  q12?: { values?: string[]; other?: string };
  q13?: { values?: string[]; other?: string };
  q14?: { value?: string };
  q15?: { values?: string[] };
  q16?: { value?: string };
  q17?: {
    ratePreference?: "industry" | "own" | null;
    vehicleCategoryIds?: string[];
    ratesByCategory?: Record<string, Record<string, number | null>>;
    vatRegistered?: boolean | null;
  };
  q18?: { values?: string[]; other?: string };
  q19?: { value?: string };
  q20?: { ranked?: string[] };
};

export type VehicleCategoryOption = {
  id: string;
  name: string;
  examples?: string[];
};
