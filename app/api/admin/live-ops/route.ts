import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { buildLiveOps } from "@/lib/ops/live-eta";

export async function GET() {
  const admin = await requireAdminAccess();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const drivers = await buildLiveOps();
    return NextResponse.json({ drivers });
  } catch (error) {
    console.error("LIVE OPS ERROR:", error);
    return NextResponse.json({ error: "Unable to load live operations" }, { status: 500 });
  }
}
