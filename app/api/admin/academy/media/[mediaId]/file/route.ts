import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { getHostedMediaLibrary } from "@/lib/academy/media-library/supabase-backend";
import { presentationPublicUrl } from "@/lib/academy/media-library/presentation";
import { findLibraryAsset, localAssetFile } from "@/lib/academy/media-library/store";
import { loadMediaLibraryContext } from "@/lib/academy/media-library/usage";
import { AcademyServiceError } from "@/lib/academy/services/helpers";

export async function GET(request: NextRequest, context: { params: Promise<{ mediaId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const { mediaId } = await context.params;
    const variantParam = request.nextUrl.searchParams.get("variant");
    const variant = variantParam === "original" || variantParam === "thumb" ? variantParam : "display";
    const library = await getHostedMediaLibrary();
    if (library) {
      const url = (await library.sign(ctx.organizationId, [mediaId], variant)).urls[mediaId];
      if (!url) throw new AcademyServiceError("Photograph not found.", 404);
      return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
    }
    const asset =
      findLibraryAsset(ctx.organizationId, mediaId) ??
      findLibraryAsset(ctx.organizationId, mediaId, (await loadMediaLibraryContext(ctx.organizationId, ctx.actorUserId)).hosted);
    if (!asset) throw new AcademyServiceError("Photograph not found.", 404);

    if (asset.source === "presentation") {
      const publicUrl = presentationPublicUrl(asset, variant);
      if (!publicUrl) throw new AcademyServiceError("Photograph file is missing.", 404);
      const disk = join(process.cwd(), "public", publicUrl.replace(/^\//, ""));
      const bytes = readFileSync(disk);
      return new NextResponse(bytes, {
        headers: {
          "Content-Type": publicUrl.endsWith(".webp") ? "image/webp" : "image/jpeg",
          "Cache-Control": "private, max-age=60",
        },
      });
    }

    if (asset.source === "hosted") {
      throw new AcademyServiceError("Hosted Academy Storage is not approved yet.", 409);
    }

    const file = localAssetFile(ctx.organizationId, mediaId, variant);
    if (!file) throw new AcademyServiceError("Photograph file is missing.", 404);
    return new NextResponse(readFileSync(file.path), {
      headers: {
        "Content-Type": file.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
