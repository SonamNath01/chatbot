import "server-only";
import { formatINR } from "@/lib/money";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import {
  getCinema,
  getFilm,
  getShowtimes,
  listActiveOffers,
  listCinemas,
  listCities,
  listFaqs,
  listFilms,
  listFnb,
  searchFilms,
  toCardCinema,
  toCardFilm,
  toCardShow,
  type Cinema,
  type Film,
  type Showtime,
} from "@/lib/catalog";
import { foldKey, matchScore, levenshtein } from "@/lib/catalog/search";
import { normalisePhone, quoteOrder } from "@/lib/booking/checkout";
import { getSeatMap, getSessionHolds, holdSeats, releaseSeats } from "@/lib/booking/holds";
import { findBookingByCodeAndContact, getBookingView } from "@/lib/booking/lookup";
import { quoteBookingCancellation } from "@/lib/booking/refunds";
import { suggestBestSeats } from "@/lib/booking/seat-rules";
import { resendTicket } from "@/lib/notify";
import { getSetting } from "@/lib/settings";
import { fmtIST, istDateKey } from "@/lib/time";
import type { CardFilm, ChatCard } from "@/lib/types";
import { bookingCard, showBundle, ticketCard, whenLabel } from "./cards";
import { fmt } from "@/lib/i18n";
import { botMessages } from "@/messages/bot";
import { filmInfo, withTimes } from "./answers";
import { chooseFilms, personalOffers, planEvening } from "./choose";
import { requestHandoff } from "./handoff";
import { localeOf } from "./language";
import { parseBookingCode, parseCity, parseDate, parseEmail, parseTime } from "./parse";
import type { ToolContext, ToolResult } from "./types";
import { privacyTool, raiseComplaintTool, trackComplaintTool } from "@/lib/care/bot";
import { CATEGORIES as CARE_CATEGORIES } from "@/lib/care/rules";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES = ["classic", "prime", "recliner", "wheelchair", "companion"] as const;
const FORMATS = ["2d", "3d", "vistara", "rumble", "laser"] as const;
const labelsOf = (seats: { label: string }[]) =>
  seats.map((s) => s.label).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
/** Exact amount, paise included (₹565.40, ₹600). */
export const rupees = (paise: number) => formatINR(paise).replace(/\.(\d)$/, ".$10");

export class ToolError extends Error {}

/* ---------- Resolvers ---------- */

export async function resolveCity(q?: string | null) {
  if (!q) return null;
  const cities = await listCities();
  const slug = parseCity(q);
  return (
    cities.find((c) => c.slug === slug || c.id === q || c.slug === q.toLowerCase()) ??
    cities
      .map((c) => ({ c, s: matchScore(q, Object.values(c.name)) }))
      .filter((x) => x.s >= 0.7)
      .sort((a, b) => b.s - a.s)[0]?.c ??
    null
  );
}

export async function resolveCinema(q?: string | null): Promise<Cinema | null> {
  if (!q) return null;
  const direct = await getCinema(q);
  if (direct) return direct;
  const all = await listCinemas();
  return (
    all
      .map((c) => ({
        c,
        s: matchScore(q, [
          c.name,
          c.name.replace(/^Max Cinema\s+/i, ""),
          c.slug.replace(/-/g, " "),
        ]),
      }))
      .filter((x) => x.s >= 0.7)
      .sort((a, b) => b.s - a.s)[0]?.c ?? null
  );
}

export async function resolveFilm(q?: string | null): Promise<Film | null> {
  if (!q) return null;
  if (UUID.test(q) || /^[a-z0-9-]+$/.test(q)) {
    const f = await getFilm(q);
    if (f) return f;
  }
  return (await searchFilms(q, { limit: 1 }))[0]?.film ?? null;
}

/** Films whose title, local title or alias appears in free text. */
export async function filmsInText(text: string): Promise<Film[]> {
  const t = ` ${foldKey(text)} `;
  const films = await listFilms();
  const hits = films.filter((f) =>
    [f.title, ...Object.values(f.titleLocal ?? {})]
      .flatMap((n) => [n, n?.split(":")[0]])
      .concat(f.aliases ?? [])
      .map((n) => foldKey(n ?? ""))
      .some(
        (k) =>
          k.length >= 3 &&
          (t.includes(` ${k} `) ||
            (k.length >= 5 && t.includes(` ${k}`)) ||
            (k.length === 4 && new RegExp(` ${k}a?(man?|na|ni|nu|no|ne) `).test(t))),
      ),
  );
  if (hits.length) return hits;
  const near = films.filter((f) => {
    const first = foldKey(f.title.split(/[:(–-]/)[0]).replace(/^the /, "");
    const size = first.split(" ").length;
    if (first.length < 6) return false;
    const words = t.trim().split(" ");
    return words.some((_, i) => {
      const span = words.slice(i, i + size).join(" ");
      return levenshtein(span, first) <= (first.length >= 12 ? 2 : 1);
    });
  });
  if (near.length) return near;
  if (t.trim().length >= 3 && text.trim().split(/\s+/).length <= 4)
    return (await searchFilms(text, { limit: 3 })).filter((r) => r.score >= 0.7).map((r) => r.film);
  return [];
}

function dateArg(s?: string | null) {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return parseDate(s)?.dateKey ?? null;
}

function minuteArg(s?: string | null) {
  if (!s) return null;
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return parseTime(s)?.atMinute ?? null;
}

/** Bookings the user has proved they own: looked up with code + phone, made here, or the WhatsApp sender's own. */
export async function ownedBooking(tc: ToolContext, ref?: string | null) {
  const key = ref?.trim() || tc.ctx.lastBookingId;
  if (!key) return null;
  const code = parseBookingCode(key);
  const b = await db.query.bookings.findFirst({
    where: UUID.test(key)
      ? eq(schema.bookings.id, key)
      : code
        ? eq(schema.bookings.code, code)
        : eq(schema.bookings.code, key.toUpperCase()),
  });
  if (!b) return null;
  const waPhone =
    tc.channel === "whatsapp" && tc.conv.externalId ? normalisePhone(tc.conv.externalId) : null;
  const owned =
    tc.ctx.verifiedBookingIds?.includes(b.id) ||
    b.conversationId === tc.conv.id ||
    (!!waPhone && b.contactPhone === waPhone);
  return owned ? b : null;
}

export function groupShowtimes(
  shows: Showtime[],
  cinemas: Cinema[],
  film: CardFilm | null,
  locale: "en" | "hi" | "gu",
  films: Film[] = [],
): ChatCard {
  const byId = new Map(cinemas.map((c) => [c.id, c]));
  const filmById = new Map(films.map((f) => [f.id, f]));
  type Group = Extract<ChatCard, { kind: "showtimes" }>["groups"][number];
  const groups = new Map<string, Group>();
  for (const s of shows) {
    const c = byId.get(s.cinemaId);
    if (!c) continue;
    const key = `${film ? "" : s.filmId}|${c.id}|${s.dateKey}`;
    if (!groups.has(key)) {
      if (groups.size >= 5) continue;
      const f = film ? null : filmById.get(s.filmId);
      groups.set(key, {
        cinema: toCardCinema(c, locale),
        date: s.dateKey,
        shows: [],
        ...(f ? { film: toCardFilm(f) } : {}),
      });
    }
    const g = groups.get(key)!;
    if (g.shows.length < 8) g.shows.push(toCardShow(s, c.name));
  }
  return { kind: "showtimes", film, groups: [...groups.values()] };
}

async function seatMapCard(
  tc: ToolContext,
  showId: string,
  suggested: string[],
  count: number,
): Promise<ChatCard | null> {
  const b = await showBundle(showId, tc.language);
  if (!b) return null;
  return { kind: "seat_map", showId, show: b.show, film: b.film, suggested, count };
}

export async function orderSummary(tc: ToolContext): Promise<{
  card: ChatCard;
  totalPaise: number;
  offerError: string | null;
  prompt: string;
} | null> {
  const showId = tc.ctx.showId;
  if (!showId) return null;
  const holds = await getSessionHolds(showId, tc.sessionId);
  if (!holds.length) return null;
  const b = await showBundle(showId, tc.language);
  if (!b) return null;
  const q = await quoteOrder({
    showId,
    sessionId: tc.sessionId,
    fnb: tc.ctx.fnb,
    offerCode: tc.ctx.offerCode,
    contact: tc.ctx.contact,
    channel: tc.channel,
  });
  return {
    card: {
      kind: "order_summary",
      bookingId: "",
      film: b.film,
      show: b.show,
      cinema: b.cinema,
      seats: q.breakdown.seats.map((s) => s.label),
      breakdown: q.breakdown,
      holdExpiresAt: q.holdExpiresAt,
    },
    totalPaise: q.breakdown.totalPaise,
    prompt: fmt(botMessages(tc.language).confirmPay, {
      film: b.film.title,
      when: whenLabel(b.show.startsAt, tc.language),
      seats: q.breakdown.seats.map((x) => x.label).join(", "),
      total: rupees(q.breakdown.totalPaise),
    }),
    offerError: q.offerError?.message ?? null,
  };
}

async function quoteCancel(
  { booking }: { booking?: string },
  tc: ToolContext,
): Promise<ToolResult> {
  const b = await ownedBooking(tc, booking);
  if (!b) return { data: { error: "not_verified" } };
  const quote = await quoteBookingCancellation(b.id);
  if (quote.allowed)
    tc.ctx.awaitingConfirm = { action: "cancel", bookingId: b.id, turn: tc.ctx.turn };
  return {
    data: {
      allowed: quote.allowed,
      reason: quote.reason ?? null,
      refund: rupees(quote.refundPaise),
      paid: rupees(quote.paidPaise),
      percent: quote.percent,
      policy: quote.policyText,
    },
    cards: [{ kind: "refund_quote", bookingId: b.id, code: b.code, quote }],
  };
}

/* ---------- Tool registry ---------- */

interface ToolDef<S extends z.ZodObject> {
  description: string;
  schema: S;
  run: (args: z.infer<S>, tc: ToolContext) => Promise<ToolResult>;
}
const tool = <S extends z.ZodObject>(d: ToolDef<S>) => d;
const str = (d: string) => z.string().trim().min(1).max(120).describe(d);

export const TOOLS = {
  list_cities: tool({
    description: "List the cities where Max Cinema has cinemas.",
    schema: z.object({}),
    async run(_a, tc) {
      const cities = await listCities();
      return {
        data: {
          cities: cities.map((c) => ({
            slug: c.slug,
            name: c.name[localeOf(tc.language)] ?? c.name.en,
          })),
        },
      };
    },
  }),

  list_cinemas: tool({
    description: "List Max Cinema cinemas, optionally in one city. Shows cinema cards.",
    schema: z.object({ city: str("City name or slug, any language").optional() }),
    async run({ city }, tc) {
      const c = await resolveCity(city);
      if (city && !c) return { data: { error: "unknown_city" } };
      if (c) tc.ctx.cityId = c.id;
      const cinemas = await listCinemas({ cityId: c?.id });
      return {
        data: {
          cinemas: cinemas.map((x) => ({
            id: x.id,
            name: x.name,
            city: x.city.name.en,
            address: x.address,
          })),
        },
        cards: [
          { kind: "cinemas", cinemas: cinemas.map((x) => toCardCinema(x, localeOf(tc.language))) },
        ],
      };
    },
  }),

  get_cinema_details: tool({
    description:
      "Details of one cinema: address, phone, screens, formats, amenities, parking, accessibility.",
    schema: z.object({ cinema: str("Cinema name, slug or id") }),
    async run({ cinema }, tc) {
      const c = await resolveCinema(cinema);
      if (!c) return { data: { error: "unknown_cinema" } };
      tc.ctx.cinemaId = c.id;
      tc.ctx.cityId = c.cityId;
      return {
        data: {
          id: c.id,
          name: c.name,
          city: c.city.name.en,
          address: c.address,
          phone: c.phone,
          screens: c.screens.map((s) => ({ name: s.name, formats: s.formats, seats: s.capacity })),
          amenities: c.amenities,
          parking: c.parking,
          accessibility: c.accessibility,
          food: c.fnbNote,
        },
        cards: [{ kind: "cinemas", cinemas: [toCardCinema(c, localeOf(tc.language))] }],
      };
    },
  }),

  search_movies: tool({
    description:
      "Find films by title, alias, genre or cast (fuzzy; Gujarati, Hindi or Latin script). Empty query lists what's showing, optionally only films playing in a city. Shows film cards.",
    schema: z.object({
      query: z.string().trim().max(120).optional(),
      city: str("Only films with shows in this city").optional(),
    }),
    async run({ query, city }, tc) {
      let films = query
        ? (await searchFilms(query)).map((r) => r.film)
        : await listFilms({ status: "now_showing" });
      const c = await resolveCity(city);
      if (c) {
        tc.ctx.cityId = c.id;
        const playing = new Set(
          (await getShowtimes({ cityId: c.id, days: 3 })).map((s) => s.filmId),
        );
        films = films.filter((f) => playing.has(f.id));
      }
      films = films.slice(0, 8);
      if (!films.length) return { data: { films: [] } };
      return {
        data: {
          films: films.map((f) => ({
            id: f.id,
            title: f.title,
            status: f.status,
            languages: f.languages,
            genres: f.genres,
            certificate: f.certificate,
            runtimeMin: f.runtimeMin,
          })),
        },
        cards: [
          { kind: "films", films: await withTimes(films, { cityId: c?.id, date: tc.ctx.date }) },
        ],
      };
    },
  }),

  get_movie_details: tool({
    description:
      "Full details of one film: synopsis, cast, runtime, certificate, languages and formats.",
    schema: z.object({ movie: str("Film title, slug or id") }),
    async run({ movie }, tc) {
      const f = await resolveFilm(movie);
      if (!f) return { data: { error: "unknown_movie" } };
      tc.ctx.filmId = f.id;
      const loc = localeOf(tc.language);
      return {
        data: {
          id: f.id,
          title: f.title,
          tagline: f.tagline,
          synopsis: f.synopsis[loc] ?? f.synopsis.en,
          genres: f.genres,
          languages: f.languages,
          formats: f.formats,
          certificate: f.certificate,
          runtimeMin: f.runtimeMin,
          cast: f.cast.slice(0, 5).map((c) => c.name),
          status: f.status,
        },
        cards: [await filmInfo(f, { tc })],
      };
    },
  }),

  get_showtimes: tool({
    description:
      "Showtimes with live occupancy and the lowest price. Filter by film, cinema, city, date, time window, format and language. Dates accept yyyy-mm-dd or words like today, kale, parso. Shows tappable showtime chips.",
    schema: z.object({
      movie: str("Film title or id").optional(),
      cinema: str("Cinema name or id").optional(),
      city: str("City").optional(),
      date: str("yyyy-mm-dd or a word like today/tomorrow/kale/parso").optional(),
      from_time: str("Earliest start, HH:MM 24h").optional(),
      to_time: str("Latest start, HH:MM 24h").optional(),
      format: z.enum(FORMATS).optional(),
      language: str("Show language, e.g. Hindi").optional(),
      sort: z.enum(["time", "price"]).optional(),
    }),
    async run(a, tc) {
      const [film, cinema, city] = await Promise.all([
        resolveFilm(a.movie),
        resolveCinema(a.cinema),
        resolveCity(a.city),
      ]);
      if (a.movie && !film) return { data: { error: "unknown_movie" } };
      if (a.cinema && !cinema) return { data: { error: "unknown_cinema" } };
      const date = dateArg(a.date);
      const fromMinute = minuteArg(a.from_time) ?? undefined;
      const toMinute = minuteArg(a.to_time) ?? undefined;
      const q = {
        filmId: film?.id,
        cinemaId: cinema?.id,
        cityId: cinema ? undefined : city?.id,
        format: a.format,
        language: a.language,
        fromMinute,
        toMinute,
      };
      let shows = await getShowtimes({ ...q, date: date ?? istDateKey() });
      let later = false;
      if (!shows.length && film) {
        shows = await getShowtimes({ ...q, date: date ?? istDateKey(), days: 5 });
        later = !!date && shows.length > 0;
      } else if (!shows.length && !date)
        shows = await getShowtimes({ ...q, date: istDateKey(), days: 4 });
      if (a.sort === "price")
        shows = [...shows].sort(
          (x, y) => x.minPricePaise - y.minPricePaise || +x.startsAt - +y.startsAt,
        );
      if (film) tc.ctx.filmId = film.id;
      if (cinema) [tc.ctx.cinemaId, tc.ctx.cityId] = [cinema.id, cinema.cityId];
      else if (city) tc.ctx.cityId = city.id;
      if (date && !later) tc.ctx.date = date;
      if (later) delete tc.ctx.date;
      if (!shows.length) return { data: { shows: [], date: date ?? istDateKey() } };
      const cinemas = await listCinemas();
      const films = film ? [film] : await listFilms();
      const titleOf = new Map(films.map((f) => [f.id, f.title]));
      const nameOf = new Map(cinemas.map((c) => [c.id, c.name]));
      return {
        data: {
          shows: shows.slice(0, 24).map((s) => ({
            show_id: s.id,
            film: titleOf.get(s.filmId),
            cinema: nameOf.get(s.cinemaId),
            starts: fmtIST(s.startsAt, "EEE d MMM, h:mm a"),
            format: s.format,
            language: s.language,
            from: rupees(s.minPricePaise),
            full: s.soldOut,
            filling_fast: s.fastFilling,
          })),
          total: shows.length,
          ...(later ? { note: `No shows on ${date}; these are the next available days.` } : {}),
        },
        cards: [
          groupShowtimes(
            shows,
            cinemas,
            film ? toCardFilm(film) : null,
            localeOf(tc.language),
            films,
          ),
        ],
      };
    },
  }),

  get_seat_map: tool({
    description:
      "Live seat map for a show: categories, prices and free seats. Shows the tappable compact seat map.",
    schema: z.object({ show_id: z.string().regex(UUID) }),
    async run({ show_id }, tc) {
      const map = await getSeatMap(show_id, tc.sessionId);
      if (tc.ctx.showId !== show_id)
        Object.assign(tc.ctx, { showId: show_id, heldSeatIds: [], suggestedSeatIds: [] });
      const count = tc.ctx.count ?? 2;
      const best = suggestBestSeats(map, count, { category: tc.ctx.category });
      tc.ctx.suggestedSeatIds = best.map((s) => s.id);
      const card = await seatMapCard(tc, show_id, labelsOf(best), count);
      return {
        data: {
          screen: map.screen.name,
          categories: map.categories.map((c) => ({
            category: c.category,
            price: rupees(c.pricePaise),
            free: c.available,
          })),
          held_by_you: map.seats.filter((s) => s.mine).map((s) => s.label),
          suggested: labelsOf(best),
        },
        cards: card ? [card] : [],
      };
    },
  }),

  suggest_best_seats: tool({
    description: "Best available seats together for a group, optionally in one category.",
    schema: z.object({
      show_id: z.string().regex(UUID),
      count: z.number().int().min(1).max(10),
      category: z.enum(CATEGORIES).optional(),
      together: z.boolean().optional(),
    }),
    async run({ show_id, count, category, together }, tc) {
      const map = await getSeatMap(show_id, tc.sessionId);
      const best = suggestBestSeats(map, count, { category, together });
      Object.assign(tc.ctx, {
        showId: show_id,
        count,
        category,
        suggestedSeatIds: best.map((s) => s.id),
      });
      const card = await seatMapCard(tc, show_id, labelsOf(best), count);
      return {
        data: best.length
          ? {
              seats: labelsOf(best),
              category: best[0].category,
              price_each: rupees(best[0].pricePaise),
              total: rupees(best.reduce((n, s) => n + s.pricePaise, 0)),
            }
          : { seats: [], note: "No block of that size free together." },
        cards: card ? [card] : [],
      };
    },
  }),

  hold_seats: tool({
    description:
      "Hold seats for this guest for a few minutes (all or nothing). Seats are labels like F7 or seat ids.",
    schema: z.object({
      show_id: z.string().regex(UUID),
      seats: z.array(z.string().trim().min(1).max(40)).min(1).max(10),
    }),
    async run({ show_id, seats }, tc) {
      const map = await getSeatMap(show_id, tc.sessionId);
      const byKey = new Map(
        map.seats.flatMap((s) => [[s.id, s] as const, [s.label.toUpperCase(), s] as const]),
      );
      const picked = seats.map(
        (k) => byKey.get(k) ?? byKey.get(k.toUpperCase().replace(/\s+/g, "")),
      );
      if (picked.some((s) => !s)) return { data: { ok: false, error: "unknown_seat" } };
      const ids = picked.map((s) => s!.id);
      const previous = map.seats.filter((s) => s.mine && !ids.includes(s.id)).map((s) => s.id);
      if (previous.length)
        await releaseSeats({ showId: show_id, sessionId: tc.sessionId, seatIds: previous });
      const r = await holdSeats({ showId: show_id, seatIds: ids, sessionId: tc.sessionId });
      if (!r.ok) {
        const fresh = await getSeatMap(show_id, tc.sessionId);
        const best = suggestBestSeats(fresh, ids.length, { category: picked[0]!.category });
        tc.ctx.suggestedSeatIds = best.map((s) => s.id);
        const card = await seatMapCard(tc, show_id, labelsOf(best), ids.length);
        return {
          data: {
            ok: false,
            error: r.code,
            unavailable: r.unavailable,
            alternative: labelsOf(best),
          },
          cards: card ? [card] : [],
        };
      }
      Object.assign(tc.ctx, { showId: show_id, heldSeatIds: ids, count: ids.length });
      return {
        data: {
          ok: true,
          held: picked.map((s) => s!.label),
          expires_at: fmtIST(r.expiresAt, "h:mm a"),
        },
      };
    },
  }),

  release_seats: tool({
    description: "Release seats this guest is holding.",
    schema: z.object({ show_id: z.string().regex(UUID).optional() }),
    async run({ show_id }, tc) {
      const showId = show_id ?? tc.ctx.showId;
      if (!showId) return { data: { released: 0 } };
      const released = await releaseSeats({ showId, sessionId: tc.sessionId });
      tc.ctx.heldSeatIds = [];
      return { data: { released } };
    },
  }),

  list_offers: tool({
    description: "Offers and promo codes running now.",
    schema: z.object({}),
    async run(_a, tc) {
      const loc = localeOf(tc.language);
      const offers = await listActiveOffers();
      const list = offers.map((o) => ({
        code: o.code,
        title: o.title[loc] ?? o.title.en,
        description: o.description[loc] ?? o.description.en,
        kind: o.kind,
      }));
      return {
        data: { offers: list },
        cards: list.length ? [{ kind: "offers", offers: list }] : [],
      };
    },
  }),

  apply_offer: tool({
    description: "Apply a promo code to the current order. The booking engine checks eligibility.",
    schema: z.object({ code: z.string().trim().min(2).max(30) }),
    async run({ code }, tc) {
      tc.ctx.offerCode = code.toUpperCase();
      const o = await orderSummary(tc);
      if (!o) return { data: { saved: true, note: "Will be checked when seats are held." } };
      if (o.offerError) {
        tc.ctx.offerCode = null;
        return { data: { ok: false, error: o.offerError } };
      }
      return { data: { ok: true, total: rupees(o.totalPaise) }, cards: [o.card] };
    },
  }),

  add_food: tool({
    description:
      "Add snacks or combos to the order (qty 0 removes). Without an item, lists the menu.",
    schema: z.object({
      item: str("Item name").optional(),
      qty: z.number().int().min(0).max(10).optional(),
    }),
    async run({ item, qty }, tc) {
      const loc = localeOf(tc.language);
      const menu = await listFnb();
      if (!item)
        return {
          data: {
            menu: menu.map((m) => ({
              item: m.name[loc] ?? m.name.en,
              price: rupees(m.pricePaise),
              combo: m.isCombo,
            })),
          },
        };
      const best = menu
        .map((m) => ({
          m,
          s: matchScore(item, [...Object.values(m.name), m.slug.replace(/-/g, " ")]),
        }))
        .sort((a, b) => b.s - a.s)[0];
      if (!best || best.s < 0.75)
        return { data: { error: "unknown_item", menu: menu.map((m) => m.name[loc] ?? m.name.en) } };
      const fnb = (tc.ctx.fnb ?? []).filter((f) => f.itemId !== best.m.id);
      if ((qty ?? 1) > 0) fnb.push({ itemId: best.m.id, qty: qty ?? 1 });
      tc.ctx.fnb = fnb;
      const o = await orderSummary(tc);
      return {
        data: {
          ok: true,
          item: best.m.name[loc] ?? best.m.name.en,
          qty: qty ?? 1,
          total: o ? rupees(o.totalPaise) : null,
        },
        cards: o ? [o.card] : [],
      };
    },
  }),

  create_payment: tool({
    description:
      "Prepare payment for the held seats. Needs a phone number (or email) for the ticket. This never charges: it shows the order and asks the user to confirm; payment starts only after the user taps or says yes.",
    schema: z.object({
      phone: z.string().trim().max(20).optional(),
      email: z.string().trim().max(120).optional(),
      name: z.string().trim().max(60).optional(),
    }),
    async run({ phone, email: rawEmail, name }, tc) {
      const email = rawEmail ? parseEmail(rawEmail) : null;
      const wa =
        tc.channel === "whatsapp" && tc.conv.externalId ? normalisePhone(tc.conv.externalId) : null;
      const contact = {
        phone: normalisePhone(phone) ?? tc.ctx.contact?.phone ?? wa,
        email: email ?? tc.ctx.contact?.email ?? null,
        name: name ?? tc.ctx.contact?.name ?? null,
      };
      if (!contact.phone && !contact.email) return { data: { needs_contact: true } };
      tc.ctx.contact = contact;
      const o = await orderSummary(tc);
      if (!o) return { data: { error: "no_seats_held" } };
      tc.ctx.awaitingConfirm = { action: "pay", showId: tc.ctx.showId!, turn: tc.ctx.turn };
      return {
        data: {
          needs_user_confirmation: true,
          total: rupees(o.totalPaise),
          seats: (o.card as { seats: string[] }).seats,
        },
        cards: [
          o.card,
          { kind: "confirm", action: "pay", bookingId: tc.ctx.showId!, prompt: o.prompt },
        ],
      };
    },
  }),

  check_payment_status: tool({
    description: "Check whether the pending payment for this chat's booking has gone through.",
    schema: z.object({}),
    async run(_a, tc) {
      const id = tc.ctx.pendingBookingId ?? tc.ctx.lastBookingId;
      if (!id) return { data: { error: "no_pending_booking" } };
      const v = await getBookingView(id);
      if (!v) return { data: { error: "no_pending_booking" } };
      if (v.status === "paid" || v.status === "checked_in") {
        const card = await ticketCard(id);
        return { data: { status: "paid", code: v.code }, cards: card ? [card] : [] };
      }
      return { data: { status: v.status, payment: v.payment?.status ?? null } };
    },
  }),

  get_booking: tool({
    description:
      "Look up a booking. Requires the booking ID (starts with IV) and the phone number it was booked with. Never reveal a booking without both.",
    schema: z.object({
      booking_code: z.string().trim().min(5).max(20),
      phone: z.string().trim().max(20).optional(),
    }),
    async run({ booking_code, phone }, tc) {
      if ((tc.ctx.lookupFails ?? 0) >= 5)
        return { data: { found: false, error: "too_many_attempts" } };
      const code = parseBookingCode(booking_code) ?? booking_code.toUpperCase();
      const wa = tc.channel === "whatsapp" && tc.conv.externalId ? tc.conv.externalId : null;
      const given = phone && !phone.startsWith("[") ? phone : null;
      const contact = wa || given || tc.ctx.contact?.phone || tc.ctx.contact?.email;
      if (!contact) return { data: { found: false, needs_phone: true } };
      const b = await findBookingByCodeAndContact(code, contact).catch((e: { code?: string }) =>
        e?.code === "RATE_LIMITED" ? ("limited" as const) : Promise.reject(e),
      );
      if (b === "limited") return { data: { found: false, error: "too_many_attempts" } };
      if (!b) {
        tc.ctx.lookupFails = (tc.ctx.lookupFails ?? 0) + 1;
        return { data: { found: false } };
      }
      tc.ctx.verifiedBookingIds = [...new Set([...(tc.ctx.verifiedBookingIds ?? []), b.id])];
      tc.ctx.lastBookingId = b.id;
      const v = await getBookingView(b.id);
      if (!v) return { data: { found: false } };
      return {
        data: {
          found: true,
          code: v.code,
          status: v.status,
          film: v.film.title,
          cinema: v.cinema.name,
          starts: fmtIST(v.show.startsAt, "EEE d MMM, h:mm a"),
          seats: v.seats.map((s) => s.label),
          total: rupees(v.totalPaise),
        },
        cards: [bookingCard(v)],
      };
    },
  }),

  resend_ticket: tool({
    description:
      "Send the e-ticket again by email and WhatsApp for a booking the user has already looked up.",
    schema: z.object({ booking: z.string().trim().max(40).optional() }),
    async run({ booking }, tc) {
      const b = await ownedBooking(tc, booking);
      if (!b) return { data: { error: "not_verified" } };
      const r = await resendTicket(b.id);
      const card = await ticketCard(b.id);
      return { data: { sent: r.email || r.whatsapp }, cards: card ? [card] : [] };
    },
  }),

  quote_cancellation: tool({
    description:
      "Refund the user would get if they cancel now, per the cinema's policy. Booking must be looked up first.",
    schema: z.object({ booking: z.string().trim().max(40).optional() }),
    run: quoteCancel,
  }),

  cancel_booking: tool({
    description:
      "Cancel a booking the user has looked up. This never cancels directly: it shows the refund and asks the user to confirm.",
    schema: z.object({ booking: z.string().trim().max(40).optional() }),
    async run(a, tc) {
      const r = await quoteCancel(a, tc);
      return { ...r, data: { ...r.data, needs_user_confirmation: r.data.allowed === true } };
    },
  }),

  request_human_handoff: tool({
    description:
      "Bring in box-office staff. Use when the user asks for a person, disputes a refund, or you cannot help.",
    schema: z.object({
      reason: z.string().trim().min(2).max(200),
      kind: z.enum(["user_request", "refund_dispute", "unsure", "payment_failed"]).optional(),
    }),
    async run({ reason, kind }, tc) {
      const r = await requestHandoff(tc.conv.id, {
        reason,
        trigger: kind ?? "user_request",
        callbackPhone: tc.ctx.contact?.phone,
      });
      if (r.status === "needs_phone") tc.ctx.flow = "callback_phone";
      if (r.status === "waiting" || r.status === "already") tc.conv.status = "waiting_human";
      const cards: ChatCard[] =
        r.status === "waiting"
          ? [{ kind: "handoff", status: "waiting" }]
          : r.status === "callback"
            ? [{ kind: "handoff", status: "callback" }]
            : [];
      return { data: { status: r.status, message: r.message }, cards, handoff: true };
    },
  }),

  raise_complaint: tool({
    description:
      "Raise a complaint or grievance (booking, refund, payment, staff, cleanliness, food, sound or picture, safety, privacy, accessibility, other). On the web this shows a form; on WhatsApp pass the category and the customer's own description.",
    schema: z.object({
      category: z.enum(CARE_CATEGORIES).optional(),
      description: z.string().trim().max(2000).optional(),
      booking: z.string().trim().max(20).optional(),
    }),
    run: raiseComplaintTool,
  }),

  track_complaint: tool({
    description:
      "Status and expected resolution date of a complaint. Needs the reference (like MC-2612-ABC123) and the mobile used, except on WhatsApp.",
    schema: z.object({
      reference: z.string().trim().max(40).optional(),
      phone: z.string().trim().max(20).optional(),
    }),
    run: trackComplaintTool,
  }),

  privacy_choices: tool({
    description:
      "Show or change the customer's privacy and consent choices (WhatsApp updates, offers, personalisation, analytics, saved details). Use when they ask about privacy, consent, their data or to stop messages.",
    schema: z.object({
      purpose: z
        .enum(["whatsapp", "marketing", "personalisation", "analytics", "saved_details"])
        .optional(),
      allow: z.boolean().optional(),
    }),
    run: privacyTool,
  }),

  help_me_choose: tool({
    description:
      "Recommend films that have bookable shows, by mood (fun, thrilling, scary, emotional, romantic, family), genre, show language, format and a per-ticket budget in rupees. Shows film cards.",
    schema: z.object({
      mood: str("Mood or occasion in the user's words").optional(),
      genre: str("Genre, e.g. Comedy").optional(),
      language: str("Show language, e.g. Hindi").optional(),
      format: z.enum(FORMATS).optional(),
      max_price: z.number().int().min(50).max(5000).optional().describe("Max rupees per ticket"),
      family: z.boolean().optional(),
      city: str("City").optional(),
      date: str("yyyy-mm-dd or today/tomorrow").optional(),
    }),
    run: chooseFilms,
  }),

  plan_my_evening: tool({
    description:
      "Plan an evening from one request: picks the best show (time window, budget, group size), the best seats together and a snack combo, with an estimated total. Nothing is held: hold_seats afterwards if the user agrees.",
    schema: z.object({
      movie: str("Film, if named").optional(),
      city: str("City").optional(),
      date: str("yyyy-mm-dd or today/tomorrow").optional(),
      from_time: str("Earliest start HH:MM 24h").optional(),
      to_time: str("Latest start HH:MM 24h").optional(),
      count: z.number().int().min(1).max(10).optional(),
      budget: z.number().int().min(100).max(50000).optional().describe("Total budget in rupees"),
      format: z.enum(FORMATS).optional(),
    }),
    run: planEvening,
  }),

  personal_offers: tool({
    description:
      "Offers picked from this customer's own past bookings. Needs their consent first: if it returns needs_consent, ask them whether you may use their booking history.",
    schema: z.object({}),
    run: (_a, tc) => personalOffers(tc),
  }),

  get_faq: tool({
    description:
      "Cinema policies and FAQs: cancellation, refunds, arrival, food, parking, accessibility, age ratings, payment.",
    schema: z.object({ topic: str("Topic or question") }),
    async run({ topic }, tc) {
      const loc = localeOf(tc.language);
      const faqs = await listFaqs();
      const best = faqs
        .map((f) => ({
          f,
          s: Math.max(
            matchScore(topic, [f.topic, ...f.keywords]),
            matchScore(topic, Object.values(f.question)) * 0.9,
            f.keywords.some((k) => topic.toLowerCase().includes(k.toLowerCase())) ? 0.9 : 0,
          ),
        }))
        .sort((a, b) => b.s - a.s)[0];
      if (!best || best.s < 0.6)
        return { data: { found: false, topics: faqs.map((f) => f.topic) } };
      return {
        data: {
          found: true,
          question: best.f.question[loc] ?? best.f.question.en,
          answer: best.f.answer[loc] ?? best.f.answer.en,
          signLanguageVideo: (await getSetting<Record<string, string>>("faq_isl", {}))[best.f.id],
        },
      };
    },
  }),
};

export type ToolName = keyof typeof TOOLS;

export const toolDeclarations = () =>
  Object.entries(TOOLS).map(([name, t]) => {
    const parameters = z.toJSONSchema(t.schema) as Record<string, unknown>;
    delete parameters.$schema;
    return { name, description: t.description, parameters };
  });

/** Validates and runs a tool by name. Errors become data the model can read, never exceptions. */
export async function callTool(
  name: string,
  args: unknown,
  tc: ToolContext,
): Promise<ToolResult & { ok: boolean; error?: string }> {
  const t = (TOOLS as Record<string, ToolDef<z.ZodObject>>)[name];
  if (!t) return { ok: false, error: "unknown_tool", data: { error: `Unknown tool ${name}` } };
  const parsed = t.schema.safeParse(args ?? {});
  if (!parsed.success)
    return {
      ok: false,
      error: "invalid_args",
      data: {
        error: "invalid_args",
        issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      },
    };
  try {
    return {
      ok: true,
      ...(await (t.run as (a: unknown, tc: ToolContext) => Promise<ToolResult>)(parsed.data, tc)),
    };
  } catch (e) {
    const message = e instanceof Error ? e.message.slice(0, 200) : "failed";
    return { ok: false, error: message, data: { error: message } };
  }
}
