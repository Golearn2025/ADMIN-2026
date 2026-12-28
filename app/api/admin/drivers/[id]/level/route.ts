import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserRole } from "@/lib/auth/roles";

const LEVELS = new Set(["STANDARD", "PREFERRED", "VIP", "ELITE"]);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getUserRole();
    if (!role.hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const level = String(body.level || "").toUpperCase();
    const reason = String(body.reason || "").trim();
    if (!LEVELS.has(level)) {
      return NextResponse.json({ error: "Invalid driver level" }, { status: 400 });
    }
    if (!reason) {
      return NextResponse.json({ error: "Reason is required" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("set_driver_chauffeur_level", {
      p_driver_id: id,
      p_new_level: level,
      p_reason: reason,
    });

    if (error) {
      const missing = /could not find|does not exist|schema cache/i.test(error.message);
      return NextResponse.json(
        {
          error: missing
            ? "Driver level assignment is available after the prepared migration is applied."
            : error.message,
        },
        { status: missing ? 409 : 400 }
      );
    }

    return NextResponse.json(data ?? { ok: true });
  } catch (error) {
    console.error("Driver level API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
