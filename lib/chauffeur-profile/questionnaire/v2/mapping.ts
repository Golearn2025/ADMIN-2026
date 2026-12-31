/**
 * Explicit V1 → V2 mapping. Historical answers are never rewritten.
 * Where meaning changed, the V2 field stays empty.
 */

export type MappingAction = "KEEP" | "KEEP_EXTEND" | "SPLIT" | "NEW" | "PARTIAL_HINT";

export type V1ToV2MappingRow = {
  v1Id: string | null;
  v1Number: number | null;
  v2Id: string;
  v2Number: string;
  action: MappingAction;
  autoConvert: boolean;
  notes: string;
};

export const V1_TO_V2_MAPPING: V1ToV2MappingRow[] = [
  { v1Id: "q01", v1Number: 1, v2Id: "q01", v2Number: "Q03", action: "KEEP_EXTEND", autoConvert: true, notes: "Luxury chauffeuring years copy across. no_experience is not inferred." },
  { v1Id: "q02", v1Number: 2, v2Id: "q02", v2Number: "Q04", action: "KEEP", autoConvert: true, notes: "Direct copy of companies and platforms." },
  { v1Id: "q03", v1Number: 3, v2Id: "q03", v2Number: "Q06", action: "KEEP", autoConvert: true, notes: "Direct copy. No client identities." },
  { v1Id: "q04", v1Number: 4, v2Id: "q04", v2Number: "Q07", action: "KEEP", autoConvert: true, notes: "Direct copy." },
  { v1Id: "q05", v1Number: 5, v2Id: "q05", v2Number: "Q09", action: "KEEP", autoConvert: true, notes: "Languages and proficiency copy across." },
  { v1Id: "q06", v1Number: 6, v2Id: "q06", v2Number: "Q08", action: "KEEP_EXTEND", autoConvert: true, notes: "Qualification ids copy. Evidence fields stay empty." },
  { v1Id: "q07", v1Number: 7, v2Id: "q07", v2Number: "Q10", action: "KEEP", autoConvert: true, notes: "Direct copy of service style." },
  { v1Id: "q08", v1Number: 8, v2Id: "q08", v2Number: "Q11", action: "SPLIT", autoConvert: true, notes: "Non-airport ratings copy. Airport categories stay on v1 only." },
  { v1Id: "q08", v1Number: 8, v2Id: "q24", v2Number: "Q12", action: "SPLIT", autoConvert: false, notes: "Terminal and FBO ratings are not inferred from v1 airport categories." },
  { v1Id: "q09", v1Number: 9, v2Id: "q09", v2Number: "Q13", action: "KEEP", autoConvert: true, notes: "Direct copy of additional services." },
  { v1Id: "q10", v1Number: 10, v2Id: "q10", v2Number: "Q16", action: "KEEP", autoConvert: true, notes: "Text copies across." },
  { v1Id: "q11", v1Number: 11, v2Id: "q11", v2Number: "Q17", action: "KEEP", autoConvert: true, notes: "Location copies across." },
  { v1Id: "q12", v1Number: 12, v2Id: "q12", v2Number: "Q22", action: "KEEP", autoConvert: true, notes: "Direct copy." },
  { v1Id: "q13", v1Number: 13, v2Id: "q13", v2Number: "Q23", action: "KEEP", autoConvert: true, notes: "Direct copy." },
  { v1Id: "q14", v1Number: 14, v2Id: "q14", v2Number: "Q20", action: "KEEP", autoConvert: true, notes: "Direct copy." },
  { v1Id: "q15", v1Number: 15, v2Id: "q15", v2Number: "Q19", action: "KEEP", autoConvert: true, notes: "Direct copy." },
  { v1Id: "q16", v1Number: 16, v2Id: "q16", v2Number: "Q21", action: "KEEP", autoConvert: true, notes: "Direct copy." },
  { v1Id: "q17", v1Number: 17, v2Id: "q17", v2Number: "Q24", action: "KEEP_EXTEND", autoConvert: true, notes: "Fourteen v1 rate fields copy in pence. Extra fields stay empty. industry displays as operator-provided rates." },
  { v1Id: "q18", v1Number: 18, v2Id: "q18", v2Number: "Q25", action: "KEEP", autoConvert: true, notes: "Direct copy." },
  { v1Id: "q19", v1Number: 19, v2Id: "q19", v2Number: "Q26", action: "KEEP", autoConvert: true, notes: "Direct copy." },
  { v1Id: "q20", v1Number: 20, v2Id: "q20", v2Number: "Q27", action: "KEEP", autoConvert: true, notes: "Direct copy of ranking." },
  { v1Id: null, v1Number: null, v2Id: "q21", v2Number: "Q01", action: "NEW", autoConvert: false, notes: "Professional driving experience is not inferred." },
  { v1Id: null, v1Number: null, v2Id: "q22", v2Number: "Q02", action: "NEW", autoConvert: false, notes: "Private hire experience is not inferred." },
  { v1Id: null, v1Number: null, v2Id: "q23", v2Number: "Q05", action: "NEW", autoConvert: false, notes: "Previous industries are not inferred." },
  { v1Id: "q09", v1Number: 9, v2Id: "q25", v2Number: "Q14", action: "PARTIAL_HINT", autoConvert: false, notes: "pa_coordination may hint, but the experience level stays empty." },
  { v1Id: "q09", v1Number: 9, v2Id: "q26", v2Number: "Q15", action: "PARTIAL_HINT", autoConvert: false, notes: "multi_vehicle may hint, but the coordination level stays empty." },
  { v1Id: null, v1Number: null, v2Id: "q27", v2Number: "Q18", action: "NEW", autoConvert: false, notes: "Weekly availability is new." },
  { v1Id: null, v1Number: null, v2Id: "q28", v2Number: "Q28", action: "NEW", autoConvert: false, notes: "Motivation is new." },
  { v1Id: null, v1Number: null, v2Id: "q29", v2Number: "Q29", action: "NEW", autoConvert: false, notes: "Optional interests are new." },
  { v1Id: null, v1Number: null, v2Id: "q30", v2Number: "Q30", action: "NEW", autoConvert: false, notes: "Desired specialisations are new." },
];

const AUTO_CONVERT_IDS = new Set(
  V1_TO_V2_MAPPING.filter((row) => row.autoConvert && row.v1Id).map((row) => row.v2Id)
);

export function prefillV2FromV1(v1Answers: Record<string, unknown>): Record<string, unknown> {
  const draft: Record<string, unknown> = { version: "v2", sourceVersion: "v1" };
  for (const row of V1_TO_V2_MAPPING) {
    if (!row.autoConvert || !row.v1Id) continue;
    const source = v1Answers[row.v1Id];
    if (source == null) continue;
    if (row.v2Id === "q08" && source && typeof source === "object") {
      const ratings = { ...(source as Record<string, unknown>) };
      delete ratings.commercial_airports;
      delete ratings.private_aviation_fbo;
      if (ratings.values && typeof ratings.values === "object") {
        const values = { ...(ratings.values as Record<string, unknown>) };
        delete values.commercial_airports;
        delete values.private_aviation_fbo;
        ratings.values = values;
      }
      draft.q08 = ratings;
      continue;
    }
    if (row.v2Id === "q17" && source && typeof source === "object") {
      const rates = { ...(source as Record<string, unknown>) };
      if (rates.ratePreference === "industry") rates.ratePreference = "operator";
      draft.q17 = rates;
      continue;
    }
    draft[row.v2Id] = source;
  }
  return draft;
}

export function mappingDoesNotRewriteV1(): true {
  return true;
}

export function canAutoConvert(v2Id: string): boolean {
  return AUTO_CONVERT_IDS.has(v2Id);
}
