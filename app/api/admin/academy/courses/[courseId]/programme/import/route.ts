import { programmeRoute, readBody } from "@/lib/academy/programme/route";
import { confirmImport, importContext, previewImport } from "@/lib/academy/services/programme";

export const GET = programmeRoute((ctx, id) => importContext(ctx, id));
export const POST = programmeRoute(async (ctx, id, req) => {
  const body = await readBody(req);
  return body.action === "confirm" ? confirmImport(ctx, id, body) : previewImport(ctx, id, body);
});
