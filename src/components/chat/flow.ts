import type { ChatCard, QuickReply } from "@/lib/types";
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

/** The whole walk, Film → Time → Seats → Details → Pay → Ticket, or null outside a booking. */
export function walkStep(messages: UiMessage[]) {
  const booking = bookingStep(messages);
  if (booking) return { ...booking, step: booking.step + 2 };
  for (let i = messages.length - 1, seen = 0; i >= 0 && seen < 8; i--, seen++) {
    const kinds = messages[i].cards.map((c) => c.kind);
    const at = kinds.includes("showtimes") ? 1 : kinds.includes("films") ? 0 : null;
    if (at !== null) {
      const asked = messages.slice(i + 1).some((m) => m.role === "assistant" && !m.cards.length);
      return { step: at === 1 && asked ? 2 : at, holdExpiresAt: null };
    }
    if (kinds.length) return null;
  }
  return null;
}

const STAGED = new Set<ChatCard["kind"]>([
  "films",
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
  if (kinds.size) return [];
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
