import "server-only";
import { sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { db, schema } from "@/db";
import { isBookingError } from "@/lib/booking/errors";
import { AuthzError } from "@/lib/staff";

export const SESSION_COOKIE = "ivl_sid";
export const SESSION_HEADER = "x-ivl-sid";

/** The anonymous browsing session that owns seat holds. Set by proxy.ts on every request. */
export async function getSessionId(): Promise<string> {
  const h = await headers();
  const fromHeader = h.get(SESSION_HEADER);
  if (fromHeader) return fromHeader;
  const c = await cookies();
  const v = c.get(SESSION_COOKIE)?.value;
  if (!v) throw new HttpError(400, "NO_SESSION", "Session missing. Reload the page.");
  return v;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const ok = <T>(data: T, init?: ResponseInit) => NextResponse.json(data, init);

export function fail(e: unknown) {
  unstable_rethrow(e);
  if (e instanceof HttpError)
    return NextResponse.json(
      { error: { code: e.code, message: e.message, details: e.details } },
      { status: e.status },
    );
  if (isBookingError(e)) {
    const status = e.code === "BOOKING_NOT_FOUND" || e.code === "SHOW_NOT_FOUND" ? 404 : 409;
    return NextResponse.json(
      { error: { code: e.code, message: e.message, details: e.details } },
      { status },
    );
  }
  if (e instanceof AuthzError)
    return NextResponse.json(
      { error: { code: e.status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN", message: e.message } },
      { status: e.status },
    );
  if (e instanceof ZodError)
    return NextResponse.json(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Some details look off.",
          details: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 422 },
    );
  void logError("api", e);
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Something went wrong on our side. Please try again." } },
    { status: 500 },
  );
}

/** Error text safe for logs: drops the bound parameters (phones, emails, codes) Drizzle appends to failed queries. */
export const errorMessage = (e: unknown) =>
  String(e instanceof Error ? e.message : e).split("\nparams:")[0];

/** Console plus the `error_log` table, which the monitor cron watches. Never throws. */
export function logError(source: string, e: unknown, route?: string, digest?: string) {
  const message = errorMessage(e).slice(0, 1000);
  console.error(`[${source}]`, message);
  return db
    .insert(schema.errorLog)
    .values({ source, route: route?.slice(0, 300), message, digest })
    .catch(() => {});
}

export async function parseJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Request body must be JSON.");
  }
  return schema.parse(body);
}

/** Wraps a route handler with uniform error handling. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      return fail(e);
    }
  };
}

/** Vercel sets x-real-ip itself; anywhere else the header is client-controlled, so everyone shares one bucket. */
export async function clientIp() {
  if (!process.env.VERCEL) return "local";
  return (await headers()).get("x-real-ip") || "local";
}

/**
 * Fixed-window rate limit stored in Postgres so it holds across serverless instances.
 * Throws 429 when `limit` is exceeded within `windowSec`.
 */
export async function rateLimit(bucket: string, limit: number, windowSec: number, id?: string) {
  if (process.env.RATE_LIMIT_DISABLED === "1") return;
  const key = `${bucket}:${id ?? (await clientIp())}`;
  const windowStart = new Date(Math.floor(Date.now() / (windowSec * 1000)) * windowSec * 1000);
  const rows = await db.execute<{ count: number }>(sql`
    insert into rate_limits (key, window_start, count) values (${key}, ${windowStart.toISOString()}, 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1
    returning count`);
  const count = Number((rows as unknown as { count: number }[])[0]?.count ?? 0);
  if (count > limit)
    throw new HttpError(
      429,
      "RATE_LIMITED",
      "Too many requests. Take a breath and try again in a moment.",
    );
}

export async function pruneRateLimits() {
  await db.execute(sql`delete from rate_limits where window_start < now() - interval '1 day'`);
}
