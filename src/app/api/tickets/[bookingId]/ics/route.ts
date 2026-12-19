import { route } from "@/lib/http";
import { ticketView } from "../access";

const stamp = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
const esc = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/([,;])/g, "\\$1")
    .replace(/\r?\n|\r/g, "\\n");

export const GET = route(
  async (req: Request, ctx: RouteContext<"/api/tickets/[bookingId]/ics">) => {
    const { bookingId } = await ctx.params;
    const b = await ticketView(req, bookingId);
    const seats = b.seats.map((s) => s.label).join(" ");
    const body = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Interval Cinemas//Tickets//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${b.id}@interval`,
      `DTSTAMP:${stamp(new Date().toISOString())}`,
      `DTSTART:${stamp(b.show.startsAt)}`,
      `DTEND:${stamp(b.show.endsAt)}`,
      `SUMMARY:${esc(`${b.film.title} · Interval`)}`,
      `LOCATION:${esc(`${b.cinema.name}, ${b.cinema.address}`)}`,
      `GEO:${b.cinema.lat};${b.cinema.lng}`,
      `DESCRIPTION:${esc(`${b.show.screenName} · ${b.show.format.toUpperCase()} · ${b.show.language}\nSeats ${seats}\nBooking ${b.code}\nShow the QR on your e-ticket at the door.`)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT1H",
      `DESCRIPTION:${esc(`${b.film.title} starts in an hour`)}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    return new Response(body, {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": `attachment; filename="interval-${b.code}.ics"`,
        "cache-control": "private, no-store",
      },
    });
  },
);
