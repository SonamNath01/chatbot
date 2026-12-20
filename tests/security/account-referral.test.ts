import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { runAccountJobs } from "@/lib/account/jobs";
import { ensureProfile } from "@/lib/account/profile";
import { claimReferral } from "@/lib/account/referral";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { cancelBooking } from "@/lib/booking/refunds";
import { invalidateBookingSettings } from "@/lib/booking/settings";
import { afterBookingPaid } from "@/lib/notify";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

const REFERRER = "+919876500101";
const FRIEND = "+919876500102";
let fx: Awaited<ReturnType<typeof resetFixtures>>;

beforeEach(async () => {
  fx = await resetFixtures({ hoursAhead: 10 });
  await db.execute(sql`truncate account_ledger, customer_profiles, notifications cascade`);
  invalidateBookingSettings();
  const ref = await ensureProfile(REFERRER);
  expect(await claimReferral(FRIEND, ref.referralCode)).toBe("ok");
});

const credits = async () =>
  (
    await db
      .select()
      .from(schema.accountLedger)
      .where(
        and(
          eq(schema.accountLedger.kind, "gift_card"),
          eq(schema.accountLedger.reason, "referral"),
        ),
      )
  ).reduce((s, l) => s + l.delta, 0);

async function friendBooks() {
  await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "f" });
  const b = await createBooking({ showId: fx.show.id, sessionId: "f", contact: { phone: FRIEND } });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_ref" });
  await afterBookingPaid(b.bookingId);
  return b.bookingId;
}

describe("refer a friend", () => {
  it("pays nothing for a first booking that is cancelled for a refund", async () => {
    const id = await friendBooks();
    await cancelBooking({ bookingId: id, initiatedBy: "customer", reason: "farm" });
    await runAccountJobs();
    expect(await credits()).toBe(0);
  });

  it("pays both sides once the friend's first show has been watched", async () => {
    await friendBooks();
    await db
      .update(schema.shows)
      .set({
        startsAt: new Date(Date.now() - 4 * 3600_000),
        endsAt: new Date(Date.now() - 3600_000),
      })
      .where(eq(schema.shows.id, fx.show.id));
    await runAccountJobs();
    await runAccountJobs();
    expect(await credits()).toBe(2 * 10000);
  });
});
