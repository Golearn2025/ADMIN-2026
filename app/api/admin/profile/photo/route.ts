import { NextRequest, NextResponse } from "next/server";
import { getUserRole } from "@/lib/auth/roles";
import {
  ADMIN_PROFILE_BUCKET,
  adminProfileObjectPath,
} from "@/lib/auth/admin-profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const { hasAccess } = await getUserRole();
    if (!hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Server misconfiguration: admin client unavailable" },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const photo = formData.get("photo");
    if (!(photo instanceof File)) {
      return NextResponse.json({ error: "No photo provided" }, { status: 400 });
    }
    if (!photo.type.startsWith("image/")) {
      return NextResponse.json({ error: "File must be an image" }, { status: 400 });
    }
    if (photo.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Image must be smaller than 5MB" },
        { status: 400 }
      );
    }

    const extension = photo.name.split(".").pop() || "jpg";
    const objectPath = adminProfileObjectPath(user.id, extension);
    const bytes = Buffer.from(await photo.arrayBuffer());

    const { error: uploadError } = await admin.storage
      .from(ADMIN_PROFILE_BUCKET)
      .upload(objectPath, bytes, {
        contentType: photo.type,
        upsert: true,
      });

    if (uploadError) {
      console.error("[admin profile photo]", uploadError);
      return NextResponse.json({ error: "Failed to upload photo" }, { status: 500 });
    }

    const {
      data: { publicUrl },
    } = admin.storage.from(ADMIN_PROFILE_BUCKET).getPublicUrl(objectPath);
    const photoUrl = `${publicUrl}?t=${Date.now()}`;

    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...(user.user_metadata || {}),
        profile_photo_url: photoUrl,
        avatar_url: photoUrl,
      },
    });

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, photoUrl });
  } catch (error) {
    console.error("[admin profile photo POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
