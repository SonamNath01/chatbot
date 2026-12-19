import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": "f".repeat(32) }),
  cookies: async () => ({ get: () => undefined }),
}));
const { POST } = await import("@/app/api/track/route");

const track = (props: Record<string, string>) =>
  POST(
    new Request("http://localhost/api/track", {
      method: "POST",
      body: JSON.stringify({ name: "visit", props }),
    }),
  );

describe("analytics events", () => {
  it("refuse oversized property bags", async () => {
    expect((await track({ path: "/en" })).status).toBe(200);
    expect(
      (
        await track(
          Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`k${i}`, "x".repeat(200)])),
        )
      ).status,
    ).toBe(422);
    expect((await track({ ["k".repeat(500)]: "x" })).status).toBe(422);
  });
});
