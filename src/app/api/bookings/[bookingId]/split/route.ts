import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { canAccessBooking } from "@/lib/booking/access";
import { shareToken } from "@/lib/booking/orders";
import { HttpError, ok, route } from "@/lib/http";

/** Split shares of a group booking, with the links the organiser sends to friends. */
export const GET = route(
  async (req: Request, ctx: RouteContext<"/api/bookings/[bookingId]/split">) => {
    const { bookingId } = await ctx.params;
    const { allowed, booking } = await canAccessBooking(
      bookingId,
      new URL(req.url).searchParams.get("t"),
    );
    if (!allowed || !booking) throw new HttpError(404, "NOT_FOUND", "Booking not found.");
    const shares = await db
      .select()
      .from(schema.bookingOrders)
      .where(
        and(eq(schema.bookingOrders.bookingId, bookingId), eq(schema.bookingOrders.kind, "share")),
      )
      .orderBy(asc(schema.bookingOrders.createdAt));
    return ok(
      {
        status: booking.status,
        expiresAt: booking.expiresAt?.toISOString() ?? null,
        shares: shares.map((s) => ({
          id: s.id,
          label: s.label,
          amountPaise: s.amountPaise,
          status: s.status,
          token: shareToken(s.id),
        })),
      },
      { headers: { "cache-control": "no-store" } },
    );
  },
);
