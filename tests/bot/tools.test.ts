import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { callTool, filmsInText, TOOLS, toolDeclarations } from "@/lib/bot/tools";
import type { ToolContext } from "@/lib/bot/types";
import snapshot from "../../scripts/films.snapshot.json";
import type { SnapshotFilm } from "../../scripts/seed-types";
import { setup, toolContext, type Fx } from "./helpers";

let fx: Fx;
let tc: ToolContext;
beforeEach(async () => {
  fx = await setup();
  tc = await toolContext();
});

const seatId = (label: string) => fx.seats.find((s) => s.label === label)!.id;

async function paidBooking(phone = "+919876543210") {
  const sessionId = `buyer-${Math.random()}`;
  await holdSeats({ showId: fx.show.id, seatIds: [seatId("C4"), seatId("C5")], sessionId });
  const b = await createBooking({ showId: fx.show.id, sessionId, contact: { phone } });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_tool" });
  return b;
}

describe("tool registry", () => {
  it("declares every spec tool with a JSON schema", () => {
    const names = toolDeclarations().map((d) => d.name);
    for (const n of [
      "list_cities",
      "list_cinemas",
      "get_cinema_details",
      "search_movies",
      "get_movie_details",
      "get_showtimes",
      "get_seat_map",
      "suggest_best_seats",
      "hold_seats",
      "release_seats",
      "apply_offer",
      "list_offers",
      "add_food",
      "create_payment",
      "check_payment_status",
      "get_booking",
      "resend_ticket",
      "quote_cancellation",
      "cancel_booking",
      "request_human_handoff",
      "get_faq",
    ])
      expect(names).toContain(n);
    expect(
      toolDeclarations().every(
        (d) => (d.parameters as { type: string }).type === "object" && !("$schema" in d.parameters),
      ),
    ).toBe(true);
  });

  it("rejects invalid arguments without throwing", async () => {
    const r = await callTool("hold_seats", { show_id: "not-a-uuid", seats: [] }, tc);
    expect(r.ok).toBe(false);
    expect(r.data.error).toBe("invalid_args");
    expect((await callTool("drop_database", {}, tc)).error).toBe("unknown_tool");
  });
});

describe("catalogue tools", () => {
  it("list_cities", async () => {
    const r = await TOOLS.list_cities.run({}, { ...tc, language: "gu" });
    expect(r.data.cities).toEqual(expect.arrayContaining([{ slug: "ahmedabad", name: "અમદાવાદ" }]));
  });

  it("list_cinemas filters by city in any script", async () => {
    const r = await TOOLS.list_cinemas.run({ city: "અમદાવાદ" }, tc);
    expect(r.cards?.[0]).toMatchObject({ kind: "cinemas" });
    expect((r.data.cinemas as unknown[]).length).toBe(1);
    expect((await TOOLS.list_cinemas.run({ city: "Surat" }, tc)).data.cinemas).toEqual([]);
    expect((await TOOLS.list_cinemas.run({ city: "Atlantis" }, tc)).data.error).toBe(
      "unknown_city",
    );
  });

  it("get_cinema_details resolves a fuzzy name", async () => {
    const r = await TOOLS.get_cinema_details.run({ cinema: "max cinema tst" }, tc);
    expect(r.data).toMatchObject({ name: "Max Cinema Test", phone: "+910000000000" });
    expect(tc.ctx.cinemaId).toBe(fx.cinema.id);
  });

  it("search_movies is fuzzy and multilingual", async () => {
    for (const q of ["test film", "test flim", "ટેસ્ટ ફિલ્મ", "टेस्ट फ़िल्म", "test picture"]) {
      const r = await TOOLS.search_movies.run({ query: q }, tc);
      expect((r.data.films as { title: string }[])[0]?.title, q).toBe("Test Film");
    }
    expect((await TOOLS.search_movies.run({ query: "zzzz qqqq" }, tc)).data.films).toEqual([]);
  });

  it("finds real films by Hindi and Gujarati script, aliases and typos", async () => {
    const real = (snapshot as SnapshotFilm[]).filter((f) =>
      ["Ramayana: Rise of a Legend", "Amba", "Dune: Part Three", "Avengers: Doomsday"].includes(
        f.title,
      ),
    );
    await db.insert(schema.films).values(real);
    for (const [q, title] of [
      ["रामायण", "Ramayana: Rise of a Legend"],
      ["ramayan", "Ramayana: Rise of a Legend"],
      ["અંબા", "Amba"],
      ["ड्यून", "Dune: Part Three"],
      ["dune part 3", "Dune: Part Three"],
      ["avenjers doomsday", "Avengers: Doomsday"],
      ["kang dynasty", "Avengers: Doomsday"],
    ]) {
      const r = await TOOLS.search_movies.run({ query: q }, tc);
      expect((r.data.films as { title: string }[])[0]?.title, q).toBe(title);
    }
    const card = (await TOOLS.search_movies.run({ query: "amba" }, tc)).cards?.[0];
    expect(card).toMatchObject({
      kind: "films",
      films: [{ posterUrl: expect.stringMatching(/^https:\/\/image\.tmdb\.org\/t\/p\/w780\//) }],
    });
    for (const [text, title] of [
      ["Ramayana ke 2 ticket kal raat", "Ramayana: Rise of a Legend"],
      ["અંબા ની 2 ટિકિટ જોઈએ", "Amba"],
      ["2 tickets for dune tonight", "Dune: Part Three"],
    ])
      expect(
        (await filmsInText(text)).map((f) => f.title),
        text,
      ).toEqual([title]);
  });

  it("get_movie_details returns the synopsis in the user's language", async () => {
    const r = await TOOLS.get_movie_details.run(
      { movie: "test-film" },
      { ...tc, language: "hinglish" },
    );
    expect(r.data).toMatchObject({ title: "Test Film", runtimeMin: 120, certificate: "U" });
    expect(tc.ctx.filmId).toBe(fx.film.id);
  });

  it("get_showtimes understands kale and time windows, with live prices", async () => {
    const r = await TOOLS.get_showtimes.run(
      { movie: "Test Film", date: "kale", from_time: "20:00", to_time: "23:00" },
      tc,
    );
    const shows = r.data.shows as { show_id: string; from: string }[];
    expect(shows.map((s) => s.show_id)).toContain(fx.night.id);
    expect(shows.every((s) => s.from === "₹200")).toBe(true);
    expect(r.cards?.[0]).toMatchObject({ kind: "showtimes" });
    expect((await TOOLS.get_showtimes.run({ movie: "no such film at all" }, tc)).data.error).toBe(
      "unknown_movie",
    );
  });

  it("get_faq answers from the FAQ table only", async () => {
    expect(
      (await TOOLS.get_faq.run({ topic: "is there car parking" }, { ...tc, language: "gu" })).data,
    ).toMatchObject({ found: true, answer: "હા, 3 કલાક ફ્રી પાર્કિંગ." });
    expect((await TOOLS.get_faq.run({ topic: "quantum physics" }, tc)).data.found).toBe(false);
  });
});

describe("seat tools", () => {
  it("get_seat_map returns categories, prices and a compact map card", async () => {
    const r = await TOOLS.get_seat_map.run({ show_id: fx.show.id }, tc);
    expect(r.data.categories).toEqual(
      expect.arrayContaining([expect.objectContaining({ category: "recliner", price: "₹500" })]),
    );
    expect(r.cards?.[0]).toMatchObject({ kind: "seat_map", showId: fx.show.id, count: 2 });
  });

  it("suggest_best_seats keeps groups together in the category", async () => {
    const r = await TOOLS.suggest_best_seats.run(
      { show_id: fx.show.id, count: 3, category: "prime" },
      tc,
    );
    const seats = r.data.seats as string[];
    expect(seats).toHaveLength(3);
    expect(new Set(seats.map((s) => s[0])).size).toBe(1);
    expect(r.data.price_each).toBe("₹300");
  });

  it("hold_seats holds by label, releases the previous pick, and reports conflicts", async () => {
    expect(
      (await TOOLS.hold_seats.run({ show_id: fx.show.id, seats: ["D4", "D5"] }, tc)).data,
    ).toMatchObject({ ok: true, held: ["D4", "D5"] });
    expect((await TOOLS.hold_seats.run({ show_id: fx.show.id, seats: ["E4"] }, tc)).data.ok).toBe(
      true,
    );
    const mine = await db
      .select()
      .from(schema.seatHolds)
      .where(eq(schema.seatHolds.sessionId, tc.sessionId));
    expect(mine.map((h) => h.seatId)).toEqual([seatId("E4")]);
    const other = await toolContext();
    const r = await TOOLS.hold_seats.run({ show_id: fx.show.id, seats: ["E4"] }, other);
    expect(r.data).toMatchObject({ ok: false, error: "SEAT_UNAVAILABLE" });
    expect((r.data.alternative as string[]).length).toBe(1);
    expect(
      (await TOOLS.hold_seats.run({ show_id: fx.show.id, seats: ["Z99"] }, tc)).data.error,
    ).toBe("unknown_seat");
  });

  it("release_seats frees this session's holds", async () => {
    await TOOLS.hold_seats.run({ show_id: fx.show.id, seats: ["D4"] }, tc);
    expect((await TOOLS.release_seats.run({ show_id: fx.show.id }, tc)).data.released).toBe(1);
  });
});

describe("order tools", () => {
  beforeEach(async () => {
    await TOOLS.hold_seats.run({ show_id: fx.show.id, seats: ["D4", "D5"] }, tc);
  });

  it("list_offers and apply_offer use the booking engine's rules", async () => {
    const offers = await TOOLS.list_offers.run({}, { ...tc, language: "hi" });
    expect(offers.data.offers).toEqual([
      expect.objectContaining({ code: "FLAT50", title: "₹50 की छूट" }),
    ]);
    const ok = await TOOLS.apply_offer.run({ code: "flat50" }, tc);
    expect(ok.data).toMatchObject({ ok: true });
    expect(ok.cards?.[0]).toMatchObject({
      kind: "order_summary",
      breakdown: expect.objectContaining({ discountPaise: 5000 }),
    });
    expect((await TOOLS.apply_offer.run({ code: "FREEMOVIE" }, tc)).data.ok).toBe(false);
    expect(tc.ctx.offerCode).toBeNull();
  });

  it("add_food adds a matched item and re-quotes", async () => {
    const r = await TOOLS.add_food.run({ item: "interval combo", qty: 2 }, tc);
    expect(r.data).toMatchObject({ ok: true, qty: 2 });
    expect(tc.ctx.fnb).toEqual([{ itemId: fx.combo.id, qty: 2 }]);
    expect((await TOOLS.add_food.run({}, tc)).data.menu).toHaveLength(1);
  });

  it("create_payment never charges: it asks for confirmation", async () => {
    expect((await TOOLS.create_payment.run({}, tc)).data.needs_contact).toBe(true);
    const r = await TOOLS.create_payment.run({ phone: "98765 43210" }, tc);
    expect(r.data).toMatchObject({
      needs_user_confirmation: true,
      total: expect.stringMatching(/^₹/),
    });
    expect(r.cards?.map((c) => c.kind)).toEqual(["order_summary", "confirm"]);
    expect(tc.ctx.awaitingConfirm?.action).toBe("pay");
    expect(await db.select().from(schema.bookings)).toHaveLength(0);
  });

  it("check_payment_status reads the booking, not the client", async () => {
    expect((await TOOLS.check_payment_status.run({}, tc)).data.error).toBe("no_pending_booking");
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: tc.sessionId,
      contact: { phone: "9876543210" },
    });
    tc.ctx.pendingBookingId = b.bookingId;
    expect((await TOOLS.check_payment_status.run({}, tc)).data.status).toBe("pending");
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_x" });
    const r = await TOOLS.check_payment_status.run({}, tc);
    expect(r.data.status).toBe("paid");
    expect(r.cards?.[0]).toMatchObject({ kind: "ticket", code: b.code });
  });
});

describe("booking tools", () => {
  it("get_booking needs the matching phone", async () => {
    const b = await paidBooking();
    expect((await TOOLS.get_booking.run({ booking_code: b.code }, tc)).data).toMatchObject({
      found: false,
      needs_phone: true,
    });
    expect(
      (await TOOLS.get_booking.run({ booking_code: b.code, phone: "9000000000" }, tc)).data.found,
    ).toBe(false);
    const r = await TOOLS.get_booking.run(
      { booking_code: b.code.toLowerCase(), phone: "+91 98765 43210" },
      tc,
    );
    expect(r.data).toMatchObject({ found: true, code: b.code, seats: ["C4", "C5"] });
    expect(tc.ctx.verifiedBookingIds).toContain(b.bookingId);
  });

  it("get_booking locks after five wrong tries", async () => {
    const b = await paidBooking();
    for (let i = 0; i < 5; i++)
      await TOOLS.get_booking.run({ booking_code: b.code, phone: "9000000000" }, tc);
    expect(
      (await TOOLS.get_booking.run({ booking_code: b.code, phone: "9876543210" }, tc)).data.error,
    ).toBe("too_many_attempts");
  });

  it("WhatsApp look-up uses the sender's number", async () => {
    const b = await paidBooking();
    const wa = await toolContext({ channel: "whatsapp" });
    wa.conv.externalId = "919876543210";
    expect((await TOOLS.get_booking.run({ booking_code: b.code }, wa)).data.found).toBe(true);
  });

  it("resend_ticket and quote_cancellation refuse unverified bookings", async () => {
    const b = await paidBooking();
    expect((await TOOLS.resend_ticket.run({ booking: b.code }, tc)).data.error).toBe(
      "not_verified",
    );
    expect((await TOOLS.quote_cancellation.run({ booking: b.code }, tc)).data.error).toBe(
      "not_verified",
    );
    tc.ctx.verifiedBookingIds = [b.bookingId];
    expect((await TOOLS.resend_ticket.run({ booking: b.code }, tc)).cards?.[0]).toMatchObject({
      kind: "ticket",
    });
  });

  it("quote_cancellation applies the policy maths", async () => {
    const b = await paidBooking();
    tc.ctx.verifiedBookingIds = [b.bookingId];
    const r = await TOOLS.quote_cancellation.run({ booking: b.code }, tc);
    expect(r.data).toMatchObject({ allowed: true, percent: 100 });
    expect(r.cards?.[0]).toMatchObject({ kind: "refund_quote", code: b.code });
  });

  it("cancel_booking only asks for confirmation", async () => {
    const b = await paidBooking();
    tc.ctx.verifiedBookingIds = [b.bookingId];
    const r = await TOOLS.cancel_booking.run({ booking: b.bookingId }, tc);
    expect(r.data.needs_user_confirmation).toBe(true);
    expect(tc.ctx.awaitingConfirm).toMatchObject({ action: "cancel", bookingId: b.bookingId });
    const row = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, b.bookingId) });
    expect(row?.status).toBe("paid");
  });

  it("request_human_handoff queues the chat for staff", async () => {
    const r = await TOOLS.request_human_handoff.run({ reason: "Wants a person" }, tc);
    expect(r.data.status).toBe("waiting");
    expect(r.cards).toEqual([{ kind: "handoff", status: "waiting" }]);
    const h = await db
      .select()
      .from(schema.handoffs)
      .where(eq(schema.handoffs.conversationId, tc.conv.id));
    expect(h).toHaveLength(1);
  });
});

it("quotes exact amounts with paise", async () => {
  const { rupees } = await import("@/lib/bot/tools");
  expect([rupees(56540), rupees(60000), rupees(123680)]).toEqual(["₹565.40", "₹600", "₹1,236.80"]);
});

it("reads short mixed confirmations in the right language", async () => {
  const { detectLanguage } = await import("@/lib/bot/language");
  expect(detectLanguage("ha, cancel kari do").language).toBe("gujlish");
  expect(detectLanguage("haan cancel kar do").language).toBe("hinglish");
  expect(detectLanguage("yes cancel it").language).toBe("en");
});
