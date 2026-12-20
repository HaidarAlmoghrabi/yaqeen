import { NextResponse, type NextRequest } from "next/server";

const publicRoutes = new Set(["/", "/download", "/admin-ads"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/calendar" || pathname === "/roznama" || pathname === "/quran") {
    return NextResponse.redirect(new URL("/", request.url), 308);
  }
  if (publicRoutes.has(pathname) || pathname.startsWith("/api/") || pathname.startsWith("/audio/")) {
    return NextResponse.next();
  }
  const destination = request.nextUrl.clone();
  destination.pathname = "/";
  destination.search = "";
  return NextResponse.rewrite(destination);
}

export const config = {
  matcher: [
    "/((?!_next/|favicon\\.ico|icon\\.png|apple-icon\\.png|sw\\.js|manifest\\.json|logo\\.png|icon-192\\.png|icon-512\\.png|yaqeen-emblem-192\\.png|yaqeen-emblem-512\\.png|yaqeen-apple-180\\.png|downloads/).*)",
  ],
};
