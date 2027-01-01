import { programmeRoute, readBody } from "@/lib/academy/programme/route";
import { simulateExam } from "@/lib/academy/services/programme";

export const POST = programmeRoute(async (ctx, id, req) => simulateExam(ctx, id, await readBody(req)));
