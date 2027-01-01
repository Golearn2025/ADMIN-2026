import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { getHostedMediaLibrary } from "@/lib/academy/media-library/supabase-backend";
import { AcademyServiceError } from "@/lib/academy/services/helpers";

export async function GET(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const library = await getHostedMediaLibrary();
    if (!library) throw new AcademyServiceError("Photograph storage is unavailable.", 503);
    const params = request.nextUrl.searchParams;
    const ids = (params.get("ids") ?? "").split(",").filter(Boolean);
    const result = await library.sign(ctx.organizationId, ids, params.get("variant") === "thumb" ? "thumb" : "display");
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
