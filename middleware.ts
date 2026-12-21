import { updateSession } from "@/lib/supabase/middleware";
import { NextResponse, type NextRequest } from "next/server";

function isProfileHost(host: string) {
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  return hostname === "profile.vantage-lane.com" || hostname === "profile.localhost";
}

function isAllowedOnProfileHost(pathname: string) {
  return (
    pathname === "/" ||
    pathname === "/driver-profile" ||
    pathname.startsWith("/driver-profile/") ||
    pathname.startsWith("/api/driver-profile") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico"
  );
}

export async function middleware(request: NextRequest) {
  const host = request.headers.get("host") || "";
  const pathname = request.nextUrl.pathname;

  if (pathname.startsWith("/api")) {
    if (isProfileHost(host) && !pathname.startsWith("/api/driver-profile")) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.next();
  }

  if (isProfileHost(host)) {
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/driver-profile";
      return NextResponse.rewrite(url);
    }
    if (!isAllowedOnProfileHost(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/driver-profile";
      return NextResponse.redirect(url);
    }
  }

  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|css|js)$).*)",
  ],
};
