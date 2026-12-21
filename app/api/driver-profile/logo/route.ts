import { NextResponse } from "next/server";
import { BRAND_LOGO_BUCKET, BRAND_LOGO_OBJECT } from "@/lib/chauffeur-profile/logo";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Logo unavailable" }, { status: 503 });
  }

  const { data, error } = await admin.storage
    .from(BRAND_LOGO_BUCKET)
    .download(BRAND_LOGO_OBJECT);

  if (error || !data) {
    return NextResponse.json({ error: "Logo unavailable" }, { status: 404 });
  }

  const bytes = Buffer.from(await data.arrayBuffer());
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": data.type || "image/webp",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
    },
  });
}
