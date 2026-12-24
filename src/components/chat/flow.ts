import type { ChatCard, ChatPlan, PlanPart, QuickReply } from "@/lib/types";
import type { ChatMessages } from "@/messages/chat";
import { dayNumber, shortDate, time12 } from "./format";
import type { Mood } from "./mascot";
import type { UiMessage } from "./types";

const STEP: Partial<Record<ChatCard["kind"], number>> = {
  seat_map: 0,
  order_summary: 1,
  confirm: 1,
  payment: 2,
  ticket: 3,
};

/** Where the customer is in a chat booking (Seats → Details → Pay → Ticket), or null outside one. */
export function bookingStep(messages: UiMessage[]) {
  for (let i = messages.length - 1, seen = 0; i >= 0 && seen < 8; i--, seen++) {
    const m = messages[i];
    if (m.cards.some((c) => c.kind === "showtimes" || c.kind === "films")) return null;
    const steps = m.cards
      .filter((c) => !(c.kind === "confirm" && c.action !== "pay"))
      .map((c) => STEP[c.kind])
      .filter((s): s is number => s !== undefined);
    if (!steps.length) continue;
    let step = Math.max(...steps);
    const after = messages.length - 1 - i;
    if (step === 3 && after > 1) return null;
    if (step === 0 && messages.slice(i + 1).some((x) => x.role === "assistant")) step = 1;
    let holdExpiresAt: string | null = null;
    if (step < 3)
      for (let j = i; j >= 0 && !holdExpiresAt; j--)
        for (const c of messages[j].cards)
          if (c.kind === "order_summary") holdExpiresAt = c.holdExpiresAt;
    return { step, holdExpiresAt };
  }
  return null;
}

type Slot = { value?: string; short?: string; change: PlanPart };
export const shortPlace = (name: string) => name.replace(/^Max Cinema\s+/, "");
const at = (min: number) => new Date(Date.UTC(2026, 0, 1, 0, min - 330)).toISOString();

/** What is printed on the ticket so far. A slot without a value is still blank. */
export function slipSlots(p: ChatPlan, locale: string) {
  const day = p.startsAt ?? (p.date ? `${p.date}T06:30:00Z` : undefined);
  const from = p.fromMinute ?? 9 * 60;
  const to = p.toMinute && p.toMinute < 24 * 60 ? p.toMinute : undefined;
  const hour = (min: number) => time12(at(min)).replace(":00", "");
  const window =
    p.fromMinute == null && !to
      ? undefined
      : to
        ? `${hour(from).slice(0, hour(from).slice(-2) === hour(to).slice(-2) ? -3 : undefined)}–${hour(to)}`
        : `${hour(from)}+`;
  const seats = p.seats ?? [];
  return {
    film: { value: p.film?.title, change: "film" },
    place: { value: p.cinema ? shortPlace(p.cinema) : p.city, change: "place" },
    date: {
      value: day && shortDate(day, locale),
      short: day && dayNumber(day, locale),
      change: "date",
    },
    time: { value: p.startsAt ? time12(p.startsAt) : window, change: "time" },
    seats: seats.length
      ? {
          value: seats.length > 3 ? `${seats[0]} +${seats.length - 1}` : seats.join(" "),
          change: "seats",
        }
      : { value: p.count ? `× ${p.count}` : undefined, change: "count" },
  } satisfies Record<string, Slot>;
}

const STAGED = new Set<ChatCard["kind"]>([
  "films",
  "film_info",
  "prices",
  "showtimes",
  "seat_map",
  "order_summary",
  "confirm",
  "payment",
  "ticket",
  "booking",
  "refund_quote",
  "cinemas",
  "offers",
]);
/** The message whose cards belong on the big side of the expanded view. */
export const stageMessage = (messages: UiMessage[]) =>
  messages.findLast((m) => m.cards.some((c) => STAGED.has(c.kind)));

type FoldLabels = Pick<ChatMessages, "seeShows" | "seats" | "offers">;
/** Old choices fold to one line, since the pick is on the ticket. Null for cards that stay open. */
export function foldLabel(cards: ChatCard[], t: FoldLabels) {
  const names = cards.map((c) => {
    switch (c.kind) {
      case "films":
        return c.films.map((f) => f.title).join(", ");
      case "film_info":
        return c.film.title;
      case "showtimes":
        return [c.film?.title, t.seeShows].filter(Boolean).join(", ");
      case "seat_map":
        return `${c.film.title}, ${t.seats}`;
      case "cinemas":
        return c.cinemas.map((x) => x.name).join(", ");
      case "offers":
        return t.offers;
      default:
        return null;
    }
  });
  return names.length && names.every(Boolean) ? names.join(", ") : null;
}

export function mascotMood(s: {
  thinking: boolean;
  streaming: boolean;
  error: boolean;
  last?: UiMessage;
}): Mood {
  if (s.error) return "sorry";
  if (s.thinking) return "think";
  if (s.streaming) return "talk";
  if (s.last?.cards.some((c) => c.kind === "ticket" && c.status !== "cancelled")) return "happy";
  if (s.last?.unsure) return "sorry";
  return "idle";
}

export type Source = "seats" | "shows" | "prices" | "offers" | "booking";

const SOURCE: Partial<Record<ChatCard["kind"], Source>> = {
  seat_map: "seats",
  showtimes: "shows",
  film_info: "shows",
  prices: "prices",
  order_summary: "prices",
  offers: "offers",
  ticket: "booking",
  booking: "booking",
  refund_quote: "booking",
};

/** The data source behind a message: the brain's own tag first, else the first tool-backed card. */
export function sourceOf(m: UiMessage): { source: Source; asOf: string } | null {
  const source =
    (m.source as Source | undefined) ?? m.cards.map((c) => SOURCE[c.kind]).find(Boolean);
  return source ? { source, asOf: m.asOf ?? m.createdAt } : null;
}

export function agoLabel(ms: number, locale: string, justNow: string) {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return justNow;
  const rtf = new Intl.RelativeTimeFormat(locale === "en" ? "en-IN" : `${locale}-IN`, {
    numeric: "auto",
  });
  return min < 60 ? rtf.format(-min, "minute") : rtf.format(-Math.floor(min / 60), "hour");
}

type Smart = { seeSeats: string; another: string; offers: string; bookings: string };

/** Next-step chips for an answer that came without any of its own. */
export function smartReplies(m: UiMessage | undefined, s: Smart): QuickReply[] {
  if (!m || m.role === "user" || m.text.trim().endsWith("?")) return [];
  const kinds = new Set(m.cards.map((c) => c.kind));
  if (kinds.has("showtimes") || kinds.has("films"))
    return [
      { label: s.another, value: s.another },
      { label: s.offers, value: s.offers },
    ];
  if (kinds.has("ticket") || kinds.has("booking"))
    return [{ label: s.bookings, value: s.bookings }];
  if (kinds.size && !kinds.has("film_info") && !kinds.has("prices")) return [];
  return [
    { label: s.seeSeats, value: s.seeSeats },
    { label: s.offers, value: s.offers },
  ];
}

export function searchMessages(messages: UiMessage[], q: string) {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  return messages
    .filter((m) => haystack(m).includes(needle))
    .map((m) => m.id)
    .reverse();
}

function haystack(m: UiMessage) {
  const parts = [m.text];
  for (const c of m.cards) {
    if ("code" in c && typeof c.code === "string") parts.push(c.code);
    if ("film" in c && c.film) parts.push(c.film.title);
    if ("cinema" in c && c.cinema) parts.push(c.cinema.name, c.cinema.address);
    if (c.kind === "cinemas") c.cinemas.forEach((x) => parts.push(x.name, x.address));
    if (c.kind === "films") c.films.forEach((f) => parts.push(f.title));
    if (c.kind === "film_info") parts.push(c.synopsis, ...c.cast);
    if (c.kind === "prices") c.rows.forEach((r) => parts.push(r.place));
    if (c.kind === "links") c.links.forEach((l) => parts.push(l.label));
    if (c.kind === "offers") c.offers.forEach((o) => parts.push(o.code, o.title));
  }
  return parts.join(" \n ").toLowerCase();
}

export function transcriptText(messages: UiMessage[], names: { you: string; bot: string }) {
  return messages
    .filter((m) => m.text.trim())
    .map((m) => {
      const who =
        m.role === "user" ? names.you : m.role === "staff" ? (m.staffName ?? "Staff") : names.bot;
      const at = new Date(m.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
      return `[${at}] ${who}: ${m.text.trim()}`;
    })
    .join("\n");
}
