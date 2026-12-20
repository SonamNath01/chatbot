import "server-only";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { BookingError } from "@/lib/booking/errors";
import { getSeatMap, holdSeats } from "@/lib/booking/holds";
import { getBookingView } from "@/lib/booking/lookup";
import { signBookingView } from "@/lib/booking/tickets";
import { fmtIST } from "@/lib/time";
import { fill, notifyCopy } from "@/lib/notify/copy";
import { notify, template } from "@/lib/notify/send";
import { appUrl } from "@/lib/whatsapp/outbound";
import { cta, when } from "@/lib/whatsapp/payloads";
import { decryptField, encryptField } from "@/lib/fieldcrypt";
import { getProfile, pkey } from "./profile";
import { preferredSeats } from "./seat-prefs";

const LIVE = ["paid", "checked_in"] as const;

export async function myBookingIds(phone: string) {
  const rows = await db
    .select({ id: schema.bookings.id })
    .from(schema.bookings)
    .where(
      and(
        eq(schema.bookings.contactPhone, phone),
        inArray(schema.bookings.status, ["paid", "checked_in", "cancelled", "refunded"]),
      ),
    )
    .orderBy(desc(schema.bookings.createdAt))
    .limit(40);
  return rows.map((r) => r.id);
}

/** The seats this number had last time on the same screen as `showId`. */
export async function lastSeatsOnScreen(phone: string, screenId: string) {
  const [row] = await db
    .select({ breakdown: schema.bookings.breakdown })
    .from(schema.bookings)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
    .where(
      and(
        eq(schema.bookings.contactPhone, phone),
        inArray(schema.bookings.status, [...LIVE]),
        eq(schema.shows.screenId, screenId),
      ),
    )
    .orderBy(desc(schema.bookings.paidAt))
    .limit(1);
  return row?.breakdown.seats.map((s) => s.label) ?? null;
}

/**
 * "Same seats as last time": holds the labels from the last visit to this screen. If any are taken,
 * picks the best block for the saved seat preferences instead.
 */
export async function repeatHold(phone: string, showId: string, sessionId: string, count?: number) {
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, showId) });
  if (!show) throw new BookingError("SHOW_NOT_FOUND", "We couldn't find that show.");
  const [profile, last, map] = await Promise.all([
    getProfile(phone),
    lastSeatsOnScreen(phone, show.screenId),
    getSeatMap(showId, sessionId),
  ]);
  const want = count ?? last?.length ?? 2;
  const same = last ? map.seats.filter((s) => last.includes(s.label)) : [];
  const sameFree =
    last && same.length === last.length && same.every((s) => s.state === "available");
  const pick = sameFree
    ? same
    : preferredSeats(map, want, profile?.prefs.seats, profile?.prefs.category);
  if (!pick.length) return { ok: false as const, mode: "none" as const };
  const r = await holdSeats({ showId, seatIds: pick.map((s) => s.id), sessionId });
  return r.ok
    ? {
        ok: true as const,
        mode: sameFree ? ("same" as const) : ("preferred" as const),
        labels: pick.map((s) => s.label),
      }
    : { ok: false as const, mode: "none" as const };
}

/** Sends the ticket to a friend's WhatsApp (booking for someone else). */
export async function sendToFriend(
  owner: string,
  bookingId: string,
  to: { phone: string; name?: string | null; from?: string | null },
) {
  const v = await getBookingView(bookingId);
  if (!v || v.contact.phone !== owner || v.status !== "paid")
    throw new BookingError("BOOKING_NOT_FOUND", "We couldn't find that booking.");
  const friendLanguage = (await getProfile(to.phone))?.language ?? "en";
  const t = notifyCopy(friendLanguage);
  const url = `${appUrl()}/${friendLanguage}/bookings/${v.id}?t=${signBookingView(v.id)}`;
  const body = fill(t.friendTicket, {
    from: to.from || v.contact.name || "A friend",
    film: v.film.title,
    when: when(v.show.startsAt, friendLanguage),
    cinema: v.cinema.name,
    seats: v.seats.map((s) => s.label).join(", "),
  });
  return notify({
    key: `friend:${v.id}:${to.phone}`,
    kind: "friend_ticket",
    language: friendLanguage,
    phone: to.phone,
    wa: [
      {
        type: "image",
        image: {
          link: `${appUrl()}/api/whatsapp/ticket/${v.id}?t=${signBookingView(v.id, 7 * 86400)}`,
        },
      },
      cta({ body, text: t.openTicket, url }),
    ],
    template: template(
      "maxcinema_ticket_for_you",
      friendLanguage,
      [
        to.from || v.contact.name || "A friend",
        v.film.title,
        when(v.show.startsAt, friendLanguage),
        v.cinema.name,
      ],
      `${friendLanguage}/bookings/${v.id}?t=${signBookingView(v.id)}`,
    ),
    sms: `${body} ${url}`,
  });
}

/* ---------- Waitlist ---------- */

export async function joinWaitlist(phone: string, showId: string, seats: number) {
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, showId) });
  if (!show || show.status !== "scheduled" || show.startsAt < new Date())
    throw new BookingError("SHOW_NOT_FOUND", "That show isn't open for booking.");
  const map = await getSeatMap(showId);
  if (map.seats.filter((s) => s.state === "available").length >= seats)
    throw new BookingError("INVALID_STATE", "Seats are still free for this show. Book them now.");
  const language = (await getProfile(phone))?.language ?? "en";
  await db
    .insert(schema.waitlist)
    .values({ showId, phoneKey: pkey(phone), phoneEnc: encryptField(phone), seats, language })
    .onConflictDoUpdate({
      target: [schema.waitlist.showId, schema.waitlist.phoneKey],
      set: { seats, notifiedAt: null, language, createdAt: new Date() },
    });
  return { showId, seats };
}

export const leaveWaitlist = (phone: string, showId: string) =>
  db
    .delete(schema.waitlist)
    .where(and(eq(schema.waitlist.showId, showId), eq(schema.waitlist.phoneKey, pkey(phone))));

/** What the seat page offers a number: its last seats on this screen, and the waitlist when sold out. */
export async function seatShortcuts(phone: string | null, showId: string, sessionId: string) {
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, showId) });
  if (!show) throw new BookingError("SHOW_NOT_FOUND", "We couldn't find that show.");
  const map = await getSeatMap(showId, sessionId);
  const soldOut = !map.seats.some((s) => s.state === "available");
  if (!phone) return { signedIn: false, soldOut, last: null, waiting: false };
  const [last, w] = await Promise.all([
    lastSeatsOnScreen(phone, show.screenId),
    db.query.waitlist.findFirst({
      where: and(eq(schema.waitlist.showId, showId), eq(schema.waitlist.phoneKey, pkey(phone))),
    }),
  ]);
  return { signedIn: true, soldOut, last, waiting: !!w && !w.notifiedAt };
}

/** Messages waiting customers, first come first served, when enough seats are free again. */
export async function sweepWaitlist(onlyShowId?: string) {
  const rows = await db
    .select()
    .from(schema.waitlist)
    .innerJoin(schema.shows, eq(schema.shows.id, schema.waitlist.showId))
    .innerJoin(schema.films, eq(schema.films.id, schema.shows.filmId))
    .innerJoin(schema.cinemas, eq(schema.cinemas.id, schema.shows.cinemaId))
    .where(
      and(
        isNull(schema.waitlist.notifiedAt),
        eq(schema.shows.status, "scheduled"),
        gt(schema.shows.startsAt, new Date(Date.now() + 15 * 60_000)),
        onlyShowId ? eq(schema.waitlist.showId, onlyShowId) : undefined,
      ),
    )
    .orderBy(schema.waitlist.createdAt)
    .limit(300);
  const free = new Map<string, number>();
  let n = 0;
  for (const { waitlist: w, shows: s, films: f, cinemas: c } of rows) {
    if (!free.has(s.id)) {
      const map = await getSeatMap(s.id).catch(() => null);
      free.set(s.id, map?.seats.filter((x) => x.state === "available").length ?? 0);
    }
    const left = free.get(s.id)!;
    if (left < w.seats) continue;
    free.set(s.id, left - w.seats);
    const t = notifyCopy(w.language);
    const url = `${appUrl()}/${w.language}/book/${s.id}`;
    const body = fill(t.waitlist, {
      n: left,
      film: f.title,
      time: fmtIST(s.startsAt, "h:mm a"),
      cinema: c.name,
    });
    await notify({
      key: `waitlist:${w.id}:${w.createdAt.toISOString()}`,
      kind: "waitlist",
      language: w.language,
      phone: decryptField(w.phoneEnc),
      wa: [cta({ body, text: t.bookNow, url })],
      template: template(
        "maxcinema_waitlist",
        w.language,
        [f.title, fmtIST(s.startsAt, "h:mm a"), c.name],
        `${w.language}/book/${s.id}`,
      ),
      sms: `${body} ${url}`,
      push: { title: t.waitlistTitle, body, url },
    });
    await db
      .update(schema.waitlist)
      .set({ notifiedAt: new Date() })
      .where(eq(schema.waitlist.id, w.id));
    n++;
  }
  return n;
}
