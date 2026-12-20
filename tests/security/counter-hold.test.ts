import { beforeAll, describe, expect, it, vi } from "vitest";
import { holdSeats } from "@/lib/booking/holds";
import { invalidateBookingSettings } from "@/lib/booking/settings";
import { resetFixtures } from "../helpers/fixtures";

let sid = "d".repeat(32);
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": sid }),
  cookies: async () => ({ get: () => undefined }),
}));

const { POST } = await import("@/app/api/checkout/route");
let fx: Awaited<ReturnType<typeof resetFixtures>>;

const checkout = (body: object) =>
  POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }));

describe("reserve now, pay later", () => {
  beforeAll(async () => {
    fx = await resetFixtures();
    invalidateBookingSettings();
  });

  it("needs a mobile number, so an email alone can't hold seats for half an hour", async () => {
    for (const [i, payMode] of (["counter", "split"] as const).entries()) {
      sid = String(i + 1).repeat(32);
      await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[i].id], sessionId: sid });
      const res = await checkout({
        showId: fx.show.id,
        contact: { email: `x${i}@example.com` },
        payMode,
      });
      expect(res.status, payMode).toBe(422);
    }
  });
});
