import { NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { loadAdminWorkQueues } from "@/lib/document-intelligence/admin-work-queues";

export const runtime = "nodejs";

export async function GET() {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  const payload = await loadAdminWorkQueues({ queue: "PHOTO_APPROVAL", page: 1, pageSize: 100 });
  return NextResponse.json({
    source: payload.source,
    total: payload.photos.length,
    photos: payload.photos,
  });
}
