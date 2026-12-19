import {
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { shows } from "../schema";

const tz = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => tz("created_at").notNull().defaultNow();

export interface SeatPrefs {
  aisle?: boolean;
  middle?: boolean;
  back?: boolean;
  exit?: boolean;
}

export interface CustomerPrefs {
  cinemaId?: string | null;
  category?: "classic" | "prime" | "recliner" | null;
  seats?: SeatPrefs;
}

export type LedgerKind = "points" | "wallet" | "gift_card" | "pass";

export type ConsentPurpose = "offers" | "recovery" | "personal";

export interface PassState {
  status: "active" | "cancelled" | "expired";
  plan: string;
  startedAt: string;
  renewsAt: string;
  cancelledAt?: string | null;
}

export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Everything "My Max" remembers about a verified mobile number. */
export const customerProfiles = pgTable("customer_profiles", {
  /** Keyed hash of the mobile number (`blindIndex`), for look-ups. */
  phoneKey: text("phone_key").primaryKey(),
  phoneEnc: text("phone_enc").notNull(),
  name: text("name"),
  emailEnc: text("email_enc"),
  language: text("language").$type<"en" | "hi" | "gu">().notNull().default("en"),
  birthday: text("birthday"),
  prefs: jsonb("prefs").$type<CustomerPrefs>().notNull().default({}),
  consents: jsonb("consents")
    .$type<Partial<Record<ConsentPurpose, boolean>>>()
    .notNull()
    .default({}),
  follows: jsonb("follows").$type<string[]>().notNull().default([]),
  referralCode: text("referral_code").notNull().unique(),
  referredBy: text("referred_by"),
  pass: jsonb("pass").$type<PassState | null>(),
  push: jsonb("push").$type<PushSub[]>().notNull().default([]),
  createdAt: createdAt(),
  updatedAt: tz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/**
 * Every movement of points, wallet money and gift-card balance. Balances are sums.
 * `key` makes each movement happen at most once (earn per booking, restore per debit...).
 */
export const accountLedger = pgTable(
  "account_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").$type<LedgerKind>().notNull(),
    phoneKey: text("phone_key"),
    ref: text("ref"),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull(),
    bookingId: uuid("booking_id"),
    key: text("key").unique(),
    createdAt: createdAt(),
  },
  (t) => [
    index("account_ledger_phone").on(t.kind, t.phoneKey),
    index("account_ledger_ref").on(t.kind, t.ref),
    index("account_ledger_booking").on(t.bookingId),
  ],
);

export const giftCards = pgTable("gift_cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  amountPaise: integer("amount_paise").notNull(),
  buyerKey: text("buyer_key").notNull(),
  toPhoneEnc: text("to_phone_enc"),
  toName: text("to_name"),
  message: text("message"),
  orderId: uuid("order_id").notNull(),
  createdAt: createdAt(),
});

/** Gift card and Max Pass purchases paid through the normal gateway. */
export const accountOrders = pgTable("account_orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").$type<"gift_card" | "pass">().notNull(),
  phoneKey: text("phone_key").notNull(),
  phoneEnc: text("phone_enc").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  provider: text("provider").notNull(),
  providerOrderId: text("provider_order_id").notNull().unique(),
  providerPaymentId: text("provider_payment_id"),
  status: text("status").$type<"created" | "paid" | "failed">().notNull().default("created"),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
  paidAt: tz("paid_at"),
  createdAt: createdAt(),
});

export const waitlist = pgTable(
  "waitlist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    showId: uuid("show_id")
      .notNull()
      .references(() => shows.id, { onDelete: "cascade" }),
    phoneKey: text("phone_key").notNull(),
    phoneEnc: text("phone_enc").notNull(),
    seats: smallint("seats").notNull(),
    language: text("language").notNull().default("en"),
    notifiedAt: tz("notified_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("waitlist_show_phone").on(t.showId, t.phoneKey)],
);

/** The notify outbox. With no provider configured a message lands here as status "sink". */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    kind: text("kind").notNull(),
    to: text("to").notNull(),
    language: text("language").notNull(),
    channels: jsonb("channels").$type<Record<string, "sent" | "sink" | "failed">>().notNull(),
    preview: text("preview").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_created").on(t.createdAt)],
);

export const showRatings = pgTable("show_ratings", {
  bookingId: uuid("booking_id").primaryKey(),
  score: smallint("score").notNull(),
  createdAt: createdAt(),
});
