import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/webhooks/rcs/route";

const call = (body: unknown) =>
  POST(new Request("http://x/api/webhooks/rcs", { method: "POST", body: JSON.stringify(body) }));

describe("RCS client token handshake", () => {
  afterEach(() => {
    delete process.env.RCS_CLIENT_TOKEN;
  });

  it("refuses when no token is configured", async () => {
    expect((await call({ clientToken: "", secret: "s" })).status).toBe(403);
  });

  it("refuses a wrong token and echoes the secret for the right one", async () => {
    process.env.RCS_CLIENT_TOKEN = "rcs-token-123";
    expect((await call({ clientToken: "rcs-token-124", secret: "s" })).status).toBe(403);
    const ok = await call({ clientToken: "rcs-token-123", secret: "s" });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ secret: "s" });
  });
});
