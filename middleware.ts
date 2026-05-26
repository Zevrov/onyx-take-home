import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/markets", "/portfolio"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const needsAuth = PROTECTED.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
  if (!needsAuth) return NextResponse.next();

  const token = req.cookies.get("onyx_session")?.value;
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  // Note: we don't verify the JWT here (Edge runtime can't easily share the
  // signing secret bundling here is fine, but skipping verify keeps middleware
  // simple; server components call getCurrentUser() which DOES verify).
  return NextResponse.next();
}

export const config = {
  matcher: ["/markets/:path*", "/portfolio/:path*"],
};
