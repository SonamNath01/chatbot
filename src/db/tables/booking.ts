import { sql } from "drizzle-orm";
import {
  check,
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
import { bookings, cinemas, shows } from "../schema";

const tz = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => tz("created_at").notNull().defaultNow();

/** One-time codes that verify a mobile number for this browser session before checkout. */
export const bookingOtps = pgTable(
  "booking_otps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(),
    sessionId: text("session_id").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: smallint("attempts").notNull().default(0),
    expiresAt: tz("expires_at").notNull(),
    verifiedAt: tz("verified_at"),
    createdAt: createdAt(),
  },
  (t) => [index("booking_otps_phone_session").on(t.phone, t.sessionId)],
);

/** Per-booking choices that the frozen breakdown doesn't carry. */
export const bookingExtras = pgTable("booking_extras", {
  bookingId: uuid("booking_id")
    .primaryKey()
    .references(() => bookings.id, { onDelete: "cascade" }),
  payMode: text("pay_mode").$type<"online" | "counter" | "split">().notNull().default("online"),
  fnbPickup: text("fnb_pickup").$type<"arrival" | "interval">(),
  business: jsonb("business").$type<{ company: string; gstin: string; address?: string }>(),
  createdAt: createdAt(),
});

/** Extra charges on an existing booking: a seat/show change, interval snacks, or a split-payment share. */
export const bookingOrders = pgTable(
  "booking_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"change" | "snacks" | "share">().notNull(),
    provider: text("provider").notNull(),
    providerOrderId: text("provider_order_id").notNull().unique(),
    providerPaymentId: text("provider_payment_id"),
    amountPaise: integer("amount_paise").notNull(),
    status: text("status")
      .$type<"created" | "paid" | "failed" | "refunded" | "void">()
      .notNull()
      .default("created"),
    label: text("label"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    paidAt: tz("paid_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("booking_orders_booking").on(t.bookingId),
    check(
      "booking_orders_status",
      sql`${t.status} in ('created', 'paid', 'failed', 'refunded', 'void')`,
    ),
  ],
);

/** History of partial cancellations, show/seat changes and goodwill refunds, each with its own gateway refund. */
export const bookingChanges = pgTable(
  "booking_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"partial_cancel" | "change" | "goodwill">().notNull(),
    fromShowId: uuid("from_show_id"),
    toShowId: uuid("to_show_id"),
    seatsOut: jsonb("seats_out").$type<string[]>().notNull().default([]),
    seatsIn: jsonb("seats_in").$type<string[]>().notNull().default([]),
    feePaise: integer("fee_paise").notNull().default(0),
    chargePaise: integer("charge_paise").notNull().default(0),
    refundPaise: integer("refund_paise").notNull().default(0),
    providerRefundId: text("provider_refund_id"),
    refundStatus: text("refund_status")
      .$type<"none" | "processing" | "processed" | "failed">()
      .notNull()
      .default("none"),
    refundAttempts: smallint("refund_attempts").notNull().default(0),
    initiatedBy: text("initiated_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("booking_changes_booking").on(t.bookingId),
    check(
      "booking_changes_refund_status",
      sql`${t.refundStatus} in ('none', 'processing', 'processed', 'failed')`,
    ),
    check("booking_changes_refund", sql`${t.refundPaise} >= 0`),
  ],
);

/** Marks a show as a live event (cricket screening, concert, comedy, gaming night). */
export const showEvents = pgTable("show_events", {
  showId: uuid("show_id")
    .primaryKey()
    .references(() => shows.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"cricket" | "concert" | "comedy" | "gaming">().notNull(),
  host: text("host"),
});

/** Private screenings, parties, school and corporate bulk enquiries for the sales team. */
export const salesEnquiries = pgTable(
  "sales_enquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull(),
    kind: text("kind")
      .$type<"birthday" | "school" | "company" | "private" | "corporate_bulk">()
      .notNull(),
    cinemaId: uuid("cinema_id").references(() => cinemas.id),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    company: text("company"),
    gstin: text("gstin"),
    date: text("date"),
    guests: smallint("guests"),
    message: text("message").notNull().default(""),
    status: text("status").$type<"new" | "contacted" | "won" | "lost">().notNull().default("new"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("sales_enquiries_ref").on(t.ref)],
);

/** A second capture on an order that was already paid or voided; refunded automatically. */
export const strayCaptures = pgTable(
  "stray_captures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerPaymentId: text("provider_payment_id").notNull().unique(),
    providerOrderId: text("provider_order_id").notNull(),
    source: text("source").$type<"booking" | "order" | "account_order">().notNull(),
    amountPaise: integer("amount_paise").notNull(),
    providerRefundId: text("provider_refund_id"),
    status: text("status")
      .$type<"processing" | "processed" | "failed">()
      .notNull()
      .default("processing"),
    attempts: smallint("attempts").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    check("stray_captures_status", sql`${t.status} in ('processing', 'processed', 'failed')`),
  ],
);
