import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { assertLocalWritesAllowed, hostedItem } from "@/lib/academy/media-library/service";
import { getHostedMediaLibrary } from "@/lib/academy/media-library/supabase-backend";
import { isMediaLocked, readMediaSnapshot } from "@/lib/academy/media-library/usage";
import { findLibraryAsset, updateLocalMedia } from "@/lib/academy/media-library/store";
import { loadMediaLibraryContext, syncLocalMediaToFixtures, toLibraryItem, usageForMedia } from "@/lib/academy/media-library/usage";
import { clampFocalPoint } from "@/lib/academy/media-library/validate";
import { AcademyServiceError } from "@/lib/academy/services/helpers";

export async function GET(_: NextRequest, context: { params: Promise<{ mediaId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const { mediaId } = await context.params;
    const library = await getHostedMediaLibrary();
    if (library) {
      const asset = await library.get(ctx.organizationId, mediaId);
      return NextResponse.json({ item: hostedItem(asset, await readMediaSnapshot(ctx.organizationId, ctx.actorUserId)), durableStorageReady: true });
    }
    const { snapshot, hosted } = await loadMediaLibraryContext(ctx.organizationId, ctx.actorUserId);
    const asset = findLibraryAsset(ctx.organizationId, mediaId, hosted);
    if (!asset) throw new AcademyServiceError("Photograph not found.", 404);
    return NextResponse.json({ item: toLibraryItem(asset, usageForMedia(snapshot, asset.id)), durableStorageReady: false });
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ mediaId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const { mediaId } = await context.params;
    const library = await getHostedMediaLibrary();
    if (library) {
      const snapshot = await readMediaSnapshot(ctx.organizationId, ctx.actorUserId);
      const asset = await library.update(ctx, mediaId, (await request.json()) ?? {}, isMediaLocked(snapshot, mediaId));
      return NextResponse.json({ item: hostedItem(asset, snapshot) });
    }
    assertLocalWritesAllowed();
    const { snapshot, hosted } = await loadMediaLibraryContext(ctx.organizationId, ctx.actorUserId);
    const current = findLibraryAsset(ctx.organizationId, mediaId, hosted);
    if (!current) throw new AcademyServiceError("Photograph not found.", 404);
    if (current.source !== "local") {
      throw new AcademyServiceError("This photograph cannot be edited yet.", 409);
    }
    const body = await request.json();
    const asset = updateLocalMedia(ctx.organizationId, mediaId, {
      alt: typeof body.alt === "string" ? body.alt : undefined,
      caption: typeof body.caption === "string" ? body.caption : undefined,
      category: typeof body.category === "string" ? body.category : undefined,
      focalPoint: body.focalPoint ? clampFocalPoint(body.focalPoint) : undefined,
      status: body.status === "archived" || body.status === "ready" ? body.status : undefined,
    });
    syncLocalMediaToFixtures(asset);
    return NextResponse.json({ item: toLibraryItem(asset, usageForMedia(snapshot, asset.id)) });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
