import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { resetFixtures } from "../helpers/fixtures";

export const PHONE = "+919876543210";

/** Fixtures plus clean account tables, with `PHONE` verified on browser session `sid`. */
export async function accountFixtures(sid = "s", opts: { hoursAhead?: number } = {}) {
  const fx = await resetFixtures(opts);
  await db.execute(
    sql`truncate table account_ledger, account_orders, gift_cards, customer_profiles, waitlist, notifications, show_ratings, booking_otps restart identity cascade`,
  );
  await db.insert(schema.bookingOtps).values({
    phone: PHONE,
    sessionId: sid,
    codeHash: "x",
    expiresAt: new Date(Date.now() + 60_000),
    verifiedAt: new Date(),
  });
  return fx;
}
