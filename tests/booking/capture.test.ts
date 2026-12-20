import { afterEach, describe, expect, it, vi } from "vitest";

const fetch = vi.fn();
vi.mock("razorpay", () => ({
  default: class {
    payments = { fetch };
  },
}));
const { paymentCaptured } = await import("@/lib/booking/gateway");

afterEach(() => {
  process.env.RAZORPAY_KEY_ID = "";
  process.env.RAZORPAY_KEY_SECRET = "";
});

describe("capture check", () => {
  it("passes in test mode", async () => {
    expect(await paymentCaptured("pay_test_x")).toBe(true);
  });

  it("waits for Razorpay to capture an authorised payment", async () => {
    process.env.RAZORPAY_KEY_ID = "rzp_test_k";
    process.env.RAZORPAY_KEY_SECRET = "s";
    fetch.mockResolvedValueOnce({ status: "authorized" });
    expect(await paymentCaptured("pay_1")).toBe(false);
    fetch.mockResolvedValueOnce({ status: "captured" });
    expect(await paymentCaptured("pay_1")).toBe(true);
    fetch.mockRejectedValueOnce(new Error("down"));
    expect(await paymentCaptured("pay_1")).toBe(false);
  });
});
