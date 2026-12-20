import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { verifyTicket } from "@/lib/booking/tickets";
import { parseBookingCode } from "@/lib/bot/parse";
import { ticketVerdict } from "@/lib/care/trackers";
import { ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z.object({ value: z.string().trim().min(4).max(200) });

/** Valid or not, with film, show time, cinema and seat count only. Never personal data. */
export const POST = route(async (req: Request) => {
  await rateLimit("ticket-check", 10, 60);
  await rateLimit("ticket-check-hour", 60, 3600);
  const { value } = await parseJson(req, Body);
  const qr = verifyTicket(value);
  const code = qr?.code ?? parseBookingCode(value) ?? value.toUpperCase().replace(/\s+/g, "");
  const [row] = /^IV[A-Z0-9]{6}$/.test(code)
    ? await db
        .select({
          id: schema.bookings.id,
          status: schema.bookings.status,
          seats: schema.bookings.seatCount,
          startsAt: schema.shows.startsAt,
          endsAt: schema.shows.endsAt,
          film: schema.films.title,
          cinema: schema.cinemas.name,
        })
        .from(schema.bookings)
        .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
        .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
        .innerJoin(schema.cinemas, eq(schema.cinemas.id, schema.shows.cinemaId))
        .where(eq(schema.bookings.code, code))
        .limit(1)
    : [];
  if (!row || (qr && qr.bookingId !== row.id)) return ok({ valid: false, reason: "unknown" });
  const reason = ticketVerdict(row.status, row.endsAt);
  return ok({
    valid: !reason,
    reason,
    code,
    film: row.film,
    cinema: row.cinema,
    startsAt: row.startsAt.toISOString(),
    seats: row.seats,
  });
});
