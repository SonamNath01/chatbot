import { addMonths } from "date-fns";
import { fromIST, istDateKey } from "@/lib/time";

export const CATEGORIES = [
  "booking",
  "refund",
  "payment",
  "staff",
  "cleanliness",
  "food",
  "sound_picture",
  "safety",
  "privacy",
  "accessibility",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const PURPOSES = [
  "booking",
  "whatsapp",
  "marketing",
  "personalisation",
  "analytics",
  "saved_details",
] as const;
export type Purpose = (typeof PURPOSES)[number];
export const OPTIONAL_PURPOSES = PURPOSES.filter((p) => p !== "booking");
export const NOTICE_VERSION = "2026-12-20";

export const RIGHTS = ["access", "correct", "delete", "nominate", "grievance"] as const;
export type Right = (typeof RIGHTS)[number];
export const RIGHTS_DAYS = 90;

export type Team =
  "cinema_manager" | "finance" | "food_team" | "privacy_officer" | "senior_management";

export const LEVELS = ["cinema_manager", "regional_head", "grievance_officer"] as const;

const HOUR = 3600_000;

/** Payment and refund are money problems, so both get the 24-hour payment target. */
export const routeFor = (c: Category): Team =>
  c === "payment" || c === "refund"
    ? "finance"
    : c === "food"
      ? "food_team"
      : c === "privacy"
        ? "privacy_officer"
        : c === "safety"
          ? "senior_management"
          : "cinema_manager";

/**
 * Consumer Protection (E-Commerce) Rules 2020: acknowledge within 48 hours, resolve within one month.
 * Internal targets: acknowledge in 1 hour; resolve payment issues in 24 hours, others in 48, safety at once.
 */
export function slaFor(c: Category, createdAt: Date) {
  const t = createdAt.getTime();
  const safety = c === "safety";
  const resolveHours = safety ? 0 : routeFor(c) === "finance" ? 24 : 48;
  return {
    ackTargetAt: new Date(t + (safety ? 0 : HOUR)),
    ackDueAt: new Date(t + 48 * HOUR),
    resolveTargetAt: new Date(t + resolveHours * HOUR),
    resolveDueAt: addMonths(createdAt, 1),
  };
}

export interface SlaState {
  category: Category;
  createdAt: Date;
  acknowledgedAt: Date | null;
  resolvedAt: Date | null;
}

/**
 * 0 cinema manager, 1 regional head, 2 grievance officer. Moves up as a deadline gets close:
 * unacknowledged past the 1-hour target goes to the regional head and past 36 of the 48 hours to the
 * grievance officer; unresolved past the internal target goes to the regional head and within 7 days of
 * the one-month limit to the grievance officer. Safety goes straight to the top.
 */
export function escalationLevel(c: SlaState, now = new Date()): 0 | 1 | 2 {
  if (c.category === "safety") return 2;
  if (c.resolvedAt) return 0;
  const s = slaFor(c.category, c.createdAt);
  const n = now.getTime();
  if (!c.acknowledgedAt) {
    if (n >= c.createdAt.getTime() + 36 * HOUR) return 2;
    if (n >= s.ackTargetAt.getTime()) return 1;
  }
  if (n >= s.resolveDueAt.getTime() - 7 * 24 * HOUR) return 2;
  if (n >= s.resolveTargetAt.getTime()) return 1;
  return 0;
}

export type Timeliness = "on_track" | "overdue" | "breached";

/** Overdue = past an internal target; breached = past a legal limit (48h acknowledgement, one month). */
export function timeliness(c: SlaState, now = new Date()): Timeliness {
  const s = slaFor(c.category, c.createdAt);
  const n = now.getTime();
  const ackAt = c.acknowledgedAt?.getTime() ?? n;
  const doneAt = c.resolvedAt?.getTime() ?? n;
  if (ackAt > s.ackDueAt.getTime() || doneAt > s.resolveDueAt.getTime()) return "breached";
  if (ackAt > s.ackTargetAt.getTime() || doneAt > s.resolveTargetAt.getTime()) return "overdue";
  return "on_track";
}

export const rightsDueAt = (createdAt: Date) =>
  new Date(createdAt.getTime() + RIGHTS_DAYS * 24 * HOUR);

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newRef(prefix: string, now = new Date(), rand = Math.random) {
  const yymm = `${String(now.getUTCFullYear()).slice(2)}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  let tail = "";
  for (let i = 0; i < 6; i++) tail += REF_ALPHABET[Math.floor(rand() * REF_ALPHABET.length)];
  return `${prefix}-${yymm}-${tail}`;
}
export const REF_PATTERN = /\b(MC|PR)-?\d{4}-?[A-HJ-NP-Z2-9]{6}\b/i;
export function parseRef(input: string) {
  const m = input.toUpperCase().match(REF_PATTERN);
  if (!m) return null;
  const raw = m[0].replace(/-/g, "");
  return `${raw.slice(0, 2)}-${raw.slice(2, 6)}-${raw.slice(6)}`;
}

export const maskPhone = (p: string | null | undefined) =>
  p ? `${p.slice(0, 3)}•••••${p.slice(-3)}` : "";
export const maskEmail = (e: string | null | undefined) =>
  e ? e.replace(/^(.).*?(@.*)$/, "$1•••$2") : "";

export const OUTSIDE_HELP = {
  nchPhone: "1915",
  nchWhatsApp: "8800001915",
  nchUrl: "https://consumerhelpline.gov.in",
} as const;

/** IST calendar month "2026-12" → [from, to). Falls back to the current month. */
export function monthBounds(month: string, now = new Date()) {
  const key = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : istDateKey(now).slice(0, 7);
  const from = fromIST(`${key}-01`);
  return { key, from, to: addMonths(from, 1) };
}
