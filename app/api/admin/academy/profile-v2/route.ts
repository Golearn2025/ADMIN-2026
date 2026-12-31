import { NextResponse } from "next/server";
import { academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import {
  INTEGRITY_SCENARIOS_V2,
  PROFILING_QUESTION_COUNT,
  QUESTIONS_V2,
  QUESTIONNAIRE_V2_ACTIVE_IN_PRODUCTION,
  QUESTIONNAIRE_V2_SECTIONS,
  QUESTIONNAIRE_V2_VERSION,
  V1_TO_V2_MAPPING,
} from "@/lib/chauffeur-profile/questionnaire/v2";

export async function GET() {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    return NextResponse.json({
      version: QUESTIONNAIRE_V2_VERSION,
      productionActive: QUESTIONNAIRE_V2_ACTIVE_IN_PRODUCTION,
      profilingQuestionCount: PROFILING_QUESTION_COUNT,
      sections: QUESTIONNAIRE_V2_SECTIONS,
      questions: QUESTIONS_V2.map((question) => ({
        id: question.id,
        number: question.number,
        sectionId: question.sectionId,
        prompt: question.prompt,
        type: question.type,
        required: question.required,
      })),
      integrity: INTEGRITY_SCENARIOS_V2.map((scenario) => ({
        id: scenario.id,
        title: scenario.title,
      })),
      mapping: V1_TO_V2_MAPPING,
    });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
