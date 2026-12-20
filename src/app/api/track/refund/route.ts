import { z } from "zod";
import { findBookingByCodeAndContact, getBookingView } from "@/lib/booking/lookup";
import { refundProgress } from "@/lib/care/trackers";
import { HttpError, ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({
  code: z.string().trim().min(4).max(16),
  contact: z.string().trim().min(5).max(200),
});

/** Refund status from raised to credited, for the booking ID plus the phone or email used. */
export const POST = route(async (req: Request) => {
  await rateLimit("track-refund", 10, 60);
  const { code, contact } = await parseJson(req, Body);
  const b = await findBookingByCodeAndContact(code, contact);
  if (!b) throw new HttpError(404, "NOT_FOUND", "No booking matches that ID and contact.");
  const v = await getBookingView(b.id);
  if (!v) throw new HttpError(404, "NOT_FOUND", "No booking matches that ID and contact.");
  return ok({
    code: v.code,
    film: v.film.title,
    startsAt: v.show.startsAt,
    status: v.status,
    refund: v.refund ? { amountPaise: v.refund.amountPaise, ...refundProgress(v.refund) } : null,
  });
});
