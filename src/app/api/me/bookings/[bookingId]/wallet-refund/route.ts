import { z } from "zod";
import { sweepWaitlist } from "@/lib/account/bookings";
import { refundToWallet } from "@/lib/account/ledger";
import { requirePhone } from "@/lib/account/session";
import { sweepRefundNotices } from "@/lib/notify/account";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";
import { after } from "next/server";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";

/** Cancels under the normal policy and refunds into the Max Cinema wallet instantly. */
export const POST = route(
  async (req: Request, ctx: RouteContext<"/api/me/bookings/[bookingId]/wallet-refund">) => {
    const phone = await requirePhone();
    await rateLimit("me-wallet-refund", 10, 3600, phone);
    const { bookingId } = await ctx.params;
    if (!z.uuid().safeParse(bookingId).success) throw new HttpError(404, "NOT_FOUND", "Not found");
    await parseJson(req, z.object({ confirm: z.literal(true) }));
    const r = await refundToWallet(bookingId, phone);
    const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
    after(async () => {
      await sweepRefundNotices();
      if (b) await sweepWaitlist(b.showId);
    });
    return ok(r);
  },
);
