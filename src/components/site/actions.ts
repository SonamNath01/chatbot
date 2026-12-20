"use server";
import { randomInt } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db, schema } from "@/db";
import type { CaseStep } from "@/db/tables/site";
import { canAccessBooking } from "@/lib/booking/access";
import { caseRef, helpWindowOpen } from "@/lib/catalog/site-rules";
import { currentPhone } from "@/lib/account/session";
import { isPhoneVerified } from "@/lib/booking/otp";
import { getSessionId, rateLimit, SESSION_COOKIE } from "@/lib/http";

const mobile = z
  .string()
  .trim()
  .max(20)
  .transform((v) => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""))
  .refine((v) => /^[6-9]\d{9}$/.test(v))
  .transform((v) => `+91${v}`);
const locale = z.enum(["en", "hi", "gu"]).catch("en");
const consent = z.literal("on");
const issues = (e: z.ZodError) => [...new Set(e.issues.map((i) => String(i.path[0])))];

export type FormState = {
  status: "idle" | "done" | "invalid" | "error";
  fields?: string[];
  ref?: string;
};

const alertInput = z.object({
  kind: z.enum(["bookings_open", "re_release"]),
  filmId: z.uuid().nullable(),
  mobile,
  consent,
  consentText: z.string().trim().min(10).max(400),
  language: locale,
});

/** "Tell me when bookings open" / re-release alerts, stored with the exact consent wording shown, for a mobile verified in this browser. */
export async function subscribeAlert(_: FormState, form: FormData): Promise<FormState> {
  const parsed = alertInput.safeParse({
    kind: form.get("kind"),
    filmId: form.get("filmId") || null,
    mobile: form.get("mobile"),
    consent: form.get("consent"),
    consentText: form.get("consentText"),
    language: form.get("language"),
  });
  if (!parsed.success) return { status: "invalid", fields: issues(parsed.error) };
  try {
    await rateLimit("site-alert", 8, 600);
    const { consent, ...row } = parsed.data;
    void consent;
    const sid = await getSessionId();
    if (!(await isPhoneVerified(row.mobile, sid)) && (await currentPhone()) !== row.mobile)
      return { status: "invalid", fields: ["verify"] };
    await db
      .insert(schema.siteAlerts)
      .values({ ...row, consent: true })
      .onConflictDoUpdate({
        target: [schema.siteAlerts.kind, schema.siteAlerts.filmId, schema.siteAlerts.mobile],
        set: { consent: true, consentText: row.consentText, language: row.language, sentAt: null },
      });
    return { status: "done" };
  } catch {
    return { status: "error" };
  }
}

const lostInput = z.object({
  cinemaId: z.uuid(),
  item: z.string().trim().min(2).max(80),
  details: z.string().trim().max(500),
  lostOn: z.iso.date(),
  name: z.string().trim().min(2).max(80),
  mobile,
  consent,
});

export async function reportLost(_: FormState, form: FormData): Promise<FormState> {
  const parsed = lostInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "invalid", fields: issues(parsed.error) };
  try {
    await rateLimit("lost-report", 5, 3600);
    const { consent, ...row } = parsed.data;
    void consent;
    const ref = caseRef("LF", () => randomInt(1 << 30) / (1 << 30));
    await db.insert(schema.lostItems).values({
      ...row,
      ref,
      consent: true,
      timeline: [{ at: new Date().toISOString(), status: "reported" }],
    });
    return { status: "done", ref };
  } catch {
    return { status: "error" };
  }
}

export type TrackState =
  | { status: "idle" | "invalid" | "missing" | "error" }
  | {
      status: "found";
      ref: string;
      item: string;
      state: string;
      createdAt: string;
      timeline: CaseStep[];
    };

const trackInput = z.object({
  ref: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^LF-[A-Z2-9]{6}$/),
  mobile,
});

/** Case look-up needs both the reference and the reporter's mobile, so references can't be enumerated. */
export async function trackLost(_: TrackState, form: FormData): Promise<TrackState> {
  const parsed = trackInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "invalid" };
  try {
    await rateLimit("lost-track", 10, 600);
    await rateLimit("lost-track-ref", 5, 600, parsed.data.ref);
    const c = await db.query.lostItems.findFirst({
      where: and(
        eq(schema.lostItems.ref, parsed.data.ref),
        eq(schema.lostItems.mobile, parsed.data.mobile),
      ),
    });
    if (!c) return { status: "missing" };
    return {
      status: "found",
      ref: c.ref,
      item: c.item,
      state: c.status,
      createdAt: c.createdAt.toISOString(),
      timeline: c.timeline,
    };
  } catch {
    return { status: "error" };
  }
}

async function ticketFor(bookingId: string, token: string | null) {
  const { allowed, booking } = await canAccessBooking(bookingId, token);
  if (!allowed || !booking || (booking.status !== "paid" && booking.status !== "checked_in"))
    return null;
  const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, booking.showId) });
  return show ? { booking, show } : null;
}

const alertKind = z.object({
  bookingId: z.uuid(),
  token: z.string().max(400).nullable(),
  kind: z.enum(["ac", "sound", "picture", "usher", "other"]),
  note: z.string().trim().max(300),
});

/** A seat-side request (AC, sound, usher…) that lands in the in-cinema staff list. */
export async function raiseCinemaAlert(_: FormState, form: FormData): Promise<FormState> {
  const parsed = alertKind.safeParse({
    bookingId: form.get("bookingId"),
    token: form.get("token") || null,
    kind: form.get("kind"),
    note: form.get("note") ?? "",
  });
  if (!parsed.success) return { status: "invalid" };
  try {
    const d = parsed.data;
    await rateLimit("cinema-alert", 6, 600, d.bookingId);
    const t = await ticketFor(d.bookingId, d.token);
    if (!t || !helpWindowOpen(t.show.startsAt, t.show.endsAt)) return { status: "invalid" };
    const screen = await db.query.screens.findFirst({
      where: eq(schema.screens.id, t.show.screenId),
    });
    await db.insert(schema.cinemaAlerts).values({
      bookingId: d.bookingId,
      cinemaId: t.show.cinemaId,
      screen: screen?.name ?? "",
      seats: t.booking.breakdown.seats.map((s) => s.label).join(", "),
      kind: d.kind,
      note: d.note,
    });
    return { status: "done" };
  } catch {
    return { status: "error" };
  }
}

const reviewInput = z.object({
  bookingId: z.uuid(),
  token: z.string().max(400).nullable(),
  rating: z.coerce.number().int().min(1).max(5),
  body: z.string().trim().max(600),
  name: z.string().trim().max(40),
  language: locale,
});

/** Reviews only from a ticket holder, only after the show has ended, one per booking. */
export async function postReview(_: FormState, form: FormData): Promise<FormState> {
  const parsed = reviewInput.safeParse({
    bookingId: form.get("bookingId"),
    token: form.get("token") || null,
    rating: form.get("rating"),
    body: form.get("body") ?? "",
    name: form.get("name") ?? "",
    language: form.get("language"),
  });
  if (!parsed.success) return { status: "invalid", fields: issues(parsed.error) };
  try {
    const d = parsed.data;
    await rateLimit("review", 5, 600, d.bookingId);
    const t = await ticketFor(d.bookingId, d.token);
    if (!t || t.show.endsAt.getTime() > Date.now()) return { status: "invalid" };
    const rows = await db
      .insert(schema.filmReviews)
      .values({
        bookingId: d.bookingId,
        filmId: t.show.filmId,
        rating: d.rating,
        body: d.body,
        name: d.name,
        language: d.language,
      })
      .onConflictDoNothing()
      .returning({ id: schema.filmReviews.id });
    return rows.length ? { status: "done" } : { status: "invalid", fields: ["duplicate"] };
  } catch {
    return { status: "error" };
  }
}

/** Kiosk reset: drops the guest's browsing session and any sign-in, so the next guest can't reach their bookings. */
export async function endKioskSession() {
  const jar = await cookies();
  for (const c of jar.getAll())
    if (c.name === SESSION_COOKIE || c.name.includes("better-auth.")) jar.delete(c.name);
}
