import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/account/session", () => ({ requirePhone: async () => "+919876500111" }));
vi.mock("@/lib/account/profile", () => ({
  ensureProfile: async () => ({ push: [] }),
  updateProfile: async () => null,
}));
vi.mock("@/lib/http", async (orig) => ({
  ...(await orig<typeof import("@/lib/http")>()),
  rateLimit: async () => {},
}));

const { POST } = await import("@/app/api/me/push/route");
const subscribe = (endpoint: string) =>
  POST(
    new Request("http://localhost/api/me/push", {
      method: "POST",
      body: JSON.stringify({ endpoint, keys: { p256dh: "x", auth: "y" } }),
    }),
    { params: Promise.resolve({}) } as never,
  );

describe("push subscriptions", () => {
  it("accept only browser push services, not internal or arbitrary hosts", async () => {
    for (const bad of [
      "https://127.0.0.1/admin",
      "https://localhost:8443/x",
      "https://169.254.169.254/latest",
      "https://internal.example.com/hook",
      "https://fcm.googleapis.com.evil.com/x",
    ])
      expect((await subscribe(bad)).status, bad).toBe(422);
    for (const good of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://web.push.apple.com/abc",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ])
      expect((await subscribe(good)).status, good).toBe(200);
  });
});
