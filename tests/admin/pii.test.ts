import { describe, expect, it } from "vitest";
import { maskPII } from "@/lib/ai/pii";

describe("maskPII", () => {
  it("swaps phones and emails for tokens and restores them in tool args", () => {
    const p = maskPII();
    const out = p.mask("My number is +91 98765 43210, mail priya.s@gmail.com. Again 9876543210?");
    expect(out).not.toMatch(/98765|priya/);
    expect(out).toContain("[phone 1]");
    expect(out).toContain("[email 1]");
    expect(out.match(/\[phone 1\]/g)).toHaveLength(2);
    expect(p.unmaskDeep({ phone: "[phone 1]", nested: ["[email 1]"] })).toEqual({
      phone: "+91 98765 43210",
      nested: ["priya.s@gmail.com"],
    });
  });

  it("removes card, Aadhaar, PAN and UPI ids for good", () => {
    const p = maskPII();
    const out = p.mask(
      "card 4111 1111 1111 1111, aadhaar 2345 6789 0123, pan ABCDE1234F, upi uday@okicici",
    );
    expect(out).toBe(
      "card [card removed], aadhaar [aadhaar removed], pan [pan removed], upi [upi removed]",
    );
  });

  it("leaves booking codes, times, prices and seat numbers alone", () => {
    const text = "Booking MX7K2P for 2 seats (F7, F8) at 9:30 pm, ₹560 total, show 1450";
    expect(maskPII().mask(text)).toBe(text);
  });
});

describe("Gemini request masking", () => {
  it("sends tokens to the model and hands real values back to the tools", async () => {
    const { GeminiLLM } = await import("@/lib/ai/gemini");
    const g = new GeminiLLM("test-key");
    let sent = "";
    (g as unknown as { client: unknown }).client = {
      models: {
        generateContentStream: async (req: { contents: unknown }) => {
          sent = JSON.stringify(req.contents);
          return (async function* () {
            yield {
              candidates: [
                {
                  content: {
                    parts: [
                      { text: "Looking up [phone 1]." },
                      { functionCall: { name: "find_booking", args: { phone: "[phone 1]" } } },
                    ],
                  },
                },
              ],
            };
          })();
        },
      },
    };
    const turn = await g.generate({
      system: "",
      messages: [{ role: "user", parts: [{ text: "Find my booking, 98765 43210" }] }],
    });
    expect(sent).not.toContain("98765");
    expect(sent).toContain("[phone 1]");
    expect(turn.text).toBe("Looking up 98765 43210.");
    expect(turn.calls[0].args).toEqual({ phone: "98765 43210" });
  });
});
