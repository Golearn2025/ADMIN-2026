import { learnerRoute } from "@/lib/academy/learner-http";
import { listMyCourses } from "@/lib/academy/services/learning";

export const GET = learnerRoute((ctx) => listMyCourses(ctx));
