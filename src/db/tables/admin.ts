import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { session, user } from "../schema";
import type { CancellationPolicy } from "@/lib/types";

const tz = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => tz("created_at").notNull().defaultNow();

/** TOTP secret per staff member, encrypted with the field key. `enabledAt` is null until the first code is confirmed. */
export const staffTwoStep = pgTable("staff_two_step", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  secretEnc: text("secret_enc").notNull(),
  lastStep: integer("last_step").notNull().default(0),
  enabledAt: tz("enabled_at"),
  createdAt: createdAt(),
});

/** Sessions that passed the second step. */
export const staffTwoStepSessions = pgTable("staff_two_step_sessions", {
  sessionId: text("session_id")
    .primaryKey()
    .references(() => session.id, { onDelete: "cascade" }),
  verifiedAt: createdAt(),
});

export const policyVersions = pgTable("policy_versions", {
  version: serial("version").primaryKey(),
  policy: jsonb("policy").$type<CancellationPolicy>().notNull(),
  note: text("note"),
  createdBy: text("created_by"),
  createdAt: createdAt(),
});

export const errorLog = pgTable(
  "error_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source").notNull(),
    route: text("route"),
    message: text("message").notNull(),
    digest: text("digest"),
    createdAt: createdAt(),
  },
  (t) => [index("error_log_created").on(t.createdAt)],
);

/** On-call and daily-report recipients. Phone and email are encrypted at rest. */
export const alertContacts = pgTable("alert_contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  phoneEnc: text("phone_enc"),
  emailEnc: text("email_enc"),
  anomalies: boolean("anomalies").notNull().default(true),
  dailyReport: boolean("daily_report").notNull().default(true),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const opsAlerts = pgTable(
  "ops_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    delivered: jsonb("delivered").$type<{ to: string; via: string; ok: boolean }[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ops_alerts_kind_created").on(t.kind, t.createdAt)],
);

export interface ExperimentVariant {
  key: string;
  label: string;
  greeting?: { en: string; hi: string; gu: string };
  offerId?: string;
}

export const experiments = pgTable("experiments", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  kind: text("kind").$type<"greeting" | "offer">().notNull(),
  variants: jsonb("variants").$type<ExperimentVariant[]>().notNull(),
  status: text("status").$type<"running" | "ended">().notNull().default("running"),
  winner: text("winner"),
  createdBy: text("created_by"),
  createdAt: createdAt(),
  endedAt: tz("ended_at"),
});

export const experimentExposures = pgTable(
  "experiment_exposures",
  {
    experimentId: uuid("experiment_id")
      .notNull()
      .references(() => experiments.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    variant: text("variant").notNull(),
    convertedAt: tz("converted_at"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.experimentId, t.subject] })],
);
