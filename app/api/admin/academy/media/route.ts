import { NextRequest, NextResponse } from "next/server";
import { academyUsesDatabase } from "@/lib/academy/runtime";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { ACADEMY_MEDIA_CATEGORIES, isAcademyMediaCategory } from "@/lib/academy/media-library/categories";
import { listLibraryAssets, uploadLocalMedia } from "@/lib/academy/media-library/store";
import { loadMediaLibraryContext, syncLocalMediaToFixtures, toLibraryItem, usageForMedia } from "@/lib/academy/media-library/usage";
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
    const { snapshot, hosted } = await loadMediaLibraryContext(ctx.organizationId, ctx.actorUserId);
    const items = listLibraryAssets(ctx.organizationId, hosted)
      .filter((asset) => includeArchived || asset.status !== "archived")
      .filter((asset) => !category || asset.category === category)
      .filter((asset) => {
        if (!query) return true;
        return `${asset.alt} ${asset.caption} ${asset.originalName} ${asset.category}`.toLowerCase().includes(query);
      })
      .map((asset) => toLibraryItem(asset, usageForMedia(snapshot, asset.id)));
    return NextResponse.json({
      items,
      categories: ACADEMY_MEDIA_CATEGORIES,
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
    if (Number(request.headers.get("content-length") ?? 0) > ACADEMY_MEDIA_MAX_BYTES * 2 + 65536) {
      throw new AcademyServiceError("Photographs must be 12 MB or smaller.", 400);
    }
    const form = await request.formData();
    const files = form.getAll("files").filter((item): item is File => item instanceof File);
    const single = form.get("file");
    if (single instanceof File) files.push(single);
    if (!files.length) throw new AcademyServiceError("Choose at least one photograph.", 400);
    const category = String(form.get("category") || "General");
    const uploaded = [];
    for (const file of files) {
      if (file.size > ACADEMY_MEDIA_MAX_BYTES) throw new AcademyServiceError("Photographs must be 12 MB or smaller.", 400);
      const bytes = Buffer.from(await file.arrayBuffer());
      const asset = await uploadLocalMedia({
        organizationId: ctx.organizationId,
        bytes,
        fileName: file.name,
        mimeType: file.type,
        alt: String(form.get("alt") || ""),
        caption: String(form.get("caption") || ""),
        category: isAcademyMediaCategory(category) ? category : "General",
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
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 400 });
  }
}
