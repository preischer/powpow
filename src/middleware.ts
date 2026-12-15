import { NextRequest, NextResponse } from "next/server";

/**
 * Content-Security-Policy with a per-request nonce: only our own scripts run, nothing can frame
 * the site, and forms can only post back to us. Listing photos come from any https host.
 */
/**
 * Site taken down 2026-12-15 after a Gemini budget alert. Every page, API route and server action
 * answers 503, so nothing can reach Gemini or Firestore. Set to false (or revert this commit) to bring it back.
 */
const MAINTENANCE = true;

const DOWN_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>powpow is resting</title></head>
<body style="font-family:system-ui,sans-serif;background:#f6efe2;color:#2a211b;display:grid;place-items:center;min-height:100vh;margin:0">
<main style="text-align:center;padding:2rem"><h1 style="margin:0 0 .5rem">powpow is taking a break</h1><p>The site is offline for now. Check back soon.</p></main></body></html>`;

export function middleware(request: NextRequest) {
  if (MAINTENANCE) {
    return new NextResponse(DOWN_PAGE, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "86400", "X-Robots-Tag": "noindex" },
    });
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // Invite links are secrets: keep trip pages out of search engines and shared caches.
  if (request.nextUrl.pathname.startsWith("/t/")) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Cache-Control", "private, no-store");
  }
  return res;
}

export const config = {
  matcher: [{ source: "/((?!_next/static|_next/image|favicon.ico|icon.svg).*)" }],
};
