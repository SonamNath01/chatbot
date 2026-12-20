import { describe, expect, it } from "vitest";
import { maskPII } from "@/lib/ai/pii";

describe("maskPII coverage", () => {
  it("masks the phone formats Indian customers actually type", () => {
    for (const s of [
      "+919876543210",
      "919876543210",
      "09876543210",
      "098765 43210",
      "9876 543 210",
      "98765.43210",
      "९८७६५४३२१०",
      "૯૮૭૬૫૪૩૨૧૦",
    ]) {
      const p = maskPII();
      const out = p.mask(`call ${s} please`);
      expect(out, s).toBe("call [phone 1] please");
      expect(p.unmask(out), s).not.toContain("[phone");
    }
  });

  it("removes lower-case PANs and UPI ids on any handle", () => {
    expect(maskPII().mask("pan abcde1234f upi ravi.k@axisbank or ravi@kotak")).toBe(
      "pan [pan removed] upi [upi removed] or [upi removed]",
    );
    expect(maskPII().mask("mail ravi.k@axisbank.com")).toBe("mail [email 1]");
  });
});
