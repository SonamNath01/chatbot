import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "ivl_sid";
const SESSION_HEADER = "x-ivl-sid";
const CSRF_EXEMPT = ["/api/webhooks/", "/api/whatsapp/webhook", "/api/auth/", "/api/cron/"];
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function newId() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (UNSAFE.has(req.method) && pathname.startsWith("/api/") && !CSRF_EXEMPT.some((p) => pathname.startsWith(p))) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (!origin || !host || new URL(origin).host !== host) {
      return NextResponse.json({ error: { code: "CSRF", message: "Cross-site request blocked." } }, { status: 403 });
    }
  }

  let sid = req.cookies.get(SESSION_COOKIE)?.value;
  const isNew = !sid || !/^[a-f0-9]{32}$/.test(sid);
  if (isNew) sid = newId();
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(SESSION_HEADER, sid!);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  if (isNew) res.cookies.set(SESSION_COOKIE, sid!, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/|media/|.*\\.(?:png|jpg|jpeg|svg|webp|avif|mp4|webm|woff2|ico|txt|xml)$).*)"],
};
