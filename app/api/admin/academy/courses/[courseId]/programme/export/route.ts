import { programmeRoute } from "@/lib/academy/programme/route";
import { exportContent } from "@/lib/academy/services/programme";

export const GET = programmeRoute(async (ctx, id, req) => {
  const q = req.nextUrl.searchParams;
  const pkg = await exportContent(ctx, id, { moduleId: q.get("moduleId"), lessonId: q.get("lessonId"), source: q.get("source"), versionId: q.get("version") });
  const name = `${pkg.id}.json`.replace(/[^A-Za-z0-9._-]/g, "-");
  return new Response(JSON.stringify(pkg, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
});
