import { describe, expect, it, vi } from "vitest";
import { signBody } from "@/lib/whatsapp/inbound";

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: () => {},
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

const webhook = await import("@/app/api/whatsapp/webhook/route");
const simulate = await import("@/app/api/whatsapp/simulate/route");
const simulatePay = await import("@/app/api/whatsapp/simulate/pay/route");

const post = (raw: string, sig?: string) =>
  webhook.POST(
    new Request("http://localhost/api/whatsapp/webhook", {
      method: "POST",
      body: raw,
      headers: sig ? { "x-hub-signature-256": sig } : {},
    }),
  );

describe("WhatsApp webhook", () => {
  const raw = '{"object":"whatsapp_business_account","entry":[]}';

  it("checks the signature over the exact raw body", async () => {
    process.env.WHATSAPP_APP_SECRET = "app-secret";
    try {
      expect((await post(raw, signBody(raw, "app-secret"))).status).toBe(200);
      expect((await post(raw.replace("[]", "[ ]"), signBody(raw, "app-secret"))).status).toBe(401);
      expect((await post(raw, signBody(raw, "other"))).status).toBe(401);
      expect((await post(raw)).status).toBe(401);
    } finally {
      process.env.WHATSAPP_APP_SECRET = "";
    }
  });

  it("rejects everything when the app secret is unset", async () => {
    expect((await post(raw, signBody(raw, ""))).status).toBe(401);
  });
});

describe("WhatsApp simulator", () => {
  it("is staff-only", async () => {
    const body = JSON.stringify({ phone: "919000000001", message: { kind: "text", text: "hi" } });
    const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
    expect(
      (await simulate.POST(req("/api/whatsapp/simulate", { method: "POST", body }), {})).status,
    ).toBe(401);
    expect((await simulate.GET(req("/api/whatsapp/simulate?phone=919000000001"), {})).status).toBe(
      401,
    );
    expect(
      (
        await simulatePay.POST(
          req("/api/whatsapp/simulate/pay", {
            method: "POST",
            body: '{"url":"http://x/pay/test/a","outcome":"success"}',
          }),
          {},
        )
      ).status,
    ).toBe(401);
  });
});
