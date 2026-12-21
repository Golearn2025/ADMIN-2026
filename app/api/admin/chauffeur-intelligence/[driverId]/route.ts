import { NextResponse } from "next/server";
import { requireAdminAccess } from "@/lib/auth/require-admin";
import { getProfileDataMode, getProfileStore } from "@/lib/chauffeur-profile/store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ driverId: string }> }
) {
  const admin = await requireAdminAccess();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { driverId } = await params;
  const store = getProfileStore();
  const profile = await store.getAdminProfile(driverId);
  if (!profile) {
    return NextResponse.json({ error: "Driver not found" }, { status: 404 });
  }

  return NextResponse.json({
    schemaReady: await store.schemaReady(),
    dataMode: getProfileDataMode(),
    profile,
  });
}
