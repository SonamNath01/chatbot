import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  ChatToolCall,
  CancellationPolicy,
  FilmPalette,
  OfferEligibility,
  OfferBenefit,
  PriceBreakdown,
  ScreenLayout,
  BotSettings,
} from "@/lib/types";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const tz = (name: string) => timestamp(name, { withTimezone: true });

export const seatCategory = pgEnum("seat_category", [
  "classic",
  "prime",
  "recliner",
  "wheelchair",
  "companion",
]);
export const filmFormat = pgEnum("film_format", ["2d", "3d", "vistara", "rumble", "laser"]);
export const certificate = pgEnum("certificate", ["U", "UA7+", "UA13+", "UA16+", "A"]);
export const bookingStatus = pgEnum("booking_status", [
  "pending",
  "paid",
  "cancelled",
  "refunded",
  "checked_in",
  "expired",
  "failed",
]);
export const paymentStatus = pgEnum("payment_status", [
  "created",
  "authorized",
  "captured",
  "failed",
  "refunded",
]);
export const refundStatus = pgEnum("refund_status", [
  "requested",
  "processing",
  "processed",
  "failed",
]);
export const channel = pgEnum("channel", ["web", "whatsapp", "box_office", "admin"]);
export const conversationStatus = pgEnum("conversation_status", [
  "bot",
  "waiting_human",
  "human",
  "closed",
]);
export const messageRole = pgEnum("message_role", ["user", "assistant", "staff", "system", "tool"]);
export const language = pgEnum("language", ["en", "hi", "gu", "hinglish", "gujlish"]);
export const staffRole = pgEnum("staff_role", ["super_admin", "manager", "box_office", "analyst"]);
export const filmStatus = pgEnum("film_status", ["now_showing", "coming_soon", "archived"]);
export const offerKind = pgEnum("offer_kind", [
  "bank",
  "weekday",
  "student",
  "senior",
  "combo",
  "promo",
]);

/* ---------- Better Auth (customers + staff share `user`) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  phoneNumber: text("phone_number").unique(),
  phoneNumberVerified: boolean("phone_number_verified").default(false),
  role: text("role").default("customer"),
  banned: boolean("banned").default(false),
  banReason: text("ban_reason"),
  banExpires: tz("ban_expires"),
  preferredLanguage: language("preferred_language"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: tz("expires_at").notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  impersonatedBy: text("impersonated_by"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: tz("access_token_expires_at"),
  refreshTokenExpiresAt: tz("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: tz("expires_at").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const staff = pgTable("staff", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  role: staffRole("role").notNull(),
  displayName: text("display_name").notNull(),
  cinemaId: uuid("cinema_id").references(() => cinemas.id),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

/* ---------- Places ---------- */

export const cities = pgTable("cities", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: jsonb("name").$type<Record<"en" | "hi" | "gu", string>>().notNull(),
  lat: text("lat").notNull(),
  lng: text("lng").notNull(),
  sort: smallint("sort").notNull().default(0),
});

export const cinemas = pgTable("cinemas", {
  id: id(),
  slug: text("slug").notNull().unique(),
  cityId: uuid("city_id")
    .notNull()
    .references(() => cities.id),
  name: text("name").notNull(),
  shortCode: text("short_code").notNull().unique(),
  address: text("address").notNull(),
  lat: text("lat").notNull(),
  lng: text("lng").notNull(),
  phone: text("phone").notNull(),
  amenities: jsonb("amenities").$type<string[]>().notNull().default([]),
  parking: text("parking").notNull().default(""),
  accessibility: jsonb("accessibility").$type<string[]>().notNull().default([]),
  fnbNote: text("fnb_note").notNull().default(""),
  openingHours: jsonb("opening_hours").$type<{ open: string; close: string }>().notNull(),
  heroTone: text("hero_tone").notNull().default("#111110"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const screens = pgTable(
  "screens",
  {
    id: id(),
    cinemaId: uuid("cinema_id")
      .notNull()
      .references(() => cinemas.id),
    name: text("name").notNull(),
    number: smallint("number").notNull(),
    formats: jsonb("formats").$type<(typeof filmFormat.enumValues)[number][]>().notNull(),
    layout: jsonb("layout").$type<ScreenLayout>().notNull(),
    layoutVersion: integer("layout_version").notNull().default(1),
    capacity: integer("capacity").notNull(),
    isPremium: boolean("is_premium").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("screens_cinema_number").on(t.cinemaId, t.number)],
);

export const seats = pgTable(
  "seats",
  {
    id: id(),
    screenId: uuid("screen_id")
      .notNull()
      .references(() => screens.id, { onDelete: "cascade" }),
    row: text("row").notNull(),
    number: smallint("number").notNull(),
    label: text("label").notNull(),
    category: seatCategory("category").notNull(),
    x: smallint("x").notNull(),
    y: smallint("y").notNull(),
    pairId: text("pair_id"),
    blocked: boolean("blocked").notNull().default(false),
    active: boolean("active").notNull().default(true),
  },
  (t) => [
    uniqueIndex("seats_screen_label").on(t.screenId, t.label),
    index("seats_screen").on(t.screenId),
  ],
);

/* ---------- Films & shows ---------- */

export const films = pgTable("films", {
  id: id(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  titleLocal: jsonb("title_local")
    .$type<Partial<Record<"hi" | "gu" | "ta", string>>>()
    .notNull()
    .default({}),
  aliases: jsonb("aliases").$type<string[]>().notNull().default([]),
  tagline: text("tagline").notNull(),
  synopsis: jsonb("synopsis").$type<Record<"en" | "hi" | "gu", string>>().notNull(),
  genres: jsonb("genres").$type<string[]>().notNull(),
  originalLanguage: text("original_language").notNull(),
  runtimeMin: smallint("runtime_min").notNull(),
  certificate: certificate("certificate").notNull(),
  releaseDate: text("release_date").notNull(),
  status: filmStatus("status").notNull().default("now_showing"),
  isReRelease: boolean("is_re_release").notNull().default(false),
  cast: jsonb("cast").$type<{ name: string; role: string }[]>().notNull().default([]),
  crew: jsonb("crew").$type<{ name: string; job: string }[]>().notNull().default([]),
  palette: jsonb("palette").$type<FilmPalette>().notNull(),
  posterUrl: text("poster_url"),
  backdropUrl: text("backdrop_url"),
  trailerUrl: text("trailer_url"),
  rating: smallint("rating"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const filmLanguages = pgTable(
  "film_languages",
  {
    filmId: uuid("film_id")
      .notNull()
      .references(() => films.id, { onDelete: "cascade" }),
    language: text("language").notNull(),
    dubbed: boolean("dubbed").notNull().default(false),
    subtitles: text("subtitles"),
  },
  (t) => [primaryKey({ columns: [t.filmId, t.language] })],
);

export const filmFormats = pgTable(
  "film_formats",
  {
    filmId: uuid("film_id")
      .notNull()
      .references(() => films.id, { onDelete: "cascade" }),
    format: filmFormat("format").notNull(),
  },
  (t) => [primaryKey({ columns: [t.filmId, t.format] })],
);

export const notifyRequests = pgTable(
  "notify_requests",
  {
    id: id(),
    filmId: uuid("film_id")
      .notNull()
      .references(() => films.id, { onDelete: "cascade" }),
    contact: text("contact").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("notify_film_contact").on(t.filmId, t.contact)],
);

export const shows = pgTable(
  "shows",
  {
    id: id(),
    filmId: uuid("film_id")
      .notNull()
      .references(() => films.id),
    screenId: uuid("screen_id")
      .notNull()
      .references(() => screens.id),
    cinemaId: uuid("cinema_id")
      .notNull()
      .references(() => cinemas.id),
    startsAt: tz("starts_at").notNull(),
    endsAt: tz("ends_at").notNull(),
    language: text("language").notNull(),
    format: filmFormat("format").notNull(),
    status: text("status").notNull().default("scheduled"),
    createdAt: createdAt(),
  },
  (t) => [
    index("shows_film_start").on(t.filmId, t.startsAt),
    index("shows_cinema_start").on(t.cinemaId, t.startsAt),
    index("shows_screen_start").on(t.screenId, t.startsAt),
  ],
);

/* ---------- Pricing, offers, F&B ---------- */

export const priceRules = pgTable("price_rules", {
  id: id(),
  name: text("name").notNull(),
  cinemaId: uuid("cinema_id").references(() => cinemas.id),
  category: seatCategory("category"),
  format: filmFormat("format"),
  daysOfWeek: jsonb("days_of_week").$type<number[]>(),
  startMinute: smallint("start_minute"),
  endMinute: smallint("end_minute"),
  mode: text("mode").$type<"set" | "add" | "percent">().notNull(),
  amountPaise: integer("amount_paise").notNull(),
  priority: smallint("priority").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const offers = pgTable("offers", {
  id: id(),
  code: text("code").notNull().unique(),
  kind: offerKind("kind").notNull(),
  title: jsonb("title").$type<Record<"en" | "hi" | "gu", string>>().notNull(),
  description: jsonb("description").$type<Record<"en" | "hi" | "gu", string>>().notNull(),
  benefit: jsonb("benefit").$type<OfferBenefit>().notNull(),
  eligibility: jsonb("eligibility").$type<OfferEligibility>().notNull().default({}),
  validFrom: tz("valid_from").notNull(),
  validTo: tz("valid_to").notNull(),
  usageLimit: integer("usage_limit"),
  perUserLimit: integer("per_user_limit"),
  usedCount: integer("used_count").notNull().default(0),
  autoApply: boolean("auto_apply").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const offerRedemptions = pgTable(
  "offer_redemptions",
  {
    id: id(),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id),
    contact: text("contact").notNull(),
    discountPaise: integer("discount_paise").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("redemption_booking_offer").on(t.bookingId, t.offerId)],
);

export const fnbItems = pgTable("fnb_items", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: jsonb("name").$type<Record<"en" | "hi" | "gu", string>>().notNull(),
  description: jsonb("description").$type<Record<"en" | "hi" | "gu", string>>().notNull(),
  pricePaise: integer("price_paise").notNull(),
  isCombo: boolean("is_combo").notNull().default(false),
  veg: boolean("veg").notNull().default(true),
  sort: smallint("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

/* ---------- Holds, bookings, money ---------- */

export const seatHolds = pgTable(
  "seat_holds",
  {
    id: id(),
    showId: uuid("show_id")
      .notNull()
      .references(() => shows.id, { onDelete: "cascade" }),
    seatId: uuid("seat_id")
      .notNull()
      .references(() => seats.id),
    sessionId: text("session_id").notNull(),
    expiresAt: tz("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("seat_holds_show_seat").on(t.showId, t.seatId),
    index("seat_holds_session").on(t.sessionId),
    index("seat_holds_expires").on(t.expiresAt),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: id(),
    code: text("code").notNull().unique(),
    serial: text("serial").notNull().unique(),
    showId: uuid("show_id")
      .notNull()
      .references(() => shows.id),
    userId: text("user_id").references(() => user.id),
    sessionId: text("session_id").notNull(),
    contactPhone: text("contact_phone"),
    contactEmail: text("contact_email"),
    contactName: text("contact_name"),
    status: bookingStatus("status").notNull().default("pending"),
    channel: channel("channel").notNull().default("web"),
    conversationId: uuid("conversation_id"),
    language: language("language").notNull().default("en"),
    seatCount: smallint("seat_count").notNull(),
    fnb: jsonb("fnb")
      .$type<{ itemId: string; qty: number; unitPaise: number }[]>()
      .notNull()
      .default([]),
    offerCode: text("offer_code"),
    breakdown: jsonb("breakdown").$type<PriceBreakdown>().notNull(),
    totalPaise: integer("total_paise").notNull(),
    expiresAt: tz("expires_at"),
    paidAt: tz("paid_at"),
    cancelledAt: tz("cancelled_at"),
    checkedInAt: tz("checked_in_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("bookings_show").on(t.showId),
    index("bookings_phone").on(t.contactPhone),
    index("bookings_user").on(t.userId),
    index("bookings_created").on(t.createdAt),
  ],
);

export const bookingSeats = pgTable(
  "booking_seats",
  {
    id: id(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    showId: uuid("show_id")
      .notNull()
      .references(() => shows.id),
    seatId: uuid("seat_id")
      .notNull()
      .references(() => seats.id),
    label: text("label").notNull(),
    category: seatCategory("category").notNull(),
    pricePaise: integer("price_paise").notNull(),
    releasedAt: tz("released_at"),
  },
  (t) => [
    uniqueIndex("booking_seats_active_show_seat")
      .on(t.showId, t.seatId)
      .where(sql`${t.releasedAt} is null`),
    index("booking_seats_booking").on(t.bookingId),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id),
    provider: text("provider").notNull(),
    providerOrderId: text("provider_order_id").notNull().unique(),
    providerPaymentId: text("provider_payment_id").unique(),
    paymentLinkId: text("payment_link_id"),
    paymentLinkUrl: text("payment_link_url"),
    amountPaise: integer("amount_paise").notNull(),
    status: paymentStatus("status").notNull().default("created"),
    method: text("method"),
    failureReason: text("failure_reason"),
    attempts: smallint("attempts").notNull().default(0),
    raw: jsonb("raw"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("payments_booking").on(t.bookingId)],
);

export const refunds = pgTable(
  "refunds",
  {
    id: id(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id),
    providerRefundId: text("provider_refund_id").unique(),
    amountPaise: integer("amount_paise").notNull(),
    percent: smallint("percent").notNull(),
    reason: text("reason").notNull(),
    status: refundStatus("status").notNull().default("requested"),
    initiatedBy: text("initiated_by").notNull(),
    timeline: jsonb("timeline")
      .$type<{ at: string; status: string; note?: string }[]>()
      .notNull()
      .default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("refunds_booking").on(t.bookingId)],
);

export const webhookEvents = pgTable("webhook_events", {
  id: text("id").primaryKey(),
  source: text("source").notNull(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  receivedAt: createdAt(),
});

/* ---------- Settings ---------- */

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value")
    .$type<CancellationPolicy | BotSettings | Record<string, unknown>>()
    .notNull(),
  updatedBy: text("updated_by"),
  updatedAt: updatedAt(),
});

export const faqs = pgTable("faqs", {
  id: id(),
  topic: text("topic").notNull(),
  question: jsonb("question").$type<Record<"en" | "hi" | "gu", string>>().notNull(),
  answer: jsonb("answer").$type<Record<"en" | "hi" | "gu", string>>().notNull(),
  keywords: jsonb("keywords").$type<string[]>().notNull().default([]),
  sort: smallint("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  updatedAt: updatedAt(),
});

/* ---------- Chat ---------- */

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    channel: channel("channel").notNull(),
    externalId: text("external_id"),
    sessionId: text("session_id"),
    userId: text("user_id").references(() => user.id),
    language: language("language").notNull().default("en"),
    status: conversationStatus("status").notNull().default("bot"),
    summary: text("summary"),
    context: jsonb("context").$type<Record<string, unknown>>().notNull().default({}),
    tokensUsed: integer("tokens_used").notNull().default(0),
    unsureCount: smallint("unsure_count").notNull().default(0),
    paymentFailures: smallint("payment_failures").notNull().default(0),
    usedVoice: boolean("used_voice").notNull().default(false),
    assignedStaffId: text("assigned_staff_id").references(() => user.id),
    lastUserMessageAt: tz("last_user_message_at"),
    lastMessageAt: tz("last_message_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("conversations_status").on(t.status),
    uniqueIndex("conversations_channel_external").on(t.channel, t.externalId),
    index("conversations_session").on(t.sessionId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: messageRole("role").notNull(),
    content: text("content").notNull().default(""),
    cards: jsonb("cards").$type<unknown[]>().notNull().default([]),
    toolCalls: jsonb("tool_calls").$type<ChatToolCall[]>().notNull().default([]),
    language: language("language"),
    audioUrl: text("audio_url"),
    viaVoice: boolean("via_voice").notNull().default(false),
    staffId: text("staff_id").references(() => user.id),
    intent: text("intent"),
    failed: boolean("failed").notNull().default(false),
    tokens: integer("tokens").notNull().default(0),
    externalId: text("external_id"),
    createdAt: createdAt(),
  },
  (t) => [index("messages_conversation_created").on(t.conversationId, t.createdAt)],
);

export const handoffs = pgTable(
  "handoffs",
  {
    id: id(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    trigger: text("trigger").notNull(),
    status: text("status")
      .$type<"waiting" | "active" | "returned" | "callback" | "closed">()
      .notNull()
      .default("waiting"),
    staffId: text("staff_id").references(() => user.id),
    callbackPhone: text("callback_phone"),
    requestedAt: createdAt(),
    acceptedAt: tz("accepted_at"),
    closedAt: tz("closed_at"),
  },
  (t) => [index("handoffs_status").on(t.status)],
);

/* ---------- Tracking ---------- */

export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: id(),
    name: text("name").notNull(),
    sessionId: text("session_id"),
    channel: channel("channel").notNull().default("web"),
    cinemaId: uuid("cinema_id"),
    filmId: uuid("film_id"),
    showId: uuid("show_id"),
    props: jsonb("props").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("analytics_name_created").on(t.name, t.createdAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actorId: text("actor_id"),
    actorRole: text("actor_role"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    before: jsonb("before"),
    after: jsonb("after"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_entity").on(t.entity, t.entityId), index("audit_created").on(t.createdAt)],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: tz("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

export * from "./tables/chat";
export * from "./tables/brain";
export * from "./tables/booking";
export * from "./tables/account";
export * from "./tables/site";
export * from "./tables/admin";
export * from "./tables/care";
