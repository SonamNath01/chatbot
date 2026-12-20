import "dotenv/config";
import { spawnSync } from "node:child_process";
import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { DEFAULT_CANCELLATION_POLICY } from "../src/lib/booking/cancellation";
import { buildBreakdown, priceSeat, type PriceRuleLike } from "../src/lib/booking/pricing";
import { buildLayout, layoutCapacity, seatsFromLayout } from "../src/lib/layouts";
import { TURNAROUND_MIN } from "../src/lib/admin/schedule";
import { addDaysKey, fromIST, istDateKey, istDayOfWeek, istMinuteOfDay } from "../src/lib/time";
import type { FilmFormat, Language, SeatCategory } from "../src/lib/types";
import snapshot from "./films.snapshot.json";
import { CINEMAS, CITIES, EVENTS, FAQS, FNB, OFFERS, PEOPLE_NAMES } from "./seed-data";
import { seedSite } from "./seed-site";
import type { SnapshotFilm } from "./seed-types";

const FILMS = snapshot as SnapshotFilm[];

const url = process.argv.includes("--test") ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const client = postgres(url, { max: 4, onnotice: () => {} });
const db = drizzle(client, { schema });

let seed = 20261219;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const weighted = <T,>(items: T[], w: (t: T) => number) => {
  const total = items.reduce((s, i) => s + w(i), 0);
  let r = rand() * total;
  for (const i of items) if ((r -= w(i)) <= 0) return i;
  return items[items.length - 1];
};
const usedCodes = new Set<string>();
const code = (): string => {
  const c = "IV" + Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[int(0, 31)]).join("");
  return usedCodes.has(c) ? code() : (usedCodes.add(c), c);
};

async function chunked<T>(rows: T[], size: number, fn: (c: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

const PAST_DAYS = 30;
const FUTURE_DAYS = 14;
const SLOTS = ["09:30", "12:45", "16:00", "19:15", "22:30"];

async function main() {
  const t0 = Date.now();
  console.log("Resetting data…");
  await db.execute(sql`truncate table
    audit_log, analytics_events, handoffs, messages, conversations, faqs, settings, webhook_events, refunds, payments,
    booking_seats, bookings, seat_holds, offer_redemptions, offers, fnb_items, price_rules, shows, notify_requests,
    film_formats, film_languages, films, seats, screens, staff, cinemas, cities, verification, account, session, "user"
    restart identity cascade`);

  /* ---- Places ---- */
  const cities = await db.insert(schema.cities).values(CITIES).returning();
  const cityBySlug = new Map(cities.map((c) => [c.slug, c]));
  const screenRecords: { id: string; cinemaId: string; formats: FilmFormat[]; premium: boolean; capacity: number; name: string; number: number }[] = [];
  const seatsByScreen = new Map<string, { id: string; label: string; category: SeatCategory; row: string; x: number }[]>();
  const cinemaRecords: (typeof schema.cinemas.$inferSelect)[] = [];

  for (const c of CINEMAS) {
    const [cinema] = await db
      .insert(schema.cinemas)
      .values({
        slug: c.slug,
        cityId: cityBySlug.get(c.city)!.id,
        name: c.name,
        shortCode: c.shortCode,
        address: c.address,
        lat: c.lat,
        lng: c.lng,
        phone: c.phone,
        amenities: c.amenities,
        parking: c.parking,
        accessibility: c.accessibility,
        fnbNote: c.fnbNote,
        heroTone: c.heroTone,
        openingHours: { open: "09:00", close: "01:30" },
      })
      .returning();
    cinemaRecords.push(cinema);
    for (const [i, s] of c.screens.entries()) {
      const layout = buildLayout(s.spec);
      const [screen] = await db
        .insert(schema.screens)
        .values({ cinemaId: cinema.id, name: s.name, number: i + 1, formats: s.formats, layout, capacity: layoutCapacity(layout), isPremium: !!s.premium })
        .returning();
      const seatRows = await db
        .insert(schema.seats)
        .values(seatsFromLayout(layout).map((st) => ({ ...st, screenId: screen.id })))
        .returning({ id: schema.seats.id, label: schema.seats.label, category: schema.seats.category, row: schema.seats.row, x: schema.seats.x });
      seatsByScreen.set(screen.id, seatRows);
      screenRecords.push({ id: screen.id, cinemaId: cinema.id, formats: s.formats, premium: !!s.premium, capacity: screen.capacity, name: s.name, number: i + 1 });
    }
  }
  console.log(`  ${cinemaRecords.length} cinemas, ${screenRecords.length} screens, ${[...seatsByScreen.values()].reduce((n, s) => n + s.length, 0)} seats`);

  /* ---- Films ---- */
  const today = istDateKey();
  const filmRecords: { id: string; seed: SnapshotFilm; opensIn: number }[] = [];
  for (const f of FILMS) {
    const [film] = await db
      .insert(schema.films)
      .values({
        slug: f.slug,
        title: f.title,
        titleLocal: f.titleLocal,
        aliases: f.aliases,
        tagline: f.tagline,
        synopsis: f.synopsis,
        genres: f.genres,
        originalLanguage: f.originalLanguage,
        runtimeMin: f.runtimeMin,
        certificate: f.certificate,
        releaseDate: f.releaseDate,
        status: f.status,
        isReRelease: f.isReRelease,
        cast: f.cast,
        crew: f.crew,
        palette: f.palette,
        rating: f.rating,
        posterUrl: f.posterUrl,
        backdropUrl: f.backdropUrl,
        trailerUrl: f.trailerUrl,
      })
      .returning();
    await db.insert(schema.filmLanguages).values(f.languages.map((l) => ({ filmId: film.id, language: l.language, dubbed: !!l.dubbed, subtitles: l.subtitles ?? null })));
    await db.insert(schema.filmFormats).values(f.formats.map((format) => ({ filmId: film.id, format })));
    filmRecords.push({ id: film.id, seed: f, opensIn: Math.round((Date.parse(f.releaseDate) - Date.parse(today)) / 86400_000) });
  }

  /* ---- Pricing ---- */
  const amd = cinemaRecords.find((c) => c.shortCode === "AMD")!;
  const rules: (Omit<PriceRuleLike, "active"> & { name: string })[] = [
    { name: "Classic base", category: "classic", amountPaise: 18000, mode: "set", priority: 0, cinemaId: null, format: null, daysOfWeek: null, startMinute: null, endMinute: null },
    { name: "Prime base", category: "prime", amountPaise: 25000, mode: "set", priority: 0, cinemaId: null, format: null, daysOfWeek: null, startMinute: null, endMinute: null },
    { name: "Recliner base", category: "recliner", amountPaise: 52000, mode: "set", priority: 0, cinemaId: null, format: null, daysOfWeek: null, startMinute: null, endMinute: null },
    { name: "Ahmedabad Prime", category: "prime", amountPaise: 28000, mode: "set", priority: 1, cinemaId: amd.id, format: null, daysOfWeek: null, startMinute: null, endMinute: null },
    { name: "Vistara surcharge", format: "vistara", amountPaise: 15000, mode: "add", priority: 1, cinemaId: null, category: null, daysOfWeek: null, startMinute: null, endMinute: null },
    { name: "Rumble surcharge", format: "rumble", amountPaise: 25000, mode: "add", priority: 1, cinemaId: null, category: null, daysOfWeek: null, startMinute: null, endMinute: null },
    { name: "Laser surcharge", format: "laser", amountPaise: 4000, mode: "add", priority: 1, cinemaId: null, category: null, daysOfWeek: null, startMinute: null, endMinute: null },
    { name: "3D glasses", format: "3d", amountPaise: 6000, mode: "add", priority: 1, cinemaId: null, category: null, daysOfWeek: null, startMinute: null, endMinute: null },
    { name: "Weekend evenings", daysOfWeek: [5, 6, 0], startMinute: 17 * 60, amountPaise: 1000, mode: "percent", priority: 2, cinemaId: null, category: null, format: null, endMinute: null },
    { name: "Weekday mornings", daysOfWeek: [1, 2, 3, 4], endMinute: 12 * 60, amountPaise: -2000, mode: "percent", priority: 2, cinemaId: null, category: null, format: null, startMinute: null },
  ];
  const priceRows = await db.insert(schema.priceRules).values(rules).returning();

  /* ---- Shows ---- */
  const nowShowing = filmRecords.filter((f) => f.seed.status === "now_showing");
  type ShowRow = typeof schema.shows.$inferInsert & { capacity: number };
  const showRows: ShowRow[] = [];
  for (let d = -PAST_DAYS; d < FUTURE_DAYS; d++) {
    const dateKey = addDaysKey(today, d);
    for (const screen of screenRecords) {
      const pool = nowShowing.filter((f) => (screen.formats.includes("vistara") ? f.seed.formats.includes("vistara") : f.seed.formats.some((fm) => screen.formats.includes(fm))) && f.opensIn <= d);
      if (!pool.length) continue;
      let cursor = 0;
      SLOTS.forEach((slot, si) => {
        if (screen.capacity < 120 && si === 0 && rand() < 0.5) return;
        const film = weighted(pool, (f) => f.seed.weight * (si === 0 && f.seed.genres.includes("Animation") ? 3 : 1) * (si >= 3 && f.seed.genres.includes("Animation") ? 0.2 : 1));
        const fmts = film.seed.formats.filter((fm) => screen.formats.includes(fm));
        const format = fmts.find((fm) => fm !== "2d" && fm !== "3d") ?? (fmts.includes("3d") && rand() < 0.4 ? "3d" : fmts[0]);
        const langs = film.seed.languages;
        const language = langs.length > 1 && rand() < 0.45 ? langs[int(1, langs.length - 1)].language : langs[0].language;
        const [h, m] = slot.split(":").map(Number);
        const startMin = Math.max(h * 60 + m + (screen.number - 1) * 10, Math.ceil(cursor / 5) * 5);
        if (startMin > 23 * 60 + 15) return;
        cursor = startMin + film.seed.runtimeMin + 25 + TURNAROUND_MIN;
        const time = `${String(Math.floor(startMin / 60) % 24).padStart(2, "0")}:${String(startMin % 60).padStart(2, "0")}`;
        const startsAt = fromIST(dateKey, time);
        const endsAt = new Date(startsAt.getTime() + (film.seed.runtimeMin + 25) * 60_000);
        showRows.push({ filmId: film.id, screenId: screen.id, cinemaId: screen.cinemaId, startsAt, endsAt, language, format: format as FilmFormat, capacity: screen.capacity });
      });
    }
  }
  const shows: (typeof schema.shows.$inferSelect & { capacity: number })[] = [];
  await chunked(showRows, 500, async (c) => {
    const ins = await db.insert(schema.shows).values(c.map((row) => { const { capacity, ...r } = row; void capacity; return r; })).returning();
    ins.forEach((s, i) => shows.push({ ...s, capacity: c[i].capacity }));
  });
  console.log(`  ${filmRecords.length} films, ${shows.length} shows`);

  /* ---- F&B, offers, FAQs, settings ---- */
  const fnb = await db.insert(schema.fnbItems).values(FNB.map((f) => ({ ...f, isCombo: !!f.isCombo }))).returning();
  const validFrom = fromIST(addDaysKey(today, -60));
  const validTo = fromIST(addDaysKey(today, 120));
  const offers = await db
    .insert(schema.offers)
    .values(OFFERS.map((o) => ({ ...o, validFrom, validTo, usageLimit: o.usageLimit ?? null, perUserLimit: o.perUserLimit ?? null })))
    .returning();
  await db.insert(schema.faqs).values(FAQS.map((f, i) => ({ ...f, sort: i })));
  await seedSite(db, filmRecords.map((f) => ({ id: f.id, slug: f.seed.slug })));
  await db.insert(schema.settings).values([
    { key: "cancellation_policy", value: DEFAULT_CANCELLATION_POLICY },
    {
      key: "bot",
      value: {
        greeting: {
          en: "Hi, I'm Maxi, Max Cinema's AI assistant. Tickets, showtimes, seats, refunds: ask away.",
          hi: "नमस्ते! मैं मैक्सी हूँ, मैक्स सिनेमा का AI असिस्टेंट। टिकट, शो टाइम, सीटें या रिफंड — कुछ भी पूछिए।",
          gu: "નમસ્તે! હું મેક્સી છું, મેક્સ સિનેમાનો AI આસિસ્ટન્ટ. ટિકિટ, શો ટાઇમ, સીટ કે રિફંડ — કંઈ પણ પૂછો.",
        },
        workingHours: { open: "09:00", close: "23:00", days: [0, 1, 2, 3, 4, 5, 6] },
        voiceEnabled: true,
        handoffEnabled: true,
        tokenBudget: 60000,
      },
    },
  ]);

  /* ---- Staff ---- */
  const staffSeed = [
    { name: "Ritu Kapadia", email: "admin@interval.test", role: "super_admin" as const, cinema: null },
    { name: "Harshad Mehta Joshi", email: "manager.amd@interval.test", role: "manager" as const, cinema: "AMD" },
    { name: "Sonal Desai", email: "manager.srt@interval.test", role: "manager" as const, cinema: "SRT" },
    { name: "Priya", email: "priya@interval.test", role: "box_office" as const, cinema: "AMD" },
    { name: "Imran", email: "imran@interval.test", role: "box_office" as const, cinema: "VAD" },
    { name: "Ketki Analyst", email: "analyst@interval.test", role: "analyst" as const, cinema: null },
  ];
  const password = await hashPassword(process.env.SEED_STAFF_PASSWORD ?? "interval-demo-2026");
  const staffIds: string[] = [];
  for (const s of staffSeed) {
    const id = crypto.randomUUID();
    staffIds.push(id);
    await db.insert(schema.user).values({ id, name: s.name, email: s.email, emailVerified: true, role: "staff" });
    await db.insert(schema.account).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password });
    await db.insert(schema.staff).values({ userId: id, role: s.role, displayName: s.name, cinemaId: s.cinema ? cinemaRecords.find((c) => c.shortCode === s.cinema)!.id : null });
  }

  /* ---- Bookings: history + future occupancy ---- */
  const priceLike = priceRows as unknown as PriceRuleLike[];
  const priceFor = (show: (typeof shows)[number], category: SeatCategory) =>
    priceSeat(priceLike, { cinemaId: show.cinemaId, category, format: show.format, dayOfWeek: istDayOfWeek(show.startsAt), minuteOfDay: istMinuteOfDay(show.startsAt) });
  const takenByShow = new Map<string, Set<string>>();
  const now = Date.now();

  type B = typeof schema.bookings.$inferInsert & { id: string };
  const bookingRows: B[] = [];
  const bookingSeatRows: (typeof schema.bookingSeats.$inferInsert)[] = [];
  const paymentRows: (typeof schema.payments.$inferInsert & { id: string })[] = [];
  const refundRows: (typeof schema.refunds.$inferInsert)[] = [];
  const redemptionRows: (typeof schema.offerRedemptions.$inferInsert)[] = [];
  const botBookingIds: { id: string; channel: "web" | "whatsapp"; createdAt: Date; language: Language }[] = [];

  function makeBooking(show: (typeof shows)[number], count: number, opts: { createdAt: Date; channel?: "web" | "whatsapp" | "box_office"; viaBot?: boolean }) {
    const seats = seatsByScreen.get(show.screenId)!;
    const taken = takenByShow.get(show.id) ?? takenByShow.set(show.id, new Set()).get(show.id)!;
    const cat = weighted(["classic", "prime", "recliner"] as SeatCategory[], (c) => (c === "prime" ? 5 : c === "recliner" ? 2 : 2));
    const rowsAvail = [...new Set(seats.filter((s) => s.category === cat && !taken.has(s.id)).map((s) => s.row))];
    let chosen: typeof seats = [];
    for (const row of rowsAvail.sort(() => rand() - 0.5)) {
      const free = seats.filter((s) => s.row === row && !taken.has(s.id)).sort((a, b) => a.x - b.x);
      if (free.length >= count) {
        const start = int(0, free.length - count);
        chosen = free.slice(start, start + count);
        break;
      }
    }
    if (!chosen.length) chosen = seats.filter((s) => !taken.has(s.id) && s.category !== "wheelchair").slice(0, count);
    if (!chosen.length) return null;
    chosen.forEach((s) => taken.add(s.id));

    const seatLines = chosen.map((s) => ({ seatId: s.id, label: s.label, category: s.category, pricePaise: priceFor(show, s.category) }));
    const fnbLines = rand() < 0.42 ? [pick(fnb)].map((it) => ({ label: it.name.en, qty: int(1, 2), unitPaise: it.pricePaise, totalPaise: 0 })).map((l) => ({ ...l, totalPaise: l.qty * l.unitPaise })) : [];
    const offer = rand() < 0.14 ? pick(offers) : null;
    const discount = offer ? Math.round(seatLines.reduce((s, x) => s + x.pricePaise, 0) * 0.15) : 0;
    const breakdown = buildBreakdown({ seats: seatLines, fnb: fnbLines, discountPaise: discount, offer: offer ? { code: offer.code, title: offer.title.en } : null });
    const name = pick(PEOPLE_NAMES);
    const phone = `+9198${String(int(10000000, 99999999))}`;
    const id = crypto.randomUUID();
    const isPast = show.startsAt.getTime() < now;
    const r = rand();
    const status = isPast ? (r < 0.07 ? "refunded" : r < 0.1 ? "cancelled" : r < 0.82 ? "checked_in" : "paid") : r < 0.05 ? "refunded" : "paid";
    const channel = opts.channel ?? (opts.viaBot ? (rand() < 0.55 ? "whatsapp" : "web") : "web");
    const language: Language = weighted(["en", "gu", "hi", "hinglish", "gujlish"] as Language[], (l) => ({ en: 4, gu: 3, hi: 2, hinglish: 2, gujlish: 1.5 })[l]);
    const cinema = cinemaRecords.find((c) => c.id === show.cinemaId)!;
    const paidAt = new Date(opts.createdAt.getTime() + int(40, 300) * 1000);
    bookingRows.push({
      id,
      code: code(),
      serial: `IVL·${cinema.shortCode}·${String(show.startsAt.getUTCMonth() + 1).padStart(2, "0")}${String(show.startsAt.getUTCDate()).padStart(2, "0")}·${String(bookingRows.length + 1).padStart(6, "0")}`,
      showId: show.id,
      sessionId: `seed-${id.slice(0, 8)}`,
      contactPhone: phone,
      contactEmail: `${name.split(" ")[0].toLowerCase()}.${int(10, 99)}@example.com`,
      contactName: name,
      status,
      channel,
      language: opts.viaBot ? language : "en",
      seatCount: chosen.length,
      fnb: fnbLines.map((l) => ({ itemId: fnb.find((f) => f.name.en === l.label)!.id, qty: l.qty, unitPaise: l.unitPaise })),
      offerCode: offer?.code ?? null,
      breakdown,
      totalPaise: breakdown.totalPaise,
      paidAt,
      checkedInAt: status === "checked_in" ? new Date(show.startsAt.getTime() - int(5, 25) * 60_000) : null,
      cancelledAt: status === "cancelled" || status === "refunded" ? new Date(Math.min(show.startsAt.getTime() - 5 * 3600_000, paidAt.getTime() + 86400_000)) : null,
      createdAt: opts.createdAt,
    });
    const released = status === "cancelled" || status === "refunded" ? new Date() : null;
    if (released) chosen.forEach((s) => taken.delete(s.id));
    seatLines.forEach((s) => bookingSeatRows.push({ bookingId: id, showId: show.id, seatId: s.seatId, label: s.label, category: s.category, pricePaise: s.pricePaise, releasedAt: released }));
    const payId = crypto.randomUUID();
    paymentRows.push({ id: payId, bookingId: id, provider: "test", providerOrderId: `order_seed_${id.slice(0, 18)}`, providerPaymentId: `pay_test_seed_${id.slice(0, 16)}`, amountPaise: breakdown.totalPaise, status: "captured", method: pick(["upi", "upi", "upi", "card", "netbanking"]), attempts: 1, createdAt: opts.createdAt });
    if (status === "refunded" || status === "cancelled") {
      const amount = Math.round(breakdown.ticketsPaise * (rand() < 0.7 ? 1 : 0.5)) - 2000 * chosen.length;
      const at = new Date(paidAt.getTime() + 86400_000).toISOString();
      refundRows.push({ bookingId: id, paymentId: payId, providerRefundId: `rfnd_test_seed_${id.slice(0, 12)}`, amountPaise: Math.max(0, amount), percent: amount > breakdown.ticketsPaise * 0.6 ? 100 : 50, reason: pick(["Plans changed", "Booked the wrong show", "Couldn't make it"]), status: status === "refunded" ? "processed" : "processing", initiatedBy: channel === "whatsapp" ? "bot" : "customer", timeline: [{ at, status: "requested" }, { at, status: "processing" }, ...(status === "refunded" ? [{ at, status: "processed" }] : [])] });
    }
    if (offer) redemptionRows.push({ offerId: offer.id, bookingId: id, contact: phone, discountPaise: discount, createdAt: opts.createdAt });
    if (opts.viaBot && channel !== "box_office") botBookingIds.push({ id, channel: channel as "web" | "whatsapp", createdAt: opts.createdAt, language });
    return id;
  }

  const pastShows = shows.filter((s) => s.startsAt.getTime() < now);
  for (let i = 0; i < 320; i++) {
    const show = weighted(pastShows, (s) => {
      const f = filmRecords.find((x) => x.id === s.filmId)!;
      const m = istMinuteOfDay(s.startsAt);
      return f.seed.weight * (m > 18 * 60 ? 2.2 : m > 15 * 60 ? 1.3 : 0.7) * ([0, 5, 6].includes(istDayOfWeek(s.startsAt)) ? 1.6 : 1);
    });
    const createdAt = new Date(show.startsAt.getTime() - int(1, 72) * 3600_000);
    makeBooking(show, weighted([1, 2, 2, 2, 3, 4, 5, 6], () => 1), { createdAt, viaBot: rand() < 0.34 });
  }

  const futureShows = shows.filter((s) => s.startsAt.getTime() >= now);
  const hot = futureShows.filter((s) => {
    const daysOut = (s.startsAt.getTime() - now) / 86400_000;
    const m = istMinuteOfDay(s.startsAt);
    return daysOut < 4 && m >= 18 * 60 && m < 23 * 60;
  });
  for (const show of hot) {
    const fill = rand() < 0.25 ? 0.9 + rand() * 0.1 : rand() < 0.6 ? 0.55 + rand() * 0.3 : 0.15 + rand() * 0.3;
    const target = Math.floor(show.capacity * fill);
    let seated = 0;
    let guard = 0;
    while (seated < target && guard++ < 400) {
      const n = Math.min(target - seated, int(1, 5));
      const createdAt = new Date(now - int(1, 96) * 3600_000);
      if (makeBooking(show, n, { createdAt, viaBot: rand() < 0.12 })) seated += n;
      else break;
    }
  }
  for (const show of futureShows.filter((s) => !hot.includes(s) && rand() < 0.35)) {
    for (let k = 0; k < int(1, 6); k++) makeBooking(show, int(1, 4), { createdAt: new Date(now - int(1, 72) * 3600_000), viaBot: rand() < 0.2 });
  }

  await chunked(bookingRows, 400, (c) => db.insert(schema.bookings).values(c));
  await chunked(bookingSeatRows, 1000, (c) => db.insert(schema.bookingSeats).values(c));
  await chunked(paymentRows, 500, (c) => db.insert(schema.payments).values(c));
  await chunked(refundRows, 500, (c) => db.insert(schema.refunds).values(c));
  await chunked(redemptionRows, 500, (c) => db.insert(schema.offerRedemptions).values(c));
  for (const o of offers) {
    const n = redemptionRows.filter((r) => r.offerId === o.id).length;
    if (n) await db.execute(sql`update offers set used_count = ${n} where id = ${o.id}`);
  }
  console.log(`  ${bookingRows.length} bookings, ${bookingSeatRows.length} seats sold`);

  /* ---- Conversations (bot analytics) ---- */
  const SAMPLE: Record<Language, { q: string[]; a: string[] }> = {
    en: { q: ["Any recliners tonight near Bodakdev?", `What time is ${FILMS[0].title} tomorrow?`, "Cancel my booking", "Cheapest show for 2 this Sunday?", "Do you have parking?"], a: ["Here's what's on tonight.", "Tomorrow at Sindhu Bhavan: 12:55, 16:10 and 19:25.", "I can help with that. What's your booking ID?", "The 09:30 Classic seats are the best value."] },
    hi: { q: ["कल शाम के शो में 2 टिकट चाहिए", "पार्किंग है क्या?", "रिफंड कब आएगा?"], a: ["ये रहे कल शाम के शो।", "हाँ, बेसमेंट में पार्किंग है।"] },
    gu: { q: ["કાલે રાત્રે કયો શો છે?", "2 રિક્લાઇનર સીટ જોઈએ છે", "ટિકિટ કેન્સલ કરવી છે"], a: ["આ રહ્યા કાલ રાતના શો.", "બરાબર, આ સીટ જુઓ."] },
    hinglish: { q: ["mujhe kal ke liye 3 tickets chahiye Surat mein", "aaj raat ka koi show hai kya?", "payment fail ho gaya, paise kat gaye"], a: ["Surat mein kal ke shows yeh rahe.", "Haan, yeh rahe aaj raat ke shows."] },
    gujlish: { q: ["kal raat ni show ma 2 recliner seats che?", "parso Rajkot ma kai movie che?", "mare ticket cancel karvi che"], a: ["Haa, aa rahya recliner seats.", "Parso Rajkot ma aa shows che."] },
  };
  const convRows: (typeof schema.conversations.$inferInsert & { id: string })[] = [];
  const msgRows: (typeof schema.messages.$inferInsert)[] = [];
  const handoffRows: (typeof schema.handoffs.$inferInsert)[] = [];
  const FAILED = ["Can I bring my dog?", "Do you sell gift cards?", "Kya aap birthday party host karte ho?", "Is there a dress code for Vistara?", "શું ગ્રુપ બુકિંગ પર ડિસ્કાઉન્ટ છે?"];
  const allConvs = [
    ...botBookingIds.map((b) => ({ ...b, booked: true })),
    ...Array.from({ length: Math.round(botBookingIds.length * 2.1) }, () => ({ id: null as string | null, channel: (rand() < 0.45 ? "whatsapp" : "web") as "web" | "whatsapp", createdAt: new Date(now - int(1, PAST_DAYS * 24) * 3600_000), language: weighted(["en", "gu", "hi", "hinglish", "gujlish"] as Language[], (l) => ({ en: 4, gu: 3, hi: 2, hinglish: 2.5, gujlish: 1.5 })[l]), booked: false })),
  ];
  for (const c of allConvs) {
    const id = crypto.randomUUID();
    const handedOff = !c.booked && rand() < 0.12;
    const voice = c.channel === "web" && rand() < 0.22;
    convRows.push({ id, channel: c.channel, externalId: c.channel === "whatsapp" ? `9198${int(10000000, 99999999)}` : null, sessionId: c.channel === "web" ? `seed-${id.slice(0, 8)}` : null, language: c.language, status: "closed", usedVoice: voice, tokensUsed: int(1800, 14000), lastMessageAt: c.createdAt, lastUserMessageAt: c.createdAt, createdAt: c.createdAt, context: c.booked ? { bookingId: c.id } : {} });
    const turns = int(2, 6);
    for (let t = 0; t < turns; t++) {
      const at = new Date(c.createdAt.getTime() + t * 40_000);
      const failed = !c.booked && t === turns - 1 && rand() < 0.08;
      msgRows.push({ conversationId: id, role: "user", content: failed ? pick(FAILED) : pick(SAMPLE[c.language].q), language: c.language, viaVoice: voice && t === 0, createdAt: at, intent: failed ? "unknown" : pick(["showtimes", "book", "seat_map", "faq", "cancel", "lookup", "offers"]) });
      msgRows.push({ conversationId: id, role: "assistant", content: failed ? "I'm not sure about that one. Want me to connect you to the box office?" : pick(SAMPLE[c.language].a), language: c.language, failed, createdAt: new Date(at.getTime() + 2500), tokens: int(300, 1600) });
    }
    if (handedOff) {
      const requestedAt = new Date(c.createdAt.getTime() + turns * 40_000);
      handoffRows.push({ conversationId: id, reason: pick(["Asked for a person", "Refund dispute", "Payment failed twice", "Bot unsure twice"]), trigger: pick(["user_request", "refund_dispute", "payment_failed", "unsure"]), status: "closed", staffId: staffIds[3], requestedAt, acceptedAt: new Date(requestedAt.getTime() + int(20, 240) * 1000), closedAt: new Date(requestedAt.getTime() + int(300, 1200) * 1000) });
      msgRows.push({ conversationId: id, role: "staff", staffId: staffIds[3], content: "Hi, this is Priya from the box office. Let me sort this out for you.", createdAt: new Date(requestedAt.getTime() + 60_000) });
    }
  }
  await chunked(convRows, 500, (c) => db.insert(schema.conversations).values(c));
  await chunked(msgRows, 1000, (c) => db.insert(schema.messages).values(c));
  await chunked(handoffRows, 500, (c) => db.insert(schema.handoffs).values(c));
  for (const b of botBookingIds) {
    const conv = convRows.find((c) => (c.context as { bookingId?: string }).bookingId === b.id);
    if (conv) await db.execute(sql`update bookings set conversation_id = ${conv.id} where id = ${b.id}`);
  }

  /* ---- Funnel events ---- */
  const events: (typeof schema.analyticsEvents.$inferInsert)[] = [];
  const paidByDay = new Map<string, B[]>();
  for (const b of bookingRows) if (b.paidAt && b.channel === "web") paidByDay.set(istDateKey(b.paidAt as Date), [...(paidByDay.get(istDateKey(b.paidAt as Date)) ?? []), b]);
  const funnelPaid = new Set<string>();
  for (let d = PAST_DAYS; d >= 0; d--) {
    const dayPaid = paidByDay.get(addDaysKey(today, -d)) ?? [];
    const dayStart = fromIST(addDaysKey(today, -d), "09:00").getTime();
    const weekend = [0, 5, 6].includes(istDayOfWeek(new Date(dayStart)));
    const visits = int(weekend ? 260 : 150, weekend ? 380 : 240);
    for (let v = 0; v < visits; v++) {
      const sessionId = `seedv-${d}-${v}`;
      const at = new Date(dayStart + int(0, 14 * 3600) * 1000);
      const cinema = pick(cinemaRecords);
      const film = pick(nowShowing);
      events.push({ name: "visit", sessionId, channel: "web", createdAt: at, cinemaId: cinema.id });
      if (rand() < 0.62) events.push({ name: "showtime_view", sessionId, channel: "web", filmId: film.id, cinemaId: cinema.id, createdAt: new Date(at.getTime() + 30_000) });
      else continue;
      if (rand() < 0.48) events.push({ name: "seat_map_view", sessionId, channel: "web", filmId: film.id, cinemaId: cinema.id, createdAt: new Date(at.getTime() + 90_000) });
      else continue;
      if (rand() < 0.55) events.push({ name: "checkout_start", sessionId, channel: "web", filmId: film.id, cinemaId: cinema.id, createdAt: new Date(at.getTime() + 180_000) });
      else continue;
      const b = rand() < 0.72 ? dayPaid.pop() : undefined;
      if (!b) continue;
      funnelPaid.add(b.id);
      events.push({ name: "booking_paid", sessionId, channel: "web", showId: b.showId, props: { bookingId: b.id, totalPaise: b.totalPaise }, createdAt: new Date(at.getTime() + 300_000) });
    }
  }
  for (const b of bookingRows.filter((x) => !funnelPaid.has(x.id))) events.push({ name: "booking_paid", sessionId: b.sessionId, channel: b.channel, showId: b.showId, props: { bookingId: b.id, totalPaise: b.totalPaise }, createdAt: b.paidAt as Date });
  await chunked(events, 2000, (c) => db.insert(schema.analyticsEvents).values(c));

  /* ---- Live events (booking stream) ---- */
  for (const [i, e] of EVENTS.entries()) {
    const [film] = await db
      .insert(schema.films)
      .values({ slug: e.slug, title: e.title, titleLocal: e.titleLocal, tagline: e.tagline, synopsis: e.synopsis, genres: ["Live event"], originalLanguage: e.language, runtimeMin: e.runtimeMin, certificate: e.certificate, releaseDate: today, palette: { ground: "#101010", ink: "#F4F1EA", accent: e.accent, motif: "stripes" } })
      .returning();
    await db.insert(schema.filmLanguages).values({ filmId: film.id, language: e.language });
    await db.insert(schema.filmFormats).values({ filmId: film.id, format: "2d" });
    for (const screen of screenRecords.filter((s) => s.number === 1 && s.formats.includes("2d")).slice(i % 2, (i % 2) + 2)) {
      const startsAt = fromIST(addDaysKey(today, e.day), e.time);
      const endsAt = new Date(startsAt.getTime() + e.runtimeMin * 60_000);
      const clash = await db.execute(sql`select 1 from shows where screen_id = ${screen.id} and starts_at < ${endsAt.toISOString()} and ends_at > ${startsAt.toISOString()} limit 1`);
      if ((clash as unknown[]).length) await db.execute(sql`update shows set status = 'cancelled' where screen_id = ${screen.id} and starts_at < ${endsAt.toISOString()} and ends_at > ${startsAt.toISOString()} and not exists (select 1 from bookings b where b.show_id = shows.id)`);
      const [show] = await db.insert(schema.shows).values({ filmId: film.id, screenId: screen.id, cinemaId: screen.cinemaId, startsAt, endsAt, language: e.language, format: "2d" }).returning();
      await db.insert(schema.showEvents).values({ showId: show.id, kind: e.kind, host: e.host });
    }
  }
  await db.insert(schema.settings).values({ key: "booking", value: { lastMinute: { enabled: true }, quietShow: { enabled: true } } });

  await db.insert(schema.auditLog).values({ actorId: staffIds[0], actorRole: "super_admin", action: "seed", entity: "system", entityId: null, after: { bookings: bookingRows.length } });

  console.log(`  ${convRows.length} conversations, ${events.length} analytics events`);
  const care = spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/seed-care.ts", ...process.argv.slice(2)], { stdio: "inherit" });
  if (care.status) throw new Error("Care seed failed");
  console.log(`Seeded in ${((Date.now() - t0) / 1000).toFixed(1)}s. Staff password: ${process.env.SEED_STAFF_PASSWORD ? "(from SEED_STAFF_PASSWORD)" : "interval-demo-2026"}`);
  await client.end();
}

main().catch(async (e) => {
  console.error(e);
  await client.end();
  process.exit(1);
});
