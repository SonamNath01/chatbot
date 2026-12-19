import {
  boolean,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { bookings, cinemas } from "../schema";

const tz = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => tz("created_at").notNull().defaultNow();

export interface ComplaintResolution {
  kind: "refund" | "rebooking" | "coupon" | "apology";
  note: string;
  amountPaise?: number;
  couponCode?: string;
  proposedBy: string;
  proposedAt: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface ComplaintEvidence {
  key: string;
  mime: string;
  size: number;
}

export const complaints = pgTable(
  "complaints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    language: text("language").notNull().default("en"),
    translation: text("translation"),
    status: text("status")
      .$type<"open" | "acknowledged" | "resolved" | "reopened" | "closed">()
      .notNull()
      .default("open"),
    channel: text("channel").$type<"web" | "chat" | "whatsapp" | "nch" | "safety">().notNull(),
    team: text("team").notNull(),
    level: smallint("level").notNull().default(0),
    cinemaId: uuid("cinema_id").references(() => cinemas.id),
    bookingId: uuid("booking_id").references(() => bookings.id),
    conversationId: uuid("conversation_id"),
    sessionId: text("session_id"),
    name: text("name"),
    phone: text("phone"),
    email: text("email"),
    anonymous: boolean("anonymous").notNull().default(false),
    evidence: jsonb("evidence").$type<ComplaintEvidence[]>().notNull().default([]),
    resolution: jsonb("resolution").$type<ComplaintResolution>(),
    externalRef: text("external_ref"),
    ackTargetAt: tz("ack_target_at").notNull(),
    ackDueAt: tz("ack_due_at").notNull(),
    resolveTargetAt: tz("resolve_target_at").notNull(),
    resolveDueAt: tz("resolve_due_at").notNull(),
    acknowledgedAt: tz("acknowledged_at"),
    resolvedAt: tz("resolved_at"),
    reopenCount: smallint("reopen_count").notNull().default(0),
    satisfied: boolean("satisfied"),
    createdAt: createdAt(),
    updatedAt: tz("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("complaints_status").on(t.status, t.createdAt),
    index("complaints_phone").on(t.phone),
    index("complaints_cinema").on(t.cinemaId),
  ],
);

export const complaintEvents = pgTable(
  "complaint_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    complaintId: uuid("complaint_id")
      .notNull()
      .references(() => complaints.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    actor: text("actor").notNull(),
    body: text("body").notNull().default(""),
    original: text("original"),
    customer: boolean("customer").notNull().default(false),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("complaint_events_complaint").on(t.complaintId, t.createdAt)],
);

/** Append-only: rows are only ever inserted. The latest row per subject and purpose is the current choice. */
export const consentRecords = pgTable(
  "consent_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subject: text("subject").notNull(),
    purpose: text("purpose").notNull(),
    granted: boolean("granted").notNull(),
    source: text("source").notNull(),
    noticeVersion: text("notice_version").notNull(),
    minor: boolean("minor").notNull().default(false),
    guardian: text("guardian"),
    createdAt: createdAt(),
  },
  (t) => [index("consent_subject").on(t.subject, t.purpose, t.createdAt)],
);

export const rightsRequests = pgTable(
  "rights_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    phone: text("phone").notNull(),
    kind: text("kind")
      .$type<"access" | "correct" | "delete" | "nominate" | "grievance">()
      .notNull(),
    details: text("details").notNull().default(""),
    status: text("status")
      .$type<"open" | "in_progress" | "done" | "rejected">()
      .notNull()
      .default("open"),
    response: text("response"),
    dueAt: tz("due_at").notNull(),
    closedAt: tz("closed_at"),
    handledBy: text("handled_by"),
    createdAt: createdAt(),
  },
  (t) => [index("rights_phone").on(t.phone), index("rights_status").on(t.status, t.dueAt)],
);

export const parentOtps = pgTable(
  "parent_otps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: text("session_id").notNull(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: smallint("attempts").notNull().default(0),
    expiresAt: tz("expires_at").notNull(),
    verifiedAt: tz("verified_at"),
    createdAt: createdAt(),
  },
  (t) => [index("parent_otps_session").on(t.sessionId)],
);
