import { learnerRoute } from "@/lib/academy/learner-http";
import { getMyCourse } from "@/lib/academy/services/learning";

export const GET = learnerRoute<{ enrolmentId: string }>((ctx, p) => getMyCourse(ctx, p.enrolmentId));
