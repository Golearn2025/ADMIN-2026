import { learnerRoute } from "@/lib/academy/learner-http";
import { readBody } from "@/lib/academy/programme/route";
import { openMyLesson, recordMyProgress } from "@/lib/academy/services/learning";

/** Opening, answering and completing all record progress, so every call is a POST. */
export const POST = learnerRoute<{ enrolmentId: string; lessonId: string }>(async (ctx, p, req) => {
  const body = await readBody(req);
  return body.action === "open" ? openMyLesson(ctx, p.enrolmentId, p.lessonId) : recordMyProgress(ctx, p.enrolmentId, p.lessonId, body);
});
