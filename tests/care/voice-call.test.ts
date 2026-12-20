import { afterEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { POST } from "@/app/api/webhooks/voice/route";
import { twilioSignature, verifyTwilio } from "@/lib/voice-call";
import { resetFixtures } from "../helpers/fixtures";

const TOKEN = "twilio-test-token";
const URL_ = `${(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "")}/api/webhooks/voice`;

function call(params: Record<string, string>, sign = true) {
  return POST(
    new Request(URL_, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...(sign ? { "x-twilio-signature": twilioSignature(URL_, params, TOKEN) } : {}),
      },
      body: new URLSearchParams(params).toString(),
    }),
  );
}

afterEach(() => {
  delete process.env.TWILIO_AUTH_TOKEN;
  delete process.env.BOX_OFFICE_PHONE;
});

describe("Call Maxi phone line", () => {
  it("matches Twilio's published signature example", () => {
    const params = {
      CallSid: "CA1234567890ABCDE",
      Caller: "+12349013030",
      Digits: "1234",
      From: "+12349013030",
      To: "+18005551212",
    };
    const url = "https://mycompany.com/myapp.php?foo=1&bar=2";
    expect(twilioSignature(url, params, "12345")).toBe("0/KCTR6DLpKmkAf8muzZqo1nDgQ=");
    expect(verifyTwilio(url, params, "0/KCTR6DLpKmkAf8muzZqo1nDgQ=", undefined)).toBe(false);
  });

  it("refuses unsigned or wrongly signed calls, and everything without a token", async () => {
    expect((await call({ From: "+919876543210" })).status).toBe(401);
    process.env.TWILIO_AUTH_TOKEN = TOKEN;
    expect((await call({ From: "+919876543210" }, false)).status).toBe(401);
  });

  it("reads the menu in three languages, sends a link on 1 and rings the box office on 2", async () => {
    await resetFixtures();
    process.env.TWILIO_AUTH_TOKEN = TOKEN;
    const menu = await (await call({ CallSid: "CA1", From: "+919876543210" })).text();
    expect(menu).toContain("<Gather");
    expect(menu).toMatch(/language="hi-IN"/);
    expect(menu).toMatch(/language="gu-IN"/);

    const sent = await (await call({ CallSid: "CA1", From: "+919876543210", Digits: "1" })).text();
    expect(sent).toContain("<Hangup/>");
    const rows = await db.select().from(schema.notifications);
    expect(rows.find((r) => r.kind === "voice_link")).toBeTruthy();
    expect(JSON.stringify(rows)).not.toContain("9876543210");

    expect(
      await (await call({ CallSid: "CA2", From: "+919876543210", Digits: "2" })).text(),
    ).toContain("<Hangup/>");
    process.env.BOX_OFFICE_PHONE = "+91 79 4000 1234";
    expect(
      await (await call({ CallSid: "CA3", From: "+919876543210", Digits: "2" })).text(),
    ).toContain('<Dial timeout="25">+917940001234</Dial>');
  });
});
