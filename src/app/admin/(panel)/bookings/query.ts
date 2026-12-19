import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { scopeCinema } from "@/lib/admin/guard";
import { normalisePhone } from "@/lib/booking/checkout";
import type { StaffContext } from "@/lib/staff";
import { addDaysKey, fromIST } from "@/lib/time";

export const PAGE_SIZE = 25;
const STATUSES = [
  "pending",
  "paid",
  "cancelled",
  "refunded",
  "checked_in",
  "expired",
  "failed",
] as const;
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);

export const BookingFilter = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  status: z.enum(STATUSES).optional().catch(undefined),
  cinema: z.uuid().optional().catch(undefined),
  from: day,
  to: day,
  page: z.coerce.number().int().min(1).max(10000).default(1).catch(1),
});
export type BookingFilter = z.infer<typeof BookingFilter>;

export interface BookingListRow {
  id: string;
  code: string;
  serial: string;
  status: string;
  channel: string;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  seatCount: number;
  seats: string;
  totalPaise: number;
  createdAt: string;
  startsAt: string;
  film: string;
  cinema: string;
  cinemaName: string;
  screen: string;
  conversationId: string | null;
}

export function parseBookingFilter(
  params: Record<string, string | string[] | undefined> | URLSearchParams,
) {
  const obj =
    params instanceof URLSearchParams
      ? Object.fromEntries(params)
      : Object.fromEntries(
          Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
        );
  return BookingFilter.parse(obj);
}

function where(f: BookingFilter, staff: StaffContext) {
  const conds = [sql`true`];
  const cinema = scopeCinema(staff, f.cinema);
  if (cinema) conds.push(sql`s.cinema_id = ${cinema}`);
  if (f.status) conds.push(sql`b.status = ${f.status}`);
  if (f.from) conds.push(sql`s.starts_at >= ${fromIST(f.from).toISOString()}::timestamptz`);
  if (f.to)
    conds.push(sql`s.starts_at < ${fromIST(addDaysKey(f.to, 1)).toISOString()}::timestamptz`);
  if (f.q) {
    const q = f.q;
    const phone = /^[+\d\s-]{10,}$/.test(q) ? normalisePhone(q) : null;
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    conds.push(
      sql`(b.code = ${q.toUpperCase().replace(/\s+/g, "")} or b.serial ilike ${like} or b.contact_email ilike ${like} or b.contact_name ilike ${like}${phone ? sql` or b.contact_phone = ${phone}` : sql``})`,
    );
  }
  return sql.join(conds, sql` and `);
}

const SELECT = sql`
  select b.id, b.code, b.serial, b.status, b.channel, b.contact_name as "contactName", b.contact_phone as "contactPhone",
    b.contact_email as "contactEmail", b.seat_count as "seatCount", b.total_paise as "totalPaise", b.created_at as "createdAt",
    b.conversation_id as "conversationId", s.starts_at as "startsAt", f.title as film, c.short_code as cinema, c.name as "cinemaName", sc.name as screen,
    (select string_agg(bs.label, ' ' order by length(bs.label), bs.label) from booking_seats bs where bs.booking_id = b.id) as seats
  from bookings b join shows s on s.id = b.show_id join films f on f.id = s.film_id
  join cinemas c on c.id = s.cinema_id join screens sc on sc.id = s.screen_id`;

const toRow = (r: Record<string, unknown>) =>
  ({
    ...r,
    seats: (r.seats as string) ?? "",
    createdAt: new Date(r.createdAt as string).toISOString(),
    startsAt: new Date(r.startsAt as string).toISOString(),
  }) as BookingListRow;

export async function listBookings(f: BookingFilter, staff: StaffContext) {
  const w = where(f, staff);
  const [rows, [count]] = await Promise.all([
    db.execute(
      sql`${SELECT} where ${w} order by b.created_at desc limit ${PAGE_SIZE} offset ${(f.page - 1) * PAGE_SIZE}`,
    ) as unknown as Promise<Record<string, unknown>[]>,
    db.execute(
      sql`select count(*)::int as n from bookings b join shows s on s.id = b.show_id where ${w}`,
    ) as unknown as Promise<{ n: number }[]>,
  ]);
  return { rows: rows.map(toRow), total: Number(count?.n ?? 0) };
}

export async function exportBookings(f: BookingFilter, staff: StaffContext) {
  const rows = (await db.execute(
    sql`${SELECT} where ${where(f, staff)} order by b.created_at desc limit 10000`,
  )) as unknown as Record<string, unknown>[];
  return rows.map(toRow);
}
