import { afterEach, describe, expect, it, vi } from "vitest";
import { sendSms, smsProvider } from "@/lib/notify/sms";

const KEYS = [
  "SMS_PROVIDER",
  "SMS_DLT_TEMPLATES",
  "MSG91_AUTH_KEY",
  "MSG91_SENDER_ID",
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_FROM",
];
afterEach(() => {
  for (const k of KEYS) delete process.env[k];
  vi.unstubAllGlobals();
});

const fetchOk = () => {
  const f = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", f);
  return f;
};

describe("SMS backup", () => {
  it("sinks without a provider and sends nothing", async () => {
    const f = fetchOk();
    expect(smsProvider()).toBeNull();
    expect(await sendSms("+919876543210", "Hi", "confirmation")).toBe("sink");
    expect(f).not.toHaveBeenCalled();
  });

  it("sinks a kind that has no DLT template", async () => {
    Object.assign(process.env, {
      SMS_PROVIDER: "msg91",
      MSG91_AUTH_KEY: "k",
      MSG91_SENDER_ID: "MAXCIN",
      SMS_DLT_TEMPLATES: '{"confirmation":"1107161234567890123"}',
    });
    const f = fetchOk();
    expect(await sendSms("+919876543210", "Hi", "campaign")).toBe("sink");
    expect(f).not.toHaveBeenCalled();
  });

  it("sends through MSG91 with the DLT template ID", async () => {
    Object.assign(process.env, {
      SMS_PROVIDER: "msg91",
      MSG91_AUTH_KEY: "k",
      MSG91_SENDER_ID: "MAXCIN",
      SMS_DLT_TEMPLATES: '{"confirmation":"1107161234567890123"}',
    });
    const f = fetchOk();
    expect(await sendSms("+91 98765 43210", "આજે 7 વાગે", "confirmation")).toBe("sent");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.msg91.com/api/v2/sendsms");
    expect(JSON.parse(String(init.body))).toMatchObject({
      sender: "MAXCIN",
      DLT_TE_ID: "1107161234567890123",
      unicode: 1,
      sms: [{ to: ["9876543210"] }],
    });
  });

  it("sends through Twilio and reports a failure", async () => {
    Object.assign(process.env, {
      SMS_PROVIDER: "twilio",
      TWILIO_ACCOUNT_SID: "AC1",
      TWILIO_AUTH_TOKEN: "t",
      TWILIO_FROM: "+15550001111",
      SMS_DLT_TEMPLATES: '{"reminder":"1107161234567890124"}',
    });
    const f = vi.fn(async () => new Response("{}", { status: 400 }));
    vi.stubGlobal("fetch", f);
    expect(await sendSms("+919876543210", "Show at 7", "reminder")).toBe("failed");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/Accounts/AC1/Messages.json");
    expect(String(init.body)).toContain("To=%2B919876543210");
  });

  it("refuses numbers outside India", async () => {
    Object.assign(process.env, {
      SMS_PROVIDER: "twilio",
      TWILIO_ACCOUNT_SID: "AC1",
      TWILIO_AUTH_TOKEN: "t",
      TWILIO_FROM: "+15550001111",
      SMS_DLT_TEMPLATES: '{"reminder":"1"}',
    });
    const f = fetchOk();
    expect(await sendSms("+15551234567", "x", "reminder")).toBe("sink");
    expect(f).not.toHaveBeenCalled();
  });
});
