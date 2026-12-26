/**
 * POST /api/admin/dispatch/test-alert
 * Asks the site to send the three new-booking alerts (call, SMS, WhatsApp) for a made-up booking
 * and returns what happened to each. Needs BOOKING_WEBHOOK_SECRET (same value as on the site) and,
 * optionally, SITE_BASE_URL (default https://vantage-lane.com) in this app's environment.
 */
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const secret = process.env.BOOKING_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json(
      {
        error: "BOOKING_WEBHOOK_SECRET is not set in the admin's environment.",
      },
      { status: 500 }
    );
  }

  const base = (
    process.env.SITE_BASE_URL || "https://vantage-lane.com"
  ).replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/webhooks/dispatch-test`, {
      method: "POST",
      headers: { "x-webhook-secret": secret },
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { error: `The site answered ${res.status}.` },
        { status: 502 }
      );
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Could not reach the site." },
      { status: 502 }
    );
  }
}
