import "server-only";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getShowtimes, listCinemas, listFilms } from "@/lib/catalog";
import { addDaysKey, fmtIST, istDateKey, istDayOfWeek, istMinuteOfDay } from "@/lib/time";
import { topicOf } from "./analysis";
import { emptyShowDiscount, forecastShow, type ShowHistory } from "./forecast";
import { detectMood } from "./mood";
import { maskPII } from "./pii";

const opts = (now = new Date()) => ({ now, dayOf: istDayOfWeek, minuteOf: istMinuteOfDay });

/** Sold seats per past show for the last eight weeks, by city, film and language. */
export async function showHistory(weeks = 8): Promise<ShowHistory[]> {
  const since = new Date(Date.now() - weeks * 7 * 86400_000);
  return db
    .select({
      startsAt: schema.shows.startsAt,
      cityId: schema.cinemas.cityId,
      filmId: schema.shows.filmId,
      language: schema.shows.language,
      capacity: schema.screens.capacity,
      sold: sql<number>`(select count(*)::int from booking_seats bs join bookings b on b.id = bs.booking_id where bs.show_id = ${schema.shows.id} and bs.released_at is null and b.status in ('paid','checked_in'))`,
    })
    .from(schema.shows)
    .innerJoin(schema.cinemas, eq(schema.cinemas.id, schema.shows.cinemaId))
    .innerJoin(schema.screens, eq(schema.screens.id, schema.shows.screenId))
    .where(and(gte(schema.shows.startsAt, since), lt(schema.shows.startsAt, new Date())));
}

/** Next seven days of shows with a predicted fill, grouped by city, film and language. */
export async function demandForecast(days = 7) {
  const [history, cinemas, films, upcoming] = await Promise.all([
    showHistory(),
    listCinemas(),
    listFilms(),
    getShowtimes({ date: istDateKey(), days }),
  ]);
  const cityOf = new Map(cinemas.map((c) => [c.id, c]));
  const groups = new Map<
    string,
    {
      city: string;
      film: string;
      language: string;
      shows: number;
      seats: number;
      expected: number;
      busy: number;
    }
  >();
  const shows = upcoming.map((s) => {
    const c = cityOf.get(s.cinemaId)!;
    const f = forecastShow(
      { startsAt: s.startsAt, cityId: c.cityId, filmId: s.filmId, language: s.language },
      history,
      opts(),
    );
    const occupancy = Math.max(f.occupancy, s.occupancy);
    const key = `${c.cityId}|${s.filmId}|${s.language}`;
    const g = groups.get(key) ?? {
      city: c.city.name.en,
      film: films.find((x) => x.id === s.filmId)?.title ?? "",
      language: s.language,
      shows: 0,
      seats: 0,
      expected: 0,
      busy: 0,
    };
    g.shows++;
    g.seats += s.capacity;
    g.expected += Math.round(occupancy * s.capacity);
    if (occupancy >= 0.7) g.busy++;
    groups.set(key, g);
    return { show: s, cinema: c, forecast: { ...f, occupancy } };
  });
  return {
    groups: [...groups.values()].sort((a, b) => b.expected - a.expected),
    busiest: shows
      .filter((x) => x.forecast.occupancy >= 0.7)
      .sort((a, b) => b.forecast.occupancy - a.forecast.occupancy)
      .slice(0, 15)
      .map((x) => ({
        showId: x.show.id,
        film: films.find((f) => f.id === x.show.filmId)?.title ?? "",
        cinema: x.cinema.name,
        starts: fmtIST(x.show.startsAt, "EEE d MMM, h:mm a"),
        expected: Math.round(x.forecast.occupancy * 100),
        basis: x.forecast.basis,
      })),
  };
}

/** Shows in the next 48 hours expected to finish under half full, each with a suggested coupon drafted for approval. */
export async function suggestEmptyShowCoupons() {
  const [history, cinemas, films] = await Promise.all([showHistory(), listCinemas(), listFilms()]);
  const today = istDateKey();
  const shows = (await getShowtimes({ date: today, days: 3 })).filter(
    (s) => +s.startsAt - Date.now() < 48 * 3600_000 && +s.startsAt > Date.now() + 2 * 3600_000,
  );
  const rows: (typeof schema.brainDrafts.$inferInsert)[] = [];
  for (const s of shows) {
    const c = cinemas.find((x) => x.id === s.cinemaId)!;
    const f = forecastShow(
      { startsAt: s.startsAt, cityId: c.cityId, filmId: s.filmId, language: s.language },
      history,
      opts(),
    );
    const expected = Math.max(f.occupancy, s.occupancy);
    const percent = emptyShowDiscount(expected);
    if (!percent) continue;
    rows.push({
      kind: "coupon",
      key: `coupon:${s.id}`,
      source: "rules",
      payload: {
        showId: s.id,
        cinemaId: s.cinemaId,
        film: films.find((x) => x.id === s.filmId)?.title ?? "",
        cinema: c.name,
        startsAt: s.startsAt.toISOString(),
        expected: Math.round(expected * 100),
        sold: Math.round(s.occupancy * 100),
        percent,
        code: `LAST${percent}${s.id.slice(0, 4).toUpperCase()}`,
      },
    });
  }
  if (!rows.length) return 0;
  return (
    await db
      .insert(schema.brainDrafts)
      .values(rows)
      .onConflictDoNothing()
      .returning({ id: schema.brainDrafts.id })
  ).length;
}

/** Weekly top problems by cinema, from upset messages, thumbs-down, complaint hand-offs and refund disputes. */
export async function complaintReport(days = 7) {
  const since = new Date(Date.now() - days * 86400_000);
  const [msgs, handoffs, feedback, cinemas] = await Promise.all([
    db
      .select({
        c: schema.messages.conversationId,
        content: schema.messages.content,
        context: schema.conversations.context,
      })
      .from(schema.messages)
      .innerJoin(schema.conversations, eq(schema.conversations.id, schema.messages.conversationId))
      .where(and(eq(schema.messages.role, "user"), gte(schema.messages.createdAt, since)))
      .limit(20000),
    db
      .select({
        c: schema.handoffs.conversationId,
        reason: schema.handoffs.reason,
        context: schema.conversations.context,
      })
      .from(schema.handoffs)
      .innerJoin(schema.conversations, eq(schema.conversations.id, schema.handoffs.conversationId))
      .where(gte(schema.handoffs.requestedAt, since)),
    db
      .select({
        c: schema.chatFeedback.conversationId,
        note: schema.chatFeedback.note,
        answer: schema.chatFeedback.answer,
        context: schema.conversations.context,
      })
      .from(schema.chatFeedback)
      .innerJoin(
        schema.conversations,
        eq(schema.conversations.id, schema.chatFeedback.conversationId),
      )
      .where(
        and(eq(schema.chatFeedback.rating, "down"), gte(schema.chatFeedback.createdAt, since)),
      ),
    listCinemas(),
  ]);
  const name = new Map(cinemas.map((c) => [c.id, c.name]));
  const cinemaOf = (ctx: unknown) => {
    const c = ctx as { cinemaId?: string; page?: { cinemaId?: string } };
    return name.get(c.cinemaId ?? c.page?.cinemaId ?? "") ?? "Unknown cinema";
  };
  const pii = maskPII();
  const by = new Map<string, Map<string, { count: number; examples: string[] }>>();
  const add = (cinema: string, text: string) => {
    const topic = topicOf(text);
    const t = by.get(cinema) ?? new Map();
    const e = t.get(topic) ?? { count: 0, examples: [] };
    e.count++;
    if (e.examples.length < 3) e.examples.push(pii.mask(text).slice(0, 140));
    t.set(topic, e);
    by.set(cinema, t);
  };
  for (const m of msgs) if (detectMood(m.content).upset) add(cinemaOf(m.context), m.content);
  for (const h of handoffs)
    if (/dispute|upset|refund|complain|payment/i.test(h.reason)) add(cinemaOf(h.context), h.reason);
  for (const f of feedback) add(cinemaOf(f.context), f.note || f.answer);
  return [...by.entries()]
    .map(([cinema, topics]) => ({
      cinema,
      total: [...topics.values()].reduce((n, x) => n + x.count, 0),
      topics: [...topics.entries()]
        .map(([topic, x]) => ({ topic, ...x }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
    }))
    .sort((a, b) => b.total - a.total);
}

export async function saveReport(
  kind: "complaints" | "demand" | "empty_shows",
  period: string,
  data: Record<string, unknown>,
) {
  await db
    .insert(schema.brainReports)
    .values({ kind, period, data })
    .onConflictDoUpdate({
      target: [schema.brainReports.kind, schema.brainReports.period],
      set: { data, createdAt: new Date() },
    });
}

export const weekKey = (d = new Date()) => {
  const day = istDayOfWeek(d);
  return addDaysKey(istDateKey(d), -((day + 6) % 7));
};
