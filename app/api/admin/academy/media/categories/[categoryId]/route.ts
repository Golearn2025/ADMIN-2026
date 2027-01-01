import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { getHostedMediaLibrary } from "@/lib/academy/media-library/supabase-backend";
import { assertLocalWritesAllowed } from "@/lib/academy/media-library/service";
import { saveLocalCategory } from "@/lib/academy/media-library/store";

export async function PATCH(request: NextRequest, context: { params: Promise<{ categoryId: string }> }) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const { categoryId } = await context.params;
    const body = (await request.json()) ?? {};
    const library = await getHostedMediaLibrary();
    if (library) return NextResponse.json({ category: await library.updateCategory(ctx, categoryId, body) });
    assertLocalWritesAllowed();
    return NextResponse.json({ category: saveLocalCategory(ctx.organizationId, categoryId, body) });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
