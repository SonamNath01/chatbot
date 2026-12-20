import { describe, expect, it } from "vitest";
import {
  createOrder,
  createPaymentLink,
  testGatewayEnabled,
  testSignature,
  upiIntent,
  verifyCheckoutSignature,
} from "@/lib/booking/gateway";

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

describe("ALLOW_TEST_GATEWAY", () => {
  const env = process.env as Record<string, string | undefined>;
  const run = async (nodeEnv: string, flag: string | undefined) => {
    const prev = { NODE_ENV: env.NODE_ENV, ALLOW_TEST_GATEWAY: env.ALLOW_TEST_GATEWAY };
    env.NODE_ENV = nodeEnv;
    if (flag === undefined) delete env.ALLOW_TEST_GATEWAY;
    else env.ALLOW_TEST_GATEWAY = flag;
    try {
      return {
        enabled: testGatewayEnabled(),
        order: await createOrder({ amountPaise: 100, receipt: "r", notes: {} }).then(
          () => "ok",
          (e: { code?: string }) => e.code,
        ),
      };
    } finally {
      Object.assign(env, prev);
      if (prev.ALLOW_TEST_GATEWAY === undefined) delete env.ALLOW_TEST_GATEWAY;
    }
  };

  it.each([
    ["development", undefined, true],
    ["test", undefined, true],
    ["development", "0", false],
    ["production", undefined, false],
    ["production", "0", false],
    ["production", "true", false],
    ["production", "1", true],
  ])("NODE_ENV=%s ALLOW_TEST_GATEWAY=%s → %s", async (nodeEnv, flag, allowed) => {
    const r = await run(nodeEnv, flag);
    expect(r.enabled).toBe(allowed);
    expect(r.order).toBe(allowed ? "ok" : "PAYMENT_INVALID");
  });

  it("is never on when Razorpay keys are set", async () => {
    env.RAZORPAY_KEY_ID = "rzp_test_x";
    env.RAZORPAY_KEY_SECRET = "s";
    env.ALLOW_TEST_GATEWAY = "1";
    try {
      expect(testGatewayEnabled()).toBe(false);
    } finally {
      env.RAZORPAY_KEY_ID = "";
      env.RAZORPAY_KEY_SECRET = "";
      delete env.ALLOW_TEST_GATEWAY;
    }
  });
});

describe("test gateway fails closed", () => {
  const env = process.env as Record<string, string | undefined>;
  const withEnv = async <T>(vars: Record<string, string | undefined>, fn: () => T) => {
    const prev = Object.fromEntries(Object.keys(vars).map((k) => [k, env[k]]));
    for (const [k, v] of Object.entries(vars))
      if (v === undefined) delete env[k];
      else env[k] = v;
    try {
      return await fn();
    } finally {
      for (const [k, v] of Object.entries(prev))
        if (v === undefined) delete env[k];
        else env[k] = v;
    }
  };

  it.each([
    ["key id only", { RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_KEY_SECRET: "" }],
    ["secret only", { RAZORPAY_KEY_ID: "", RAZORPAY_KEY_SECRET: "s" }],
  ])("is off and refuses orders with half-set Razorpay keys (%s)", async (_, keys) => {
    const r = await withEnv({ ...keys, ALLOW_TEST_GATEWAY: "1" }, async () => ({
      enabled: testGatewayEnabled(),
      order: await createOrder({ amountPaise: 100, receipt: "r", notes: {} }).then(
        () => "ok",
        (e: { code?: string }) => e.code,
      ),
    }));
    expect(r).toEqual({ enabled: false, order: "PAYMENT_INVALID" });
  });

  it("rejects test signatures once the test gateway is off", async () => {
    const sig = testSignature("order_test_a", "pay_test_b");
    expect(verifyCheckoutSignature("order_test_a", "pay_test_b", sig)).toBe(true);
    const off = await withEnv({ NODE_ENV: "production", ALLOW_TEST_GATEWAY: undefined }, () =>
      verifyCheckoutSignature("order_test_a", "pay_test_b", sig),
    );
    expect(off).toBe(false);
  });

  it("never builds a scannable UPI link in test mode", async () => {
    const r = await upiIntent({
      orderId: "order_test_a",
      amountPaise: 30800,
      note: "Max Cinema IVABCDEF",
      payee: "Max Cinema",
    });
    expect(r).toEqual({ uri: null, imageUrl: null });
  });
});
