import { NextResponse, type NextRequest } from "next/server";
import { humanCheck } from "@/lib/pow";
import { csp } from "@/lib/csp";
import { embedOrigins, frameAncestors } from "@/lib/embed";

const SESSION_COOKIE = "ivl_sid";
const SESSION_HEADER = "x-ivl-sid";
const CSRF_EXEMPT = [
  "/api/webhooks",
  "/api/whatsapp/webhook",
  "/api/auth",
  "/api/cron",
  "/api/mcp",
];
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const LOCALES = ["en", "gu", "hi"];
const LOCALE_COOKIE = "ivl_lang";
/** Top-level page folders under `app/[locale]`; anything else gets a real 404 (tested against the folder list). */
export const LOCALE_PAGES = new Set([
  "book",
  "bookings",
  "calendar",
  "cinemas",
  "club",
  "complaints",
  "events",
  "family",
  "festivals",
  "gift-cards",
  "help",
  "how-maxi-works",
  "kiosk",
  "lost-found",
  "me",
  "movies",
  "my-data",
  "offers",
  "pass",
  "pay",
  "plan",
  "poll",
  "privacy",
  "private-screenings",
  "refer",
  "safety",
  "status",
  "ticket-check",
  "track",
  "trust",
]);
const UNLOCALISED = [
  "/api",
  "/admin",
  "/_next",
  "/.well-known",
  "/embed",
  "/maxi.js",
  "/embed-test.html",
  "/sw.js",
  "/manifest.webmanifest",
];

/** Admin paths that load without a session; every other admin page redirects at the edge instead of streaming a shell. */
const ADMIN_OPEN = ["/admin/sign-in", "/admin/app-icon", "/admin/manifest.webmanifest"];

function preferredLocale(req: NextRequest) {
  const c = req.cookies.get(LOCALE_COOKIE)?.value;
  if (c && LOCALES.includes(c)) return c;
  const al = (req.headers.get("accept-language") ?? "").toLowerCase();
  for (const part of al.split(",")) {
    const tag = part.trim().slice(0, 2);
    if (tag === "gu" || tag === "hi") return tag;
    if (tag === "en") return "en";
  }
  return "en";
}

function newId() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || !URL.canParse(origin)) return false;
  const host =
    (process.env.VERCEL && req.headers.get("x-forwarded-host")) || req.headers.get("host");
  return new URL(origin).host === host;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    UNSAFE.has(req.method) &&
    pathname.startsWith("/api/") &&
    !CSRF_EXEMPT.some((p) => pathname === p || pathname.startsWith(`${p}/`)) &&
    !sameOrigin(req)
  ) {
    return NextResponse.json(
      { error: { code: "CSRF", message: "Cross-site request blocked." } },
      { status: 403 },
    );
  }

  if (req.method === "POST" && pathname.startsWith("/api/")) {
    const ip = (process.env.VERCEL && req.headers.get("x-real-ip")) || "local";
    const challenge = await humanCheck(pathname, ip, req.headers.get("x-human-proof"));
    if (challenge) return NextResponse.json(challenge, { status: 428 });
  }

  if (
    (pathname === "/admin" || pathname.startsWith("/admin/")) &&
    !ADMIN_OPEN.some((p) => pathname.startsWith(p)) &&
    !req.cookies.getAll().some((c) => c.name.endsWith("better-auth.session_token"))
  )
    return NextResponse.redirect(new URL("/admin/sign-in", req.url), 307);

  const first = pathname.split("/")[1] ?? "";
  if (
    !UNLOCALISED.some((p) => pathname === p || pathname.startsWith(`${p}/`)) &&
    !LOCALES.includes(first)
  ) {
    const url = req.nextUrl.clone();
    url.pathname = `/${preferredLocale(req)}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url, 307);
  }

  let sid = req.cookies.get(SESSION_COOKIE)?.value;
  const isNew = !sid || !/^[a-f0-9]{32}$/.test(sid);
  if (isNew) sid = newId();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(SESSION_HEADER, sid!);
  const page = LOCALES.includes(first) ? pathname.split("/")[2] : "";
  const res = NextResponse.next({
    request: { headers: requestHeaders },
    status: page && !LOCALE_PAGES.has(page) ? 404 : undefined,
  });
  const isDocument = (req.headers.get("sec-fetch-dest") ?? "document") === "document";
  if (isDocument && LOCALES.includes(first) && req.cookies.get(LOCALE_COOKIE)?.value !== first)
    res.cookies.set(LOCALE_COOKIE, first, {
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  if (isNew && pathname.startsWith("/embed/"))
    res.cookies.set(SESSION_COOKIE, sid!, {
      httpOnly: true,
      sameSite: "none",
      secure: true,
      partitioned: true,
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  else if (isNew)
    res.cookies.set(SESSION_COOKIE, sid!, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  if (pathname.startsWith("/embed/"))
    res.headers.set(
      "Content-Security-Policy",
      csp.replace("frame-ancestors 'none'", frameAncestors(await embedOrigins())),
    );
  if (pathname === "/embed-test.html")
    res.headers.set("Content-Security-Policy", csp.replace("frame-src", "frame-src 'self'"));
  return res;
}

export const config = {
  matcher: [
    "/api/:path*",
    "/((?!_next/static|_next/image|favicon.ico|fonts/|media/|.*\\.(?:png|jpg|jpeg|svg|webp|avif|mp4|webm|woff2|ico|txt|xml)$).*)",
  ],
};
