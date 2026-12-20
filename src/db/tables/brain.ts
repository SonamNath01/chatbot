import {
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { conversations } from "../schema";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** Things the brain drafts for a person to approve: FAQs, translations, film copy, coupons. */
export const brainDrafts = pgTable(
  "brain_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").$type<"faq" | "translation" | "content" | "coupon">().notNull(),
    key: text("key").notNull(),
    status: text("status")
      .$type<"pending" | "approved" | "rejected">()
      .notNull()
      .default("pending"),
    source: text("source").$type<"ai" | "rules">().notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("brain_drafts_key").on(t.key),
    index("brain_drafts_kind_status").on(t.kind, t.status),
  ],
);

export const qualityScores = pgTable(
  "quality_scores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    accuracy: smallint("accuracy").notNull(),
    tone: smallint("tone").notNull(),
    resolution: smallint("resolution").notNull(),
    overall: smallint("overall").notNull(),
    judge: text("judge").$type<"ai" | "rules">().notNull(),
    notes: jsonb("notes").$type<string[]>().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("quality_conv_day").on(t.conversationId, t.day),
    index("quality_day").on(t.day),
  ],
);

/** Weekly and daily analyses (complaints by cinema, demand forecast, empty shows). */
export const brainReports = pgTable(
  "brain_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").$type<"complaints" | "demand" | "empty_shows">().notNull(),
    period: text("period").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("brain_reports_kind_period").on(t.kind, t.period)],
);
