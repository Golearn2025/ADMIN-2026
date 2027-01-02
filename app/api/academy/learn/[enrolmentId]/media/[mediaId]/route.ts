import { NextResponse } from "next/server";
import { learnerRoute } from "@/lib/academy/learner-http";
import { getHostedMediaLibrary } from "@/lib/academy/media-library/supabase-backend";
import { AcademyServiceError } from "@/lib/academy/services/helpers";
import { assertMyMedia } from "@/lib/academy/services/learning";

export const GET = learnerRoute<{ enrolmentId: string; mediaId: string }>(async (ctx, p) => {
  await assertMyMedia(ctx, p.enrolmentId, p.mediaId);
  const library = await getHostedMediaLibrary();
  if (!library) throw new AcademyServiceError("Photograph storage is unavailable.", 503);
  const url = (await library.sign(ctx.organizationId, [p.mediaId], "display")).urls[p.mediaId];
  if (!url) throw new AcademyServiceError("Photograph not found.", 404);
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
});
