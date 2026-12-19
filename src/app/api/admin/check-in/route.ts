import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { adminRoute } from "@/lib/admin/guard";
import { verifyTicket } from "@/lib/booking/tickets";
import { parseJson } from "@/lib/http";
import { audit } from "@/lib/staff";
import { fmtIST } from "@/lib/time";

const Body = z.object({
  code: z.string().trim().min(4, "Scan a ticket or type its code.").max(300),
});

/** Doors open this long before the show; admission closes when the show ends. */
const DOORS_OPEN_MIN = 180;

type Result = "admitted" | "already" | "refused";
const reply = (result: Result, message: string, booking?: unknown) =>
  Response.json({ result, message, booking: booking ?? null });

export const POST = adminRoute("checkin", async (staff, req) => {
  const { code } = await parseJson(req, Body);
  let where;
  if (code.startsWith("IVL1.")) {
    const t = verifyTicket(code);
    if (!t) return reply("refused", "This QR isn't a genuine Max Cinema ticket.");
    where = and(eq(schema.bookings.id, t.bookingId), eq(schema.bookings.code, t.code));
  } else {
    const c = code.toUpperCase().replace(/[\s-]+/g, "");
    if (!/^IV[A-Z0-9]{6}$/.test(c)) return reply("refused", "Booking codes look like IV7K3QPA.");
    where = eq(schema.bookings.code, c);
  }

  const [row] = await db
    .select({
      b: schema.bookings,
      show: schema.shows,
      film: schema.films.title,
      screen: schema.screens.name,
      cinema: schema.cinemas.name,
    })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
    .innerJoin(schema.screens, eq(schema.screens.id, schema.shows.screenId))
    .innerJoin(schema.cinemas, eq(schema.cinemas.id, schema.shows.cinemaId))
    .where(where)
    .limit(1);
  if (!row) return reply("refused", "No booking with that code.");

  const { b, show } = row;
  const seats = b.breakdown.seats
    .map((s) => s.label)
    .sort((x, y) => x.localeCompare(y, "en", { numeric: true }));
  const booking = {
    id: b.id,
    code: b.code,
    film: row.film,
    cinema: row.cinema,
    screen: row.screen,
    startsAt: show.startsAt.toISOString(),
    seats,
    count: b.seatCount,
    name: b.contactName,
    checkedInAt: b.checkedInAt?.toISOString() ?? null,
    express: b.channel === "web" || b.channel === "whatsapp",
  };

  if (
    (staff.role === "manager" || staff.role === "box_office") &&
    staff.cinemaId &&
    staff.cinemaId !== show.cinemaId
  )
    return reply("refused", `This ticket is for ${row.cinema}.`);
  if (b.status === "checked_in")
    return reply(
      "already",
      `Already admitted at ${fmtIST(b.checkedInAt ?? new Date(), "h:mm a")}.`,
      booking,
    );
  if (b.status !== "paid")
    return reply(
      "refused",
      b.status === "pending" ? "Payment never completed." : `This booking was ${b.status}.`,
      booking,
    );

  const now = Date.now();
  if (now < show.startsAt.getTime() - DOORS_OPEN_MIN * 60_000)
    return reply(
      "refused",
      `Too early. This show is ${fmtIST(show.startsAt, "EEE d MMM 'at' h:mm a")}.`,
      booking,
    );
  if (now > show.endsAt.getTime())
    return reply("refused", `This show ended at ${fmtIST(show.endsAt, "h:mm a, d MMM")}.`, booking);

  const [updated] = await db
    .update(schema.bookings)
    .set({ status: "checked_in", checkedInAt: new Date() })
    .where(and(eq(schema.bookings.id, b.id), eq(schema.bookings.status, "paid")))
    .returning({ checkedInAt: schema.bookings.checkedInAt });
  if (!updated) return reply("already", "Someone admitted this ticket a moment ago.", booking);
  await audit(
    staff,
    "booking.checkin",
    "booking",
    b.id,
    { status: "paid" },
    { status: "checked_in" },
  );
  return reply(
    "admitted",
    `Enjoy the show${b.contactName ? `, ${b.contactName.split(" ")[0]}` : ""}.`,
    { ...booking, checkedInAt: updated.checkedInAt?.toISOString() ?? null },
  );
});
