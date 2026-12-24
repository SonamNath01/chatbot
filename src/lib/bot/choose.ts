import "server-only";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { pickShow, prefsFromText, rankFilms } from "@/lib/ai/recommend";
import { getSeatMap } from "@/lib/booking/holds";
import { isPhoneVerified } from "@/lib/booking/otp";
import { suggestBestSeats } from "@/lib/booking/seat-rules";
import {
  getShowtimes,
  listActiveOffers,
  listCities,
  listCinemas,
  listFilms,
  listFnb,
  searchFilms,
} from "@/lib/catalog";
import { fmt } from "@/lib/i18n";
import { addDaysKey, fmtIST, istDateKey, istDayOfWeek, istMinuteOfDay } from "@/lib/time";
import type { FilmFormat, QuickReply } from "@/lib/types";
import { withTimes } from "./answers";
import { showBundle } from "./cards";
import { card, runTool, say, type TurnState } from "./flow";
import { localeOf } from "./language";
import {
  parseCity,
  parseCount,
  parseDate,
  parseFormat,
  parseLanguagePref,
  parseMoney,
  parseTime,
} from "./parse";
import type { ToolContext, ToolResult } from "./types";

const rupees = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

async function cityId(tc: ToolContext, city?: string) {
  const slug = parseCity(city ?? "") ?? parseCity(tc.userText);
  if (!slug) return tc.ctx.cityId;
  return (await listCities()).find((c) => c.slug === slug)?.id ?? tc.ctx.cityId;
}

export interface ChooseArgs {
  mood?: string;
  genre?: string;
  language?: string;
  format?: FilmFormat;
  max_price?: number;
  family?: boolean;
  city?: string;
  date?: string;
}

/** "Help me choose": films with a bookable show that fit mood, genre, language, format and budget. */
export async function chooseFilms(a: ChooseArgs, tc: ToolContext): Promise<ToolResult> {
  const text = [a.mood, a.genre, tc.userText].filter(Boolean).join(" ");
  const fromText = prefsFromText(text);
  const date = parseDate(a.date ?? "")?.dateKey ?? parseDate(tc.userText)?.dateKey;
  const [films, shows] = await Promise.all([
    listFilms({ status: "now_showing" }),
    getShowtimes({
      cityId: await cityId(tc, a.city),
      date: date ?? istDateKey(),
      days: date ? 1 : 3,
    }),
  ]);
  const ranked = rankFilms(films, shows, {
    genres: fromText.genres,
    family: a.family ?? fromText.family,
    language: a.language ?? parseLanguagePref(tc.userText),
    format: a.format ?? parseFormat(tc.userText),
    maxPricePaise: a.max_price ? a.max_price * 100 : parseMoney(tc.userText),
  }).slice(0, 6);
  if (!ranked.length) return { data: { films: [], understood: fromText.genres } };
  return {
    data: {
      understood: fromText.genres,
      films: ranked.map((r) => ({
        title: r.film.title,
        genres: r.film.genres,
        certificate: r.film.certificate,
        from: rupees(Math.min(...r.shows.map((s) => s.minPricePaise))),
        shows: r.shows.length,
      })),
    },
    cards: [
      {
        kind: "films",
        films: await withTimes(
          ranked.map((r) => r.film),
          { cityId: await cityId(tc, a.city), date },
        ),
      },
    ],
  };
}

export interface PlanArgs {
  movie?: string;
  city?: string;
  date?: string;
  from_time?: string;
  to_time?: string;
  count?: number;
  budget?: number;
  format?: FilmFormat;
}

const hm = (v?: string) => {
  const m = v?.match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
};

/** "Plan my evening": one show, the best seats together and a combo, from one sentence. Nothing is held yet. */
export async function planEvening(a: PlanArgs, tc: ToolContext): Promise<ToolResult> {
  const t = tc.userText;
  const time = parseTime(t);
  const count = a.count ?? parseCount(t) ?? tc.ctx.count ?? 2;
  const film = a.movie
    ? (await searchFilms(a.movie, { limit: 1 }))[0]?.film
    : tc.ctx.filmId
      ? null
      : (await searchFilms(t, { limit: 1 }))[0]?.film;
  const filmId = film?.id ?? tc.ctx.filmId;
  const date =
    parseDate(a.date ?? "")?.dateKey ?? parseDate(t)?.dateKey ?? tc.ctx.date ?? istDateKey();
  const shows = await getShowtimes({ filmId, cityId: await cityId(tc, a.city), date, days: 1 });
  const show = pickShow(
    shows,
    {
      count,
      fromMinute: hm(a.from_time) ?? time?.fromMinute ?? (time ? undefined : 17 * 60),
      toMinute: hm(a.to_time) ?? time?.toMinute,
      maxPricePaise: a.budget ? (a.budget * 100) / count : null,
      format: a.format ?? parseFormat(t),
    },
    istMinuteOfDay,
  );
  if (!show) return { data: { found: false, date } };
  const [map, fnb, bundle] = await Promise.all([
    getSeatMap(show.id, tc.sessionId),
    listFnb(),
    showBundle(show.id, tc.language),
  ]);
  const seats = suggestBestSeats(map, count);
  const combo = fnb.filter((f) => f.isCombo).sort((x, y) => x.pricePaise - y.pricePaise)[0];
  const combos = combo ? Math.ceil(count / 2) : 0;
  const total = seats.reduce((n, s) => n + s.pricePaise, 0) + (combo?.pricePaise ?? 0) * combos;
  Object.assign(tc.ctx, {
    filmId: show.filmId,
    showId: show.id,
    cinemaId: show.cinemaId,
    date,
    count,
    suggestedSeatIds: seats.map((s) => s.id),
  });
  const cinema = (await listCinemas()).find((c) => c.id === show.cinemaId);
  return {
    data: {
      found: true,
      show_id: show.id,
      film: bundle?.film.title,
      cinema: cinema?.name,
      starts: fmtIST(show.startsAt, "EEE d MMM, h:mm a"),
      seats: seats.map((s) => s.label),
      seat_total: rupees(seats.reduce((n, s) => n + s.pricePaise, 0)),
      combo: combo
        ? { name: combo.name[localeOf(tc.language)], qty: combos, price: rupees(combo.pricePaise) }
        : null,
      estimated_total: rupees(total),
      note: "Nothing is held yet. Hold the seats with hold_seats when the user agrees.",
    },
    cards: bundle
      ? [
          {
            kind: "seat_map",
            showId: show.id,
            show: bundle.show,
            film: bundle.film,
            suggested: seats.map((s) => s.label),
            count,
          },
        ]
      : [],
  };
}

/** Offers that fit a customer's past bookings. Needs the customer's yes first; uses only this chat's own verified contact. */
export async function personalOffers(tc: ToolContext): Promise<ToolResult> {
  if (!tc.ctx.personalOffersConsent) return { data: { needs_consent: true } };
  const typed = tc.ctx.contact?.phone;
  const phone =
    typed && (await isPhoneVerified(typed, tc.sessionId))
      ? typed
      : tc.channel === "whatsapp"
        ? tc.conv.externalId
        : null;
  const ids = tc.ctx.verifiedBookingIds ?? [];
  const where = [
    ...(phone ? [eq(schema.bookings.contactPhone, phone)] : []),
    ...(ids.length ? [inArray(schema.bookings.id, ids)] : []),
    ...(tc.conv.userId ? [eq(schema.bookings.userId, tc.conv.userId)] : []),
  ];
  const past = where.length
    ? await db
        .select({
          startsAt: schema.shows.startsAt,
          cinemaId: schema.shows.cinemaId,
          format: schema.shows.format,
          fnb: schema.bookings.fnb,
          seats: schema.bookings.seatCount,
        })
        .from(schema.bookings)
        .innerJoin(schema.shows, eq(schema.shows.id, schema.bookings.showId))
        .where(and(or(...where), inArray(schema.bookings.status, ["paid", "checked_in"])))
        .orderBy(desc(schema.bookings.createdAt))
        .limit(20)
    : [];
  const offers = await listActiveOffers();
  const scored = offers
    .map((o) => ({ o, score: offerFit(o, past) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const loc = localeOf(tc.language);
  const list = (scored.length ? scored.map((x) => x.o) : offers.slice(0, 3)).map((o) => ({
    code: o.code,
    title: o.title[loc] ?? o.title.en,
    description: o.description[loc] ?? o.description.en,
    kind: o.kind,
  }));
  return {
    data: { personal: scored.length > 0, visits: past.length, offers: list },
    cards: list.length ? [{ kind: "offers", offers: list }] : [],
  };
}

type Offer = Awaited<ReturnType<typeof listActiveOffers>>[number];
export function offerFit(
  o: Offer,
  past: { startsAt: Date; cinemaId: string; format: string; fnb: unknown[]; seats: number }[],
) {
  if (!past.length) return 0;
  const e = o.eligibility ?? {};
  let s = 0;
  const share = (pred: (p: (typeof past)[number]) => boolean) =>
    past.filter(pred).length / past.length;
  if (e.daysOfWeek?.length) s += share((p) => e.daysOfWeek!.includes(istDayOfWeek(p.startsAt))) * 3;
  if (e.cinemaIds?.length) s += share((p) => e.cinemaIds!.includes(p.cinemaId)) * 2;
  if (e.formats?.length) s += share((p) => e.formats!.includes(p.format as FilmFormat)) * 2;
  if (e.minTickets) s += share((p) => p.seats >= e.minTickets!) * 2;
  const b = o.benefit;
  if (b.type === "fnb_combo" || ("appliesTo" in b && b.appliesTo === "fnb"))
    s += share((p) => p.fnb.length > 0) * 3;
  if (e.newCustomersOnly || e.requiresId || e.cardBins?.length) return 0;
  return s || (o.kind === "promo" ? 0.5 : 0);
}

/* ---------- Guided (no-AI) versions ---------- */

const reply = (label: string, value: string): QuickReply => ({ label, value });

export async function helpChoose(s: TurnState, text: string) {
  s.intent = "choose";
  const r = await runTool(
    s,
    "help_me_choose",
    text.trim() ? { mood: text.trim().slice(0, 120) } : {},
  );
  const n = (r.data.films as unknown[] | undefined)?.length ?? 0;
  say(s, n ? s.t.chooseHere : s.t.chooseAsk);
  if (!n) {
    const today = istDateKey();
    s.replies = [
      reply(s.t.qr.today, `/date ${today}`),
      reply(s.t.qr.tomorrow, `/date ${addDaysKey(today, 1)}`),
      reply(s.t.qr.book, "/book"),
    ];
  }
}

export async function planEveningGuided(s: TurnState) {
  s.intent = "plan";
  const r = await runTool(s, "plan_my_evening", {}, false);
  if (!r.data.found) {
    say(s, s.t.planNone);
    s.replies = [reply(s.t.qr.otherTimes, "/book")];
    return;
  }
  const d = r.data as {
    film?: string;
    starts: string;
    cinema?: string;
    seats: string[];
    estimated_total: string;
  };
  say(
    s,
    fmt(s.t.planHere, {
      film: d.film ?? "",
      time: d.starts,
      cinema: d.cinema ?? "",
      seats: d.seats.join(", "),
      total: d.estimated_total,
    }),
  );
  for (const c of r.cards ?? []) card(s, c);
  s.replies = [
    reply(s.t.qr.bookThese, "/hold"),
    reply(s.t.qr.otherSeats, "/seats"),
    reply(s.t.qr.otherTimes, "/book"),
  ];
}
