import { describe, expect, it } from "vitest";
import { extractMessages, maskPhone, signBody, verifySignature } from "@/lib/whatsapp/inbound";

const secret = "app-secret-for-tests";
const body = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [
    {
      changes: [
        {
          field: "messages",
          value: {
            contacts: [{ wa_id: "919876543210", profile: { name: "Asha" } }],
            messages: [
              {
                from: "919876543210",
                id: "wamid.1",
                timestamp: "1766200000",
                type: "text",
                text: { body: "kal raat ni show" },
              },
              {
                from: "919876543210",
                id: "wamid.2",
                type: "interactive",
                interactive: {
                  type: "list_reply",
                  list_reply: { id: 'a:select_show:{"showId":"s"}', title: "9:30 PM" },
                },
              },
              {
                from: "919876543210",
                id: "wamid.3",
                type: "audio",
                audio: { id: "media-1", mime_type: "audio/ogg; codecs=opus" },
              },
              { from: "919876543210", id: "wamid.4", type: "sticker", sticker: {} },
              { from: "not-a-phone", id: "wamid.5", type: "text", text: { body: "x" } },
            ],
            statuses: [{ id: "wamid.out", status: "read" }],
          },
        },
      ],
    },
  ],
});

describe("signature", () => {
  it("accepts a valid signature", () =>
    expect(verifySignature(body, signBody(body, secret), secret)).toBe(true));
  it("rejects a tampered body or wrong secret", () => {
    expect(verifySignature(body + " ", signBody(body, secret), secret)).toBe(false);
    expect(verifySignature(body, signBody(body, "other-secret"), secret)).toBe(false);
    expect(verifySignature(body, "sha256=abc", secret)).toBe(false);
  });
  it("rejects a missing header or unset secret", () => {
    expect(verifySignature(body, null, secret)).toBe(false);
    expect(verifySignature(body, signBody(body, secret).slice(7), secret)).toBe(false);
    expect(verifySignature(body, signBody(body, secret), undefined)).toBe(false);
    expect(verifySignature(body, signBody(body, secret), "")).toBe(false);
  });
});

describe("extractMessages", () => {
  it("reads text, list replies and audio, flags the rest and skips malformed senders", () => {
    const m = extractMessages(JSON.parse(body));
    expect(m.map((x) => x.kind)).toEqual(["text", "reply", "audio", "unsupported"]);
    expect(m[0]).toMatchObject({ from: "919876543210", name: "Asha", text: "kal raat ni show" });
    expect(m[1]).toMatchObject({ replyId: 'a:select_show:{"showId":"s"}', title: "9:30 PM" });
    expect(m[2]).toMatchObject({ mediaId: "media-1", mime: "audio/ogg; codecs=opus" });
  });
  it("ignores garbage", () => {
    expect(extractMessages(null)).toEqual([]);
    expect(extractMessages({ entry: "x" })).toEqual([]);
  });
  it("masks phone numbers", () => expect(maskPhone("919876543210")).toBe("+91 98•••••210"));
});
