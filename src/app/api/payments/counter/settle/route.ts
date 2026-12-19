import { z } from "zod";
import { adminRoute } from "@/lib/admin/guard";
import { settleCounterPayment } from "@/lib/booking/orders";
import { ok, parseJson } from "@/lib/http";
import { audit } from "@/lib/staff";

const Body = z.object({ bookingId: z.uuid() });

/** Box office marks a reserve-now booking as paid in cash. */
export const POST = adminRoute("bookings.manage", async (staff, req) => {
  const { bookingId } = await parseJson(req, Body);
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
