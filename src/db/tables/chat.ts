import {
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { conversations, shows } from "../schema";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const chatFeedback = pgTable(
  "chat_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    messageId: text("message_id").notNull(),
    rating: text("rating").$type<"up" | "down">().notNull(),
    reason: text("reason").$type<"wrong" | "unclear" | "unhelpful" | "other">(),
    note: text("note"),
    answer: text("answer").notNull().default(""),
    status: text("status").$type<"open" | "replied" | "closed">().notNull().default("open"),
    staffReply: text("staff_reply"),
    repliedBy: text("replied_by"),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("chat_feedback_message").on(t.conversationId, t.messageId),
    index("chat_feedback_status").on(t.status, t.createdAt),
  ],
);

export const watchPolls = pgTable("watch_polls", {
  id: text("id").primaryKey(),
  showIds: jsonb("show_ids").$type<string[]>().notNull(),
  title: text("title"),
  sessionId: text("session_id").notNull(),
  createdAt: createdAt(),
  closesAt: timestamp("closes_at", { withTimezone: true }).notNull(),
});

export const watchPollVotes = pgTable(
  "watch_poll_votes",
  {
    pollId: text("poll_id")
      .notNull()
      .references(() => watchPolls.id, { onDelete: "cascade" }),
    voterId: text("voter_id").notNull(),
    showId: uuid("show_id").notNull(),
    name: text("name"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.pollId, t.voterId] })],
);

export const sharedPlans = pgTable("shared_plans", {
  id: text("id").primaryKey(),
  showId: uuid("show_id")
    .notNull()
    .references(() => shows.id, { onDelete: "cascade" }),
  seatIds: jsonb("seat_ids").$type<string[]>().notNull(),
  seatLabels: jsonb("seat_labels").$type<string[]>().notNull(),
  sessionId: text("session_id").notNull(),
  host: text("host"),
  createdAt: createdAt(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const sharedPlanJoins = pgTable(
  "shared_plan_joins",
  {
    planId: text("plan_id")
      .notNull()
      .references(() => sharedPlans.id, { onDelete: "cascade" }),
    voterId: text("voter_id").notNull(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.planId, t.voterId] })],
);
