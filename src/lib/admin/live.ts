import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { addDaysKey, fromIST } from "@/lib/time";

export interface LiveShow {
  id: string;
  startsAt: string;
  film: string;
  cinemaId: string;
  cinema: string;
  screen: string;
  capacity: number;
  sold: number;
  held: number;
}

/** Every show on one IST day with seats sold and seats held right now. */
export async function getLiveShows(dayKey: string, cinemaId: string | null) {
  const rows = (await db.execute(sql`
    select s.id, s.starts_at as "startsAt", f.title as film, c.id as "cinemaId", c.name as cinema, sc.name as screen, sc.capacity,
      (select count(*) from booking_seats bs where bs.show_id = s.id and bs.released_at is null)::int as sold,
      (select count(*) from seat_holds h where h.show_id = s.id and h.expires_at > now())::int as held
    from shows s join films f on f.id = s.film_id join cinemas c on c.id = s.cinema_id join screens sc on sc.id = s.screen_id
    where s.status = 'scheduled' and s.starts_at >= ${fromIST(dayKey).toISOString()}::timestamptz
      and s.starts_at < ${fromIST(addDaysKey(dayKey, 1)).toISOString()}::timestamptz
      ${cinemaId ? sql`and s.cinema_id = ${cinemaId}` : sql``}
    order by c.name, sc.number, s.starts_at`)) as unknown as LiveShow[];
  return rows.map((r) => ({ ...r, startsAt: new Date(r.startsAt).toISOString() }));
}

/** Colour band for a show's fill: the same five steps everywhere. */
export const fillBand = (rate: number) =>
  rate >= 0.9 ? 4 : rate >= 0.7 ? 3 : rate >= 0.4 ? 2 : rate >= 0.15 ? 1 : 0;

export interface AgentRow {
  staffId: string;
  name: string;
  chats: number;
  medianFirstReplySeconds: number | null;
  medianWaitSeconds: number | null;
  replies: number;
  rating: number | null;
}

/** Per agent: hand-offs handled, time from accepting to first reply, wait before accepting, replies sent. */
export async function getAgentStats(from: Date, to: Date): Promise<AgentRow[]> {
  const feedback = await hasChatFeedback();
  const rows = (await db.execute(sql`
    with h as (
      select h.staff_id, h.conversation_id, h.created_at, h.accepted_at,
        (select min(m.created_at) from messages m where m.conversation_id = h.conversation_id and m.role = 'staff'
          and m.staff_id = h.staff_id and m.created_at >= h.accepted_at) as first_reply
      from handoffs h
      where h.staff_id is not null and h.accepted_at is not null
        and h.created_at >= ${from.toISOString()}::timestamptz and h.created_at < ${to.toISOString()}::timestamptz
    )
    select s.user_id as "staffId", s.display_name as name, count(h.conversation_id)::int as chats,
      percentile_cont(0.5) within group (order by extract(epoch from (h.first_reply - h.accepted_at))) as "firstReply",
      percentile_cont(0.5) within group (order by extract(epoch from (h.accepted_at - h.created_at))) as "wait",
      (select count(*) from messages m where m.staff_id = s.user_id and m.role = 'staff'
        and m.created_at >= ${from.toISOString()}::timestamptz and m.created_at < ${to.toISOString()}::timestamptz)::int as replies,
      ${feedback ? ratingSql(from, to) : sql`null`} as rating
    from staff s join h on h.staff_id = s.user_id
    group by s.user_id, s.display_name
    order by chats desc`)) as unknown as Record<string, unknown>[];
  const num = (v: unknown) => (v == null ? null : Math.round(Number(v)));
  return rows.map((r) => ({
    staffId: String(r.staffId),
    name: String(r.name),
    chats: Number(r.chats),
    medianFirstReplySeconds: num(r.firstReply),
    medianWaitSeconds: num(r.wait),
    replies: Number(r.replies),
    rating: r.rating == null ? null : Number(r.rating),
  }));
}

/** The chat stream adds `chat_feedback` (thumbs up or down per message); ratings read it once it exists. */
export async function hasChatFeedback() {
  const [row] = (await db.execute(
    sql`select to_regclass('public.chat_feedback') is not null as ok`,
  )) as unknown as { ok: boolean }[];
  return !!row?.ok;
}

/** Share of thumbs-up on an agent's replies. */
const ratingSql = (from: Date, to: Date) => sql`(
  select avg(case when f.rating = 'up' then 1.0 else 0.0 end) from chat_feedback f
  join messages m on m.id::text = f.message_id where m.staff_id = s.user_id
    and f.created_at >= ${from.toISOString()}::timestamptz and f.created_at < ${to.toISOString()}::timestamptz)`;
