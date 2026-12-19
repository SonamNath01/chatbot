import { describe, expect, it } from "vitest";
import { createPaymentLink } from "@/lib/booking/gateway";

const link = () =>
  createPaymentLink({
    amountPaise: 10000,
    reference: "IVABCDEF",
    description: "Test",
    callbackUrl: "https://interval.test/api/payments/link-callback",
    expireBy: new Date(Date.now() + 600_000),
    notes: {},
  });

describe("test gateway payment links", () => {
  it("are keyed by an unguessable id, never the booking code", async () => {
    const l = await link();
    expect(l.url).toBe(`https://interval.test/pay/test/${l.id}`);
    expect(l.id).toMatch(/^plink_test_[0-9a-f]{32}$/);
    expect(l.url).not.toContain("IVABCDEF");
    expect((await link()).id).not.toBe(l.id);
  });
});
