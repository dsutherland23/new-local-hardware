import { NextRequest, NextResponse } from "next/server";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const PRIVATE_PREFIXES = [
  "/admin",
  "/account",
  "/cart",
  "/checkout",
  "/payment",
  "/order-confirmation",
  "/track-order",
  "/login",
  "/register",
  "/forgot-password",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. CSRF defence-in-depth: reject cross-origin state-changing API calls.
  //    The payment webhook is server-to-server and authenticated by HMAC signature instead.
  if (
    pathname.startsWith("/api/") &&
    MUTATING.has(request.method) &&
    pathname !== "/api/payments/webhook"
  ) {
    const origin = request.headers.get("origin");
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        /* invalid origin */
      }
      if (originHost !== request.headers.get("host")) {
        return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 });
      }
    }
  }

  // 2. Server-side gate for the admin console (APIs still enforce RBAC per request).
  if (pathname.startsWith("/admin") && !request.cookies.get("ibh_session")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next();

  // 3. Keep private/transactional pages out of search indexes and shared caches.
  if (PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "private, no-store");
  }
  if (pathname.startsWith("/api/")) {
    response.headers.set("Cache-Control", "no-store");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/|uploads/).*)"],
};
