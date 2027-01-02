import { programmeRoute, readBody } from "@/lib/academy/programme/route";
import { changeLifecycle } from "@/lib/academy/services/programme";

export const POST = programmeRoute(async (ctx, id, req) => changeLifecycle(ctx, id, await readBody(req)));
