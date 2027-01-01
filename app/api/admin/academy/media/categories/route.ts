import { NextRequest, NextResponse } from "next/server";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "@/lib/academy/http";
import { getHostedMediaLibrary } from "@/lib/academy/media-library/supabase-backend";
import { assertLocalWritesAllowed } from "@/lib/academy/media-library/service";
import { listLocalCategories, saveLocalCategory } from "@/lib/academy/media-library/store";

export async function GET() {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const library = await getHostedMediaLibrary();
    return NextResponse.json({ categories: library ? await library.categories(ctx.organizationId) : listLocalCategories(ctx.organizationId) });
  } catch (error) {
    return academyErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const gate = await requireAcademyAdmin();
  if ("error" in gate && gate.error) return gate.error;
  try {
    const ctx = academyAccessContext(gate);
    const body = (await request.json()) ?? {};
    const library = await getHostedMediaLibrary();
    if (library) return NextResponse.json({ category: await library.createCategory(ctx, body.name) });
    assertLocalWritesAllowed();
    return NextResponse.json({ category: saveLocalCategory(ctx.organizationId, null, { name: body.name }) });
  } catch (error) {
    return academyErrorResponse(error);
  }
}
