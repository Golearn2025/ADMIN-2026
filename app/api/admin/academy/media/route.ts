import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { isAcademyMediaCategory } from "@/lib/academy/media-library/categories";
import { listLibraryAssets, uploadLocalMedia } from "@/lib/academy/media-library/store";
import { loadMediaLibraryContext, toLibraryItem, usageForMedia } from "@/lib/academy/media-library/usage";
import { getAcademyRepository } from "@/lib/academy/repository";
import { academyUsesDatabase } from "@/lib/academy/runtime";
import { AcademyServiceError } from "@/lib/academy/services/helpers";
import { nowIso } from "@/lib/academy/ids";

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
      categories: [
        "Brand Assets",
        "Chauffeurs",
        "Fleet",
        "Vehicle Interior",
        "Airports",
        "Hotels & Hospitality",
        "VIP & Corporate",
        "Training Scenarios",
        "Course Covers",
        "Certificates",
        "General",
      ],
      durableStorageReady: false,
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
    const form = await request.formData();
    const files = form.getAll("files").filter((item): item is File => item instanceof File);
    const single = form.get("file");
    if (single instanceof File) files.push(single);
    if (!files.length) throw new AcademyServiceError("Choose at least one photograph.", 400);
    const category = String(form.get("category") || "General");
    const uploaded = [];
    for (const file of files) {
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
      if (!academyUsesDatabase()) {
        const repo = getAcademyRepository();
        const snapshot = repo.read();
        if (!snapshot.media.some((item) => item.id === asset.id)) {
          snapshot.media.push({
            id: asset.id,
            organizationId: ctx.organizationId,
            key: asset.originalKey,
            kind: "image",
            alt: asset.alt,
            localPublicPath: `/api/admin/academy/media/${asset.id}/file?variant=display`,
            webpPublicPath: null,
            replaceable: true,
            createdAt: asset.createdAt,
            updatedAt: nowIso(),
          });
          repo.write(snapshot);
        }
      }
    }
    const { snapshot, hosted } = await loadMediaLibraryContext(ctx.organizationId, ctx.actorUserId);
    return NextResponse.json({
      items: uploaded.map((asset) => toLibraryItem(asset, usageForMedia(snapshot, asset.id))),
      hosted: hosted.length,
    });
  } catch (error) {
    if (error instanceof AcademyServiceError) return academyErrorResponse(error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 400 });
  }
}
