import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { maskPII } from "@/lib/ai/pii";
import { addDaysKey } from "@/lib/time";
import { previousRange, type RangeFilter } from "./filters";
import { hasChatFeedback } from "./live";

async function rows<T>(q: SQL): Promise<T[]> {
  return (await db.execute(q)) as unknown as T[];
}

export const ts = (d: Date) => sql`${d.toISOString()}::timestamptz`;
const n = (v: unknown) => (v == null ? 0 : Number(v));
const cinemaCond = (r: RangeFilter, alias = "s") =>
  r.cinemaId ? sql`and ${sql.raw(alias)}.cinema_id = ${r.cinemaId}` : sql``;
const SOLD = sql`b.status in ('paid','checked_in','cancelled','refunded')`;

/* ---------------- Sales ---------------- */

export interface SalesKpis {
  grossPaise: number;
  refundsPaise: number;
  netPaise: number;
  orders: number;
  tickets: number;
  aovPaise: number;
  fnbAttach: number;
  fnbPaise: number;
}

/**
 * Gross is ticket bookings plus paid snack and change orders, and (chain-wide only) gift card and
 * Pass sales. Refunds cover full and partial cancels and change refunds, but not refunds of payments
 * that never became a booking (seat lost), since those never entered gross.
 */
async function salesKpis(r: RangeFilter): Promise<SalesKpis> {
  const inRange = (col: string) =>
    sql`${sql.raw(col)} >= ${ts(r.from)} and ${sql.raw(col)} < ${ts(r.to)}`;
  const [row] = await rows<Record<string, unknown>>(sql`
    select
      coalesce(sum(b.total_paise), 0)::bigint as gross,
      count(*)::int as orders,
      coalesce(sum(case when b.status in ('paid','checked_in') then b.seat_count else 0 end), 0)::int as tickets,
      count(*) filter (where jsonb_array_length(b.fnb) > 0)::int as with_fnb,
      coalesce(sum((b.breakdown->>'fnbPaise')::int), 0)::bigint as fnb,
      coalesce((select sum(o.amount_paise) from booking_orders o join bookings b2 on b2.id = o.booking_id join shows s2 on s2.id = b2.show_id
        where o.kind in ('snacks','change') and o.status = 'paid' and ${inRange("o.paid_at")} ${cinemaCond(r, "s2")}), 0)::bigint as extras,
      coalesce((select sum(o.amount_paise) from booking_orders o join bookings b2 on b2.id = o.booking_id join shows s2 on s2.id = b2.show_id
        where o.kind = 'snacks' and o.status = 'paid' and ${inRange("o.paid_at")} ${cinemaCond(r, "s2")}), 0)::bigint as snacks,
      ${
        r.cinemaId
          ? sql`0`
          : sql`coalesce((select sum(a.amount_paise) from account_orders a where a.status = 'paid' and ${inRange("a.paid_at")}), 0)`
      }::bigint as account_sales,
      coalesce((select sum(rf.amount_paise) from refunds rf join bookings b2 on b2.id = rf.booking_id join shows s2 on s2.id = b2.show_id
        where rf.status in ('processed','processing') and b2.paid_at is not null and ${inRange("rf.created_at")} ${cinemaCond(r, "s2")}), 0)::bigint
      + coalesce((select sum(c.refund_paise) from booking_changes c join bookings b2 on b2.id = c.booking_id join shows s2 on s2.id = b2.show_id
        where c.refund_status in ('processed','processing') and ${inRange("c.created_at")} ${cinemaCond(r, "s2")}), 0)::bigint as refunds
    from bookings b join shows s on s.id = b.show_id
    where ${SOLD} and ${inRange("b.paid_at")} ${cinemaCond(r)}`);
  const tickets = n(row.gross);
  const gross = tickets + n(row.extras) + n(row.account_sales);
  const orders = n(row.orders);
  const refunds = n(row.refunds);
  return {
    grossPaise: gross,
    refundsPaise: refunds,
    netPaise: gross - refunds,
    orders,
    tickets: n(row.tickets),
    aovPaise: orders ? Math.round(tickets / orders) : 0,
    fnbAttach: orders ? n(row.with_fnb) / orders : 0,
    fnbPaise: n(row.fnb) + n(row.snacks),
  };
}

export async function getSales(r: RangeFilter) {
  const [current, previous, daily] = await Promise.all([
    salesKpis(r),
    salesKpis(previousRange(r)),
    rows<{ day: string; gross: string; tickets: number; orders: number }>(sql`
      select to_char(b.paid_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day,
        sum(b.total_paise)::bigint as gross,
        sum(case when b.status in ('paid','checked_in') then b.seat_count else 0 end)::int as tickets,
        count(*)::int as orders
      from bookings b join shows s on s.id = b.show_id
      where ${SOLD} and b.paid_at >= ${ts(r.from)} and b.paid_at < ${ts(r.to)} ${cinemaCond(r)}
      group by 1 order by 1`),
  ]);
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const series: { day: string; grossPaise: number; tickets: number; orders: number }[] = [];
  for (let i = 0; i < r.days; i++) {
    const day = addDaysKey(r.fromKey, i);
    const d = byDay.get(day);
    series.push({ day, grossPaise: n(d?.gross), tickets: n(d?.tickets), orders: n(d?.orders) });
  }
  return { current, previous, series };
}

/* ---------------- Occupancy ---------------- */

export async function getOccupancy(r: RangeFilter) {
  const base = sql`
    with sh as (
      select s.id, s.cinema_id, s.screen_id, s.film_id, s.starts_at, sc.capacity,
        (select count(*) from booking_seats bs where bs.show_id = s.id and bs.released_at is null)::int as sold
      from shows s join screens sc on sc.id = s.screen_id
      where s.starts_at >= ${ts(r.from)} and s.starts_at < ${ts(r.to)} and s.status = 'scheduled' ${cinemaCond(r)}
    )`;
  const [overall, byCinema, byScreen, heat, shows] = await Promise.all([
    rows<{ sold: number; capacity: number; shows: number }>(
      sql`${base} select coalesce(sum(sold),0)::int as sold, coalesce(sum(capacity),0)::int as capacity, count(*)::int as shows from sh`,
    ),
    rows<{ id: string; name: string; sold: number; capacity: number; shows: number }>(sql`${base}
      select c.id, c.name, sum(sh.sold)::int as sold, sum(sh.capacity)::int as capacity, count(*)::int as shows
      from sh join cinemas c on c.id = sh.cinema_id group by c.id, c.name order by sum(sh.sold)::float / nullif(sum(sh.capacity),0) desc`),
    rows<{
      id: string;
      name: string;
      cinema: string;
      sold: number;
      capacity: number;
      shows: number;
    }>(sql`${base}
      select sc.id, sc.name, c.short_code as cinema, sum(sh.sold)::int as sold, sum(sh.capacity)::int as capacity, count(*)::int as shows
      from sh join screens sc on sc.id = sh.screen_id join cinemas c on c.id = sh.cinema_id
      group by sc.id, sc.name, c.short_code order by sum(sh.sold)::float / nullif(sum(sh.capacity),0) desc`),
    rows<{ dow: number; hour: number; sold: number; capacity: number; shows: number }>(sql`${base}
      select extract(dow from sh.starts_at at time zone 'Asia/Kolkata')::int as dow,
        extract(hour from sh.starts_at at time zone 'Asia/Kolkata')::int as hour,
        sum(sh.sold)::int as sold, sum(sh.capacity)::int as capacity, count(*)::int as shows
      from sh group by 1, 2 order by 1, 2`),
    rows<{
      id: string;
      starts_at: Date;
      film: string;
      cinema: string;
      screen: string;
      sold: number;
      capacity: number;
    }>(sql`${base}
      select sh.id, sh.starts_at, f.title as film, c.short_code as cinema, sc.name as screen, sh.sold, sh.capacity
      from sh join films f on f.id = sh.film_id join cinemas c on c.id = sh.cinema_id join screens sc on sc.id = sh.screen_id
      where sh.capacity > 0 order by sh.sold::float / sh.capacity desc, sh.starts_at limit 12`),
  ]);
  const o = overall[0] ?? { sold: 0, capacity: 0, shows: 0 };
  const rate = (s: number, c: number) => (c ? s / c : 0);
  return {
    overall: {
      sold: n(o.sold),
      capacity: n(o.capacity),
      shows: n(o.shows),
      rate: rate(n(o.sold), n(o.capacity)),
    },
    byCinema: byCinema.map((x) => ({ ...x, rate: rate(n(x.sold), n(x.capacity)) })),
    byScreen: byScreen.map((x) => ({ ...x, rate: rate(n(x.sold), n(x.capacity)) })),
    heatmap: heat.map((x) => ({
      dow: n(x.dow),
      hour: n(x.hour),
      shows: n(x.shows),
      rate: rate(n(x.sold), n(x.capacity)),
    })),
    topShows: shows.map((x) => ({
      id: x.id,
      startsAt: new Date(x.starts_at).toISOString(),
      film: x.film,
      cinema: x.cinema,
      screen: x.screen,
      sold: n(x.sold),
      capacity: n(x.capacity),
      rate: rate(n(x.sold), n(x.capacity)),
    })),
  };
}

/* ---------------- Films ---------------- */

export async function getTopFilms(r: RangeFilter, limit = 10) {
  const list = await rows<{
    id: string;
    title: string;
    slug: string;
    gross: string;
    tickets: number;
    orders: number;
  }>(sql`
    select f.id, f.title, f.slug, sum(b.total_paise)::bigint as gross,
      sum(case when b.status in ('paid','checked_in') then b.seat_count else 0 end)::int as tickets, count(*)::int as orders
    from bookings b join shows s on s.id = b.show_id join films f on f.id = s.film_id
    where ${SOLD} and b.paid_at >= ${ts(r.from)} and b.paid_at < ${ts(r.to)} ${cinemaCond(r)}
    group by f.id, f.title, f.slug order by sum(b.total_paise) desc limit ${limit}`);
  return list.map((f) => ({
    id: f.id,
    title: f.title,
    slug: f.slug,
    grossPaise: n(f.gross),
    tickets: n(f.tickets),
    orders: n(f.orders),
  }));
}

/* ---------------- Funnel ---------------- */

export const FUNNEL_STEPS = [
  { name: "visit", label: "Visited" },
  { name: "showtime_view", label: "Viewed showtimes" },
  { name: "seat_map_view", label: "Opened seat map" },
  { name: "checkout_start", label: "Started checkout" },
  { name: "booking_paid", label: "Paid" },
] as const;

export async function getFunnel(r: RangeFilter) {
  const cinema = r.cinemaId
    ? sql`and (e.cinema_id = ${r.cinemaId} or e.show_id in (select id from shows where cinema_id = ${r.cinemaId}))`
    : sql``;
  const res = await rows<{ name: string; sessions: number }>(sql`
    with cohort as (
      select distinct e.session_id from analytics_events e
      where e.name = 'visit' and e.session_id is not null and e.created_at >= ${ts(r.from)} and e.created_at < ${ts(r.to)} ${cinema}
    )
    select e.name, count(distinct e.session_id)::int as sessions
    from analytics_events e join cohort c on c.session_id = e.session_id
    where e.created_at >= ${ts(r.from)} and e.created_at < ${ts(r.to)} + interval '1 day'
      and e.name in ('visit','showtime_view','seat_map_view','checkout_start','booking_paid')
    group by e.name`);
  const m = new Map(res.map((x) => [x.name, n(x.sessions)]));
  const first = m.get("visit") ?? 0;
  return FUNNEL_STEPS.map((s, i) => {
    const count = m.get(s.name) ?? 0;
    const prev = i === 0 ? count : (m.get(FUNNEL_STEPS[i - 1].name) ?? 0);
    return { ...s, count, ofFirst: first ? count / first : 0, ofPrev: prev ? count / prev : 0 };
  });
}

/* ---------------- Cancellations ---------------- */

/** Blended price of model tokens, in paise per million. Set AI_COST_INR_PER_MTOK to your provider's rate. */
const aiCostPaisePerMillion = () =>
  Math.round(Number(process.env.AI_COST_INR_PER_MTOK ?? 30) * 100);

export async function getCancellations(r: RangeFilter) {
  const [summary, byStatus, recent] = await Promise.all([
    rows<{ cancelled: number; refunded: number; amount: string; sold: number }>(sql`
      select
        count(*) filter (where b.cancelled_at >= ${ts(r.from)} and b.cancelled_at < ${ts(r.to)})::int as cancelled,
        (select count(*) from refunds rf join bookings b2 on b2.id = rf.booking_id join shows s2 on s2.id = b2.show_id
          where rf.created_at >= ${ts(r.from)} and rf.created_at < ${ts(r.to)} ${cinemaCond(r, "s2")})::int as refunded,
        coalesce((select sum(rf.amount_paise) from refunds rf join bookings b2 on b2.id = rf.booking_id join shows s2 on s2.id = b2.show_id
          where rf.created_at >= ${ts(r.from)} and rf.created_at < ${ts(r.to)} ${cinemaCond(r, "s2")}), 0)::bigint as amount,
        count(*) filter (where b.paid_at >= ${ts(r.from)} and b.paid_at < ${ts(r.to)})::int as sold
      from bookings b join shows s on s.id = b.show_id where ${SOLD} ${cinemaCond(r)}`),
    rows<{ status: string; count: number; amount: string }>(sql`
      select rf.status, count(*)::int as count, sum(rf.amount_paise)::bigint as amount
      from refunds rf join bookings b on b.id = rf.booking_id join shows s on s.id = b.show_id
      where rf.created_at >= ${ts(r.from)} and rf.created_at < ${ts(r.to)} ${cinemaCond(r)} group by rf.status`),
    rows<{
      id: string;
      code: string;
      amount: number;
      status: string;
      reason: string;
      created_at: Date;
    }>(sql`
      select b.id, b.code, rf.amount_paise as amount, rf.status, rf.reason, rf.created_at
      from refunds rf join bookings b on b.id = rf.booking_id join shows s on s.id = b.show_id
      where rf.created_at >= ${ts(r.from)} and rf.created_at < ${ts(r.to)} ${cinemaCond(r)} order by rf.created_at desc limit 8`),
  ]);
  const s = summary[0];
  return {
    cancelled: n(s?.cancelled),
    refunds: n(s?.refunded),
    refundedPaise: n(s?.amount),
    cancelRate: n(s?.sold) ? n(s?.cancelled) / n(s?.sold) : 0,
    byStatus: byStatus.map((x) => ({
      status: x.status,
      count: n(x.count),
      amountPaise: n(x.amount),
    })),
    recent: recent.map((x) => ({
      id: x.id,
      code: x.code,
      amountPaise: n(x.amount),
      status: x.status,
      reason: x.reason,
      createdAt: new Date(x.created_at).toISOString(),
    })),
  };
}

/* ---------------- Chatbot ---------------- */

export async function getBotStats(r: RangeFilter) {
  const inRange = sql`c.created_at >= ${ts(r.from)} and c.created_at < ${ts(r.to)}`;
  const [summary, langs, channelBookings, topQ, failed, handoffs] = await Promise.all([
    rows<Record<string, unknown>>(sql`
      select count(*)::int as total,
        count(*) filter (where c.channel = 'web')::int as web,
        count(*) filter (where c.channel = 'whatsapp')::int as whatsapp,
        count(*) filter (where c.used_voice)::int as voice,
        count(*) filter (where exists (select 1 from handoffs h where h.conversation_id = c.id))::int as handed,
        count(*) filter (where exists (select 1 from bookings b where b.conversation_id = c.id and ${SOLD}))::int as converted,
        coalesce(sum(c.tokens_used), 0)::bigint + (
          select coalesce(sum((e.props->>'tokens')::bigint), 0) from analytics_events e
          where e.name = 'ai_usage' and e.created_at >= ${ts(r.from)} and e.created_at < ${ts(r.to)}
        ) as tokens,
        count(*) filter (where exists (select 1 from bookings b where b.conversation_id = c.id))::int as started
      from conversations c where ${inRange}`),
    rows<{ language: string; count: number }>(
      sql`select c.language, count(*)::int as count from conversations c where ${inRange} group by 1 order by 2 desc`,
    ),
    rows<{ via: string; orders: number; gross: string }>(sql`
      select case when b.conversation_id is null then 'site' when b.channel = 'whatsapp' then 'whatsapp' else 'web_chat' end as via,
        count(*)::int as orders, sum(b.total_paise)::bigint as gross
      from bookings b join shows s on s.id = b.show_id
      where ${SOLD} and b.paid_at >= ${ts(r.from)} and b.paid_at < ${ts(r.to)} ${cinemaCond(r)} group by 1`),
    rows<{ q: string; count: number; intent: string | null }>(sql`
      select min(m.content) as q, count(*)::int as count, mode() within group (order by m.intent) as intent
      from messages m join conversations c on c.id = m.conversation_id
      where m.role = 'user' and ${inRange} and length(m.content) between 3 and 240
      group by lower(regexp_replace(m.content, '[^[:alnum:][:space:]]', '', 'g')) order by 2 desc limit 10`),
    rows<{ q: string; count: number }>(sql`
      select min(u.content) as q, count(*)::int as count
      from messages a join conversations c on c.id = a.conversation_id
      join lateral (select m.content from messages m where m.conversation_id = a.conversation_id and m.role = 'user' and m.created_at <= a.created_at order by m.created_at desc limit 1) u on true
      where a.role = 'assistant' and a.failed and ${inRange}
      group by lower(u.content) order by 2 desc limit 10`),
    rows<Record<string, unknown>>(sql`
      select count(*)::int as count,
        count(*) filter (where h.accepted_at is not null)::int as accepted,
        percentile_cont(0.5) within group (order by extract(epoch from (h.accepted_at - h.created_at))) filter (where h.accepted_at is not null) as median_s,
        percentile_cont(0.9) within group (order by extract(epoch from (h.accepted_at - h.created_at))) filter (where h.accepted_at is not null) as p90_s
      from handoffs h where h.created_at >= ${ts(r.from)} and h.created_at < ${ts(r.to)}`),
  ]);
  const ratings = (await hasChatFeedback())
    ? ((
        await rows<{ up: number; down: number }>(sql`
          select count(*) filter (where f.rating = 'up')::int as up, count(*) filter (where f.rating = 'down')::int as down
          from chat_feedback f where f.created_at >= ${ts(r.from)} and f.created_at < ${ts(r.to)}`)
      )[0] ?? null)
    : null;
  const s = summary[0] ?? {};
  const total = n(s.total);
  const h = handoffs[0] ?? {};
  const via = Object.fromEntries(
    channelBookings.map((x) => [x.via, { orders: n(x.orders), grossPaise: n(x.gross) }]),
  ) as Record<string, { orders: number; grossPaise: number }>;
  const zero = { orders: 0, grossPaise: 0 };
  const botOrders = (via.web_chat?.orders ?? 0) + (via.whatsapp?.orders ?? 0);
  const allOrders = botOrders + (via.site?.orders ?? 0);
  return {
    conversations: total,
    byChannel: { web: n(s.web), whatsapp: n(s.whatsapp) },
    voiceShare: total ? n(s.voice) / total : 0,
    containment: total ? 1 - n(s.handed) / total : 0,
    conversion: total ? n(s.converted) / total : 0,
    tokens: n(s.tokens),
    aiCostPaise: Math.round((n(s.tokens) / 1e6) * aiCostPaisePerMillion()),
    ratings: ratings && { up: n(ratings.up), down: n(ratings.down) },
    chatFunnel: [
      { label: "Chats", count: total },
      { label: "Started a booking", count: n(s.started) },
      { label: "Paid", count: n(s.converted) },
    ],
    bookings: {
      site: via.site ?? zero,
      webChat: via.web_chat ?? zero,
      whatsapp: via.whatsapp ?? zero,
      botShare: allOrders ? botOrders / allOrders : 0,
    },
    languages: langs.map((l) => ({
      language: l.language,
      count: n(l.count),
      share: total ? n(l.count) / total : 0,
    })),
    handoffs: {
      count: n(h.count),
      accepted: n(h.accepted),
      medianSeconds: h.median_s == null ? null : Math.round(n(h.median_s)),
      p90Seconds: h.p90_s == null ? null : Math.round(n(h.p90_s)),
    },
    topQuestions: topQ.map((q) => ({
      question: maskPII().mask(q.q),
      count: n(q.count),
      intent: q.intent,
    })),
    failedIntents: failed.map((q) => ({ question: maskPII().mask(q.q), count: n(q.count) })),
  };
}

export async function getDashboard(r: RangeFilter) {
  const [sales, occupancy, films, funnel, cancellations, bot] = await Promise.all([
    getSales(r),
    getOccupancy(r),
    getTopFilms(r),
    getFunnel(r),
    getCancellations(r),
    getBotStats(r),
  ]);
  return {
    range: { from: r.fromKey, to: r.toKey, cinemaId: r.cinemaId },
    sales,
    occupancy,
    films,
    funnel,
    cancellations,
    bot,
    generatedAt: new Date().toISOString(),
  };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
