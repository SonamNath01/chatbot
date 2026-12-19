import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": "c".repeat(32) }),
  cookies: async () => ({ get: () => undefined }),
}));

const { POST } = await import("@/app/api/voice/transcribe/route");

const upload = (blob: Blob, headers: Record<string, string> = {}) => {
  const form = new FormData();
  form.set("audio", blob);
  return POST(
    new Request("http://localhost/api/voice/transcribe", { method: "POST", body: form, headers }),
  );
};

describe("voice transcribe uploads", () => {
  beforeEach(async () => {
    await db.execute(sql`delete from rate_limits where key like 'voice-%'`);
  });

  it("refuses an oversized body before parsing it", async () => {
    const r = await upload(new Blob([new Uint8Array(10)], { type: "audio/webm" }), {
      "content-length": "50000000",
    });
    expect(r.status).toBe(413);
  });

  it("refuses an oversized recording", async () => {
    expect(
      (await upload(new Blob([new Uint8Array(2_600_000)], { type: "audio/webm" }))).status,
    ).toBe(413);
  });

  it("refuses files that are not audio", async () => {
    expect((await upload(new Blob(["<script>"], { type: "text/html" }))).status).toBe(415);
  });

  it("passes real audio through to the (unconfigured) speech service", async () => {
    expect(
      (await upload(new Blob([new Uint8Array(100)], { type: "audio/webm;codecs=opus" }))).status,
    ).toBe(503);
  });
});
