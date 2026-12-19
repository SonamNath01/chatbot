import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import type { LedgerKind } from "@/db/tables/account";
import { BookingError } from "@/lib/booking/errors";
import {
  cancelBooking,
  cancelMessage,
  markRefunded,
  quoteBookingCancellation,
} from "@/lib/booking/refunds";
import { fromIST, istDateKey } from "@/lib/time";
import { hidePhones } from "@/lib/notify/send";
import { normaliseGiftCode } from "./codes";
import { getAccountSettings, type AccountSettings } from "./config";
import { pkey } from "./profile";

type Exec = typeof db | Tx;

const owner = (kind: LedgerKind) =>
  kind === "gift_card" ? schema.accountLedger.ref : schema.accountLedger.phoneKey;

export async function balance(kind: LedgerKind, who: string, since?: Date, x: Exec = db) {
  const [r] = await x
    .select({ n: sql<number>`coalesce(sum(${schema.accountLedger.delta}), 0)::int` })
    .from(schema.accountLedger)
    .where(
      and(
        eq(schema.accountLedger.kind, kind),
        eq(owner(kind), kind === "gift_card" ? who : pkey(who)),
        since ? gte(schema.accountLedger.createdAt, since) : undefined,
      ),
    );
  return r?.n ?? 0;
}

export const monthStart = (now = new Date()) => fromIST(`${istDateKey(now).slice(0, 8)}01`);

/** Films left on the Max Pass this calendar month (IST). */
export async function passFilmsLeft(phone: string, s: AccountSettings, x: Exec = db) {
  return s.pass.filmsPerMonth + (await balance("pass", phone, monthStart(), x));
}

export async function balances(phone: string) {
  const [points, walletPaise] = await Promise.all([
    balance("points", phone),
    balance("wallet", phone),
  ]);
  return { points: Math.max(0, points), walletPaise: Math.max(0, walletPaise) };
}

export async function addEntry(
  e: Omit<typeof schema.accountLedger.$inferInsert, "id" | "createdAt">,
  x: Exec = db,
) {
  const rows = await x
    .insert(schema.accountLedger)
    .values({ ...e, key: e.key ? hidePhones(e.key) : e.key })
    .onConflictDoNothing({ target: schema.accountLedger.key })
    .returning({ id: schema.accountLedger.id });
  return rows.length > 0;
}

export const pointsFor = (paidPaise: number, s: AccountSettings) =>
  Math.floor((paidPaise * s.club.earnPer100) / 10000);

/** Max Club points for a paid booking, once. */
export async function earnPoints(booking: {
  id: string;
  contactPhone: string | null;
  totalPaise: number;
}) {
  if (!booking.contactPhone) return 0;
  const n = pointsFor(booking.totalPaise, await getAccountSettings());
  if (n <= 0) return 0;
  const added = await addEntry({
    kind: "points",
    phoneKey: pkey(booking.contactPhone),
    delta: n,
    reason: "earn",
    bookingId: booking.id,
    key: `earn:${booking.id}`,
  });
  return added ? n : 0;
}

export interface CreditLine {
  kind: string;
  label: string;
  paise: number;
}

/**
 * Takes the quoted credits off the balances when the booking is created, under a per-balance lock,
 * so the same points or gift card can't pay for two open checkouts.
 */
export async function reserveCredits(a: {
  bookingId: string;
  phone: string | null;
  giftCard?: string | null;
  lines?: CreditLine[];
}) {
  if (!a.lines?.length) return;
  const s = await getAccountSettings();
  await db.transaction(async (tx) => {
    for (const l of a.lines!) {
      const kind = l.kind as LedgerKind;
      const who = kind === "gift_card" ? normaliseGiftCode(a.giftCard) : a.phone;
      if (!who) throw new BookingError("PAYMENT_INVALID", "That credit can't be used here.");
      const amount =
        kind === "points"
          ? Math.round(l.paise / s.club.pointValuePaise)
          : kind === "pass"
            ? 1
            : l.paise;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${kind}:${who}`}))`);
      const left =
        kind === "pass" ? await passFilmsLeft(who, s, tx) : await balance(kind, who, undefined, tx);
      if (left < amount)
        throw new BookingError(
          "PAYMENT_INVALID",
          "Your balance changed while you were paying. Check the total and try again.",
        );
      await addEntry(
        {
          kind,
          phoneKey: kind === "gift_card" ? null : pkey(who),
          ref: kind === "gift_card" ? who : null,
          delta: -amount,
          reason: "redeem",
          bookingId: a.bookingId,
          key: `redeem:${kind}:${a.bookingId}`,
        },
        tx,
      );
    }
  });
}

/**
 * Gives credits back: in full when the booking never got paid, by the refund percentage when it was
 * cancelled. Points earned on a cancelled booking are taken back. Safe to run any number of times.
 */
export async function settleLedger() {
  const restored = await db.execute(sql`
    insert into account_ledger (kind, phone_key, ref, delta, reason, booking_id, key)
    select l.kind, l.phone_key, l.ref, -l.delta, 'restore', l.booking_id, 'restore:' || l.id
    from account_ledger l join bookings b on b.id = l.booking_id
    where l.reason = 'redeem' and b.status in ('expired', 'failed')
    on conflict (key) do nothing returning id`);
  const refunded = await db.execute(sql`
    insert into account_ledger (kind, phone_key, ref, delta, reason, booking_id, key)
    select * from (
      select l.kind, l.phone_key, l.ref,
        case when l.kind = 'pass' then -l.delta
          else round(-l.delta * (select max(r.percent) from refunds r where r.booking_id = b.id) / 100.0)::int end as delta,
        'restore' as reason, l.booking_id, 'restore:' || l.id as key
      from account_ledger l join bookings b on b.id = l.booking_id
      where l.reason = 'redeem' and b.status in ('cancelled', 'refunded')
        and exists (select 1 from refunds r where r.booking_id = b.id)
    ) x where x.delta > 0
    on conflict (key) do nothing returning id`);
  await db.execute(sql`
    insert into account_ledger (kind, phone_key, ref, delta, reason, booking_id, key)
    select 'points', l.phone_key, null, -l.delta, 'unearn', l.booking_id, 'unearn:' || l.booking_id
    from account_ledger l join bookings b on b.id = l.booking_id
    where l.reason = 'earn' and b.status in ('cancelled', 'refunded', 'failed')
    on conflict (key) do nothing`);
  return { restored: restored.length + refunded.length };
}

/** Cancels under the normal policy, but the refund lands in the Max Cinema wallet at once. */
export async function refundToWallet(bookingId: string, phone: string) {
  const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!b || b.contactPhone !== phone)
    throw new BookingError("BOOKING_NOT_FOUND", "We couldn't find that booking.");
  const q = await quoteBookingCancellation(bookingId);
  if (!q.allowed) throw new BookingError("CANCEL_NOT_ALLOWED", cancelMessage(q), { quote: q });
  await cancelBooking({
    bookingId,
    initiatedBy: "customer:wallet",
    reason: "Refunded to Max Cinema wallet",
    override: { refundPaise: 0 },
  });
  await db.transaction(async (tx) => {
    if (q.refundPaise > 0)
      await addEntry(
        {
          kind: "wallet",
          phoneKey: pkey(phone),
          delta: q.refundPaise,
          reason: "refund",
          bookingId,
          key: `wallet-refund:${bookingId}`,
        },
        tx,
      );
    const used = await tx
      .select()
      .from(schema.accountLedger)
      .where(
        and(
          eq(schema.accountLedger.bookingId, bookingId),
          eq(schema.accountLedger.reason, "redeem"),
        ),
      );
    for (const l of used) {
      const delta = l.kind === "pass" ? -l.delta : Math.round((-l.delta * q.percent) / 100);
      if (delta > 0)
        await addEntry(
          {
            kind: l.kind,
            phoneKey: l.phoneKey,
            ref: l.ref,
            delta,
            reason: "restore",
            bookingId,
            key: `restore:${l.id}`,
          },
          tx,
        );
    }
  });
  await markRefunded(bookingId);
  return { refundPaise: q.refundPaise, percent: q.percent };
}
