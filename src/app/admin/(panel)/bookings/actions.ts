"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, assertCinemaScope, runAction } from "@/lib/admin/guard";
import { cancelBooking } from "@/lib/booking/refunds";
import { resendTicket } from "@/lib/notify";
import { audit, type StaffContext } from "@/lib/staff";

async function scopedBooking(staff: StaffContext, bookingId: string) {
  const [row] = await db
    .select({ b: schema.bookings, cinemaId: schema.shows.cinemaId })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .where(eq(schema.bookings.id, bookingId));
  if (!row) throw new ActionError("That booking is gone.");
  assertCinemaScope(staff, row.cinemaId);
  return row.b;
}

const Resend = z.object({
  bookingId: z.uuid(),
  via: z.array(z.enum(["email", "whatsapp"])).min(1, "Pick email, WhatsApp or both."),
});

export async function resendBookingTicket(input: z.input<typeof Resend>) {
  return runAction("bookings.manage", async (staff) => {
    const v = Resend.parse(input);
    await scopedBooking(staff, v.bookingId);
    const sent = await resendTicket(v.bookingId, v.via);
    await audit(staff, "booking.resend", "booking", v.bookingId, null, { via: v.via, sent });
    if (!sent.email && !sent.whatsapp)
      throw new ActionError(
        "Nothing went out. Check the contact details or the email and WhatsApp setup.",
      );
    return sent;
  });
}

const Cancel = z.object({
  bookingId: z.uuid(),
  reason: z.string().trim().min(3, "Say why, in a few words.").max(300),
});

export async function cancelWithinPolicy(input: z.input<typeof Cancel>) {
  return runAction("bookings.manage", async (staff) => {
    const v = Cancel.parse(input);
    const before = await scopedBooking(staff, v.bookingId);
    const r = await cancelBooking({
      bookingId: v.bookingId,
      initiatedBy: `staff:${staff.userId}`,
      reason: v.reason,
    });
    await audit(
      staff,
      "booking.cancel",
      "booking",
      v.bookingId,
      { status: before.status },
      { status: "cancelled", refundPaise: r.refundPaise, reason: v.reason },
    );
    return { refundPaise: r.refundPaise };
  });
}

const Refund = z.object({
  bookingId: z.uuid(),
  amountRupees: z
    .number({ error: "Enter an amount." })
    .positive("Enter an amount above zero.")
    .max(1_000_000),
  reason: z.string().trim().min(5, "A manual refund needs a reason.").max(300),
});

export async function manualRefund(input: z.input<typeof Refund>) {
  return runAction("bookings.refund_override", async (staff) => {
    const v = Refund.parse(input);
    const before = await scopedBooking(staff, v.bookingId);
    const refundPaise = Math.round(v.amountRupees * 100);
    if (refundPaise > before.totalPaise)
      throw new ActionError("That's more than the customer paid.", {
        amountRupees: "Above the amount paid.",
      });
    if (before.status !== "paid" && before.status !== "checked_in")
      throw new ActionError("Only paid or admitted bookings can be refunded here.");
    const r = await cancelBooking({
      bookingId: v.bookingId,
      initiatedBy: `staff:${staff.userId}`,
      reason: `Manual: ${v.reason}`,
      override: { refundPaise },
    });
    await audit(
      staff,
      "booking.refund_override",
      "booking",
      v.bookingId,
      { status: before.status, totalPaise: before.totalPaise },
      { status: "cancelled", refundPaise: r.refundPaise, reason: v.reason },
    );
    return { refundPaise: r.refundPaise };
  });
}
