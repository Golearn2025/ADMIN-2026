import { programmeRoute, readBody } from "@/lib/academy/programme/route";
import { editWorkspace, getWorkspace } from "@/lib/academy/services/programme";

export const GET = programmeRoute((ctx, id, req) => getWorkspace(ctx, id, req.nextUrl.searchParams.get("source"), req.nextUrl.searchParams.get("version")));
export const POST = programmeRoute(async (ctx, id, req) => editWorkspace(ctx, id, await readBody(req)));
