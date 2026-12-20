import { and, eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";

const sid = "c".repeat(32);
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": sid }),
  cookies: async () => ({ get: () => undefined }),
}));
const { POST } = await import("@/app/api/client-error/route");
const { POST: track } = await import("@/app/api/track/route");

const send = (body: unknown) =>
  POST(
    new Request("http://localhost/api/client-error", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

describe("client error reporting", () => {
  it("logs browser errors without query strings and caps each session", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const message = `boom-${Date.now()}`;
    expect((await send({ message, path: "/en/checkout?token=secret" })).status).toBe(200);
    const [row] = await db
      .select()
      .from(schema.errorLog)
      .where(and(eq(schema.errorLog.source, "client"), eq(schema.errorLog.message, message)));
    expect(row.route).toBe("/en/checkout");
    expect((await send({ message: "", path: "/" })).status).toBe(422);
    const codes = [];
    for (let i = 0; i < 10; i++) codes.push((await send({ message, path: "/" })).status);
    expect(codes).toContain(429);
  });

  it("accepts the chat funnel events", async () => {
    for (const name of ["chat_hello", "chat_end"]) {
      const res = await track(
        new Request("http://localhost/api/track", {
          method: "POST",
          body: JSON.stringify({ name }),
        }),
      );
      expect(res.status).toBe(200);
    }
  });
});
