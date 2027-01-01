import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { getHostedMediaLibrary } from "@/lib/academy/media-library/supabase-backend";
import { AcademyServiceError } from "@/lib/academy/services/helpers";

export async function POST(_: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const library = await getHostedMediaLibrary();
    if (!library) throw new AcademyServiceError("Photograph storage is unavailable.", 503);
    return NextResponse.json(await library.recover(ctx.organizationId, 20));
  } catch (error) {
    return academyErrorResponse(error);
  }
}
