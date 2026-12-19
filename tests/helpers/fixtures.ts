import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { DEFAULT_CANCELLATION_POLICY } from "@/lib/booking/cancellation";
import { buildLayout, layoutCapacity, seatsFromLayout } from "@/lib/layouts";

/** Wipes the test database and creates one cinema, screen, film and show (starting in `hoursAhead`). */
export async function resetFixtures(opts: { hoursAhead?: number } = {}) {
  await db.execute(sql`truncate table audit_log, analytics_events, handoffs, messages, conversations, faqs, settings, webhook_events, refunds,
    payments, booking_seats, bookings, seat_holds, offer_redemptions, offers, fnb_items, price_rules, shows, notify_requests, film_formats,
    film_languages, films, seats, screens, staff, cinemas, cities, rate_limits restart identity cascade`);
  const [city] = await db.insert(schema.cities).values({ slug: "ahmedabad", name: { en: "Ahmedabad", hi: "अहमदाबाद", gu: "અમદાવાદ" }, lat: "23", lng: "72" }).returning();
  const [cinema] = await db
    .insert(schema.cinemas)
    .values({ slug: "test-cinema", cityId: city.id, name: "Max Cinema Test", shortCode: "TST", address: "Test Road", lat: "23", lng: "72", phone: "+910000000000", openingHours: { open: "09:00", close: "23:00" } })
    .returning();
  const layout = buildLayout({ seatsPerRow: 10, aislesAfter: [4], wheelchair: 1, blocks: [{ rows: 2, category: "classic" }, { rows: 3, category: "prime" }, { rows: 1, category: "recliner", seats: 6, pairs: true }] });
  const [screen] = await db.insert(schema.screens).values({ cinemaId: cinema.id, name: "Screen 1", number: 1, formats: ["2d"], layout, capacity: layoutCapacity(layout) }).returning();
  const seats = await db.insert(schema.seats).values(seatsFromLayout(layout).map((s) => ({ ...s, screenId: screen.id }))).returning();
  const [film] = await db
    .insert(schema.films)
    .values({ slug: "test-film", title: "Test Film", tagline: "t", synopsis: { en: "s", hi: "s", gu: "s" }, genres: ["Drama"], originalLanguage: "Hindi", runtimeMin: 120, certificate: "U", releaseDate: "2026-01-01", palette: { ground: "#000", ink: "#fff", accent: "#f00", motif: "circle" } })
    .returning();
  await db.insert(schema.filmLanguages).values({ filmId: film.id, language: "Hindi" });
  const startsAt = new Date(Date.now() + (opts.hoursAhead ?? 24) * 3600_000);
  const [show] = await db.insert(schema.shows).values({ filmId: film.id, screenId: screen.id, cinemaId: cinema.id, startsAt, endsAt: new Date(startsAt.getTime() + 2.5 * 3600_000), language: "Hindi", format: "2d" }).returning();
  await db.insert(schema.priceRules).values([
    { name: "Classic", category: "classic", mode: "set", amountPaise: 20000 },
    { name: "Prime", category: "prime", mode: "set", amountPaise: 30000 },
    { name: "Recliner", category: "recliner", mode: "set", amountPaise: 50000 },
  ]);
  await db.insert(schema.settings).values({ key: "cancellation_policy", value: DEFAULT_CANCELLATION_POLICY });
  const [combo] = await db.insert(schema.fnbItems).values({ slug: "interval-combo", name: { en: "Interval Combo", hi: "", gu: "" }, description: { en: "", hi: "", gu: "" }, pricePaise: 42000, isCombo: true }).returning();
  const { invalidatePriceRules } = await import("@/lib/booking/holds");
  invalidatePriceRules();
  return { city, cinema, screen, seats, film, show, combo };
}
