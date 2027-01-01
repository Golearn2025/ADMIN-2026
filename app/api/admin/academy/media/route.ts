import { after, NextRequest, NextResponse } from "next/server";
import { academyUsesDatabase } from "@/lib/academy/runtime";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { assertLocalWritesAllowed, hostedItem, hostedUpload, readUploadForm, recoverOccasionally } from "@/lib/academy/media-library/service";
import { listLibraryAssets, listLocalCategories, uploadLocalMedia } from "@/lib/academy/media-library/store";
import { getHostedMediaLibrary } from "@/lib/academy/media-library/supabase-backend";
import type { AcademyMediaAsset } from "@/lib/academy/media-library/types";
import { loadMediaLibraryContext, readMediaSnapshot, syncLocalMediaToFixtures, toLibraryItem, usageForMedia } from "@/lib/academy/media-library/usage";
import { AcademyServiceError } from "@/lib/academy/services/helpers";
import { ACADEMY_MEDIA_MAX_BYTES } from "@/lib/academy/media-library/framing";

export async function GET(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const query = request.nextUrl.searchParams.get("q")?.trim().toLowerCase() ?? "";
    const category = request.nextUrl.searchParams.get("category") ?? "";
    const includeArchived = request.nextUrl.searchParams.get("archived") === "1";
    const local = listLocalCategories(ctx.organizationId);
    const localName = local.find((c) => c.id === category)?.name ?? category;
    const visible = (asset: AcademyMediaAsset) =>
      (includeArchived || asset.status !== "archived") &&
      (!category || (asset.categoryId ? asset.categoryId === category : asset.category === localName)) &&
      (!query || `${asset.alt} ${asset.caption} ${asset.originalName} ${asset.category}`.toLowerCase().includes(query));

    const library = await getHostedMediaLibrary();
    if (library) {
      after(() => recoverOccasionally(library, ctx.organizationId));
      const [snapshot, { assets, categories }] = await Promise.all([
        readMediaSnapshot(ctx.organizationId, ctx.actorUserId),
        library.list(ctx.organizationId),
      ]);
      return NextResponse.json({ items: assets.filter(visible).map((a) => hostedItem(a, snapshot)), categories, durableStorageReady: true });
    }
    const { snapshot, hosted } = await loadMediaLibraryContext(ctx.organizationId, ctx.actorUserId);
    const items = listLibraryAssets(ctx.organizationId, hosted)
      .filter(visible)
      .map((asset) => toLibraryItem(asset, usageForMedia(snapshot, asset.id)));
    return NextResponse.json({
      items,
      categories: local,
      durableStorageReady: !academyUsesDatabase(),
    });
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const form = await readUploadForm(request);
    const library = await getHostedMediaLibrary();
    if (library) {
      const asset = await hostedUpload(library, ctx, form);
      return NextResponse.json({ items: [hostedItem(asset, await readMediaSnapshot(ctx.organizationId, ctx.actorUserId))] });
    }
    assertLocalWritesAllowed();
    const files = form.getAll("files").filter((item): item is File => item instanceof File);
    const single = form.get("file");
    if (single instanceof File) files.push(single);
    if (!files.length) throw new AcademyServiceError("Choose at least one photograph.", 400);
    const uploaded = [];
    for (const file of files) {
      if (file.size > ACADEMY_MEDIA_MAX_BYTES) throw new AcademyServiceError("Photographs must be 10 MB or smaller.", 400);
      const asset = await uploadLocalMedia({
        organizationId: ctx.organizationId,
        bytes: Buffer.from(await file.arrayBuffer()),
        fileName: file.name,
        mimeType: file.type,
        alt: String(form.get("alt") || ""),
        caption: String(form.get("caption") || ""),
        category: String(form.get("category") || ""),
      });
      uploaded.push(asset);
      syncLocalMediaToFixtures(asset);
    }
    const { snapshot } = await loadMediaLibraryContext(ctx.organizationId, ctx.actorUserId);
    return NextResponse.json({
      items: uploaded.map((asset) => toLibraryItem(asset, usageForMedia(snapshot, asset.id))),
    });
  } catch (error) {
    if (error instanceof AcademyServiceError) return academyErrorResponse(error);
    if (process.env.ACADEMY_MEDIA_STORAGE === "1") return academyErrorResponse(error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 400 });
  }
}
