import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getBookingView } from "@/lib/booking/lookup";
import { verifyShareToken } from "@/lib/booking/orders";
import { HttpError, ok, rateLimit, route } from "@/lib/http";

/** What a friend sees on a split-share link: the show, their amount and whether the group is complete. */
export const GET = route(
  async (req: Request, ctx: RouteContext<"/api/payments/shares/[shareId]">) => {
    await rateLimit("share-view", 60, 60);
    const { shareId } = await ctx.params;
    const token = new URL(req.url).searchParams.get("t");
    if (!/^[0-9a-f-]{36}$/i.test(shareId) || !verifyShareToken(shareId, token))
      throw new HttpError(404, "NOT_FOUND", "Link not found.");
    const share = await db.query.bookingOrders.findFirst({
      where: eq(schema.bookingOrders.id, shareId),
    });
    const view = share && (await getBookingView(share.bookingId));
    if (!share || share.kind !== "share" || !view)
      throw new HttpError(404, "NOT_FOUND", "Link not found.");
    const all = view.orders.filter((o) => o.kind === "share");
    return ok(
      {
        share: {
          id: share.id,
          label: share.label,
          amountPaise: share.amountPaise,
          status: share.status,
          orderId: share.providerOrderId,
          provider: share.provider,
        },
        paidCount: all.filter((o) => o.status === "paid").length,
        count: all.length,
        booking: {
          code: view.code,
          status: view.status,
          expiresAt: view.expiresAt,
          seats: view.seats.map((s) => s.label),
          film: view.film.title,
          poster: view.film.posterUrl,
          cinema: view.cinema.name,
          startsAt: view.show.startsAt,
          screen: view.show.screenName,
        },
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || undefined,
      },
      { headers: { "cache-control": "no-store" } },
    );
  },
);
