import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { replaceLocalMedia } from "@/lib/academy/media-library/store";
import { loadMediaLibraryContext, syncLocalMediaToFixtures, toLibraryItem, usageForMedia } from "@/lib/academy/media-library/usage";
import { ACADEMY_MEDIA_MAX_BYTES } from "@/lib/academy/media-library/framing";
import { AcademyServiceError } from "@/lib/academy/services/helpers";

export async function POST(request: NextRequest, context: { params: Promise<{ mediaId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const { mediaId } = await context.params;
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AcademyServiceError("Choose a replacement photograph.", 400);
    if (file.size > ACADEMY_MEDIA_MAX_BYTES) throw new AcademyServiceError("Photographs must be 12 MB or smaller.", 400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const asset = await replaceLocalMedia({
      organizationId: ctx.organizationId,
      mediaId,
      bytes,
      fileName: file.name,
      mimeType: file.type,
    });
    syncLocalMediaToFixtures(asset);
    const { snapshot } = await loadMediaLibraryContext(ctx.organizationId, ctx.actorUserId);
    return NextResponse.json({ item: toLibraryItem(asset, usageForMedia(snapshot, asset.id)) });
  } catch (error) {
    if (error instanceof AcademyServiceError) return academyErrorResponse(error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Replace failed." }, { status: 400 });
  }
}
