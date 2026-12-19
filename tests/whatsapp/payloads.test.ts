import { describe, expect, it } from "vitest";
import type { CardCinema, CardFilm, CardShow, ChatStreamEvent } from "@/lib/types";
import {
  clip,
  decodeReplyId,
  encodeAction,
  LIMITS,
  splitText,
  toWhatsApp,
  type WAMessage,
} from "@/lib/whatsapp/payloads";

const film = (i: number): CardFilm => ({
  id: `00000000-0000-0000-0000-0000000000${String(i).padStart(2, "0")}`,
  slug: `film-${i}`,
  title: `A Remarkably Long Film Title Number ${i}`,
  posterUrl: "/p.svg",
  certificate: "UA13+",
  runtimeMin: 142,
  languages: ["Hindi", "Gujarati"],
  genres: ["Drama"],
});
const cinema: CardCinema = {
  id: "c1",
  slug: "riverfront",
  name: "Interval Riverfront Ahmedabad",
  city: "Ahmedabad",
  address: "Riverfront Road",
  lat: 0,
  lng: 0,
};
const show = (i: number, extra: Partial<CardShow> = {}): CardShow => ({
  id: `show-${i}`,
  startsAt: new Date(Date.UTC(2026, 11, 20, 12 + (i % 10), 0)).toISOString(),
  format: "vistara",
  language: "Hindi",
  screenName: "Screen 3",
  cinemaName: cinema.name,
  occupancy: 0.85,
  minPricePaise: 25000,
  soldOut: false,
  ...extra,
});

function assertLimits(m: WAMessage) {
  if (m.type === "text") expect(m.text.body.length).toBeLessThanOrEqual(LIMITS.text);
  if (m.type !== "interactive") return;
  const i = m.interactive;
  expect(i.body.text.length).toBeLessThanOrEqual(LIMITS.body);
  if (i.header) expect(i.header.text.length).toBeLessThanOrEqual(LIMITS.header);
  if (i.type === "list") {
    expect(i.action.button.length).toBeLessThanOrEqual(LIMITS.listButton);
    const rows = i.action.sections.flatMap((s) => s.rows);
    expect(rows.length).toBeLessThanOrEqual(LIMITS.rows);
    for (const s of i.action.sections)
      if (s.title) expect(s.title.length).toBeLessThanOrEqual(LIMITS.sectionTitle);
    for (const r of rows) {
      expect(r.title.length).toBeLessThanOrEqual(LIMITS.rowTitle);
      expect(r.id.length).toBeLessThanOrEqual(LIMITS.rowId);
      if (r.description) expect(r.description.length).toBeLessThanOrEqual(LIMITS.rowDescription);
    }
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  }
  if (i.type === "button") {
    expect(i.action.buttons.length).toBeLessThanOrEqual(LIMITS.buttons);
    for (const b of i.action.buttons) {
      expect(b.reply.title.length).toBeLessThanOrEqual(LIMITS.buttonTitle);
      expect(b.reply.id.length).toBeLessThanOrEqual(LIMITS.buttonId);
    }
  }
  if (i.type === "cta_url")
    expect(i.action.parameters.display_text.length).toBeLessThanOrEqual(LIMITS.ctaText);
}

const base = { baseUrl: "https://interval.test" };

describe("clip", () => {
  it("never splits a Gujarati or Devanagari grapheme", () => {
    const gu = "ક્ષ".repeat(20);
    const c = clip(gu, 24);
    expect(c.length).toBeLessThanOrEqual(24);
    expect(c.endsWith("…")).toBe(true);
    expect(c.slice(0, -1).length % "ક્ષ".length).toBe(0);
    const hi = clip("स्क्रीन ".repeat(10), 20);
    expect(hi.length).toBeLessThanOrEqual(20);
    expect(hi.slice(0, -1)).not.toMatch(/्$/);
  });
  it("leaves short text alone", () => expect(clip("Screen 3", 24)).toBe("Screen 3"));
  it("splits long text into parts under the limit", () => {
    const parts = splitText("word ".repeat(2000));
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(LIMITS.text);
  });
});

describe("reply ids", () => {
  it("round-trips actions and text", () => {
    const id = encodeAction({ type: "select_show", payload: { showId: "abc" } })!;
    expect(decodeReplyId(id, "9:30 PM")).toEqual({
      message: "9:30 PM",
      action: { type: "select_show", payload: { showId: "abc" } },
    });
    expect(decodeReplyId("t:Recliners tonight", "Recliners")).toEqual({
      message: "Recliners tonight",
    });
  });
  it("treats junk ids as the visible title", () => {
    expect(decodeReplyId("a:DROP TABLE:{}", "Hi")).toEqual({ message: "Hi" });
    expect(decodeReplyId("a:x:[1]", "Hi")).toEqual({ message: "Hi" });
    expect(decodeReplyId("a:x:{bad", "Hi")).toEqual({ message: "Hi" });
  });
  it("refuses ids over the limit", () =>
    expect(encodeAction({ type: "x", payload: { s: "y".repeat(300) } })).toBeNull());
});

describe("toWhatsApp", () => {
  it("turns 14 films into one list of at most 10 rows with the bot text as body", () => {
    const events: ChatStreamEvent[] = [
      { type: "meta", conversationId: "c", language: "en", status: "bot" },
      { type: "token", text: "Here's what's playing " },
      { type: "token", text: "tonight." },
      {
        type: "card",
        card: { kind: "films", films: Array.from({ length: 14 }, (_, i) => film(i)) },
      },
      { type: "done", messageId: "m", language: "en" },
    ];
    const out = toWhatsApp(events, base);
    expect(out).toHaveLength(1);
    out.forEach(assertLimits);
    const m = out[0];
    expect(
      m.type === "interactive" && m.interactive.type === "list" && m.interactive.body.text,
    ).toBe("Here's what's playing tonight.");
    const row =
      m.type === "interactive" && m.interactive.type === "list"
        ? m.interactive.action.sections[0].rows[0]
        : null;
    expect(decodeReplyId(row!.id, row!.title).action).toEqual({
      type: "select_film",
      payload: { filmId: film(0).id },
    });
  });

  it("caps showtimes across cinema sections and drops housefull shows", () => {
    const groups = [0, 1, 2].map((g) => ({
      cinema: { ...cinema, id: `c${g}`, name: `Interval Cinema Number ${g} With A Long Name` },
      date: "2026-12-20",
      shows: Array.from({ length: 5 }, (_, i) => show(g * 10 + i, { soldOut: i === 0 })),
    }));
    const out = toWhatsApp(
      [{ type: "card", card: { kind: "showtimes", film: film(1), groups } }],
      base,
    );
    out.forEach(assertLimits);
    const rows =
      out[0].type === "interactive" && out[0].interactive.type === "list"
        ? out[0].interactive.action.sections.flatMap((s) => s.rows)
        : [];
    expect(rows).toHaveLength(10);
    expect(rows.some((r) => r.id.includes('show-0"'))).toBe(false);
  });

  it("offers best-available seats as a button plus a CTA to the full map", () => {
    const out = toWhatsApp(
      [
        {
          type: "card",
          card: {
            kind: "seat_map",
            showId: "s1",
            show: show(1),
            film: film(1),
            suggested: ["F7", "F8"],
            count: 2,
          },
        },
      ],
      { ...base, language: "gu" },
    );
    expect(out).toHaveLength(2);
    out.forEach(assertLimits);
    const [b, c] = out;
    const btn =
      b.type === "interactive" && b.interactive.type === "button"
        ? b.interactive.action.buttons[0]
        : null;
    expect(decodeReplyId(btn!.reply.id, btn!.reply.title).action).toEqual({
      type: "hold_seats",
      payload: { showId: "s1", labels: ["F7", "F8"] },
    });
    expect(
      c.type === "interactive" &&
        c.interactive.type === "cta_url" &&
        c.interactive.action.parameters.url,
    ).toBe("https://interval.test/gu/book/s1");
  });

  it("maps payment to a CTA link and the e-ticket to an image", () => {
    const out = toWhatsApp(
      [
        {
          type: "card",
          card: {
            kind: "payment",
            bookingId: "b1",
            amountPaise: 118000,
            orderId: "order_test_1",
            provider: "test",
            paymentLinkUrl: "https://pay.test/x",
          },
        },
        {
          type: "card",
          card: {
            kind: "ticket",
            bookingId: "b1",
            code: "IVABCDEF",
            serial: "IVL",
            film: film(1),
            show: show(1),
            cinema,
            seats: ["F7"],
            qrDataUrl: "data:",
            totalPaise: 1,
            status: "paid",
          },
        },
      ],
      {
        ...base,
        links: {
          ticketImage: (id) => `https://interval.test/t/${id}.png`,
          booking: (id) => `https://interval.test/en/bookings/${id}`,
        },
      },
    );
    out.forEach(assertLimits);
    expect(out.map((m) => (m.type === "interactive" ? m.interactive.type : m.type))).toEqual([
      "cta_url",
      "image",
      "cta_url",
    ]);
    expect(
      out[0].type === "interactive" &&
        out[0].interactive.type === "cta_url" &&
        out[0].interactive.action.parameters.display_text,
    ).toBe("Pay ₹1,180");
  });

  it("puts ≤3 short quick replies on buttons and longer sets in a list", () => {
    const short = toWhatsApp(
      [
        { type: "token", text: "How many seats?" },
        {
          type: "quick_replies",
          replies: ["1", "2", "3"].map((n) => ({ label: n, value: `${n} seats` })),
        },
      ],
      base,
    );
    expect(short).toHaveLength(1);
    expect(short[0].type === "interactive" && short[0].interactive.type).toBe("button");
    const long = toWhatsApp(
      [
        { type: "token", text: "Which category?" },
        {
          type: "quick_replies",
          replies: Array.from({ length: 12 }, (_, i) => ({
            label: `રિક્લાઇનર કેટેગરી નંબર ${i}`,
            value: `cat ${i}`,
          })),
        },
      ],
      { ...base, language: "gu" },
    );
    long.forEach(assertLimits);
    expect(long[0].type === "interactive" && long[0].interactive.type).toBe("list");
  });

  it("keeps a confirm card to two buttons with encoded actions", () => {
    const out = toWhatsApp(
      [
        {
          type: "card",
          card: {
            kind: "confirm",
            action: "pay",
            bookingId: "b1",
            prompt: "Pay ₹1,180 for F7, F8?",
          },
        },
      ],
      { ...base, language: "hi" },
    );
    out.forEach(assertLimits);
    const bs =
      out[0].type === "interactive" && out[0].interactive.type === "button"
        ? out[0].interactive.action.buttons
        : [];
    expect(bs.map((b) => decodeReplyId(b.reply.id, b.reply.title).action?.type)).toEqual([
      "confirm_payment",
      "decline",
    ]);
  });

  it("splits very long text and respects body limits when text cannot be absorbed", () => {
    const out = toWhatsApp(
      [
        { type: "token", text: "ગુજરાતી ".repeat(1200) },
        { type: "card", card: { kind: "films", films: [film(1)] } },
      ],
      base,
    );
    out.forEach(assertLimits);
    expect(out.length).toBeGreaterThan(2);
  });

  it("lifts the seat-map and payment URLs out of bot text into CTA buttons", () => {
    const showId = "11111111-2222-3333-4444-555555555555";
    const seats = toWhatsApp(
      [
        {
          type: "token",
          text: `Best seats together: F7, F8. Book these, or open the full seat map: https://interval.test/en/book/${showId}`,
        },
        {
          type: "quick_replies",
          replies: [
            { label: "Book these", value: "/hold" },
            { label: "Recliner · ₹500", value: "/cat recliner" },
          ],
        },
      ],
      base,
    );
    seats.forEach(assertLimits);
    expect(seats.map((m) => (m.type === "interactive" ? m.interactive.type : m.type))).toEqual([
      "button",
      "cta_url",
    ]);
    expect(seats[0].type === "interactive" && seats[0].interactive.body.text).toBe(
      "Best seats together: F7, F8. Book these, or open the full seat map.",
    );
    expect(
      seats[1].type === "interactive" &&
        seats[1].interactive.type === "cta_url" &&
        seats[1].interactive.action.parameters.url,
    ).toBe(`https://interval.test/en/book/${showId}`);

    const pay = toWhatsApp(
      [
        {
          type: "token",
          text: "Pay ₹1,180 here. Your seats stay held for a few minutes: https://interval.test/pay/test/IVABC",
        },
        {
          type: "card",
          card: {
            kind: "payment",
            bookingId: "b",
            amountPaise: 118000,
            orderId: "o",
            provider: "test",
            paymentLinkUrl: "https://interval.test/pay/test/IVABC",
          },
        },
      ],
      base,
    );
    expect(pay).toHaveLength(1);
    expect(pay[0].type === "interactive" && pay[0].interactive.body.text).toBe(
      "Pay ₹1,180 here. Your seats stay held for a few minutes.",
    );
  });
});
