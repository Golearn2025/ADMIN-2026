import { NextRequest, NextResponse } from "next/server";
import { getUserRole } from "@/lib/auth/roles";
import { getCurrentOrg } from "@/lib/auth/org";
import {
  displayNameFromUser,
  profilePhotoFromUser,
} from "@/lib/auth/admin-profile";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { hasAccess, isSuperAdmin } = await getUserRole();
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

    const currentOrgId = await getCurrentOrg(supabase, user.id);
    let role: string | null = isSuperAdmin ? "root" : null;
    let organizationName: string | null = null;

    if (currentOrgId) {
      const { data: membership } = await supabase
        .from("organization_members")
        .select("role, organizations(name)")
        .eq("user_id", user.id)
        .eq("organization_id", currentOrgId)
        .maybeSingle();

      if (membership?.role) role = membership.role;
      const org = membership?.organizations as { name?: string } | { name?: string }[] | null;
      organizationName = Array.isArray(org) ? org[0]?.name ?? null : org?.name ?? null;

      if (!organizationName) {
        const { data: organization } = await supabase
          .from("organizations")
          .select("name")
          .eq("id", currentOrgId)
          .maybeSingle();
        organizationName = organization?.name ?? null;
      }
    }

    return NextResponse.json({
      id: user.id,
      email: user.email ?? "",
      name: displayNameFromUser(user),
      photoUrl: profilePhotoFromUser(user),
      role,
      organizationId: currentOrgId,
      organizationName,
      isSuperAdmin: !!isSuperAdmin,
    });
  } catch (error) {
    console.error("[admin profile GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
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

    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const { error } = await supabase.auth.updateUser({
      data: {
        ...(user.user_metadata || {}),
        full_name: name,
        name,
      },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, name });
  } catch (error) {
    console.error("[admin profile PATCH]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
