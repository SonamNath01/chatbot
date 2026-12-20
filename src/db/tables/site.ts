import {
  boolean,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { bookings, cinemas, films } from "../schema";

const tz = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => tz("created_at").notNull().defaultNow();
type L10n = Record<"en" | "hi" | "gu", string>;

/** "Tell me when bookings open" and "classics back on the big screen" sign-ups. The account stream sends them. */
export const siteAlerts = pgTable(
  "site_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").$type<"bookings_open" | "re_release">().notNull(),
    filmId: uuid("film_id").references(() => films.id, { onDelete: "cascade" }),
    mobile: text("mobile").notNull(),
    consent: boolean("consent").notNull(),
    consentText: text("consent_text").notNull(),
    language: text("language").notNull().default("en"),
    sentAt: tz("sent_at"),
    createdAt: createdAt(),
  },
  (t) => [unique("site_alerts_kind_film_mobile").on(t.kind, t.filmId, t.mobile).nullsNotDistinct()],
);

/** Per-film extras the TMDB snapshot lacks: audio description and a short summary in three languages. */
export const filmFlags = pgTable("site_film_flags", {
  filmId: uuid("film_id")
    .primaryKey()
    .references(() => films.id, { onDelete: "cascade" }),
  audioDescription: boolean("audio_description").notNull().default(false),
  summary: jsonb("summary").$type<L10n>(),
});

export type CaseStep = { at: string; status: string; note?: string };

export const lostItems = pgTable(
  "site_lost_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    cinemaId: uuid("cinema_id")
      .notNull()
      .references(() => cinemas.id),
    item: text("item").notNull(),
    details: text("details").notNull().default(""),
    lostOn: text("lost_on").notNull(),
    name: text("name").notNull(),
    mobile: text("mobile").notNull(),
    consent: boolean("consent").notNull(),
    status: text("status")
      .$type<"reported" | "searching" | "found" | "returned" | "closed">()
      .notNull()
      .default("reported"),
    timeline: jsonb("timeline").$type<CaseStep[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: tz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("site_lost_items_status").on(t.status, t.createdAt)],
);

/** Requests raised from a seat during the show: AC, sound, picture, usher. Staff see them in admin. */
export const cinemaAlerts = pgTable(
  "site_cinema_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    cinemaId: uuid("cinema_id")
      .notNull()
      .references(() => cinemas.id),
    screen: text("screen").notNull(),
    seats: text("seats").notNull(),
    kind: text("kind").$type<"ac" | "sound" | "picture" | "usher" | "other">().notNull(),
    note: text("note").notNull().default(""),
    status: text("status").$type<"open" | "acknowledged" | "resolved">().notNull().default("open"),
    resolvedBy: text("resolved_by"),
    resolvedAt: tz("resolved_at"),
    createdAt: createdAt(),
  },
  (t) => [index("site_cinema_alerts_status").on(t.status, t.createdAt)],
);

/** One verified review per booking, written after the show. */
export const filmReviews = pgTable(
  "site_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .unique()
      .references(() => bookings.id, { onDelete: "cascade" }),
    filmId: uuid("film_id")
      .notNull()
      .references(() => films.id, { onDelete: "cascade" }),
    rating: smallint("rating").notNull(),
    body: text("body").notNull().default(""),
    name: text("name").notNull().default(""),
    language: text("language").notNull().default("en"),
    hidden: boolean("hidden").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("site_reviews_film").on(t.filmId, t.createdAt)],
);
