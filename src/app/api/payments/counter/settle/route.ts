import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { adminRoute, scopeCinema } from "@/lib/admin/guard";
import { settleCounterPayment } from "@/lib/booking/orders";
import { HttpError, ok, parseJson } from "@/lib/http";
import { audit } from "@/lib/staff";

const Body = z.object({ bookingId: z.uuid() });

/** Box office marks a reserve-now booking as paid in cash. */
export const POST = adminRoute("bookings.manage", async (staff, req) => {
  const { bookingId } = await parseJson(req, Body);
  const [row] = await db
    .select({ cinemaId: schema.shows.cinemaId })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .where(eq(schema.bookings.id, bookingId));
  const scope = scopeCinema(staff);
  if (!row || (scope && scope !== row.cinemaId))
    throw new HttpError(404, "NOT_FOUND", "Booking not found.");
  const r = await settleCounterPayment(bookingId);
  await audit(
    staff,
    "booking.counter_paid",
    "booking",
    bookingId,
    { status: "pending" },
    { status: r.status },
  );
  return ok(r);
});
